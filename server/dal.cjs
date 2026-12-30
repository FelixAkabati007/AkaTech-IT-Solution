const dbModule = require("./db/index.cjs");
const { db } = dbModule;
const dbRead = dbModule.dbRead || db;
const withDbRetry =
  typeof dbModule.withDbRetry === "function"
    ? dbModule.withDbRetry
    : (fn) => fn();
const {
  users,
  projects,
  messages,
  notifications,
  auditLogs,
  signupProgress,
  tickets,
  subscriptions,
  invoices,
  systemSettings,
} = require("./db/schema.cjs");
const { eq, desc, and, or, notInArray, sql } = require("drizzle-orm");
const { isStaffRole } = require("./security.cjs");

let cachedHealthSize = {
  dbSize: "Unknown",
  dbUsage: 0,
  updatedAt: 0,
};

// Dashboard Stats (single-row PostgreSQL aggregates — avoids full-table transfers)
const getDashboardStats = async () => {
  const reader = dbRead || db;
  if (!reader) return null;
  try {
    const safeInvAmountSql = sql`CASE
      WHEN REGEXP_REPLACE(COALESCE(${invoices.amount}, ''), '[^0-9.]', '', 'g') ~ '^[0-9]+(\\.[0-9]+)?$'
      THEN REGEXP_REPLACE(COALESCE(${invoices.amount}, ''), '[^0-9.]', '', 'g')::double precision
      ELSE 0
    END`;

    const [
      userAgg,
      projectAgg,
      ticketAgg,
      invoiceAgg,
      subAgg,
    ] = await withDbRetry(() =>
      Promise.all([
        reader.select({ count: sql`COUNT(*)::int` }).from(users),
        reader
          .select({
            total: sql`COUNT(*)::int`,
            active: sql`COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(${projects.status}, ''))) NOT IN ('completed', 'rejected', 'declined'))::int`,
            pending: sql`COUNT(*) FILTER (WHERE COALESCE(NULLIF(LOWER(TRIM(${projects.status})), ''), 'pending') = 'pending')::int`,
            inProgress: sql`COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(${projects.status}, ''))) IN ('in-progress', 'in progress'))::int`,
            completed: sql`COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(${projects.status}, ''))) = 'completed')::int`,
            declined: sql`COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(${projects.status}, ''))) IN ('rejected', 'declined'))::int`,
          })
          .from(projects),
        reader
          .select({
            total: sql`COUNT(*)::int`,
            pending: sql`COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(${tickets.status}, ''))) NOT IN ('resolved', 'closed'))::int`,
            resolved: sql`COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(${tickets.status}, ''))) IN ('resolved', 'closed'))::int`,
          })
          .from(tickets),
        reader
          .select({
            total: sql`COUNT(*)::int`,
            paidCount: sql`COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(${invoices.status}, ''))) = 'paid')::int`,
            requestedCount: sql`COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(${invoices.status}, ''))) = 'requested')::int`,
            outstandingCount: sql`COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(${invoices.status}, ''))) NOT IN ('paid', 'cancelled'))::int`,
            totalRevenue: sql`COALESCE(SUM(${safeInvAmountSql}) FILTER (WHERE LOWER(TRIM(COALESCE(${invoices.status}, ''))) = 'paid'), 0)::double precision`,
            outstandingRevenue: sql`COALESCE(SUM(${safeInvAmountSql}) FILTER (WHERE LOWER(TRIM(COALESCE(${invoices.status}, ''))) NOT IN ('paid', 'cancelled')), 0)::double precision`,
          })
          .from(invoices),
        reader
          .select({
            total: sql`COUNT(*)::int`,
            pending: sql`COUNT(*) FILTER (WHERE COALESCE(NULLIF(LOWER(TRIM(${subscriptions.status})), ''), 'pending') = 'pending')::int`,
            active: sql`COUNT(*) FILTER (WHERE LOWER(TRIM(COALESCE(${subscriptions.status}, ''))) = 'active')::int`,
          })
          .from(subscriptions),
      ])
    );

    const u = userAgg?.[0] || {};
    const p = projectAgg?.[0] || {};
    const t = ticketAgg?.[0] || {};
    const i = invoiceAgg?.[0] || {};
    const s = subAgg?.[0] || {};

    return {
      totalUsers: Number(u.count || 0),
      activeProjects: Number(p.active || 0),
      totalProjects: Number(p.total || 0),
      pendingProjects: Number(p.pending || 0),
      inProgressProjects: Number(p.inProgress || 0),
      completedProjects: Number(p.completed || 0),
      declinedProjects: Number(p.declined || 0),
      pendingTickets: Number(t.pending || 0),
      totalTickets: Number(t.total || 0),
      resolvedTickets: Number(t.resolved || 0),
      totalRevenue: Number(i.totalRevenue || 0),
      outstandingRevenue: Number(i.outstandingRevenue || 0),
      totalInvoices: Number(i.total || 0),
      paidInvoicesCount: Number(i.paidCount || 0),
      outstandingInvoicesCount: Number(i.outstandingCount || 0),
      requestedInvoicesCount: Number(i.requestedCount || 0),
      totalSubscriptions: Number(s.total || 0),
      pendingSubscriptions: Number(s.pending || 0),
      activeSubscriptions: Number(s.active || 0),
    };
  } catch (error) {
    console.error("Error in getDashboardStats:", error);
    throw error;
  }
};

