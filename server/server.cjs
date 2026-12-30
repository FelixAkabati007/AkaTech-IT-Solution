const express = require("express");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const cors = require("cors");
const bodyParser = require("body-parser");
const cookieParser = require("cookie-parser");
const compression = require("compression");
const jwt = require("jsonwebtoken");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const http = require("http");
const { Server } = require("socket.io");
const { EventEmitter } = require("events");
const fs = require("fs");
const xss = require("xss");
const crypto = require("crypto");
const { OAuth2Client } = require("google-auth-library");
const dal = require("./dal.cjs");
const {
  hasDatabaseUrl,
  dbDriver,
  isPoolerConnection,
  hasReadReplica,
} = require("./db/index.cjs");
const {
  apiVersioningMiddleware,
  versionedHandler,
} = require("./apiVersioning.cjs");
const {
  sendEmail,
  sendLoginNotification,
  sendInvoiceEmail,
} = require("./emailService.cjs");
const { PROJECT_TYPES } = require("./constants.cjs");
const {
  isAdminRole,
  isStaffRole,
  isProjectManagerRole,
  isFinanceRole,
  encrypt,
  decrypt,
  hashPassword,
  verifyPassword,
  setAuthCookie,
  clearAuthCookie,
  resolveRequestedRole,
} = require("./security.cjs");

const app = express();
const server = http.createServer(app);
const syncBus = new EventEmitter();
syncBus.setMaxListeners(100);

const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";
const ALLOWED_ORIGINS = Array.from(
  new Set(
    [
      CLIENT_URL,
      process.env.ALLOWED_ORIGINS
        ? process.env.ALLOWED_ORIGINS.split(",").map((origin) => origin.trim())
        : [],
      process.env.NODE_ENV !== "production"
        ? [
            "http://localhost:5173",
            "http://localhost:5175",
            "http://localhost:3000",
          ]
        : [],
    ]
      .flat()
      .filter(Boolean),
  ),
);
const ALLOW_VERCEL_PREVIEWS = process.env.ALLOW_VERCEL_PREVIEWS === "true";

if (!process.env.GOOGLE_CLIENT_ID) {
  console.warn(
    "WARNING: GOOGLE_CLIENT_ID is not set in environment variables. Google Auth will fail.",
  );
} else {
  console.log(
    `Google Auth configured with Client ID: ${process.env.GOOGLE_CLIENT_ID.substring(
      0,
      10,
    )}...`,
  );
}

const ADMIN_EMAIL = process.env.ADMIN_EMAIL;

const io = new Server(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

const originalIoEmit = io.emit.bind(io);
io.emit = (event, data) => {
  if (event !== "heartbeat") {
    syncBus.emit("event", { event, data });
  }
  return originalIoEmit(event, data);
};

// Heartbeat Mechanism (only active when running server directly)
if (require.main === module) {
  const heartbeatInterval = setInterval(() => {
    io.emit("heartbeat", { timestamp: Date.now() });
  }, 5000);
  if (typeof heartbeatInterval.unref === "function") {
    heartbeatInterval.unref();
  }
}

io.on("connection", (socket) => {
  console.log(`Client connected: ${socket.id}`);

  socket.on("disconnect", (reason) => {
    console.log(`Client disconnected: ${socket.id}, reason: ${reason}`);
  });
});

const PORT = process.env.PORT || 3001;
const SECRET_KEY = process.env.JWT_SECRET;
if (!SECRET_KEY) {
  console.error("FATAL: JWT_SECRET is not defined in environment");
  if (require.main === module && !process.env.VERCEL) {
    process.exit(1);
  }
}

// --- Middleware ---
app.set("trust proxy", 1);
app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps or curl requests)
      if (!origin) return callback(null, true);
      if (
        ALLOWED_ORIGINS.includes(origin) ||
        (ALLOW_VERCEL_PREVIEWS && origin.endsWith(".vercel.app"))
      ) {
        callback(null, true);
      } else {
        console.warn("Blocked by CORS:", origin);
        const corsErr = new Error("Not allowed by CORS");
        corsErr.statusCode = 403;
        callback(corsErr);
      }
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  }),
);
app.use(
  bodyParser.json({
    limit: "5mb",
    verify: (req, res, buf) => {
      req.rawBody = buf.toString();
    },
  }),
);
app.use(cookieParser());
app.use(apiVersioningMiddleware);
app.use(
  compression({
    filter: (req, res) => {
      if (
        req.path === "/api/sync/events" ||
        req.headers.accept === "text/event-stream"
      ) {
        return false;
      }
      return compression.filter(req, res);
    },
  }),
);

// Request Logger
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl || req.url}`);
  next();
});

// API Version Discovery (supports v1, v2, v3, v4 ... up to v∞)
app.get(
  "/api/versions",
  versionedHandler(
    {
      v1: (req, res) => {
        res.json({
          version: req.apiVersion || "v1",
          versionNumber: req.apiVersionNumber || "1",
          explicitlyVersioned: Boolean(req.isExplicitlyVersioned),
          versioningModel: "infinite-positive-integer",
          supportedRange: "v1..v∞",
          pattern: "/api/v{N}/<endpoint> (N >= 1)",
          examples: ["/api/v1/health/db", "/api/v2/health/db", "/api/v3/health/db", "/api/v4/health/db"],
          headers: {
            request: ["X-API-Version", "Accept-Version"],
            response: ["X-API-Version", "X-API-Supported-Versions"],
          },
        });
      },
      v2: (req, res) => {
        res.json({
          version: req.apiVersion || "v2",
          versionNumber: req.apiVersionNumber || "2",
          explicitlyVersioned: Boolean(req.isExplicitlyVersioned),
          versioningModel: "infinite-positive-integer",
          contractPolicy: "additive-evolution",
          supportedRange: "v1..v∞",
          pattern: "/api/v{N}/<endpoint> (N >= 1)",
          examples: ["/api/v1/health/db", "/api/v2/health/db", "/api/v3/health/db", "/api/v4/health/db"],
          topology: {
            driver: dbDriver,
            pooler: isPoolerConnection,
            readReplica: hasReadReplica,
          },
          headers: {
            request: ["X-API-Version", "Accept-Version"],
            response: ["X-API-Version", "X-API-Supported-Versions"],
          },
        });
      },
    },
    (req, res) => res.json({ version: req.apiVersion || "v1" }),
  ),
);

// Health & Neon Warm-Ping Endpoints
app.get("/api/health", (req, res) => res.sendStatus(200));
app.head("/api/health", (req, res) => res.status(200).end());
app.get("/api/health/warm", async (req, res) => {
  try {
    if (
      process.env.CRON_SECRET &&
      req.headers["x-vercel-cron"] &&
      req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`
    ) {
      return res.status(401).json({ error: "Unauthorized cron ping" });
    }
    const warmResult =
      typeof dal.warmDatabase === "function"
        ? await dal.warmDatabase()
        : await dal.getSystemHealth();
    const ok = Boolean(warmResult && (warmResult.warmed || warmResult.status === "healthy"));
    return res.status(ok ? 200 : 503).json({
      status: ok ? "warm" : "unhealthy",
      warmed: ok,
      driver: dbDriver,
      pooler: isPoolerConnection,
      readReplica: hasReadReplica,
      latency: warmResult?.latency ?? null,
      apiVersion: req.apiVersion || "v1",
      ...(warmResult?.error ? { error: warmResult.error } : {}),
    });
  } catch (error) {
    return res.status(503).json({
      status: "unhealthy",
      warmed: false,
      error: error.message,
    });
  }
});

app.get("/api/health/db", async (req, res) => {
  try {
    const dbHealth = await dal.getSystemHealth();
    if (!dbHealth || dbHealth.status !== "healthy") {
      return res.status(503).json({
        status: "unhealthy",
        database: "disconnected",
        configured: hasDatabaseUrl,
        driver: dbDriver,
        jwtConfigured: Boolean(SECRET_KEY),
        error: dbHealth?.error || "Database not configured",
      });
    }
    return versionedHandler(
      {
        v1: (r, s) =>
          s.json({
            status: "healthy",
            database: "connected",
            configured: hasDatabaseUrl,
            driver: dbDriver,
            jwtConfigured: Boolean(SECRET_KEY),
            latency: dbHealth.latency,
          }),
        v2: (r, s) =>
          s.json({
            status: "healthy",
            database: "connected",
            configured: hasDatabaseUrl,
            driver: dbDriver,
            pooler: isPoolerConnection,
            readReplica: hasReadReplica,
            jwtConfigured: Boolean(SECRET_KEY),
            latency: dbHealth.latency,
            apiVersion: r.apiVersion || "v2",
          }),
      },
      (r, s) =>
        s.json({
          status: "healthy",
          database: "connected",
          configured: hasDatabaseUrl,
          driver: dbDriver,
          jwtConfigured: Boolean(SECRET_KEY),
          latency: dbHealth.latency,
        }),
    )(req, res);
  } catch (error) {
    return res.status(503).json({
      status: "unhealthy",
      database: "error",
      configured: hasDatabaseUrl,
      driver: dbDriver,
      jwtConfigured: Boolean(SECRET_KEY),
      error: error.message,
    });
  }
});

// Rate Limiter
const limiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 300, // limit each IP to 300 requests per windowMs
  message: { error: "Too many requests, please try again later." },
});
app.use("/api/", limiter);

// --- Audit Log Helper ---
const logAudit = async (action, performedBy, details) => {
  try {
    await dal.createAuditLog({
      action,
      performedBy: performedBy ? String(performedBy) : "SYSTEM",
      details,
    });
  } catch (err) {
    console.error("Audit log persistence error:", err.message);
  }
};

// --- Auth Middleware ---
const authenticateToken = async (req, res, next) => {
  if (!SECRET_KEY) {
    return res.status(503).json({
      error: "Service Unavailable",
      message: "Authentication is not configured on the server",
    });
  }

  // Check cookie first (preferred), then header (fallback/legacy)
  const token =
    req.cookies.auth_token ||
    (req.headers["authorization"] &&
      req.headers["authorization"].split(" ")[1]);

  if (token == null)
    return res
      .status(401)
      .json({ error: "Unauthorized", message: "No token provided" });

  try {
    const decoded = jwt.verify(token, SECRET_KEY);

    // Fetch latest user data from DB to ensure role is up-to-date
    const user = await dal.getUserById(decoded.id);

    if (!user) {
      return res
        .status(401)
        .json({ error: "Unauthorized", message: "User not found" });
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(403).json({
        error: "Forbidden",
        code: "SESSION_EXPIRED",
        message: "Session expired",
      });
    }
    if (err.name === "JsonWebTokenError") {
      return res.status(403).json({
        error: "Forbidden",
        code: "INVALID_TOKEN",
        message: "Invalid or expired token",
      });
    }
    console.error("Auth Middleware Error:", err);
    return res.status(500).json({ error: "Internal Server Error" });
  }
};

const canUserReceiveSyncEvent = (user, event, data) => {
  if (!user) return false;
  if (isStaffRole(user.role)) return true;
  if (event === "notification" && data) {
    const isAll = data.target === "all" || data.recipientId === "all";
    const isUser =
      (data.userId && data.userId === user.id) ||
      (data.recipientId && data.recipientId === user.id);
    return isAll || isUser;
  }
  if (
    event === "new_user" ||
    event === "user_registered" ||
    event === "new_message"
  ) {
    return false;
  }
  if (data && data.userId && data.userId !== user.id) {
    return false;
  }
  return true;
};

app.get("/api/sync/version", authenticateToken, async (req, res) => {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  try {
    const state =
      typeof dal.getSyncState === "function"
        ? await dal.getSyncState({
            userId: req.user.id,
            email: req.user.email,
            role: req.user.role,
          })
        : null;
    res.json({
      version: state?.version || "0",
      parts: state?.parts || {},
      latestNotification: state?.latestNotification || null,
      timestamp: Date.now(),
    });
  } catch (error) {
    console.error("Sync Version Error:", error);
    res.status(500).json({ error: "Failed to read sync state" });
  }
});

app.get("/api/sync/events", authenticateToken, async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }

  let closed = false;
  const writeSse = (event, payload) => {
    if (closed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload ?? {})}\n\n`);
    if (typeof res.flush === "function") res.flush();
  };

  res.write("retry: 500\n\n");

  const initialState =
    typeof dal.getSyncState === "function"
      ? await dal
          .getSyncState({
            userId: req.user.id,
            email: req.user.email,
            role: req.user.role,
          })
          .catch(() => null)
      : null;

  let lastVersion = initialState?.version || "";
  let lastParts = initialState?.parts || {};
  let lastNotifId = initialState?.latestNotification?.id || null;

  writeSse("connected", {
    version: lastVersion || "0",
    timestamp: Date.now(),
  });

  if (
    req.query.since &&
    lastVersion &&
    req.query.since !== "0" &&
    req.query.since !== lastVersion
  ) {
    writeSse("dashboard_update", {
      version: lastVersion,
      source: "reconnect-catchup",
      timestamp: Date.now(),
    });
    if (initialState?.latestNotification) {
      writeSse("notification", initialState.latestNotification);
    }
  }

  if (req.query.once === "1") {
    closed = true;
    return res.end();
  }

  const onSyncBusEvent = ({ event, data }) => {
    if (!canUserReceiveSyncEvent(req.user, event, data)) return;
    if (event === "notification" && data?.id) {
      lastNotifId = data.id;
    }
    writeSse(event, data || {});
  };

  syncBus.on("event", onSyncBusEvent);

  const dbPollMs = Number(process.env.SSE_DB_POLL_MS) || 1500;
  const dbPollTimer = setInterval(async () => {
    if (closed || typeof dal.getSyncState !== "function") return;
    try {
      const nextState = await dal.getSyncState({
        userId: req.user.id,
        email: req.user.email,
        role: req.user.role,
      });
      if (!nextState) return;
      if (nextState.version && nextState.version !== lastVersion) {
        const nextParts = nextState.parts || {};
        if (nextParts.projects !== lastParts.projects) {
          writeSse("update_projects", { source: "neon" });
        }
        if (nextParts.invoices !== lastParts.invoices) {
          writeSse("invoice_updated", { source: "neon" });
        }
        if (nextParts.subscriptions !== lastParts.subscriptions) {
          writeSse("subscription_updated", { source: "neon" });
        }
        if (nextParts.tickets !== lastParts.tickets) {
          writeSse("update_tickets", { source: "neon" });
        }
        if (nextParts.users !== lastParts.users) {
          writeSse("user_registered", { source: "neon" });
        }
        if (nextParts.messages !== lastParts.messages) {
          writeSse("new_message", { source: "neon" });
        }
        if (nextParts.options !== lastParts.options) {
          writeSse("project_options_updated", { source: "neon" });
        }

        lastVersion = nextState.version;
        lastParts = nextParts;
        writeSse("dashboard_update", {
          version: lastVersion,
          source: "neon",
          timestamp: Date.now(),
        });
      }
      if (
        nextState.latestNotification &&
        nextState.latestNotification.id !== lastNotifId
      ) {
        lastNotifId = nextState.latestNotification.id;
        writeSse("notification", nextState.latestNotification);
      }
    } catch {
      // Ignore transient poll errors; stream stays alive
    }
  }, dbPollMs);
  if (typeof dbPollTimer.unref === "function") dbPollTimer.unref();

  const keepaliveTimer = setInterval(() => {
    if (!closed && !res.writableEnded) {
      res.write(": keepalive\n\n");
    }
  }, 10000);
  if (typeof keepaliveTimer.unref === "function") keepaliveTimer.unref();

  // Gracefully cycle SSE connections before Vercel serverless maxDuration
  const maxStreamMs = process.env.VERCEL ? 25000 : 0;
  const cycleTimer =
    maxStreamMs > 0
      ? setTimeout(() => {
          writeSse("cycle", { version: lastVersion || "0" });
          cleanup();
          if (!res.writableEnded) res.end();
        }, maxStreamMs)
      : null;
  if (cycleTimer && typeof cycleTimer.unref === "function") cycleTimer.unref();

  function cleanup() {
    if (closed) return;
    closed = true;
    syncBus.off("event", onSyncBusEvent);
    clearInterval(dbPollTimer);
    clearInterval(keepaliveTimer);
    if (cycleTimer) clearTimeout(cycleTimer);
  }

  req.on("close", cleanup);
  res.on("close", cleanup);
});

const authorizeCheck = (predicate) => (req, res, next) => {
  if (req.user && predicate(req.user.role)) {
    next();
  } else {
    res
      .status(403)
      .json({ error: "Forbidden", message: "Insufficient permissions" });
  }
};

const authorizeAdmin = authorizeCheck(isAdminRole);
const authorizeStaff = authorizeCheck(isStaffRole);
const authorizeProjectAccess = authorizeCheck(isProjectManagerRole);
const authorizeFinanceAccess = authorizeCheck(isFinanceRole);

const verifySignupEmailAccess = async (req, targetEmail) => {
  const normalizedTarget = (targetEmail || "").trim().toLowerCase();
  if (!normalizedTarget) {
    return { ok: false, status: 400, error: "Email is required" };
  }

  const signupToken =
    req.headers["x-signup-token"] ||
    req.body?.signupToken ||
    req.query?.signupToken ||
    (req.headers["authorization"] &&
      req.headers["authorization"].split(" ")[1]);

  if (signupToken) {
    try {
      const decoded = jwt.verify(signupToken, SECRET_KEY);
      if (
        decoded.verified &&
        (decoded.email || "").trim().toLowerCase() === normalizedTarget
      ) {
        return { ok: true, method: "signupToken" };
      }
      if (decoded.id) {
        const user = await dal.getUserById(decoded.id);
        if (
          user &&
          (user.email || "").trim().toLowerCase() === normalizedTarget
        ) {
          return { ok: true, method: "sessionToken", user };
        }
      }
    } catch (err) {
      // Fall through to cookie check
    }
  }

  const sessionToken = req.cookies?.auth_token;
  if (sessionToken) {
    try {
      const decoded = jwt.verify(sessionToken, SECRET_KEY);
      const user = await dal.getUserById(decoded.id);
      if (
        user &&
        (user.email || "").trim().toLowerCase() === normalizedTarget
      ) {
        return { ok: true, method: "cookie", user };
      }
    } catch (err) {
      // Invalid cookie
    }
  }

  return {
    ok: false,
    status: 401,
    error: "Verification required for this email address",
  };
};

const PLAN_PRICING_MAP = {
  "Startup & Individual": 2500,
  "Business & Company Growth": 6500,
  "Online Business & Commerce": 12000,
  "Restaurant Management System": 8500,
  "School Management System": 10000,
  "Learning Management System": 15000,
  "Custom Enterprise Solution": 15000,
  "Learning Management Systems (LMS)": 15000,
  "Restaurant Management System and POS": 8500,
  "School Website and Management System": 10000,
  "Startup Identity": 2500,
  "Enterprise Growth": 6500,
  "Premium Commerce": 12000,
  "Business Pro": 3500,
  "Essential Growth": 2000,
  Starter: 2000,
  Professional: 5000,
  Enterprise: 15000,
  Basic: 1000,
};

const resolvePlanPrice = async (planName) => {
  if (!planName || typeof planName !== "string") return 0;
  const trimmed = planName.trim();
  if (!trimmed) return 0;
  const lower = trimmed.toLowerCase();

  if (Object.prototype.hasOwnProperty.call(PLAN_PRICING_MAP, trimmed)) {
    return PLAN_PRICING_MAP[trimmed];
  }

  for (const [key, price] of Object.entries(PLAN_PRICING_MAP)) {
    if (key.toLowerCase() === lower) {
      return price;
    }
  }

  let options = [];
  try {
    const setting = await dal.getSystemSetting("project_options");
    if (setting && Array.isArray(setting.value)) {
      options = setting.value;
    }
  } catch (e) {
    options = PROJECT_TYPES;
  }
  if (options.length === 0) options = PROJECT_TYPES;

  for (const cat of options) {
    const item = cat.items?.find(
      (i) => i?.name && i.name.toLowerCase() === lower,
    );
    if (item && Number(item.price) > 0) {
      return Number(item.price);
    }
  }

  for (const cat of PROJECT_TYPES) {
    const item = cat.items?.find(
      (i) => i?.name && i.name.toLowerCase() === lower,
    );
    if (item && Number(item.price) > 0) {
      return Number(item.price);
    }
  }

  for (const [key, price] of Object.entries(PLAN_PRICING_MAP)) {
    if (lower.includes(key.toLowerCase())) {
      return price;
    }
  }

  return 0;
};

// --- Payment Webhook (External Providers) ---
// --- Payment Webhook (External Providers) ---
app.post("/api/webhooks/payment", async (req, res) => {
  try {
    const { reference, status, amount, provider, invoiceId } = req.body;
    const paystackSignature = req.headers["x-paystack-signature"];
    const stripeSignature = req.headers["stripe-signature"];

    console.log(`Webhook received from ${provider || "unknown"}:`, req.body);

    // Enforce webhook signature verification
    if (!paystackSignature && !stripeSignature) {
      console.warn("Rejected unauthenticated payment webhook call: Missing signature header");
      return res.status(401).json({ error: "Unauthorized: Missing webhook signature header" });
    }

    // Signature Verification (Paystack)
    if (paystackSignature) {
      if (!process.env.PAYSTACK_SECRET_KEY) {
        return res.status(500).json({ error: "PAYSTACK_SECRET_KEY is not configured" });
      }
      const hash = crypto
        .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
        .update(req.rawBody || JSON.stringify(req.body))
        .digest("hex");

      if (hash !== paystackSignature) {
        console.warn("Invalid Paystack signature");
        return res.status(401).json({ error: "Invalid signature" });
      }
      console.log("Paystack signature verified");
    }

    // Signature Verification (Stripe)
    if (stripeSignature) {
      if (!process.env.STRIPE_WEBHOOK_SECRET) {
        return res.status(500).json({ error: "STRIPE_WEBHOOK_SECRET is not configured" });
      }
      try {
        const parts = stripeSignature.split(",");
        const timestamp = parts.find((p) => p.startsWith("t="))?.split("=")[1];
        const v1 = parts.find((p) => p.startsWith("v1="))?.split("=")[1];

        if (!timestamp || !v1) {
          throw new Error("Missing timestamp or signature in Stripe header");
        }

        const signedPayload = `${timestamp}.${req.rawBody}`;
        const hash = crypto
          .createHmac("sha256", process.env.STRIPE_WEBHOOK_SECRET)
          .update(signedPayload)
          .digest("hex");

        if (hash !== v1) {
          console.warn("Invalid Stripe signature");
          return res.status(401).json({ error: "Invalid signature" });
        }
        console.log("Stripe signature verified");
      } catch (err) {
        console.warn("Stripe verification failed:", err.message);
        return res.status(401).json({ error: "Invalid signature" });
      }
    }

    // Normalize payload
    let finalReference = reference;
    let finalStatus = status;
    let finalAmount = amount;
    let finalProvider = provider;
    let finalInvoiceId = invoiceId;

    // Handle Paystack Event structure
    if (req.body.event === "charge.success" && req.body.data) {
      finalReference = req.body.data.reference;
      finalStatus = "success";
      finalAmount = req.body.data.amount / 100; // Paystack is in kobo
      finalProvider = "paystack";
      // Try to find invoiceId in metadata if available
      if (req.body.data.metadata && req.body.data.metadata.invoiceId) {
        finalInvoiceId = req.body.data.metadata.invoiceId;
      }
    }

    if (finalStatus === "success" || finalStatus === "paid") {
      let invoice;

      if (finalInvoiceId) {
        const allInvoices = await dal.getAllInvoices();
        invoice = allInvoices.find(
          (inv) =>
            inv.id === finalInvoiceId || inv.referenceNumber === finalInvoiceId,
        );
      } else if (finalReference) {
        const allInvoices = await dal.getAllInvoices();
        invoice = allInvoices.find(
          (inv) => inv.referenceNumber === finalReference,
        );
      }

      if (invoice) {
        if (invoice.status !== "Paid") {
          const updatedInvoice = await dal.updateInvoice(invoice.id, {
            status: "Paid",
            updatedAt: new Date(),
          });

          // Activate Subscription if applicable
          if (invoice.userId) {
            try {
              const subscriptions = await dal.getSubscriptionsByUserId(
                invoice.userId,
              );
              // Activate the most recent pending subscription
              const pendingSub = subscriptions.find(
                (s) => s.status === "pending",
              );
              if (pendingSub) {
                await dal.updateSubscription(pendingSub.id, {
                  status: "active",
                  startDate: new Date(),
                  updatedAt: new Date(),
                });
                console.log(
                  `Activated subscription ${pendingSub.id} for user ${invoice.userId}`,
                );
                // Notify User about subscription
                await dal.createNotification({
                  userId: invoice.userId,
                  target: "user",
                  title: "Subscription Activated",
                  message: `Your subscription to ${pendingSub.plan} is now active.`,
                  readBy: [],
                });
              }
            } catch (subError) {
              console.error(
                "Error activating subscription from webhook:",
                subError,
              );
            }
          }

          // Log audit
          await logAudit("INVOICE_PAID_WEBHOOK", "SYSTEM", {
            invoiceId: invoice.id,
            amount: finalAmount,
            provider: finalProvider,
            reference: finalReference,
          });

          // Notify Client via Socket
          io.emit("invoice_paid", {
            invoiceId: invoice.id,
            projectId: invoice.projectId,
          });

          // Send Email Receipt
          const user = await dal.getUserById(invoice.userId);
          if (user) {
            sendInvoiceEmail(user.email, invoice, null).catch(console.error);
          }
        }
      } else {
        console.warn(
          `Invoice not found for webhook reference: ${finalReference}`,
        );
        // Don't return 404 to avoid retries from provider
      }
    }

    res.json({ received: true });
  } catch (e) {
    console.error("Webhook Error:", e);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// --- Routes ---

const getGoogleOAuthConfig = () => ({
  clientId: (
    process.env.GOOGLE_CLIENT_ID ||
    process.env.VITE_GOOGLE_CLIENT_ID ||
    ""
  ).trim(),
  clientSecret: (process.env.GOOGLE_CLIENT_SECRET || "").trim(),
});

const createGoogleOAuthClient = (redirectUri) => {
  const { clientId, clientSecret } = getGoogleOAuthConfig();
  return new OAuth2Client(
    clientId || undefined,
    clientSecret || undefined,
    redirectUri || undefined,
  );
};

const resolveRequestOrigin = (req) => {
  const forwardedProto = req.headers["x-forwarded-proto"];
  const protocol =
    (typeof forwardedProto === "string"
      ? forwardedProto.split(",")[0].trim()
      : req.protocol) || "http";
  const host = req.get("x-forwarded-host") || req.get("host");
  if (!host) return CLIENT_URL;
  const candidate = `${protocol}://${host}`;
  if (
    ALLOWED_ORIGINS.includes(candidate) ||
    candidate.startsWith("http://localhost:") ||
    candidate.startsWith("http://127.0.0.1:") ||
    (ALLOW_VERCEL_PREVIEWS && candidate.endsWith(".vercel.app"))
  ) {
    return candidate;
  }
  return CLIENT_URL;
};

const verifyGoogleIdToken = async (idToken, expectedClientId) => {
  const oauthClient = createGoogleOAuthClient();
  try {
    const ticket = await oauthClient.verifyIdToken({
      idToken,
      audience: expectedClientId || undefined,
    });
    const payload = ticket.getPayload();
    return {
      sub: payload.sub,
      email: payload.email,
      name: payload.name,
      picture: payload.picture,
      email_verified: payload.email_verified,
    };
  } catch (verifyErr) {
    console.warn(
      "Local verifyIdToken failed (likely system clock skew/timezone difference), validating via Google tokeninfo API:",
      verifyErr.message,
    );
    const tokenInfoRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    );
    if (!tokenInfoRes.ok) {
      const errData = await tokenInfoRes.json().catch(() => ({}));
      throw new Error(
        errData.error_description || errData.error || verifyErr.message,
      );
    }
    const payload = await tokenInfoRes.json();
    if (
      expectedClientId &&
      payload.aud !== expectedClientId &&
      payload.azp !== expectedClientId
    ) {
      throw new Error("Token audience mismatch");
    }
    if (
      payload.iss !== "https://accounts.google.com" &&
      payload.iss !== "accounts.google.com"
    ) {
      throw new Error("Invalid token issuer");
    }
    return {
      sub: payload.sub,
      email: payload.email,
      name: payload.name,
      picture: payload.picture,
      email_verified:
        payload.email_verified === true || payload.email_verified === "true",
    };
  }
};

const verifyGoogleAccessToken = async (accessToken, expectedClientId) => {
  const tokenInfoRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
  );
  if (!tokenInfoRes.ok) {
    throw new Error("Invalid or expired Google access token");
  }
  const tokenInfo = await tokenInfoRes.json();
  if (
    expectedClientId &&
    tokenInfo.aud !== expectedClientId &&
    tokenInfo.azp !== expectedClientId
  ) {
    throw new Error("Token audience mismatch");
  }

  const userInfoRes = await fetch(
    "https://www.googleapis.com/oauth2/v3/userinfo",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!userInfoRes.ok) {
    throw new Error("Failed to fetch user info with access token");
  }
  const payload = await userInfoRes.json();
  return {
    sub: payload.sub || tokenInfo.sub,
    email: payload.email || tokenInfo.email,
    name: payload.name,
    picture: payload.picture,
    email_verified:
      payload.email_verified === true ||
      payload.email_verified === "true" ||
      tokenInfo.email_verified === true ||
      tokenInfo.email_verified === "true",
  };
};

const exchangeGoogleAuthCode = async (
  code,
  expectedClientId,
  clientSecret,
  redirectUri = "postmessage",
) => {
  const oauthClient = new OAuth2Client(
    expectedClientId,
    clientSecret,
    redirectUri,
  );
  const { tokens } = await oauthClient.getToken({ code, redirect_uri: redirectUri });
  if (!tokens) {
    throw new Error("Failed to exchange authorization code with Google");
  }
  if (tokens.id_token) {
    return verifyGoogleIdToken(tokens.id_token, expectedClientId);
  }
  if (tokens.access_token) {
    return verifyGoogleAccessToken(tokens.access_token, expectedClientId);
  }
  throw new Error("Google token exchange returned neither ID nor access token");
};

const resolveOrCreateGoogleUser = async (googleUser, req) => {
  const normalizedEmail = (googleUser.email || "").trim().toLowerCase();
  if (!normalizedEmail) {
    const err = new Error("Email not found in Google profile");
    err.statusCode = 400;
    throw err;
  }
  if (!googleUser.email_verified) {
    const err = new Error("Google email address is not verified");
    err.statusCode = 401;
    throw err;
  }
  if (!googleUser.sub) {
    const err = new Error("Google account identifier missing");
    err.statusCode = 401;
    throw err;
  }

  const adminEmails = (process.env.ADMIN_EMAIL || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const isConfiguredAdmin = adminEmails.includes(normalizedEmail);

  let user = null;
  if (typeof dal.getUserByGoogleId === "function") {
    user = await dal.getUserByGoogleId(googleUser.sub);
  }
  if (!user) {
    user = await dal.getUserByEmail(normalizedEmail);
  }

  if (!user) {
    user = await dal.createUser({
      googleId: String(googleUser.sub),
      email: normalizedEmail,
      name: xss(googleUser.name || normalizedEmail.split("@")[0]),
      avatarUrl: googleUser.picture || null,
      role: isConfiguredAdmin ? "admin" : "client",
      accountType: "google",
      passwordHash: null,
    });

    if (!user) {
      throw new Error(
        "Failed to create user. Database might be unavailable.",
      );
    }

    await logAudit("USER_REGISTER_GOOGLE", user.id, {
      email: user.email,
      googleId: user.googleId,
    });
  } else {
    if (user.googleId && String(user.googleId) !== String(googleUser.sub)) {
      await logAudit("GOOGLE_AUTH_LINK_CONFLICT", user.id, {
        email: user.email,
      });
      const err = new Error(
        "This email is already linked to a different Google account.",
      );
      err.statusCode = 409;
      throw err;
    }

    const updates = {};
    if (!user.googleId) {
      updates.googleId = String(googleUser.sub);
    }
    if (!user.name && googleUser.name) {
      updates.name = xss(googleUser.name);
    }
    if (
      googleUser.picture &&
      (!user.avatarUrl || user.accountType === "google")
    ) {
      updates.avatarUrl = googleUser.picture;
    }
    if (!user.accountType) {
      updates.accountType = "google";
    }
    // Preserve existing elevated/staff roles; only upgrade 'client' if configured in ADMIN_EMAIL
    if (isConfiguredAdmin && (!user.role || user.role === "client")) {
      updates.role = "admin";
      user.role = "admin";
    }

    if (Object.keys(updates).length > 0) {
      user = (await dal.updateUser(user.id, updates)) || { ...user, ...updates };
    }
    await logAudit("USER_LOGIN_GOOGLE", user.id, { email: user.email });
  }

  if (isAdminRole(user.role)) {
    sendLoginNotification(user.email, req.ip, req.get("User-Agent")).catch(
      console.error,
    );
  }

  return user;
};

const issueGoogleAuthSession = (res, user) => {
  const sessionToken = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    SECRET_KEY,
    { expiresIn: "24h" },
  );
  const signupToken = jwt.sign(
    { email: user.email, verified: true, method: "google" },
    SECRET_KEY,
    { expiresIn: "1h" },
  );

  setAuthCookie(res, sessionToken);

  const { passwordHash, ...safeUser } = user;
  return {
    token: sessionToken,
    signupToken,
    user: { ...safeUser, hasPassword: !!passwordHash },
    email: user.email,
  };
};