const getSyncState = async ({ userId, email, role } = {}) => {
  const reader = dbRead || db;
  if (!reader) return null;
  try {
    const isStaff = isStaffRole(role);
    const normEmail = normalizeEmail(email);

    const projectFilter = isStaff
      ? undefined
      : userId && normEmail
        ? or(eq(projects.userId, userId), sql`LOWER(TRIM(${projects.email})) = ${normEmail}`)
        : userId
          ? eq(projects.userId, userId)
          : undefined;

    const ticketFilter = isStaff
      ? undefined
      : userId && normEmail
        ? or(eq(tickets.userId, userId), sql`LOWER(TRIM(${tickets.userEmail})) = ${normEmail}`)
        : userId
          ? eq(tickets.userId, userId)
          : undefined;

    const invoiceFilter = isStaff ? undefined : userId ? eq(invoices.userId, userId) : undefined;
    const subFilter = isStaff ? undefined : userId ? eq(subscriptions.userId, userId) : undefined;

    const notifConds = [eq(notifications.target, "all")];
    if (userId) notifConds.push(eq(notifications.userId, userId));
    if (isStaff) notifConds.push(eq(notifications.target, "admin"));

    const selectStatusAgg = (table, filter) => {
      const q = reader
        .select({
          cnt: sql`COUNT(*)::int`,
          maxMs: sql`COALESCE(ROUND(EXTRACT(EPOCH FROM MAX(COALESCE(${table.updatedAt}, ${table.createdAt}))) * 1000), 0)::text`,
          statuses: sql`COALESCE(STRING_AGG(COALESCE(${table.status}, ''), ',' ORDER BY COALESCE(${table.status}, '')), '')`,
        })
        .from(table);
      return filter ? q.where(filter) : q;
    };

    const selectTsAgg = (table, tsCol, filter) => {
      const q = reader
        .select({
          cnt: sql`COUNT(*)::int`,
          maxMs: sql`COALESCE(ROUND(EXTRACT(EPOCH FROM MAX(${tsCol})) * 1000), 0)::text`,
        })
        .from(table);
      return filter ? q.where(filter) : q;
    };

    const [projAgg, invAgg, subAgg, tickAgg, notifRows, userAgg, msgAgg, optAgg] =
      await withDbRetry(() =>
        Promise.all([
          selectStatusAgg(projects, projectFilter),
          selectStatusAgg(invoices, invoiceFilter),
          selectStatusAgg(subscriptions, subFilter),
          selectStatusAgg(tickets, ticketFilter),
          reader
            .select()
            .from(notifications)
            .where(or(...notifConds))
            .orderBy(desc(notifications.createdAt))
            .limit(1),
          isStaff
            ? selectTsAgg(users, sql`COALESCE(${users.updatedAt}, ${users.createdAt})`)
            : Promise.resolve([{ cnt: 0, maxMs: "0" }]),
          isStaff
            ? selectTsAgg(messages, messages.createdAt)
            : Promise.resolve([{ cnt: 0, maxMs: "0" }]),
          selectTsAgg(systemSettings, systemSettings.updatedAt, eq(systemSettings.key, "project_options")),
        ])
      );

    const latestNotification = notifRows[0] || null;
    const notifSig = latestNotification
      ? `${latestNotification.id}:${new Date(latestNotification.createdAt || 0).getTime()}`
      : "none";

    const sigStatus = (rows) => {
      const row = rows?.[0] || {};
      return `${Number(row.cnt || 0)}:${row.maxMs || "0"}:${row.statuses || ""}`;
    };

    const sigSimple = (rows) => {
      const row = rows?.[0] || {};
      return `${Number(row.cnt || 0)}:${row.maxMs || "0"}`;
    };

    const parts = {
      projects: sigStatus(projAgg),
      invoices: sigStatus(invAgg),
      subscriptions: sigStatus(subAgg),
      tickets: sigStatus(tickAgg),
      users: sigSimple(userAgg),
      messages: sigSimple(msgAgg),
      options: sigSimple(optAgg),
    };

    const version = `p(${parts.projects})|i(${parts.invoices})|s(${parts.subscriptions})|t(${parts.tickets})|u(${parts.users})|m(${parts.messages})|o(${parts.options})|n(${notifSig})`;

    return {
      version,
      parts,
      latestNotification,
    };
  } catch (error) {
    console.error("Error in getSyncState:", error);
    return null;
  }
};
const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