// Google Auth (Unified for Signup and Login — supports auth-code exchange, ID token, and access token)
const handleGoogleAuthPost = async (req, res) => {
  const { code, redirectUri } = req.body || {};
  const token =
    req.body?.token || req.body?.credential || req.body?.id_token || null;

  if (!code && !token) {
    return res
      .status(400)
      .json({ error: "Authorization code or token required" });
  }

  if (!SECRET_KEY) {
    return res.status(503).json({
      error: "Authentication session signing is not configured on the server",
    });
  }

  const { clientId: expectedClientId, clientSecret } = getGoogleOAuthConfig();
  if (process.env.NODE_ENV === "production" && !expectedClientId) {
    return res
      .status(503)
      .json({ error: "Google authentication is not configured on the server" });
  }

  try {
    let googleUser;
    if (code) {
      if (!expectedClientId || !clientSecret) {
        return res.status(503).json({
          error:
            "Google OAuth client credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured on the server",
        });
      }
      googleUser = await exchangeGoogleAuthCode(
        code,
        expectedClientId,
        clientSecret,
        redirectUri || "postmessage",
      );
    } else if (String(token).startsWith("ey")) {
      googleUser = await verifyGoogleIdToken(token, expectedClientId);
    } else {
      googleUser = await verifyGoogleAccessToken(token, expectedClientId);
    }

    const user = await resolveOrCreateGoogleUser(googleUser, req);
    const payload = issueGoogleAuthSession(res, user);
    return res.json(payload);
  } catch (error) {
    console.error("Google Auth Error:", error);
    const status = error.statusCode || 401;
    return res
      .status(status)
      .json({ error: error.statusCode ? error.message : "Authentication failed", details: error.message });
  }
};

app.post("/api/signup/verify-google", handleGoogleAuthPost);
app.post("/api/auth/google", handleGoogleAuthPost);

// Standard OAuth 2.0 Redirect Flow (Server-side start & callback fallback)
app.get("/api/auth/google/start", (req, res) => {
  const { clientId, clientSecret } = getGoogleOAuthConfig();
  if (!clientId || !clientSecret || !SECRET_KEY) {
    return res.status(503).json({
      error: "Google OAuth redirect flow is not configured on the server",
    });
  }

  const origin = resolveRequestOrigin(req);
  const redirectUri = `${origin}/api/auth/google/callback`;
  const returnTo =
    typeof req.query.returnTo === "string" && req.query.returnTo.startsWith("/")
      ? req.query.returnTo
      : "/";

  const state = jwt.sign(
    { nonce: crypto.randomBytes(16).toString("hex"), returnTo, origin },
    SECRET_KEY,
    { expiresIn: "10m" },
  );

  const oauthClient = new OAuth2Client(clientId, clientSecret, redirectUri);
  const authorizeUrl = oauthClient.generateAuthUrl({
    access_type: "online",
    scope: ["openid", "email", "profile"],
    prompt: "select_account",
    state,
  });

  return res.redirect(authorizeUrl);
});

app.get("/api/auth/google/callback", async (req, res) => {
  const { code, state, error: oauthError } = req.query;
  const origin = resolveRequestOrigin(req);

  const redirectWithError = (message, targetOrigin = origin) =>
    res.redirect(
      `${targetOrigin}/?auth_error=${encodeURIComponent(message || "Google authentication failed")}`,
    );

  if (oauthError) {
    return redirectWithError(String(oauthError));
  }
  if (!code || !state || !SECRET_KEY) {
    return redirectWithError("Missing OAuth state or authorization code");
  }

  let decodedState;
  try {
    decodedState = jwt.verify(String(state), SECRET_KEY);
  } catch (err) {
    return redirectWithError("Invalid or expired OAuth state");
  }

  const targetOrigin = decodedState.origin || origin;
  const returnTo =
    typeof decodedState.returnTo === "string" &&
    decodedState.returnTo.startsWith("/")
      ? decodedState.returnTo
      : "/";

  const { clientId, clientSecret } = getGoogleOAuthConfig();
  if (!clientId || !clientSecret) {
    return redirectWithError("Google OAuth is not configured", targetOrigin);
  }

  try {
    const redirectUri = `${targetOrigin}/api/auth/google/callback`;
    const googleUser = await exchangeGoogleAuthCode(
      String(code),
      clientId,
      clientSecret,
      redirectUri,
    );
    const user = await resolveOrCreateGoogleUser(googleUser, req);
    issueGoogleAuthSession(res, user);

    const separator = returnTo.includes("?") ? "&" : "?";
    return res.redirect(`${targetOrigin}${returnTo}${separator}auth=google_success`);
  } catch (error) {
    console.error("Google OAuth Callback Error:", error);
    return redirectWithError(error.message, targetOrigin);
  }
});

// Change Password
app.post("/api/auth/change-password", authenticateToken, async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  if (!newPassword || newPassword.length < 6) {
    return res
      .status(400)
      .json({ error: "New password must be at least 6 characters" });
  }

  try {
    const user = await dal.getUserById(req.user.id);
    if (!user) return res.status(404).json({ error: "User not found" });

    // If user has a password, verify it
    if (user.passwordHash) {
      if (!oldPassword)
        return res.status(400).json({ error: "Current password is required" });
      const { valid } = await verifyPassword(oldPassword, user.passwordHash);
      if (!valid)
        return res.status(400).json({ error: "Incorrect current password" });
    }

    const hashedPassword = await hashPassword(newPassword);
    await dal.updateUser(user.id, { passwordHash: hashedPassword });
    await logAudit("PASSWORD_CHANGE", user.id, { email: user.email });

    res.json({ message: "Password updated successfully" });
  } catch (error) {
    console.error("Change Password Error:", error);
    res.status(500).json({ error: "Failed to change password" });
  }
});

// 0.1 Get Current Session (Anonymous-safe check returning 200 without 401 console errors)
app.get("/api/auth/session", async (req, res) => {
  const sendSession = (payload) =>
    versionedHandler(
      {
        v1: (r, s) => s.json(payload),
        v2: (r, s) =>
          s.json({
            ...payload,
            apiVersion: r.apiVersion || "v2",
            capabilities: payload.user
              ? {
                  isStaff: isStaffRole(payload.user.role),
                  isAdmin: isAdminRole(payload.user.role),
                  isFinance: isFinanceRole(payload.user.role),
                  isProjectManager: isProjectManagerRole(payload.user.role),
                }
              : null,
          }),
      },
      (r, s) => s.json(payload),
    )(req, res);

  if (!SECRET_KEY) {
    return sendSession({ authenticated: false, user: null });
  }

  const token =
    req.cookies.auth_token ||
    (req.headers["authorization"] &&
      req.headers["authorization"].split(" ")[1]);

  if (!token) {
    return sendSession({ authenticated: false, user: null });
  }

  try {
    const decoded = jwt.verify(token, SECRET_KEY);
    const user = await dal.getUserById(decoded.id);
    if (!user) {
      clearAuthCookie(res);
      return sendSession({ authenticated: false, user: null });
    }
    const { passwordHash, ...safeUser } = user;
    return sendSession({
      authenticated: true,
      user: { ...safeUser, hasPassword: !!passwordHash },
    });
  } catch (err) {
    if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
      clearAuthCookie(res);
      return sendSession({ authenticated: false, user: null });
    }
    console.error("Session Check Error:", err);
    return res.status(500).json({ error: "Internal Server Error" });
  }
});

// 0.1b Get Current User (Strict Session Endpoint)
app.get("/api/auth/me", authenticateToken, async (req, res) => {
  try {
    const user = await dal.getUserById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    const { passwordHash, ...safeUser } = user;
    const baseUser = { ...safeUser, hasPassword: !!passwordHash };
    return versionedHandler(
      {
        v1: (r, s) => s.json({ user: baseUser }),
        v2: (r, s) =>
          s.json({
            user: baseUser,
            apiVersion: r.apiVersion || "v2",
            capabilities: {
              isStaff: isStaffRole(baseUser.role),
              isAdmin: isAdminRole(baseUser.role),
              isFinance: isFinanceRole(baseUser.role),
              isProjectManager: isProjectManagerRole(baseUser.role),
            },
          }),
      },
      (r, s) => s.json({ user: baseUser }),
    )(req, res);
  } catch (error) {
    console.error("Get Current User Error:", error);
    res.status(500).json({ error: "Failed to load user profile." });
  }
});

// 0.1b Update Own Profile
app.patch("/api/auth/profile", authenticateToken, async (req, res) => {
  const { name, phone, company, avatarUrl } = req.body;
  try {
    const updates = {};
    if (name !== undefined) updates.name = xss(String(name));
    if (phone !== undefined) updates.phone = xss(String(phone));
    if (company !== undefined) updates.company = xss(String(company));
    if (avatarUrl !== undefined) {
      if (
        avatarUrl === null ||
        avatarUrl === "" ||
        String(avatarUrl).startsWith("https://") ||
        String(avatarUrl).startsWith("http://") ||
        String(avatarUrl).startsWith("data:image/") ||
        String(avatarUrl).startsWith("/")
      ) {
        updates.avatarUrl = avatarUrl;
      } else {
        return res.status(400).json({ error: "Invalid avatar URL" });
      }
    }

    const updatedUser = await dal.updateUser(req.user.id, updates);
    if (!updatedUser) {
      return res.status(404).json({ error: "User not found" });
    }

    await logAudit("UPDATE_PROFILE", req.user.id, {
      fields: Object.keys(updates),
    });

    const { passwordHash, ...safeUser } = updatedUser;
    res.json({ user: { ...safeUser, hasPassword: !!passwordHash } });
  } catch (error) {
    console.error("Update Profile Error:", error);
    res.status(500).json({ error: "Failed to update profile" });
  }
});

// 0.2 Register User (Email/Password)
app.post("/api/auth/register", async (req, res) => {
  const { name, email, password, role, accountType } = req.body;

  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!name || !normalizedEmail || !password) {
    return res
      .status(400)
      .json({ error: "Name, email, and password are required." });
  }

  const existingUser = await dal.getUserByEmail(normalizedEmail);
  if (existingUser) {
    return res
      .status(400)
      .json({ error: "User already exists with this email." });
  }

  let actingUser = null;
  const maybeToken =
    req.cookies.auth_token ||
    (req.headers["authorization"] &&
      req.headers["authorization"].split(" ")[1]);

  if (maybeToken && SECRET_KEY) {
    try {
      const decoded = jwt.verify(maybeToken, SECRET_KEY);
      actingUser = await dal.getUserById(decoded.id);
    } catch (error) {
      actingUser = null;
    }
  }

  const isAdminRequest = isAdminRole(actingUser?.role);
  if (!isAdminRequest && !SECRET_KEY) {
    return res.status(503).json({
      error: "Authentication session signing is not configured on the server",
    });
  }
  const hashedPassword = await hashPassword(password);

  const newUser = await dal.createUser({
    name: xss(name),
    email: xss(normalizedEmail),
    passwordHash: hashedPassword,
    role: resolveRequestedRole(role, isAdminRequest),
    accountType: accountType || "Auto",
  });

  if (!newUser) {
    return res.status(503).json({ error: "Database unavailable" });
  }

  await logAudit(
    isAdminRequest ? "ADMIN_CREATE_USER" : "USER_REGISTER",
    actingUser?.id || newUser.id,
    { targetUserId: newUser.id, email: newUser.email, role: newUser.role },
  );

  // Return user without password
  const { passwordHash: _, ...userWithoutPassword } = newUser;

  // Notify clients
  io.emit("user_registered", userWithoutPassword);

  if (isAdminRequest) {
    return res.status(201).json({ user: userWithoutPassword });
  }

  const token = jwt.sign(
    { id: newUser.id, email: newUser.email, role: newUser.role },
    SECRET_KEY,
    { expiresIn: "24h" },
  );
  setAuthCookie(res, token);

  res.status(201).json({ token, user: userWithoutPassword });
});

// 0.3 Get All Users (Admin)
app.get("/api/users", authenticateToken, authorizeAdmin, async (req, res) => {
  const users = await dal.getAllUsers();
  const safeUsers = users.map(({ passwordHash, ...user }) => user);
  res.json(safeUsers);
});

// 0.4 Update User (Admin)
app.put(
  "/api/users/:id",
  authenticateToken,
  authorizeAdmin,
  async (req, res) => {
    const { id } = req.params;
    const { name, email, role } = req.body;
    try {
      const existing = await dal.getUserById(id);
      if (!existing) {
        return res.status(404).json({ error: "User not found" });
      }

      if (email && email !== existing.email) {
        const conflict = await dal.getUserByEmail(email);
        if (conflict && conflict.id !== id) {
          return res
            .status(400)
            .json({ error: "Another user already uses this email" });
        }
      }

      const updates = {};
      if (name !== undefined) updates.name = xss(String(name));
      if (email !== undefined) updates.email = xss(String(email));
      if (role !== undefined) updates.role = resolveRequestedRole(role, true);

      const updatedUser = await dal.updateUser(id, updates);
      await logAudit("UPDATE_USER", req.user.id, {
        targetUserId: id,
        fields: Object.keys(updates),
      });

      const { passwordHash, ...safeUser } = updatedUser;
      io.emit("dashboard_update", { resource: "users" });
      res.json({ user: safeUser });
    } catch (error) {
      console.error("Update User Error:", error);
      res.status(500).json({ error: "Failed to update user" });
    }
  },
);

// 0.5 Delete User (Admin)
app.delete(
  "/api/users/:id",
  authenticateToken,
  authorizeAdmin,
  async (req, res) => {
    const { id } = req.params;
    if (id === req.user.id) {
      return res
        .status(400)
        .json({ error: "Cannot delete your own admin account" });
    }
    try {
      const deleted = await dal.deleteUser(id);
      if (!deleted) {
        return res.status(404).json({ error: "User not found" });
      }
      await logAudit("DELETE_USER", req.user.id, {
        targetUserId: id,
        email: deleted.email,
      });
      io.emit("user_deleted", id);
      io.emit("dashboard_update", { resource: "users" });
      res.json({ message: "User deleted successfully" });
    } catch (error) {
      console.error("Delete User Error:", error);
      res.status(500).json({ error: "Failed to delete user" });
    }
  },
);

app.get(
  "/api/admin/clients",
  authenticateToken,
  authorizeStaff,
  async (req, res) => {
    try {
      const users = isAdminRole(req.user.role)
        ? await dal.getAllUsers()
        : await dal.getClients();
      const safeClients = users.map(({ passwordHash, ...client }) => client);
      res.json(safeClients);
    } catch (error) {
      console.error("Get Clients Error:", error);
      res.status(500).json({ error: "Failed to fetch clients" });
    }
  },
);