const getUserByEmail = async (email) => {
  if (!db) return null;
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const result = await db
    .select()
    .from(users)
    .where(sql`LOWER(TRIM(${users.email})) = ${normalized}`);
  return result[0];
};

const getUserByGoogleId = async (googleId) => {
  if (!db || !googleId) return null;
  const result = await db
    .select()
    .from(users)
    .where(eq(users.googleId, String(googleId)));
  return result[0];
};

const getUserById = async (id) => {
  if (!db) return null;
  const result = await db.select().from(users).where(eq(users.id, id));
  return result[0];
};

const createUser = async (userData) => {
  if (!db) return null;
  const normalizedData = {
    ...userData,
    ...(userData.email ? { email: normalizeEmail(userData.email) } : {}),
  };
  const result = await db.insert(users).values(normalizedData).returning();
  return result[0];
};

const getAllUsers = async () => {
  const reader = dbRead || db;
  if (!reader) return [];
  return await withDbRetry(() => reader.select().from(users));
};

const getClients = async () => {
  const reader = dbRead || db;
  if (!reader) return [];
  return await withDbRetry(() =>
    reader.select().from(users).where(eq(users.role, "client"))
  );
};

// Projects
const createProject = async (projectData) => {
  if (!db) return null;
  const result = await db.insert(projects).values(projectData).returning();
  return result[0];
};

const getAllProjects = async () => {
  const reader = dbRead || db;
  if (!reader) return [];
  return await withDbRetry(() =>
    reader.select().from(projects).orderBy(desc(projects.createdAt))
  );
};

const getProjectsByEmail = async (email) => {
  const reader = dbRead || db;
  if (!reader) return [];
  return await withDbRetry(() =>
    reader.select().from(projects).where(eq(projects.email, email))
  );
};

const getProjectsForUser = async ({ userId, email }) => {
  const reader = dbRead || db;
  if (!reader) return [];

  const conditions = [];
  if (userId) conditions.push(eq(projects.userId, userId));
  if (email) conditions.push(eq(projects.email, email));

  if (conditions.length === 0) return [];

  return await withDbRetry(() =>
    reader
      .select()
      .from(projects)
      .where(or(...conditions))
      .orderBy(desc(projects.createdAt))
  );
};