// Admin Projects Routes
app.get(
  "/api/admin/projects",
  authenticateToken,
  authorizeProjectAccess,
  async (req, res) => {
    try {
      const projects = await dal.getAllProjects();
      const decryptedProjects = projects.map((p) => ({
        ...p,
        notes: p.notes ? decrypt(p.notes) : "",
      }));
      res.json(decryptedProjects);
    } catch (error) {
      console.error("Get Projects Error:", error);
      res.status(500).json({ error: "Failed to fetch projects" });
    }
  },
);

app.post(
  "/api/admin/projects",
  authenticateToken,
  authorizeProjectAccess,
  async (req, res) => {
    const { title, clientId, description, status } = req.body;
    if (!title || !clientId) {
      return res.status(400).json({ error: "Title and Client are required" });
    }
    try {
      const client = await dal.getUserById(clientId).catch(() => null);
      const cleanNotes = description ? xss(description) : "";
      const newProject = await dal.createProject({
        name: xss(title),
        userId: clientId,
        email: client?.email || null,
        notes: cleanNotes ? encrypt(cleanNotes) : "",
        status: status || "pending",
      });
      if (!newProject) {
        return res.status(503).json({ error: "Database unavailable" });
      }
      await logAudit("CREATE_PROJECT", req.user.id || req.user.email, {
        projectId: newProject.id,
        clientId,
        title: newProject.name,
      });
      res.status(201).json({ ...newProject, notes: cleanNotes });
    } catch (error) {
      console.error("Create Project Error:", error);
      res.status(500).json({ error: "Failed to create project" });
    }
  },
);

app.put(
  "/api/admin/projects/:id",
  authenticateToken,
  authorizeProjectAccess,
  async (req, res) => {
    const { id } = req.params;
    const { title, clientId, description, status, adminResponse } = req.body;
    try {
      const existingProject =
        typeof dal.getProjectById === "function"
          ? await dal.getProjectById(id).catch(() => null)
          : null;
      const cleanNotes = description !== undefined ? xss(description) : undefined;
      const cleanResponse = adminResponse ? xss(String(adminResponse).trim()) : "";
      const updates = {
        name: title !== undefined ? xss(title) : undefined,
        userId: clientId,
        status: status,
      };
      if (cleanNotes !== undefined) {
        updates.notes = cleanNotes ? encrypt(cleanNotes) : "";
      }
      const updatedProject = await dal.updateProject(id, updates);
      if (!updatedProject) {
        return res.status(404).json({ error: "Project not found" });
      }
      await logAudit("UPDATE_PROJECT", req.user.id || req.user.email, {
        projectId: id,
        status: updatedProject.status,
      });

      let targetUserId = updatedProject.userId;
      if (!targetUserId && updatedProject.email && typeof dal.getUserByEmail === "function") {
        const matchedUser = await dal.getUserByEmail(updatedProject.email).catch(() => null);
        if (matchedUser?.id) targetUserId = matchedUser.id;
      }

      if (targetUserId && typeof dal.createNotification === "function") {
        const statusChanged =
          existingProject &&
          String(existingProject.status || "").toLowerCase() !==
            String(updatedProject.status || "").toLowerCase();
        const normalizedStatus = String(updatedProject.status || "")
          .trim()
          .toLowerCase();
        const isDeclined =
          normalizedStatus === "declined" || normalizedStatus === "rejected";
        const notifType = isDeclined ? "error" : "project_update";
        const notifTitle = isDeclined
          ? `Project Request Declined: ${updatedProject.name}`
          : statusChanged
            ? `Project Stage Updated: ${updatedProject.status}`
            : `Project Update from Team: ${updatedProject.name}`;
        const noteSuffix = cleanResponse
          ? ` Reason: ${cleanResponse}`
          : isDeclined && cleanNotes
            ? ` Note: ${cleanNotes}`
            : "";
        const notifMessage = isDeclined
          ? `Your project request "${updatedProject.name}" was declined.${noteSuffix}`
          : statusChanged
            ? `Your project "${updatedProject.name}" moved to ${updatedProject.status}.${cleanResponse ? ` Note: ${cleanResponse}` : ""}`
            : cleanResponse ||
              `Details for your project "${updatedProject.name}" were updated by our team.`;

        const notif = await dal
          .createNotification({
            userId: targetUserId,
            target: "user",
            title: notifTitle,
            message: notifMessage,
            type: notifType,
            read: false,
          })
          .catch(() => null);
        if (notif && typeof io !== "undefined") {
          io.emit("notification", { ...notif, type: notifType });
        }
      }

      if (typeof io !== "undefined") {
        io.emit("update_projects", {
          id: updatedProject.id,
          status: updatedProject.status,
          userId: targetUserId || null,
        });
        io.emit("dashboard_update", { resource: "projects" });
      }

      res.json({
        ...updatedProject,
        notes: updatedProject.notes ? decrypt(updatedProject.notes) : "",
      });
    } catch (error) {
      console.error("Update Project Error:", error);
      res.status(500).json({ error: "Failed to update project" });
    }
  },
);

app.delete(
  "/api/admin/projects/:id",
  authenticateToken,
  authorizeProjectAccess,
  async (req, res) => {
    const { id } = req.params;
    try {
      await dal.deleteProject(id);
      await logAudit("DELETE_PROJECT", req.user.id || req.user.email, {
        projectId: id,
      });
      if (typeof io !== "undefined") {
        io.emit("delete_projects", id);
        io.emit("dashboard_update", { resource: "projects" });
      }
      res.json({ message: "Project deleted successfully" });
    } catch (error) {
      console.error("Delete Project Error:", error);
      res.status(500).json({ error: "Failed to delete project" });
    }
  },
);

app.post(
  "/api/projects/:id/deliverables",
  authenticateToken,
  async (req, res) => {
    const { id } = req.params;
    const { name, url, dataUrl, size, type } = req.body;

    if (!name || (!url && !dataUrl)) {
      return res
        .status(400)
        .json({ error: "Deliverable name and URL or file content are required." });
    }

    if (dataUrl && String(dataUrl).length > 3 * 1024 * 1024) {
      return res
        .status(400)
        .json({ error: "Uploaded file must be 2MB or smaller." });
    }

    try {
      const project = await dal.getProjectById(id);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }

      const isManager = isProjectManagerRole(req.user.role);
      const isOwner =
        project.userId === req.user.id ||
        (project.email &&
          req.user.email &&
          project.email.toLowerCase() === req.user.email.toLowerCase());

      if (!isManager && !isOwner) {
        return res.status(403).json({ error: "Forbidden: Cannot modify this project" });
      }

      const newFile = {
        id: crypto.randomUUID(),
        name: xss(String(name).trim()),
        url: url ? xss(String(url).trim()) : null,
        dataUrl: dataUrl || null,
        size: size ? xss(String(size)) : "Link",
        type: type ? xss(String(type)) : "document",
        uploadedBy: req.user.name || req.user.email,
        uploadedRole: isManager ? "staff" : "client",
        date: new Date().toISOString(),
      };

      const existingFiles = Array.isArray(project.files) ? project.files : [];
      const updatedFiles = [newFile, ...existingFiles];
      const updatedProject = await dal.updateProject(id, { files: updatedFiles });

      await logAudit("ADD_PROJECT_DELIVERABLE", req.user.id || req.user.email, {
        projectId: id,
        fileId: newFile.id,
        fileName: newFile.name,
      });

      if (
        isManager &&
        project.userId &&
        typeof dal.createNotification === "function"
      ) {
        const notif = await dal
          .createNotification({
            userId: project.userId,
            target: "user",
            title: "New Project Deliverable Ready",
            message: `"${newFile.name}" has been attached to your project "${project.name || "Workspace"}".`,
            type: "project_deliverable",
            read: false,
          })
          .catch(() => null);
        if (notif && typeof io !== "undefined") {
          io.emit("notification", notif);
        }
      }

      if (typeof io !== "undefined") {
        io.emit("update_projects", { id });
        io.emit("dashboard_update", { resource: "projects" });
      }

      res.status(201).json({
        deliverable: newFile,
        files: updatedProject?.files || updatedFiles,
      });
    } catch (error) {
      console.error("Add Deliverable Error:", error);
      res.status(500).json({ error: "Failed to save project deliverable" });
    }
  },
);

app.delete(
  "/api/projects/:id/deliverables/:fileId",
  authenticateToken,
  async (req, res) => {
    const { id, fileId } = req.params;
    try {
      const project = await dal.getProjectById(id);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }

      const isManager = isProjectManagerRole(req.user.role);
      const isOwner =
        project.userId === req.user.id ||
        (project.email &&
          req.user.email &&
          project.email.toLowerCase() === req.user.email.toLowerCase());

      if (!isManager && !isOwner) {
        return res.status(403).json({ error: "Forbidden: Cannot modify this project" });
      }

      const existingFiles = Array.isArray(project.files) ? project.files : [];
      const filteredFiles = existingFiles.filter((f) => f.id !== fileId);
      const updatedProject = await dal.updateProject(id, { files: filteredFiles });

      await logAudit("DELETE_PROJECT_DELIVERABLE", req.user.id || req.user.email, {
        projectId: id,
        fileId,
      });

      if (typeof io !== "undefined") {
        io.emit("update_projects", { id });
        io.emit("dashboard_update", { resource: "projects" });
      }

      res.json({
        message: "Deliverable removed",
        files: updatedProject?.files || filteredFiles,
      });
    } catch (error) {
      console.error("Delete Deliverable Error:", error);
      res.status(500).json({ error: "Failed to remove project deliverable" });
    }
  },
);

// 1. Client Message Submission
app.post("/api/client-messages", async (req, res) => {
  const { name, email, subject, message } = req.body;

  // Validation
  if (!name || !email || !subject || !message) {
    return res.status(400).json({ error: "All fields are required." });
  }

  // Profanity Filter (Simple list)
  const badWords = ["spam", "junk", "badword"]; // Expand as needed
  const containsProfanity = badWords.some((word) =>
    message.toLowerCase().includes(word),
  );
  if (containsProfanity) {
    return res
      .status(400)
      .json({ error: "Message contains inappropriate content." });
  }

  // Length Check
  if (message.length < 1 || message.length > 1000) {
    return res
      .status(400)
      .json({ error: "Message must be between 1 and 1000 characters." });
  }

  // Sanitization
  const sanitizedMessage = xss(message);

  // Create Message Object
  const newMessage = await dal.createMessage({
    name: xss(name),
    email: xss(email),
    subject: xss(subject),
    content: encrypt(sanitizedMessage), // Encrypt content
    status: "unread",
    ip: req.ip,
    userAgent: req.get("User-Agent"),
  });

  if (!newMessage) {
    return res.status(503).json({ error: "Database unavailable" });
  }

  await logAudit("CLIENT_MESSAGE_SUBMITTED", newMessage.email || "GUEST", {
    messageId: newMessage.id,
    subject: newMessage.subject,
  });

  // Notify Admin via Socket & Persistent Alert
  io.emit("new_message", { ...newMessage, content: sanitizedMessage }); // Send decrypted content to admin
  io.emit("dashboard_update", { resource: "messages" });

  if (typeof dal.createNotification === "function") {
    const msgNotif = await dal
      .createNotification({
        userId: null,
        target: "admin",
        title: "New Contact Message",
        message: `${xss(name)} (${xss(email)}) sent: ${xss(subject)}`,
        readBy: [],
      })
      .catch(() => null);
    if (msgNotif && typeof io !== "undefined") {
      io.emit("notification", {
        ...msgNotif,
        type: "info",
        recipientId: "admin",
      });
    }
  }

  res.status(201).json({ message: "Message sent successfully." });
});

// 1b. Project Request Submission
app.post("/api/projects", async (req, res) => {
  const { name, title, email, company, plan, notes, description } = req.body;
  const projectName = name || title;
  const projectNotes = notes !== undefined ? notes : description || "";

  let resolvedUserId = null;
  let resolvedEmail = email;
  const token =
    req.cookies?.auth_token ||
    (req.headers["authorization"] &&
      req.headers["authorization"].split(" ")[1]);
  if (token && SECRET_KEY) {
    try {
      const decoded = jwt.verify(token, SECRET_KEY);
      if (decoded?.id) {
        const authUser = await dal.getUserById(decoded.id);
        if (authUser) {
          resolvedUserId = authUser.id;
          resolvedEmail = resolvedEmail || authUser.email;
        }
      }
    } catch {
      // Guest submission or invalid optional token
    }
  }

  if (!projectName || !resolvedEmail || !plan) {
    return res
      .status(400)
      .json({ error: "Name, email, and plan are required." });
  }

  const newProject = await dal.createProject({
    ...(resolvedUserId ? { userId: resolvedUserId } : {}),
    name: xss(projectName),
    email: xss(resolvedEmail),
    company: xss(company || ""),
    plan: xss(plan),
    notes: encrypt(xss(projectNotes)),
    files: [],
    status: "pending",
  });

  if (!newProject) {
    return res.status(503).json({ error: "Database unavailable" });
  }

  await logAudit("PROJECT_REQUEST_SUBMITTED", resolvedUserId || newProject.email || "GUEST", {
    projectId: newProject.id,
    plan: newProject.plan,
  });

  const safeProject = { ...newProject, notes: xss(projectNotes) };
  io.emit("new_project", safeProject);
  io.emit("dashboard_update", { resource: "projects" });

  if (typeof dal.createNotification === "function") {
    const adminNotif = await dal
      .createNotification({
        userId: null,
        target: "admin",
        title: "New Project Request",
        message: `${xss(resolvedEmail)} requested a new "${xss(projectName)}" project (${xss(plan)}).`,
        readBy: [],
      })
      .catch(() => null);
    if (adminNotif && typeof io !== "undefined") {
      io.emit("notification", {
        ...adminNotif,
        type: "info",
        recipientId: "admin",
      });
    }
  }

  res.status(201).json({
    message: "Project request received.",
    project: safeProject,
  });
});

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const findInvoiceByIdOrRef = async (idOrRef) => {
  if (!idOrRef) return null;
  if (UUID_REGEX.test(idOrRef)) {
    return dal.getInvoiceById(idOrRef);
  }
  return dal.getInvoiceByReference(idOrRef);
};

// 1g. Invoice Generation (Unified for Itemized & Plan-based Flows)
app.post(
  "/api/invoices/generate",
  authenticateToken,
  authorizeFinanceAccess,
  async (req, res) => {
    const {
      userId,
      projectId,
      plan,
      items,
      dueDate,
      amount,
      description,
      pdfBase64,
    } = req.body;

    const hasItems = Array.isArray(items) && items.length > 0;
    let resolvedAmount = amount;
    if (
      (resolvedAmount === undefined || resolvedAmount === null || resolvedAmount === "") &&
      plan
    ) {
      const planPrice = await resolvePlanPrice(plan);
      if (planPrice > 0) {
        resolvedAmount = planPrice;
      }
    }

    if (!userId || (!hasItems && !plan) || resolvedAmount === undefined || resolvedAmount === null || resolvedAmount === "") {
      return res
        .status(400)
        .json({ error: "Missing required invoice details" });
    }

    const numericAmount = parseFloat(resolvedAmount);
    if (Number.isNaN(numericAmount) || numericAmount < 0) {
      return res.status(400).json({ error: "Invalid invoice amount" });
    }

    try {
      const referenceNumber = `INV-${Date.now()}-${crypto
        .randomBytes(2)
        .toString("hex")
        .toUpperCase()}`;

      const finalDescription =
        description ||
        (plan ? `Initial invoice for ${plan}` : "Invoice for services");

      const invoiceItems = hasItems
        ? items
        : [
            {
              description: `${plan} Subscription`,
              quantity: 1,
              amount: numericAmount,
            },
          ];

      const newInvoice = await dal.createInvoice({
        userId,
        projectId: projectId || null,
        referenceNumber,
        amount: numericAmount.toString(),
        dueDate: dueDate
          ? new Date(dueDate)
          : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        description: encrypt(finalDescription),
        items: invoiceItems,
        status: "Sent",
      });

      const user = await dal.getUserById(userId);
      if (user && pdfBase64) {
        const pdfBuffer = Buffer.from(pdfBase64, "base64");
        await sendInvoiceEmail(user.email, newInvoice, pdfBuffer);
      }

      await logAudit("GENERATE_INVOICE", req.user.id || req.user.email, {
        invoiceId: newInvoice.id,
        referenceNumber,
        userId,
        projectId: projectId || null,
      });

      io.emit("invoice_generated", newInvoice);

      res.status(201).json(newInvoice);
    } catch (error) {
      console.error("Invoice generation error:", error);
      res.status(500).json({ error: "Failed to generate invoice" });
    }
  },
);

app.post("/api/invoices/request", authenticateToken, async (req, res) => {
  const { subject, message, projectId, amount } = req.body;

  if (!message) {
    return res.status(400).json({ error: "Message/Description is required." });
  }

  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomSuffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  const referenceNumber = `REQ-${dateStr}-${randomSuffix}`;

  try {
    let resolvedAmount = Number(amount);
    if (!Number.isFinite(resolvedAmount) || resolvedAmount <= 0) {
      resolvedAmount = 0;
      if (projectId && typeof dal.getProjectById === "function") {
        const linkedProject = await dal.getProjectById(projectId).catch(() => null);
        if (linkedProject) {
          resolvedAmount = await resolvePlanPrice(linkedProject.plan || linkedProject.name);
        }
      }
      if (resolvedAmount <= 0 && typeof message === "string") {
        const typeMatch = message.match(/^\[Project Type:\s*(.*?)\]/i);
        if (typeMatch?.[1]) {
          resolvedAmount = await resolvePlanPrice(typeMatch[1].trim());
        }
      }
      if (resolvedAmount <= 0 && typeof subject === "string") {
        resolvedAmount = await resolvePlanPrice(subject);
      }
    }

    const newInvoice = await dal.createInvoice({
      referenceNumber,
      userId: req.user.id,
      projectId: projectId || null,
      amount: resolvedAmount > 0 ? resolvedAmount.toString() : "0.00",
      status: "requested",
      description: encrypt(xss(message)),
      dueDate: null,
    });

    await logAudit("INVOICE_REQUEST", req.user.id, {
      referenceNumber,
      projectId,
    });

    io.emit("new_invoice_request", {
      ...newInvoice,
      description: message,
      user: { name: req.user.name, email: req.user.email },
    });
    io.emit("dashboard_update", { resource: "invoices" });

    const reqNotif = await dal.createNotification({
      userId: null,
      target: "admin",
      title: "New Invoice Request",
      message: `User ${req.user.name} (${req.user.email}) requested an invoice: ${message}`,
      readBy: [],
    });
    if (reqNotif) {
      io.emit("notification", {
        ...reqNotif,
        type: "info",
        recipientId: "admin",
      });
    }

    res.status(201).json({
      message: "Invoice request submitted successfully.",
      invoice: { ...newInvoice, description: message },
    });
  } catch (error) {
    console.error("Invoice Request Error:", error);
    res.status(500).json({ error: "Failed to submit invoice request." });
  }
});

// 1q. Signup Complete (Finalize & Generate Invoice - requires verified signupToken or matching session)
app.post("/api/signup/complete", async (req, res) => {
  const { email, finalData } = req.body;

  if (!email || !finalData) {
    return res.status(400).json({ error: "Missing required data" });
  }

  const authCheck = await verifySignupEmailAccess(req, email);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  try {
    let user = await dal.getUserByEmail(email);

    if (!user) {
      user = await dal.createUser({
        email: xss(email),
        name: xss(finalData.name || ""),
        phone: xss(finalData.phone || ""),
        company: xss(finalData.companyName || ""),
        role: "client",
        accountType: "google",
      });
    } else {
      const updates = {};
      if (finalData.name) updates.name = xss(finalData.name);
      if (finalData.phone) updates.phone = xss(finalData.phone);
      if (finalData.companyName) updates.company = xss(finalData.companyName);

      if (Object.keys(updates).length > 0) {
        user = (await dal.updateUser(user.id, updates)) || user;
      }
    }

    // Handle Package Selection -> Project, Subscription & Invoice
    let createdProject = null;
    let createdSubscription = null;
    let createdInvoice = null;

    if (finalData.selectedPackage) {
      const planName = finalData.selectedPackage;
      const resolvedPrice = await resolvePlanPrice(planName);
      const price = resolvedPrice > 0 ? resolvedPrice : 1000;
      const cleanNotes = finalData.notes ? xss(finalData.notes) : "";

      createdProject = await dal.createProject({
        userId: user.id,
        name: xss(`${planName} Project`),
        email: xss(user.email),
        company: xss(user.company || finalData.companyName || ""),
        plan: xss(planName),
        notes: cleanNotes ? encrypt(cleanNotes) : "",
        files: [],
        status: "pending",
      });

      createdSubscription = await dal.createSubscription({
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        plan: planName,
        status: "pending",
        startDate: null,
        endDate: null,
        amount: price.toString(),
      });

      const referenceNumber = `INV-${Date.now()}-${Math.floor(
        Math.random() * 1000,
      )}`;
      createdInvoice = await dal.createInvoice({
        userId: user.id,
        referenceNumber,
        projectId: createdProject?.id || null,
        amount: price.toString(),
        status: "Sent",
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        description: encrypt(`Initial Invoice for ${planName} Package`),
        items: [
          {
            description: `${planName} Subscription`,
            amount: price,
            quantity: 1,
          },
        ],
      });

      const userNotif = await dal.createNotification({
        userId: user.id,
        target: "user",
        title: "Invoice Generated",
        message: `An invoice for your ${planName} plan has been generated. Please make payment to activate your account.`,
        readBy: [],
      });
      if (userNotif) {
        io.emit("notification", { ...userNotif, type: "info" });
      }

      const adminProjNotif = await dal
        .createNotification({
          userId: null,
          target: "admin",
          title: "New User Project Request",
          message: `${user.name || user.email} (${user.email}) registered and requested "${planName}".`,
          readBy: [],
        })
        .catch(() => null);
      if (adminProjNotif) {
        io.emit("notification", {
          ...adminProjNotif,
          type: "info",
          recipientId: "admin",
        });
      }

      if (createdProject) {
        io.emit("new_project", createdProject);
      }
      if (createdInvoice) {
        io.emit("invoice_generated", createdInvoice);
      }
      io.emit("dashboard_update", { resource: "signup_complete" });
    }

    await logAudit("SIGNUP_COMPLETED", user.id, {
      email: user.email,
      package: finalData.selectedPackage || null,
      projectId: createdProject?.id || null,
    });

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      SECRET_KEY,
      { expiresIn: "24h" },
    );
    setAuthCookie(res, token);

    const { passwordHash, ...safeUser } = user;
    res.json({
      token,
      user: { ...safeUser, hasPassword: !!passwordHash },
      project: createdProject,
      subscription: createdSubscription,
      invoice: createdInvoice,
    });
  } catch (error) {
    console.error("Signup Complete Error:", error);
    res.status(500).json({ error: "Failed to complete signup" });
  }
});

// 1h. Get Client Invoices
app.get("/api/client/invoices", authenticateToken, async (req, res) => {
  try {
    const invoices = await dal.getInvoicesByUserId(req.user.id);
    const decryptedInvoices = (invoices || []).map((inv) => ({
      ...inv,
      description: inv.description ? decrypt(inv.description) : "",
    }));
    return versionedHandler(
      {
        v1: (r, s) => s.json(decryptedInvoices),
        v2: (r, s) => {
          s.setHeader("X-Total-Count", String(decryptedInvoices.length));
          s.setHeader("X-API-Contract", "v2-enriched-array");
          return s.json(
            decryptedInvoices.map((inv) => ({
              ...inv,
              amountNumeric: parseFloat(inv.amount || 0) || 0,
              normalizedStatus: String(inv.status || "unpaid").trim().toLowerCase(),
              apiVersion: r.apiVersion || "v2",
            })),
          );
        },
      },
      (r, s) => s.json(decryptedInvoices),
    )(req, res);
  } catch (error) {
    console.error("Get Invoices Error:", error);
    res.status(500).json({ error: "Failed to fetch invoices." });
  }
});

// 1h-3. Delete Invoice Request (Client)
app.delete("/api/client/invoices/:id", authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const invoice = await findInvoiceByIdOrRef(id);
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });

    if (invoice.userId !== req.user.id) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    if ((invoice.status || "").toLowerCase() !== "requested") {
      return res
        .status(400)
        .json({ error: "Can only delete requested invoices." });
    }

    await dal.deleteInvoice(invoice.id);
    await logAudit("DELETE_INVOICE_REQUEST", req.user.id, {
      invoiceId: invoice.id,
      referenceNumber: invoice.referenceNumber,
    });
    if (typeof io !== "undefined") {
      io.emit("invoice_deleted", invoice.id);
      io.emit("dashboard_update", { resource: "invoices" });
    }
    res.json({ message: "Invoice request deleted successfully" });
  } catch (error) {
    console.error("Delete Client Invoice Error:", error);
    res.status(500).json({ error: "Failed to delete invoice request." });
  }
});

// 1h-4. Update Invoice Request (Client)
app.patch("/api/client/invoices/:id", authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { message, projectId } = req.body;

    const invoice = await findInvoiceByIdOrRef(id);
    if (!invoice) return res.status(404).json({ error: "Invoice not found" });

    if (invoice.userId !== req.user.id) {
      return res.status(403).json({ error: "Unauthorized" });
    }

    if ((invoice.status || "").toLowerCase() !== "requested") {
      return res
        .status(400)
        .json({ error: "Can only edit requested invoices." });
    }

    const updates = {};
    if (message) updates.description = encrypt(xss(message));
    if (projectId !== undefined) updates.projectId = projectId;

    const updatedInvoice = await dal.updateInvoice(invoice.id, updates);
    await logAudit("UPDATE_INVOICE_REQUEST", req.user.id, {
      invoiceId: invoice.id,
      projectId: updates.projectId ?? invoice.projectId,
    });
    res.json({
      ...updatedInvoice,
      description: message || decrypt(updatedInvoice.description || ""),
    });
  } catch (error) {
    console.error("Update Client Invoice Error:", error);
    res.status(500).json({ error: "Failed to update invoice request." });
  }
});

// 1h-2. Pay Invoice (Client)
app.post(
  "/api/client/invoices/:id/pay",
  authenticateToken,
  async (req, res) => {
    try {
      const { id } = req.params;
      const { method, reference, details } = req.body; // method: 'card', 'momo', 'bank'

      const invoice = await findInvoiceByIdOrRef(id);
      if (!invoice) return res.status(404).json({ error: "Invoice not found" });

      if (invoice.userId !== req.user.id) {
        return res.status(403).json({ error: "Unauthorized" });
      }

      const currentStatus = (invoice.status || "").toLowerCase();
      if (currentStatus === "draft") {
        return res
          .status(400)
          .json({ error: "Draft invoices cannot be paid." });
      }
      if (currentStatus === "requested" && parseFloat(invoice.amount || 0) <= 0) {
        return res
          .status(400)
          .json({ error: "Invoice price must be confirmed by admin before payment." });
      }
      if (currentStatus === "pending verification") {
        return res
          .status(400)
          .json({ error: "Payment reference is already submitted and pending admin verification." });
      }
      if (currentStatus === "paid") {
        return res.status(400).json({ error: "Invoice is already paid." });
      }
      if (currentStatus === "cancelled") {
        return res
          .status(400)
          .json({ error: "Cancelled invoices cannot be paid." });
      }

      if (!["card", "momo", "bank"].includes(method)) {
        return res.status(400).json({ error: "Unsupported payment method." });
      }

      let paymentNote = "";
      if (method === "momo") {
        const cleanedMomoRef = String(reference || "")
          .trim()
          .replace(/\s+/g, "");
        if (!/^\d{11}$/.test(cleanedMomoRef)) {
          return res.status(400).json({
            error:
              "Please enter a valid 11-digit MTN Mobile Money Transaction ID / Reference.",
          });
        }
        paymentNote = `Paid via MOMO. Ref: ${xss(cleanedMomoRef)}`;
      } else if (method === "bank") {
        if (!reference || String(reference).trim().length < 5) {
          return res
            .status(400)
            .json({ error: "Valid payment reference is required." });
        }
        paymentNote = `Paid via BANK. Ref: ${xss(String(reference).trim())}`;
      } else {
        if (!details?.last4 || !details?.expiry) {
          return res
            .status(400)
            .json({ error: "Valid card token/summary details are required." });
        }
        paymentNote = `Paid via Card (**** ${xss(
          String(details.last4),
        )}, exp ${xss(String(details.expiry))})`;
      }

      const currentDesc = invoice.description
        ? decrypt(invoice.description)
        : "";
      const newDesc = currentDesc
        ? `${currentDesc} | ${paymentNote}`
        : paymentNote;

      const isVerificationFlow = currentStatus === "requested";
      const nextStatus = isVerificationFlow ? "Pending Verification" : "Paid";

      const updatedInvoice = await dal.updateInvoice(invoice.id, {
        status: nextStatus,
        description: encrypt(newDesc),
        updatedAt: new Date(),
      });

      if (!isVerificationFlow) {
        // Activate Subscription if Invoice is Paid
        const subscriptions = await dal.getSubscriptionsByUserId(req.user.id);
        const pendingSub = subscriptions.find((s) => s.status === "pending");
        if (pendingSub) {
          await dal.updateSubscription(pendingSub.id, {
            status: "active",
            startDate: new Date(),
          });

          const subNotif = await dal.createNotification({
            userId: req.user.id,
            target: "user",
            title: "Subscription Activated",
            message: `Your subscription to ${pendingSub.plan} is now active.`,
            readBy: [],
          });
          if (subNotif && typeof io !== "undefined") {
            io.emit("notification", { ...subNotif, type: "success" });
          }
        }
      }

      if (typeof io !== "undefined") {
        io.emit(isVerificationFlow ? "invoice_updated" : "invoice_paid", {
          ...updatedInvoice,
          description: newDesc,
          user: { name: req.user.name, email: req.user.email },
        });
        io.emit("dashboard_update", { resource: "invoices" });
      }

      if (typeof dal.createNotification === "function") {
        const adminPayNotif = await dal
          .createNotification({
            userId: null,
            target: "admin",
            title: isVerificationFlow
              ? "Payment Verification Requested"
              : "Invoice Payment Received",
            message: isVerificationFlow
              ? `${req.user.name || req.user.email} submitted ${method.toUpperCase()} payment (${paymentNote}) for ${invoice.referenceNumber || invoice.id}. Review in Billing to confirm.`
              : `${req.user.name || req.user.email} paid ${invoice.referenceNumber || invoice.id} via ${method.toUpperCase()}.`,
            readBy: [],
          })
          .catch(() => null);
        if (adminPayNotif && typeof io !== "undefined") {
          io.emit("notification", {
            ...adminPayNotif,
            type: isVerificationFlow ? "info" : "success",
            recipientId: "admin",
          });
        }
      }

      await logAudit(
        isVerificationFlow ? "INVOICE_PAYMENT_SUBMITTED" : "INVOICE_PAID",
        req.user.id,
        {
          invoiceId: invoice.id,
          amount: invoice.amount,
          method,
          reference: reference || null,
          status: nextStatus,
        },
      );

      res.json({
        message: isVerificationFlow
          ? "Payment reference submitted for admin verification"
          : "Payment processed successfully",
        invoice: { ...updatedInvoice, description: newDesc },
      });
    } catch (error) {
      console.error("Payment Processing Error:", error);
      res.status(500).json({ error: "Failed to process payment." });
    }
  },
);