// Messages
const createMessage = async (messageData) => {
  if (!db) return null;
  const result = await db.insert(messages).values(messageData).returning();
  return result[0];
};

const getAllMessages = async () => {
  const reader = dbRead || db;
  if (!reader) return [];
  return await withDbRetry(() =>
    reader.select().from(messages).orderBy(desc(messages.createdAt))
  );
};

const deleteMessage = async (id) => {
  if (!db) return;
  await db.delete(messages).where(eq(messages.id, id));
};

// Notifications
const createNotification = async (notifData) => {
  if (!db) return null;
  const result = await db.insert(notifications).values(notifData).returning();
  return result[0];
};

const getNotificationsByUserId = async (userId, role, limit = 50) => {
  const reader = dbRead || db;
  if (!reader) return [];
  const conditions = [
    eq(notifications.userId, userId),
    eq(notifications.target, "all"),
  ];
  if (isStaffRole(role)) {
    conditions.push(eq(notifications.target, "admin"));
  }

  return await withDbRetry(() =>
    reader
      .select()
      .from(notifications)
      .where(or(...conditions))
      .orderBy(desc(notifications.createdAt))
      .limit(limit)
  );
};

// Audit Logs
const createAuditLog = async (logData) => {
  if (!db) return null;
  await db.insert(auditLogs).values(logData);
};

const getAllAuditLogs = async (limit = 200) => {
  const reader = dbRead || db;
  if (!reader) return [];
  return await withDbRetry(() =>
    reader
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit)
  );
};

// Signup Progress
const upsertSignupProgress = async (email, data, step) => {
  if (!db) return null;
  const existing = await db
    .select()
    .from(signupProgress)
    .where(eq(signupProgress.email, email));
  if (existing.length > 0) {
    const result = await db
      .update(signupProgress)
      .set({ data, step, updatedAt: new Date() })
      .where(eq(signupProgress.email, email))
      .returning();
    return result[0];
  } else {
    const result = await db
      .insert(signupProgress)
      .values({ email, data, step })
      .returning();
    return result[0];
  }
};

const getSignupProgress = async (email) => {
  if (!db) return null;
  const result = await db
    .select()
    .from(signupProgress)
    .where(eq(signupProgress.email, email));
  return result[0];
};

// System Settings
const getSystemSetting = async (key) => {
  if (!db) return null;
  const result = await db
    .select()
    .from(systemSettings)
    .where(eq(systemSettings.key, key));
  return result[0];
};

const setSystemSetting = async (key, value) => {
  if (!db) return null;
  const existing = await getSystemSetting(key);
  if (existing) {
    const result = await db
      .update(systemSettings)
      .set({ value, updatedAt: new Date() })
      .where(eq(systemSettings.key, key))
      .returning();
    return result[0];
  } else {
    const result = await db
      .insert(systemSettings)
      .values({ key, value })
      .returning();
    return result[0];
  }
};

module.exports = {
  getUserByEmail,
  getUserByGoogleId,
  getUserById,
  createUser,
  updateUser: async (id, data) => {
    if (!db) return null;
    const result = await db
      .update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return result[0];
  },
  deleteUser: async (id) => {
    if (!db) return null;
    const result = await db
      .delete(users)
      .where(eq(users.id, id))
      .returning();
    return result[0] || null;
  },
  getAllUsers,
  getClients,
  createProject,
  getAllProjects,
  getProjectById: async (id) => {
    if (!db) return null;
    const result = await db.select().from(projects).where(eq(projects.id, id));
    return result[0];
  },
  getProjectsByEmail,
  getProjectsForUser,
  updateProject: async (id, data) => {
    if (!db) return null;
    const result = await db
      .update(projects)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(projects.id, id))
      .returning();
    return result[0];
  },
  deleteProject: async (id) => {
    if (!db) return;
    await db.delete(projects).where(eq(projects.id, id));
  },

  // Messages
  createMessage,
  getAllMessages,
  deleteMessage,
  updateMessage: async (id, data) => {
    if (!db) return null;
    const result = await db
      .update(messages)
      .set({ ...data }) // messages doesn't have updatedAt
      .where(eq(messages.id, id))
      .returning();
    return result[0];
  },

  // Notifications
  createNotification,
  getNotificationsByUserId,
  getAllNotifications: async () => {
    if (!db) return [];
    return await db
      .select()
      .from(notifications)
      .orderBy(desc(notifications.createdAt));
  },

  // Audit Logs
  createAuditLog,
  getAllAuditLogs,
  upsertSignupProgress,
  getSignupProgress,

  // Notifications (continued)
  markNotificationRead: async (id, userId) => {
    if (!db) return;
    const notif = await db
      .select()
      .from(notifications)
      .where(eq(notifications.id, id))
      .then((res) => res[0]);
    if (!notif) return;

    if (notif.target === "all" || notif.target === "admin") {
      const readBy = notif.readBy || [];
      if (!readBy.includes(userId)) {
        await db
          .update(notifications)
          .set({ readBy: [...readBy, userId] })
          .where(eq(notifications.id, id));
      }
    } else {
      await db
        .update(notifications)
        .set({ read: true })
        .where(eq(notifications.id, id));
    }
  },

  markAllNotificationsRead: async (userId) => {
    if (!db) return;

    // 1. Mark user-specific notifications
    await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.userId, userId));

    // 2. Mark system-wide (and staff-wide if staff) notifications
    const reader = await db
      .select({ role: users.role })
      .from(users)
      .where(eq(users.id, userId))
      .then((res) => res[0]);

    const targets = isStaffRole(reader?.role)
      ? [eq(notifications.target, "all"), eq(notifications.target, "admin")]
      : [eq(notifications.target, "all")];

    const allNotifs = await db
      .select()
      .from(notifications)
      .where(or(...targets));

    for (const notif of allNotifs) {
      const readBy = notif.readBy || [];
      if (!readBy.includes(userId)) {
        await db
          .update(notifications)
          .set({ readBy: [...readBy, userId] })
          .where(eq(notifications.id, notif.id));
      }
    }
  },

  // Tickets
  createTicket: async (ticketData) => {
    if (!db) return null;
    const result = await db.insert(tickets).values(ticketData).returning();
    return result[0];
  },

  getAllTickets: async () => {
    if (!db) return [];
    return await db.select().from(tickets).orderBy(desc(tickets.createdAt));
  },

  getTicketsByEmail: async (email) => {
    if (!db) return [];
    return await db
      .select()
      .from(tickets)
      .where(eq(tickets.userEmail, email))
      .orderBy(desc(tickets.createdAt));
  },

  getTicketsForUser: async ({ userId, email }) => {
    if (!db) return [];

    const conditions = [];
    if (userId) conditions.push(eq(tickets.userId, userId));
    if (email) conditions.push(eq(tickets.userEmail, email));

    if (conditions.length === 0) return [];

    return await db
      .select()
      .from(tickets)
      .where(or(...conditions))
      .orderBy(desc(tickets.createdAt));
  },

  getTicketById: async (id) => {
    if (!db) return null;
    const result = await db.select().from(tickets).where(eq(tickets.id, id));
    return result[0];
  },

  updateTicket: async (id, data) => {
    if (!db) return null;
    const result = await db
      .update(tickets)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(tickets.id, id))
      .returning();
    return result[0];
  },

  deleteTicket: async (id) => {
    if (!db) return;
    await db.delete(tickets).where(eq(tickets.id, id));
  },

  // Subscriptions
  createSubscription: async (subData) => {
    if (!db) return null;
    const result = await db.insert(subscriptions).values(subData).returning();
    return result[0];
  },

  getAllSubscriptions: async () => {
    if (!db) return [];
    return await db
      .select()
      .from(subscriptions)
      .orderBy(desc(subscriptions.createdAt));
  },

  getSubscriptionsByUserId: async (userId) => {
    if (!db) return [];
    return await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .orderBy(desc(subscriptions.createdAt));
  },

  getSubscriptionById: async (id) => {
    if (!db) return null;
    const result = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, id));
    return result[0];
  },

  updateSubscription: async (id, data) => {
    if (!db) return null;
    const result = await db
      .update(subscriptions)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(subscriptions.id, id))
      .returning();
    return result[0];
  },

  deleteSubscription: async (id) => {
    if (!db) return;
    await db.delete(subscriptions).where(eq(subscriptions.id, id));
  },

  // Invoices
  createInvoice: async (invoiceData) => {
    if (!db) return null;
    const result = await db.insert(invoices).values(invoiceData).returning();
    return result[0];
  },

  getAllInvoices: async () => {
    if (!db) return [];
    return await db.select().from(invoices).orderBy(desc(invoices.createdAt));
  },

  getInvoicesByUserId: async (userId) => {
    if (!db) return [];
    return await withDbRetry(() =>
      db
        .select()
        .from(invoices)
        .where(eq(invoices.userId, userId))
        .orderBy(desc(invoices.createdAt))
    );
  },

  getInvoiceByReference: async (reference) => {
    if (!db) return null;
    const result = await withDbRetry(() =>
      db
        .select()
        .from(invoices)
        .where(eq(invoices.referenceNumber, reference))
    );
    return result[0];
  },

  getInvoiceById: async (id) => {
    if (!db) return null;
    const result = await withDbRetry(() =>
      db.select().from(invoices).where(eq(invoices.id, id))
    );
    return result[0];
  },

  updateInvoice: async (id, data) => {
    if (!db) return null;
    const result = await db
      .update(invoices)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(invoices.id, id))
      .returning();
    return result[0];
  },

  deleteInvoice: async (id) => {
    if (!db) return;
    await db.delete(invoices).where(eq(invoices.id, id));
  },

  // Email Verifications & Progress
  upsertSignupProgress,
  getSignupProgress,

  // Audit Logs
  createAuditLog,
  getAllAuditLogs,
  getSystemSetting,
  setSystemSetting,
  getDashboardStats,
  getSyncState,

  // System Health
  getSystemHealth: async () => {
    if (!db) return null;
    try {
      const start = Date.now();
      await withDbRetry(() => db.execute(sql`SELECT 1`), {
        maxRetries: 2,
        baseDelayMs: 200,
      });
      const latency = Date.now() - start;

      const now = Date.now();
      if (now - cachedHealthSize.updatedAt > 5 * 60 * 1000) {
        try {
          const sizeResult = await db.execute(
            sql`SELECT pg_size_pretty(pg_database_size(current_database())) as size, pg_database_size(current_database()) as raw_size`
          );
          const sizeRow = (sizeResult?.rows || sizeResult)?.[0];
          const dbSize = sizeRow?.size || "Unknown";
          const rawSize = parseInt(sizeRow?.raw_size || 0);
          const limit = 500 * 1024 * 1024; // 500MB
          const dbUsage = Math.min(Math.round((rawSize / limit) * 100), 100);
          cachedHealthSize = { dbSize, dbUsage, updatedAt: now };
        } catch (sizeErr) {
          console.warn(
            "Health size lookup skipped:",
            sizeErr?.message || sizeErr
          );
        }
      }

      return {
        status: "healthy",
        latency,
        dbSize: cachedHealthSize.dbSize,
        dbUsage: cachedHealthSize.dbUsage,
      };
    } catch (error) {
      console.error("Health Check Error:", error);
      return {
        status: "unhealthy",
        error: error.message,
        dbUsage: 0,
      };
    }
  },

  warmDatabase: async () => {
    if (!db) return { status: "unconfigured", warmed: false };
    try {
      const start = Date.now();
      await withDbRetry(() => db.execute(sql`SELECT 1`), {
        maxRetries: 2,
        baseDelayMs: 150,
      });
      return {
        status: "warm",
        warmed: true,
        latency: Date.now() - start,
      };
    } catch (error) {
      return {
        status: "unavailable",
        warmed: false,
        error: error.message,
      };
    }
  },
};