// 1i. Get Admin Invoices
app.get(
  "/api/admin/invoices",
  authenticateToken,
  authorizeFinanceAccess,
  async (req, res) => {
    try {
      const [invoices, users] = await Promise.all([
        dal.getAllInvoices(),
        dal.getAllUsers().catch(() => []),
      ]);
      const userMap = new Map(
        (users || []).map((u) => [u.id, { name: u.name, email: u.email }]),
      );
      const decryptedInvoices = (invoices || []).map((inv) => {
        const owner = inv.userId ? userMap.get(inv.userId) : null;
        return {
          ...inv,
          userName: owner?.name || null,
          userEmail: owner?.email || null,
          description: inv.description ? decrypt(inv.description) : "",
        };
      });
      return versionedHandler(
        {
          v1: (r, s) => s.json(decryptedInvoices),
          v2: (r, s) => {
            s.setHeader("X-Total-Count", String(decryptedInvoices.length));
            s.setHeader("X-API-Contract", "v2-enriched-array");
            return s.json(
              decryptedInvoices.map((inv) => ({
                ...inv,
                amountNumeric: parseFloat(inv.amount || 0) || 0,
                normalizedStatus: String(inv.status || "unpaid").trim().toLowerCase(),
                apiVersion: r.apiVersion || "v2",
              })),
            );
          },
        },
        (r, s) => s.json(decryptedInvoices),
      )(req, res);
    } catch (error) {
      console.error("Get Admin Invoices Error:", error);
      res.status(500).json({ error: "Failed to fetch invoices." });
    }
  },
);

// 1j. Create Admin Invoice
app.post(
  "/api/admin/invoices",
  authenticateToken,
  authorizeFinanceAccess,
  async (req, res) => {
    try {
      const {
        projectId,
        userId,
        amount,
        dueDate,
        description,
        status,
        paymentMethod,
        momoReference,
      } = req.body;

      if (amount === undefined || amount === null || amount === "") {
        return res.status(400).json({ error: "Amount is required" });
      }

      if (paymentMethod === "momo") {
        const cleanedMomo = String(momoReference || "")
          .trim()
          .replace(/\s+/g, "");
        if (!/^\d{11}$/.test(cleanedMomo)) {
          return res.status(400).json({
            error:
              "Please provide a valid 11-digit MTN Mobile Money Transaction ID / Reference.",
          });
        }
      }

      let resolvedUserId = userId || null;
      if (!resolvedUserId && projectId && UUID_REGEX.test(projectId)) {
        const project = await dal.getProjectById(projectId);
        if (project?.userId) {
          resolvedUserId = project.userId;
        }
      }

      const referenceNumber = `INV-${Date.now()}`;

      const newInvoice = await dal.createInvoice({
        referenceNumber,
        userId: resolvedUserId,
        projectId: projectId || null,
        amount: amount.toString(),
        status: status || "Sent",
        dueDate: dueDate ? new Date(dueDate) : null,
        description: description ? encrypt(description) : "",
      });

      await logAudit("CREATE_INVOICE", req.user.id || req.user.email, {
        invoiceId: newInvoice.id || newInvoice.referenceNumber,
        userId: resolvedUserId,
      });

      io.emit("invoice_created", newInvoice);
      io.emit("dashboard_update", { resource: "invoices" });

      res.status(201).json({
        ...newInvoice,
        description: description || "",
      });
    } catch (error) {
      console.error("Create Invoice Error:", error);
      res.status(500).json({ error: "Failed to create invoice" });
    }
  },
);

// 1k. Update Admin Invoice
app.patch(
  "/api/admin/invoices/:id",
  authenticateToken,
  authorizeFinanceAccess,
  async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;

      if (updates.paymentMethod === "momo") {
        const cleanedMomo = String(updates.momoReference || "")
          .trim()
          .replace(/\s+/g, "");
        if (!/^\d{11}$/.test(cleanedMomo)) {
          return res.status(400).json({
            error:
              "Please provide a valid 11-digit MTN Mobile Money Transaction ID / Reference.",
          });
        }
      }

      const safeUpdates = {};
      if (updates.amount !== undefined)
        safeUpdates.amount = updates.amount.toString();
      if (updates.status !== undefined) safeUpdates.status = updates.status;
      if (updates.projectId !== undefined) {
        safeUpdates.projectId = updates.projectId;
        if (updates.projectId && UUID_REGEX.test(updates.projectId)) {
          const project = await dal.getProjectById(updates.projectId);
          if (project?.userId) safeUpdates.userId = project.userId;
        }
      }
      if (updates.items !== undefined) safeUpdates.items = updates.items;

      if (updates.description !== undefined) {
        safeUpdates.description = updates.description
          ? encrypt(updates.description)
          : "";
      }

      if (updates.dueDate) {
        const date = new Date(updates.dueDate);
        if (!isNaN(date.getTime())) {
          safeUpdates.dueDate = date;
        }
      } else if (updates.dueDate === null || updates.dueDate === "") {
        safeUpdates.dueDate = null;
      }

      const existingInvoice =
        typeof dal.getInvoiceById === "function"
          ? await dal.getInvoiceById(id).catch(() => null)
          : null;

      const updatedInvoice = await dal.updateInvoice(id, safeUpdates);
      if (!updatedInvoice) {
        return res.status(404).json({ error: "Invoice not found" });
      }

      const prevStatusLower = String(existingInvoice?.status || "").toLowerCase();
      const nextStatusLower = String(updatedInvoice.status || "").toLowerCase();

      if (
        nextStatusLower === "paid" &&
        prevStatusLower !== "paid" &&
        updatedInvoice.userId &&
        typeof dal.getSubscriptionsByUserId === "function"
      ) {
        const clientSubs = await dal
          .getSubscriptionsByUserId(updatedInvoice.userId)
          .catch(() => []);
        const pendingSub = clientSubs.find((s) => s.status === "pending");
        if (pendingSub) {
          await dal
            .updateSubscription(pendingSub.id, {
              status: "active",
              startDate: new Date(),
            })
            .catch(() => null);
        }
      }

      if (
        updatedInvoice.userId &&
        nextStatusLower !== prevStatusLower &&
        (nextStatusLower === "sent" || nextStatusLower === "paid") &&
        typeof dal.createNotification === "function"
      ) {
        const clientNotif = await dal
          .createNotification({
            userId: updatedInvoice.userId,
            target: "user",
            title:
              nextStatusLower === "paid"
                ? "Payment Confirmed"
                : "Invoice Ready for Payment",
            message:
              nextStatusLower === "paid"
                ? `Your payment for invoice ${updatedInvoice.referenceNumber || updatedInvoice.id} has been verified and confirmed.`
                : `Invoice ${updatedInvoice.referenceNumber || updatedInvoice.id} (GH₵ ${updatedInvoice.amount}) has been approved and sent. Click it in Billing to pay.`,
            readBy: [],
          })
          .catch(() => null);
        if (clientNotif && typeof io !== "undefined") {
          io.emit("notification", {
            ...clientNotif,
            type: nextStatusLower === "paid" ? "success" : "info",
          });
        }
      }

      await logAudit("UPDATE_INVOICE", req.user.id || req.user.email, {
        invoiceId: id,
        changes: Object.keys(safeUpdates).join(", "),
      });

      io.emit(nextStatusLower === "paid" ? "invoice_paid" : "invoice_updated", updatedInvoice);
      io.emit("dashboard_update", { resource: "invoices" });
      res.json({
        ...updatedInvoice,
        description: updatedInvoice.description
          ? decrypt(updatedInvoice.description)
          : "",
      });
    } catch (error) {
      console.error("Update Invoice Error:", error);
      res.status(500).json({ error: "Failed to update invoice" });
    }
  },
);

// 1l. Delete Admin Invoice
app.delete(
  "/api/admin/invoices/:id",
  authenticateToken,
  authorizeFinanceAccess,
  async (req, res) => {
    try {
      const { id } = req.params;

      const invoice = await dal.getInvoiceById(id);
      if (!invoice) return res.status(404).json({ error: "Invoice not found" });

      if (invoice.status === "Paid" || invoice.status === "paid") {
        return res.status(400).json({ error: "Cannot delete a paid invoice" });
      }

      await dal.deleteInvoice(id);
      await logAudit("DELETE_INVOICE", req.user.id || req.user.email, {
        invoiceId: id,
      });
      if (typeof io !== "undefined") {
        io.emit("invoice_deleted", id);
        io.emit("dashboard_update", { resource: "invoices" });
      }
      res.json({ message: "Invoice deleted" });
    } catch (error) {
      console.error("Delete Invoice Error:", error);
      res.status(500).json({ error: "Failed to delete invoice" });
    }
  },
);

// 1n. Admin Dashboard Stats
app.get(
  "/api/admin/stats",
  authenticateToken,
  authorizeStaff,
  async (req, res) => {
    try {
      const stats = await dal.getDashboardStats();
      return versionedHandler(
        {
          v1: (r, s) => s.json(stats),
          v2: (r, s) =>
            s.json({
              ...stats,
              apiVersion: r.apiVersion || "v2",
              topology: {
                driver: dbDriver,
                pooler: isPoolerConnection,
                readReplica: hasReadReplica,
              },
            }),
        },
        (r, s) => s.json(stats),
      )(req, res);
    } catch (error) {
      console.error("Dashboard Stats Error:", error);
      res.status(500).json({ error: "Failed to fetch dashboard stats" });
    }
  },
);

const os = require("os");

// 1o. System Health Stats
app.get(
  "/api/admin/system-health",
  authenticateToken,
  authorizeStaff,
  async (req, res) => {
    try {
      const dbHealth = await dal.getSystemHealth();

      // Server & Process Metrics
      const freeMem = os.freemem();
      const totalMem = os.totalmem();
      const procMem = process.memoryUsage();
      const memUsage =
        totalMem > 0
          ? Math.round(((totalMem - freeMem) / totalMem) * 100)
          : Math.min(100, Math.round((procMem.heapUsed / Math.max(procMem.heapTotal, 1)) * 100));

      const cpus = Math.max(1, os.cpus().length || 1);
      const loadAvg = os.loadavg()[0] || 0;
      const loadPercentage = Math.min(Math.round((loadAvg / cpus) * 100), 100);

      res.json({
        serverLoad: loadPercentage,
        memoryUsage: memUsage,
        databaseStorage: dbHealth?.dbUsage ?? 0,
        server: {
          uptime: Math.round(process.uptime()),
          osUptime: os.uptime(),
          load: loadPercentage,
          memory: memUsage,
          heapUsedMb: Math.round(procMem.heapUsed / 1024 / 1024),
          rssMb: Math.round(procMem.rss / 1024 / 1024),
          platform: os.platform(),
          runtime: process.env.VERCEL ? "vercel-serverless" : "node-server",
        },
        database: dbHealth,
      });
    } catch (error) {
      console.error("System Health Error:", error);
      res.status(500).json({ error: "Failed to fetch system health" });
    }
  },
);

// 1m. Get Audit Logs
app.get(
  "/api/admin/audit-logs",
  authenticateToken,
  authorizeAdmin,
  async (req, res) => {
    try {
      const requestedLimit = parseInt(req.query.limit, 10);
      const limit = Number.isFinite(requestedLimit)
        ? Math.min(Math.max(requestedLimit, 1), 200)
        : 200;
      const logs = await dal.getAllAuditLogs(limit);
      res.json(logs);
    } catch (error) {
      console.error("Get Audit Logs Error:", error);
      res.status(500).json({ error: "Failed to fetch audit logs." });
    }
  },
);

// 1c. Support Ticket Submission (Authenticated)
app.post("/api/tickets", authenticateToken, async (req, res) => {
  const { subject, message, priority } = req.body;

  if (!subject || !message) {
    return res
      .status(400)
      .json({ error: "Subject and message are required." });
  }

  const senderEmail = req.user.email;
  const senderName = req.user.name || "User";

  const newTicket = await dal.createTicket({
    userId: req.user.id,
    subject: xss(subject),
    message: encrypt(xss(message)),
    priority: xss(priority || "medium"),
    userEmail: senderEmail,
    userName: xss(senderName),
    status: "open",
    responses: [],
  });

  if (!newTicket) {
    return res.status(503).json({ error: "Database unavailable" });
  }

  await logAudit("CREATE_TICKET", req.user.id, {
    ticketId: newTicket.id,
    subject: newTicket.subject,
    priority: newTicket.priority,
  });

  io.emit("new_ticket", { ...newTicket, message: xss(message) });
  io.emit("dashboard_update", { resource: "tickets" });

  // Create DB Notification for Admin
  const ticketNotif = await dal.createNotification({
    userId: null,
    target: "admin",
    title: "New Support Ticket",
    message: `User ${senderName} (${senderEmail}) created a ticket: ${xss(subject)}`,
    readBy: [],
  });
  if (ticketNotif && typeof io !== "undefined") {
    io.emit("notification", {
      ...ticketNotif,
      type: "info",
      recipientId: "admin",
    });
  }

  res.status(201).json({ message: "Support ticket created.", ticket: newTicket });
});

// 1d. Get Client Tickets
app.get("/api/client/tickets", authenticateToken, async (req, res) => {
  const tickets = await dal.getTicketsForUser({
    userId: req.user.id,
    email: req.user.email,
  });
  const userTickets = tickets.map((t) => ({
    ...t,
    message: decrypt(t.message),
    responses: (t.responses || []).map((r) => ({
      ...r,
      message: decrypt(r.message),
    })),
  }));

  res.json(userTickets);
});

// 1e. Get Client Projects
app.get("/api/client/projects", authenticateToken, async (req, res) => {
  try {
    const projects = await dal.getProjectsForUser({
      userId: req.user.id,
      email: req.user.email,
    });
    const userProjects = (projects || []).map((p) => ({
      ...p,
      notes: p.notes ? decrypt(p.notes) : "",
    }));

    return versionedHandler(
      {
        v1: (r, s) => s.json(userProjects),
        v2: (r, s) => {
          s.setHeader("X-Total-Count", String(userProjects.length));
          s.setHeader("X-API-Contract", "v2-enriched-array");
          return s.json(
            userProjects.map((p) => ({
              ...p,
              normalizedStatus: String(p.status || "pending").trim().toLowerCase(),
              apiVersion: r.apiVersion || "v2",
            })),
          );
        },
      },
      (r, s) => s.json(userProjects),
    )(req, res);
  } catch (error) {
    console.error("Get Client Projects Error:", error);
    res.status(500).json({ error: "Failed to fetch client projects." });
  }
});

// 1f. Client Reply to Ticket
app.patch("/api/client/tickets/:id", authenticateToken, async (req, res) => {
  const { id } = req.params;
  const { response } = req.body;

  if (!response) return res.status(400).json({ error: "Response is required" });

  const ticket = await dal.getTicketById(id);

  if (!ticket) return res.status(404).json({ error: "Ticket not found" });

  // Verify ownership by userId or email
  if (ticket.userId !== req.user.id && ticket.userEmail !== req.user.email) {
    return res.status(403).json({ error: "Unauthorized" });
  }

  // Add response
  const newResponse = {
    id: crypto.randomUUID(),
    sender: "client",
    message: encrypt(xss(response)),
    timestamp: new Date().toISOString(),
  };

  const responses = ticket.responses || [];
  responses.push(newResponse);

  const updatedTicket = await dal.updateTicket(id, { responses });
  await logAudit("TICKET_CLIENT_REPLY", req.user.id, { ticketId: id });

  // Return updated ticket
  updatedTicket.message = decrypt(updatedTicket.message);
  updatedTicket.responses = (updatedTicket.responses || []).map((r) => ({
    ...r,
    message: decrypt(r.message),
  }));

  io.emit("update_tickets", updatedTicket);
  io.emit("dashboard_update", { resource: "tickets" });

  if (typeof dal.createNotification === "function") {
    const adminReplyNotif = await dal
      .createNotification({
        userId: null,
        target: "admin",
        title: "Client Replied to Ticket",
        message: `${req.user.name || req.user.email} replied on "${ticket.subject}": ${xss(response).slice(0, 140)}`,
        readBy: [],
      })
      .catch(() => null);
    if (adminReplyNotif && typeof io !== "undefined") {
      io.emit("notification", {
        ...adminReplyNotif,
        type: "info",
        recipientId: "admin",
      });
    }
  }

  res.json(updatedTicket);
});

// 6. Get Clients (for Direct Messaging - Staff only)
app.get("/api/clients", authenticateToken, authorizeStaff, async (req, res) => {
  const clients = new Map();
  const [subscriptions, messages] = await Promise.all([
    dal.getAllSubscriptions(),
    dal.getAllMessages(),
  ]);

  // Add from subscriptions
  subscriptions.forEach((sub) => {
    if (sub.userEmail) {
      clients.set(sub.userEmail, {
        name: sub.userName,
        email: sub.userEmail,
        source: "Subscription",
        status: sub.status,
      });
    }
  });

  // Add from messages
  messages.forEach((msg) => {
    if (msg.email) {
      if (!clients.has(msg.email)) {
        clients.set(msg.email, {
          name: msg.name,
          email: msg.email,
          source: "Inquiry",
        });
      }
    }
  });

  res.json(Array.from(clients.values()));
});

app.post(
  "/api/send-email",
  authenticateToken,
  authorizeStaff,
  async (req, res) => {
    const { to, subject, message } = req.body;

    if (!to || !subject || !message) {
      return res
        .status(400)
        .json({ error: "Recipient, subject, and message are required" });
    }

    const cleanTo = xss(String(to).trim());
    const cleanSubject = xss(String(subject).trim());
    const cleanBody = xss(String(message));

    try {
      await sendEmail(cleanTo, cleanSubject, `<pre>${cleanBody}</pre>`);

      const savedMessage = await dal.createMessage({
        name: req.user.name || req.user.email || "AkaTech Staff",
        email: cleanTo,
        subject: cleanSubject,
        content: encrypt(cleanBody),
        direction: "outbound",
        status: "sent",
        ip: req.ip,
        userAgent: req.get("User-Agent") || "admin-portal",
      });

      await logAudit("SEND_EMAIL", req.user.id || req.user.email, {
        to: cleanTo,
        subject: cleanSubject,
        messageId: savedMessage?.id || null,
      });

      if (savedMessage && typeof io !== "undefined") {
        io.emit("new_message", { ...savedMessage, content: cleanBody });
        io.emit("dashboard_update", { resource: "messages" });
      }

      if (
        typeof dal.getUserByEmail === "function" &&
        typeof dal.createNotification === "function"
      ) {
        const recipientUser = await dal.getUserByEmail(cleanTo).catch(() => null);
        if (recipientUser?.id) {
          const clientMsgNotif = await dal
            .createNotification({
              userId: recipientUser.id,
              target: "user",
              title: `New Message: ${cleanSubject}`,
              message: cleanBody.slice(0, 180),
              readBy: [],
            })
            .catch(() => null);
          if (clientMsgNotif && typeof io !== "undefined") {
            io.emit("notification", { ...clientMsgNotif, type: "info" });
          }
        }
      }

      res.json({
        message: "Email queued and saved to message history",
        record: savedMessage ? { ...savedMessage, content: cleanBody } : null,
      });
    } catch (error) {
      console.error("Send Email Error:", error);
      res.status(500).json({ error: "Failed to send email" });
    }
  },
);

// 2. Login (Admin & Client)
app.post("/api/login", async (req, res) => {
  const { username, password } = req.body; // username is email for clients

  const normalizedUsername =
    typeof username === "string" ? username.trim().toLowerCase() : "";
  if (!normalizedUsername || !password) {
    return res
      .status(400)
      .json({ error: "Email/Username and password are required" });
  }

  if (!SECRET_KEY) {
    return res.status(503).json({
      error: "Authentication session signing is not configured on the server",
    });
  }

  try {
    // 2. Check for real user in DB
    const user = await dal.getUserByEmail(normalizedUsername);

    if (!user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    // 3. Verify Password
    if (!user.passwordHash) {
      // User exists but has no password (e.g. Google only)
      return res.status(401).json({
        error: "This account uses Google Sign-In. Please log in with Google.",
      });
    }

    const { valid, needsRehash } = await verifyPassword(
      password,
      user.passwordHash,
    );
    if (!valid) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    if (needsRehash) {
      await dal.updateUser(user.id, {
        passwordHash: await hashPassword(password),
      });
    }

    // 4. Generate Token
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      SECRET_KEY,
      { expiresIn: "24h" },
    );

    setAuthCookie(res, token);

    // 5. Audit Log
    await logAudit("USER_LOGIN", user.id, { email: user.email });

    const { passwordHash, ...safeUser } = user;
    res.json({ token, user: { ...safeUser, hasPassword: !!passwordHash } });
  } catch (error) {
    console.error("Login Error:", error);
    res.status(500).json({ error: "Login failed" });
  }
});

// 2a. Logout
app.post("/api/logout", async (req, res) => {
  const token =
    req.cookies.auth_token ||
    (req.headers["authorization"] &&
      req.headers["authorization"].split(" ")[1]);
  if (token && SECRET_KEY) {
    try {
      const decoded = jwt.verify(token, SECRET_KEY, {
        ignoreExpiration: true,
      });
      if (decoded?.id || decoded?.email) {
        await logAudit("USER_LOGOUT", decoded.id || decoded.email, {
          email: decoded.email || null,
        });
      }
    } catch {
      // Ignore malformed token on logout
    }
  }
  clearAuthCookie(res);
  res.json({ message: "Logged out" });
});

// --- Project Options API ---
app.get("/api/projects/options", async (req, res) => {
  try {
    const options = await dal.getSystemSetting("project_options");
    const rawList =
      options && Array.isArray(options.value) ? options.value : PROJECT_TYPES;
    const normalized = await Promise.all(
      rawList.map(async (cat) => ({
        ...cat,
        items: await Promise.all(
          (cat?.items || []).map(async (item) => {
            if (typeof item === "string") {
              const price = await resolvePlanPrice(item);
              return { name: item, price };
            }
            const numericPrice = Number(item?.price);
            if (Number.isFinite(numericPrice) && numericPrice > 0) {
              return { ...item, price: numericPrice };
            }
            const fallbackPrice = await resolvePlanPrice(item?.name || "");
            return { ...item, price: fallbackPrice };
          }),
        ),
      })),
    );
    res.json(normalized);
  } catch (error) {
    console.error("Get Project Options Error:", error);
    res.status(500).json({ error: "Failed to fetch project options" });
  }
});

app.put(
  "/api/admin/projects/options",
  authenticateToken,
  authorizeAdmin,
  async (req, res) => {
    try {
      const { options } = req.body;
      if (!Array.isArray(options)) {
        return res.status(400).json({ error: "Invalid format" });
      }
      await dal.setSystemSetting("project_options", options);

      // Propagate update via socket
      io.emit("project_options_updated", options);

      await logAudit("UPDATE_PROJECT_OPTIONS", req.user.id, {
        count: options.length,
      });

      res.json({ message: "Project options updated" });
    } catch (error) {
      console.error("Update Project Options Error:", error);
      res.status(500).json({ error: "Failed to update project options" });
    }
  },
);

// --- Invoice Verification ---
app.patch(
  "/api/admin/invoices/:id/verify",
  authenticateToken,
  authorizeFinanceAccess,
  async (req, res) => {
    try {
      const { id } = req.params;
      const invoice = await dal.getInvoiceById(id);

      if (!invoice) return res.status(404).json({ error: "Invoice not found" });

      const updatedInvoice = await dal.updateInvoice(id, {
        status: "verified",
      });

      io.emit("invoice_updated", updatedInvoice);
      io.emit("invoice_verified", updatedInvoice); // Specific event

      await logAudit("INVOICE_VERIFIED", req.user.id, {
        invoiceId: id,
        reference: invoice.referenceNumber,
      });

      res.json(updatedInvoice);
    } catch (error) {
      console.error("Verify Invoice Error:", error);
      res.status(500).json({ error: "Failed to verify invoice" });
    }
  },
);

// 3. Get Data (Role-Protected)
app.get("/api/messages", authenticateToken, authorizeStaff, async (req, res) => {
  const messages = await dal.getAllMessages();
  const decryptedMessages = messages.map((msg) => ({
    ...msg,
    content: decrypt(msg.content),
  }));
  res.json(decryptedMessages);
});

app.get(
  "/api/projects",
  authenticateToken,
  authorizeProjectAccess,
  async (req, res) => {
    const projects = await dal.getAllProjects();
    const decryptedProjects = projects.map((p) => ({
      ...p,
      notes: decrypt(p.notes),
    }));
    res.json(decryptedProjects);
  },
);

app.get(
  "/api/tickets",
  authenticateToken,
  authorizeProjectAccess,
  async (req, res) => {
    const tickets = await dal.getAllTickets();
    const decryptedTickets = tickets.map((t) => ({
      ...t,
      message: decrypt(t.message),
      responses: (t.responses || []).map((r) => ({
        ...r,
        message: decrypt(r.message),
      })),
    }));
    res.json(decryptedTickets);
  },
);

// 5. Subscription Management
app.get(
  "/api/client/subscriptions",
  authenticateToken,
  async (req, res) => {
    try {
      const subs = await dal.getSubscriptionsByUserId(req.user.id);
      res.json(subs);
    } catch (error) {
      console.error("Get Client Subscriptions Error:", error);
      res.status(500).json({ error: "Failed to fetch subscriptions" });
    }
  },
);

app.get(
  "/api/subscriptions",
  authenticateToken,
  authorizeFinanceAccess,
  async (req, res) => {
    const { page = 1, limit = 10, status } = req.query;
    let subs = await dal.getAllSubscriptions();

    if (status) {
      subs = subs.filter((s) => s.status === status);
    }

    // Pagination
    const startIndex = (page - 1) * limit;
    const endIndex = page * limit;
    const paginatedSubs = subs.slice(startIndex, endIndex);

    res.json({
      total: subs.length,
      page: parseInt(page),
      limit: parseInt(limit),
      data: paginatedSubs,
    });
  },
);

app.post("/api/subscriptions", authenticateToken, async (req, res) => {
  const { userId, userName, userEmail, plan, durationMonths } = req.body;
  if (!plan) return res.status(400).json({ error: "Missing plan" });

  const isPrivileged = isFinanceRole(req.user.role);
  const targetUserId = isPrivileged && userId ? userId : req.user.id;
  const targetUserEmail =
    isPrivileged && userEmail ? xss(userEmail) : req.user.email;
  const targetUserName =
    isPrivileged && userName ? xss(userName) : req.user.name || "User";

  const resolvedPrice = await resolvePlanPrice(plan);

  const newSub = await dal.createSubscription({
    userId: targetUserId,
    userName: targetUserName,
    userEmail: targetUserEmail,
    plan: xss(plan),
    status: "pending",
    startDate: new Date(),
    endDate: new Date(
      new Date().setMonth(new Date().getMonth() + (durationMonths || 1)),
    ),
    amount: resolvedPrice > 0 ? resolvedPrice.toString() : "0",
  });

  // Automated Invoice Request Generation
  try {
    if (resolvedPrice > 0) {
      const referenceNumber = `REQ-${Date.now()}`;
      const newInvoice = await dal.createInvoice({
        referenceNumber,
        userId: targetUserId,
        projectId: null,
        amount: resolvedPrice.toString(),
        status: "Requested",
        description: encrypt(`Automated invoice request for plan: ${plan}`),
        dueDate: null,
      });

      io.emit("new_invoice_request", {
        ...newInvoice,
        description: `Automated invoice request for plan: ${plan}`,
        user: { name: targetUserName, email: targetUserEmail },
      });

      const subReqNotif = await dal.createNotification({
        userId: null,
        target: "admin",
        title: "Automated Invoice Request",
        message: `New subscription for ${plan} by ${targetUserName} (${targetUserEmail}). Invoice requested automatically.`,
        readBy: [],
      });
      if (subReqNotif && typeof io !== "undefined") {
        io.emit("notification", {
          ...subReqNotif,
          type: "info",
          recipientId: "admin",
        });
      }
    }
  } catch (err) {
    console.error("Auto-Invoice Error:", err);
  }

  await logAudit(
    "CREATE_SUBSCRIPTION",
    req.user.id || req.user.email,
    {
      subId: newSub.id,
      plan,
    },
  );
  if (typeof io !== "undefined") {
    io.emit("subscription_created", newSub);
    io.emit("dashboard_update", { resource: "subscriptions" });
  }
  res.status(201).json(newSub);
});

app.patch(
  "/api/subscriptions/:id/action",
  authenticateToken,
  authorizeFinanceAccess,
  async (req, res) => {
    const { id } = req.params;
    const { action, details } = req.body; // action: approve, reject, cancel, extend

    const sub = await dal.getSubscriptionById(id);
    if (!sub) return res.status(404).json({ error: "Subscription not found" });

    let updated = false;
    const updates = {};

    switch (action) {
      case "approve": {
        updates.status = "active";
        updates.startDate = new Date();
        updated = true;

        // 1. Activate Project
        let projectToActivate = null;
        try {
          const userProjects = await dal.getProjectsByEmail(sub.userEmail);
          projectToActivate = userProjects.find(
            (p) =>
              p.plan === sub.plan &&
              (p.status || "").toLowerCase() === "pending",
          );

          if (projectToActivate) {
            await dal.updateProject(projectToActivate.id, {
              status: "in-progress",
              notes: encrypt("Project activated via subscription approval."),
            });
            projectToActivate.status = "in-progress";
          } else {
            projectToActivate = await dal.createProject({
              userId: sub.userId,
              name: `${sub.plan} Project`,
              email: sub.userEmail,
              company: sub.userName,
              plan: sub.plan,
              status: "in-progress",
              notes: encrypt(
                "Project started via subscription approval (fallback).",
              ),
            });
          }
        } catch (err) {
          console.error("Error activating project:", err);
        }

        io.emit("new_project", {
          ...projectToActivate,
          notes: "Project activated via subscription approval.",
        });

        res.locals.newProject = projectToActivate;
        break;
      }
      case "reject":
        updates.status = "rejected";
        updated = true;
        break;
      case "cancel":
        updates.status = "cancelled";
        updated = true;
        break;
      case "extend": {
        const months = details?.months || 1;
        const currentEnd = sub.endDate ? new Date(sub.endDate) : new Date();
        updates.endDate = new Date(
          currentEnd.setMonth(currentEnd.getMonth() + months),
        );
        updated = true;
        break;
      }
      default:
        return res.status(400).json({ error: "Invalid action" });
    }

    if (updated) {
      const updatedSub = await dal.updateSubscription(id, updates);
      await logAudit(
        `SUBSCRIPTION_${action.toUpperCase()}`,
        req.user.id || req.user.email,
        {
          subId: id,
        },
      );

      if (
        sub.userId &&
        ["approve", "reject", "cancel"].includes(action) &&
        typeof dal.createNotification === "function"
      ) {
        const isApprove = action === "approve";
        const isReject = action === "reject";
        const notifType = isApprove ? "success" : "error";
        const subNotif = await dal
          .createNotification({
            userId: sub.userId,
            target: "user",
            title: isApprove
              ? `Plan Approved: ${sub.plan}`
              : isReject
                ? `Plan Request Declined: ${sub.plan}`
                : `Plan Cancelled: ${sub.plan}`,
            message: isApprove
              ? `Your ${sub.plan} plan has been approved and your project workspace is active.`
              : isReject
                ? `Your ${sub.plan} plan request was declined by the administrator.`
                : `Your ${sub.plan} subscription has been cancelled.`,
            readBy: [],
          })
          .catch(() => null);
        if (subNotif && typeof io !== "undefined") {
          io.emit("notification", { ...subNotif, type: notifType });
        }
      }

      if (typeof io !== "undefined") {
        io.emit("subscription_updated", updatedSub);
        io.emit("dashboard_update", { resource: "subscriptions" });
      }

      res.json({
        subscription: updatedSub,
        project: res.locals.newProject,
      });
    }
  },
);

// Update Subscription (Edit)
app.put(
  "/api/subscriptions/:id",
  authenticateToken,
  authorizeFinanceAccess,
  async (req, res) => {
    const { id } = req.params;
    const updates = req.body;
    try {
      const safeUpdates = {};
      if (updates.plan) safeUpdates.plan = xss(updates.plan);
      if (updates.status) safeUpdates.status = xss(updates.status);
      if (updates.startDate) safeUpdates.startDate = new Date(updates.startDate);
      if (updates.endDate) safeUpdates.endDate = new Date(updates.endDate);
      if (updates.amount !== undefined) safeUpdates.amount = updates.amount.toString();

      const updatedSub = await dal.updateSubscription(id, safeUpdates);
      if (!updatedSub)
        return res.status(404).json({ error: "Subscription not found" });

      await logAudit("UPDATE_SUBSCRIPTION", req.user.id || req.user.email, {
        subId: id,
        updates: safeUpdates,
      });
      if (typeof io !== "undefined") {
        io.emit("subscription_updated", updatedSub);
        io.emit("dashboard_update", { resource: "subscriptions" });
      }
      res.json(updatedSub);
    } catch (error) {
      console.error("Update Subscription Error:", error);
      res.status(500).json({ error: "Failed to update subscription" });
    }
  },
);

// Delete Subscription
app.delete(
  "/api/subscriptions/:id",
  authenticateToken,
  authorizeFinanceAccess,
  async (req, res) => {
    const { id } = req.params;
    try {
      const sub = await dal.getSubscriptionById(id);
      if (!sub)
        return res.status(404).json({ error: "Subscription not found" });

      await dal.deleteSubscription(id);
      await logAudit("DELETE_SUBSCRIPTION", req.user.id || req.user.email, {
        subId: id,
      });
      if (typeof io !== "undefined") {
        io.emit("delete_subscriptions", id);
        io.emit("dashboard_update", { resource: "subscriptions" });
      }
      res.json({ message: "Subscription deleted successfully" });
    } catch (error) {
      console.error("Delete Subscription Error:", error);
      res.status(500).json({ error: "Failed to delete subscription" });
    }
  },
);

app.get(
  "/api/subscriptions/export",
  authenticateToken,
  authorizeFinanceAccess,
  async (req, res) => {
    const subs = await dal.getAllSubscriptions();
    const fields = [
      "id",
      "userName",
      "userEmail",
      "plan",
      "status",
      "startDate",
      "endDate",
      "amount",
    ];
    const csv = [
      fields.join(","),
      ...subs.map((s) =>
        fields.map((f) => JSON.stringify(s[f] ?? "")).join(","),
      ),
    ].join("\n");

    res.header("Content-Type", "text/csv");
    res.attachment("subscriptions.csv");
    res.send(csv);
  },
);

app.get(
  "/api/audit-logs",
  authenticateToken,
  authorizeAdmin,
  async (req, res) => {
    const logs = await dal.getAllAuditLogs();
    res.json(logs.slice(0, 100));
  },
);

app.get("/api/quality/metrics", async (req, res) => {
  try {
    const root = path.join(__dirname, "..");
    const targets = ["src", "server", "AkaTech_Components"];
    const validExt = [".js", ".jsx", ".cjs", ".ts", ".tsx"];
    const stats = {
      files: 0,
      lines: 0,
      todo: 0,
      console: 0,
      fetch: 0,
      insecureHash: 0,
      tokenLocalStorage: 0,
    };
    const walk = (dir) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const e of entries) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else {
          const ext = path.extname(p);
          if (!validExt.includes(ext)) continue;
          const content = fs.readFileSync(p, "utf8");
          stats.files += 1;
          stats.lines += content.split(/\r?\n/).length;
          stats.todo += (content.match(/TODO|FIXME/gi) || []).length;
          stats.console += (content.match(/console\./g) || []).length;
          stats.fetch += (content.match(/fetch\(/g) || []).length;
          stats.insecureHash += (content.match(/createHash\(/g) || []).length;
          stats.tokenLocalStorage += (
            content.match(/localStorage\.setItem\(\s*["']token["']/g) || []
          ).length;
        }
      }
    };
    targets.forEach((t) => {
      const dir = path.join(root, t);
      if (fs.existsSync(dir)) walk(dir);
    });
    res.json(stats);
  } catch (e) {
    res.status(500).json({ error: "Failed to compute metrics" });
  }
});

// 9b. Get Client Notifications
app.get("/api/notifications", authenticateToken, async (req, res) => {
  const userId = req.user.id;
  const role = req.user.role;

  const notifications = await dal.getNotificationsByUserId(userId, role);
  const userNotifications = notifications.map((n) => ({
    ...n,
    read:
      n.target === "all" || n.target === "admin"
        ? n.readBy
          ? n.readBy.includes(userId)
          : false
        : n.read,
    readBy: undefined, // Hide the list of other readers
  }));
  // .reverse() is done in DAL orderBy

  res.json(userNotifications);
});

// 9c. Mark Notification as Read
app.patch(
  "/api/notifications/:id/read",
  authenticateToken,
  async (req, res) => {
    const { id } = req.params;
    const userId = req.user.id;

    await dal.markNotificationRead(id, userId);

    res.json({ message: "Marked as read" });
  },
);

// 9d. Mark All Notifications as Read
app.patch(
  "/api/notifications/read-all",
  authenticateToken,
  async (req, res) => {
    const userId = req.user.id;

    await dal.markAllNotificationsRead(userId);

    res.json({ message: "All marked as read" });
  },
);

// --- Multi-Step Signup Endpoints ---

// 10c. Save Progress (Draft)
app.post("/api/signup/progress", async (req, res) => {
  const { email, data } = req.body;
  const authCheck = await verifySignupEmailAccess(req, email);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  // Encrypt data before saving
  const encryptedData = encrypt(JSON.stringify(data || {}));

  // Upsert progress
  await dal.upsertSignupProgress(email, encryptedData, "draft");
  await logAudit("SIGNUP_PROGRESS_SAVED", email, { email });

  res.json({ message: "Progress saved" });
});

// 10d. Get Progress
app.get("/api/signup/progress", async (req, res) => {
  const { email } = req.query;
  const authCheck = await verifySignupEmailAccess(req, email);
  if (!authCheck.ok) {
    return res.status(authCheck.status).json({ error: authCheck.error });
  }

  const record = await dal.getSignupProgress(email);

  if (!record) return res.status(404).json({ error: "No progress found" });

  // Check expiration (72 hours)
  const expirationTime =
    new Date(record.updatedAt).getTime() + 72 * 60 * 60 * 1000;
  if (Date.now() > expirationTime) {
    return res.status(404).json({ error: "Progress expired" });
  }

  try {
    const raw =
      typeof record.data === "string"
        ? decrypt(record.data)
        : JSON.stringify(record.data);
    const data = JSON.parse(raw);
    res.json({ data });
  } catch (e) {
    console.error("Decrypt error:", e);
    res.status(500).json({ error: "Failed to decrypt data" });
  }
});

// 4. Update Status (Generic with RBAC & Tenant Isolation)
app.patch("/api/:resource/:id", authenticateToken, async (req, res) => {
  const { resource, id } = req.params;
  const { status, response } = req.body; // response is for tickets/messages

  let updatedItem = null;

  try {
    if (resource === "tickets") {
      const ticket = await dal.getTicketById(id);
      if (!ticket) return res.status(404).json({ error: "Ticket not found" });

      const isManager = isProjectManagerRole(req.user.role);
      const isOwner =
        ticket.userId === req.user.id || ticket.userEmail === req.user.email;

      if (!isManager && !isOwner) {
        return res
          .status(403)
          .json({ error: "Forbidden: Cannot access this ticket" });
      }

      const updates = {};
      if (status && isManager) updates.status = status;

      // If responding to a ticket
      if (response) {
        const responses = [...(ticket.responses || [])];
        responses.push({
          id: crypto.randomUUID(),
          sender: isManager ? "admin" : "client",
          message: encrypt(xss(response)),
          timestamp: new Date().toISOString(),
        });
        updates.responses = responses;
        if (!isManager) {
          updates.status = "open"; // Re-open or keep open on client reply
        }
      }

      updatedItem = await dal.updateTicket(id, updates);
      if (updatedItem) {
        updatedItem.message = decrypt(updatedItem.message);
        updatedItem.responses = (updatedItem.responses || []).map((r) => ({
          ...r,
          message: decrypt(r.message),
        }));

        if (typeof dal.createNotification === "function") {
          if (isManager && (response || status)) {
            let targetUserId = ticket.userId;
            if (!targetUserId && ticket.userEmail && typeof dal.getUserByEmail === "function") {
              const matched = await dal.getUserByEmail(ticket.userEmail).catch(() => null);
              if (matched?.id) targetUserId = matched.id;
            }
            if (targetUserId) {
              const notifTitle = response
                ? `New Support Reply: ${ticket.subject}`
                : `Ticket Status Updated: ${updatedItem.status}`;
              const notifMessage = response
                ? `${req.user.name || "Support"} replied: ${xss(response).slice(0, 140)}`
                : `Your support ticket "${ticket.subject}" is now ${updatedItem.status}.`;
              const clientNotif = await dal
                .createNotification({
                  userId: targetUserId,
                  target: "user",
                  title: notifTitle,
                  message: notifMessage,
                  readBy: [],
                })
                .catch(() => null);
              if (clientNotif && typeof io !== "undefined") {
                io.emit("notification", { ...clientNotif, type: "info" });
              }
            }
          } else if (!isManager && response) {
            const adminNotif = await dal
              .createNotification({
                userId: null,
                target: "admin",
                title: "Client Replied to Ticket",
                message: `${req.user.name || req.user.email} replied on "${ticket.subject}": ${xss(response).slice(0, 140)}`,
                readBy: [],
              })
              .catch(() => null);
            if (adminNotif && typeof io !== "undefined") {
              io.emit("notification", {
                ...adminNotif,
                type: "info",
                recipientId: "admin",
              });
            }
          }
        }
      }
    } else if (resource === "messages") {
      if (!isStaffRole(req.user.role)) {
        return res
          .status(403)
          .json({ error: "Forbidden: Staff access required" });
      }
      const updates = {};
      if (status) updates.status = status;
      updatedItem = await dal.updateMessage(id, updates);
      if (updatedItem && updatedItem.content) {
        updatedItem.content = decrypt(updatedItem.content);
      }
    } else if (resource === "projects") {
      if (!isProjectManagerRole(req.user.role)) {
        return res
          .status(403)
          .json({ error: "Forbidden: Project manager access required" });
      }
      const updates = {};
      if (status) updates.status = status;
      updatedItem = await dal.updateProject(id, updates);
      if (updatedItem && updatedItem.notes) {
        updatedItem.notes = decrypt(updatedItem.notes);
      }
    } else if (resource === "subscriptions") {
      if (!isFinanceRole(req.user.role)) {
        return res
          .status(403)
          .json({ error: "Forbidden: Finance access required" });
      }
      const updates = {};
      if (status) updates.status = status;
      updatedItem = await dal.updateSubscription(id, updates);
    } else {
      return res
        .status(404)
        .json({ error: "Resource type not found or not supported for update" });
    }

    if (!updatedItem) {
      return res.status(404).json({ error: "Item not found" });
    }

    await logAudit(
      `UPDATE_${resource.toUpperCase()}`,
      req.user.id || req.user.email,
      { resource, id, status: updatedItem.status || null, hasReply: Boolean(response) },
    );

    // Emit safe signal without broadcasting decrypted sensitive data globally
    io.emit(`update_${resource}`, {
      id: updatedItem.id,
      status: updatedItem.status,
    });
    io.emit("dashboard_update", { resource });
    res.json(updatedItem);
  } catch (error) {
    console.error(`Update error for ${resource}:`, error);
    res.status(500).json({ error: "Update failed" });
  }
});

// 8. Delete Resource (Scoped Staff/Admin)
app.delete(
  "/api/:resource/:id",
  authenticateToken,
  authorizeStaff,
  async (req, res) => {
    const { resource, id } = req.params;

    try {
      if (resource === "tickets") {
        if (!isProjectManagerRole(req.user.role)) {
          return res.status(403).json({ error: "Forbidden" });
        }
        await dal.deleteTicket(id);
      } else if (resource === "messages") {
        await dal.deleteMessage(id);
      } else if (resource === "projects") {
        if (!isProjectManagerRole(req.user.role)) {
          return res.status(403).json({ error: "Forbidden" });
        }
        await dal.deleteProject(id);
      } else if (resource === "subscriptions") {
        if (!isFinanceRole(req.user.role)) {
          return res.status(403).json({ error: "Forbidden" });
        }
        await dal.deleteSubscription(id);
      } else {
        return res.status(404).json({ error: "Resource type not found" });
      }

      await logAudit(
        `DELETE_${resource.toUpperCase()}`,
        req.user.id || req.user.email,
        { resource, id },
      );

      io.emit(`delete_${resource}`, id); // Notify clients
      io.emit("dashboard_update", { resource });
      res.json({ message: "Deleted successfully" });
    } catch (error) {
      console.error(`Delete error for ${resource}:`, error);
      res.status(500).json({ error: "Delete failed" });
    }
  },
);

// 9. Notifications System
app.post(
  "/api/notifications/send",
  authenticateToken,
  authorizeAdmin,
  async (req, res) => {
    const { recipientId, title, message, type } = req.body;

    if (!title || !message) {
      return res.status(400).json({ error: "Title and message are required" });
    }

    const isBroadcast = !recipientId || recipientId === "all";
    const newNotification = await dal.createNotification({
      userId: isBroadcast ? null : recipientId,
      target: isBroadcast ? "all" : "user",
      title: xss(title),
      message: xss(message),
      readBy: [],
    });

    const payload = {
      ...newNotification,
      type: xss(type || "info"),
      recipientId: isBroadcast ? "all" : recipientId,
    };

    // Broadcast via Socket.io
    io.emit("notification", payload);

    await logAudit("SEND_NOTIFICATION", req.user.id || req.user.email, {
      recipientId: recipientId || "all",
      title: newNotification.title,
    });

    res.status(201).json(payload);
  },
);

app.get(
  "/api/notifications/history",
  authenticateToken,
  authorizeAdmin,
  async (req, res) => {
    const notifications = await dal.getAllNotifications();
    res.json(notifications.slice(0, 50));
  },
);

// --- System Settings Routes ---
app.get("/api/settings", async (req, res) => {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  try {
    const bankDetails = await dal.getSystemSetting("bank_details");
    const generalSettings = await dal.getSystemSetting("general_settings");
    res.json({
      ...(bankDetails?.value || {}),
      generalSettings: generalSettings?.value || undefined,
    });
  } catch (err) {
    console.error("Error fetching settings:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

app.put(
  "/api/admin/settings",
  authenticateToken,
  authorizeAdmin,
  async (req, res) => {
    const { bankDetails, generalSettings } = req.body;
    if (!bankDetails && !generalSettings) {
      return res.status(400).json({ error: "Missing settings payload" });
    }
    try {
      let bankValue = null;
      let generalValue = null;
      if (bankDetails) {
        const updatedBank = await dal.setSystemSetting(
          "bank_details",
          bankDetails,
        );
        bankValue = updatedBank?.value || bankDetails;
      }
      if (generalSettings) {
        const updatedGeneral = await dal.setSystemSetting(
          "general_settings",
          generalSettings,
        );
        generalValue = updatedGeneral?.value || generalSettings;
      }
      await logAudit("UPDATE_SETTINGS", req.user.id || req.user.email, {
        keys: [
          bankDetails ? "bank_details" : null,
          generalSettings ? "general_settings" : null,
        ].filter(Boolean),
      });
      res.json({
        ...(bankValue || {}),
        generalSettings: generalValue || undefined,
      });
    } catch (err) {
      console.error("Error saving settings:", err);
      res.status(500).json({ error: "Internal Server Error" });
    }
  },
);

// --- API 404 Handler ---
app.use("/api", (req, res) => {
  res.status(404).json({
    error: "Not Found",
    message: `API route not found: ${req.method} ${req.originalUrl}`,
  });
});

// --- Global Error Handler ---
app.use((err, req, res, next) => {
  const status = err.statusCode || err.status || 500;
  if (status >= 500) {
    console.error(err.stack || err);
  }
  res.status(status).json({
    error: status === 403 ? "Forbidden" : status >= 500 ? "Internal Server Error" : err.message,
    ...(process.env.NODE_ENV !== "production" || status < 500
      ? { details: err.message }
      : {}),
  });
});

// --- Start Server ---
// Only listen if NOT running on Vercel (or similar environment)
if (require.main === module) {
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

module.exports = app;
