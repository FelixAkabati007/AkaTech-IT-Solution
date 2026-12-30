// @vitest-environment node
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET =
  process.env.JWT_SECRET || "test-jwt-secret-key-at-least-32-chars";
process.env.DATA_ENCRYPTION_KEY =
  process.env.DATA_ENCRYPTION_KEY ||
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
process.env.NODE_ENV = "test";

const INV_1_UUID = "11111111-1111-4111-8111-111111111111";
const INV_2_UUID = "22222222-2222-4222-8222-222222222222";

// Stateful in-memory DAL store backing mocked ./dal.cjs
const store = {
  users: [],
  projects: [],
  invoices: [],
  tickets: [],
  subscriptions: [],
  messages: [],
  notifications: [],
  auditLogs: [],
  settings: {},
  signups: [],
};

function resetStore() {
  store.users = [
    {
      id: "user-client-1",
      name: "Client One",
      email: "client1@example.com",
      role: "client",
      phone: "0240000001",
      company: "Client One Ltd",
      passwordHash: "hashed",
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
    {
      id: "user-client-2",
      name: "Client Two",
      email: "client2@example.com",
      role: "client",
      phone: "0240000002",
      company: "Client Two Ltd",
      passwordHash: "hashed",
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
    {
      id: "user-finance-1",
      name: "Finance Officer",
      email: "finance@akatech.com",
      role: "finance",
      passwordHash: "hashed",
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
    {
      id: "user-pm-1",
      name: "Project Manager",
      email: "pm@akatech.com",
      role: "project_manager",
      passwordHash: "hashed",
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
    {
      id: "user-admin-1",
      name: "Admin User",
      email: "admin@akatech.com",
      role: "admin",
      passwordHash: "hashed",
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
    {
      id: "user-super-1",
      name: "Super Admin",
      email: "super@akatech.com",
      role: "super_admin",
      passwordHash: "hashed",
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
  ];
  store.projects = [
    {
      id: "proj-1",
      userId: "user-client-1",
      name: "Client One Portal",
      plan: "Business Pro",
      status: "in-progress",
      notes: "Initial project scope",
      createdAt: new Date("2026-01-05T00:00:00Z"),
    },
  ];
  store.invoices = [
    {
      id: INV_1_UUID,
      referenceNumber: "INV-1001",
      userId: "user-client-1",
      projectId: "proj-1",
      amount: "1500.00",
      status: "sent",
      description: "Phase 1 milestone",
      dueDate: new Date("2026-02-01T00:00:00Z"),
      createdAt: new Date("2026-01-10T00:00:00Z"),
    },
    {
      id: INV_2_UUID,
      referenceNumber: "INV-1002",
      userId: "user-client-1",
      projectId: "proj-1",
      amount: "500.00",
      status: "paid",
      description: "Initial deposit",
      dueDate: new Date("2026-01-15T00:00:00Z"),
      createdAt: new Date("2026-01-05T00:00:00Z"),
    },
  ];
  store.tickets = [
    {
      id: "ticket-1",
      userId: "user-client-1",
      userEmail: "client1@example.com",
      userName: "Client One",
      subject: "Need SSL update",
      priority: "High",
      status: "open",
      message: "Please renew SSL",
      responses: [],
      createdAt: new Date("2026-01-10T00:00:00Z"),
    },
  ];
  store.subscriptions = [
    {
      id: "sub-1",
      userId: "user-client-1",
      userEmail: "client1@example.com",
      userName: "Client One",
      plan: "Business Pro",
      status: "pending",
      amount: "3500",
      createdAt: new Date("2026-01-12T00:00:00Z"),
    },
    {
      id: "sub-2",
      userId: "user-client-2",
      userEmail: "client2@example.com",
      userName: "Client Two",
      plan: "Essential Growth",
      status: "active",
      amount: "2000",
      createdAt: new Date("2026-01-12T00:00:00Z"),
    },
  ];
  store.messages = [];
  store.notifications = [];
  store.auditLogs = [
    {
      id: "log-1",
      action: "SYSTEM_INIT",
      performedBy: "admin@akatech.com",
      details: { ok: true },
      createdAt: new Date("2026-01-01T00:00:00Z"),
    },
  ];
  store.settings = {
    bankName: "GCB Bank",
    accountName: "AkaTech IT Solution",
  };
  store.signups = [];
}

let server;
let baseUrl;

function signRoleToken(roleKey) {
  const userMap = {
    client: store.users[0],
    client2: store.users[1],
    finance: store.users[2],
    project_manager: store.users[3],
    admin: store.users[4],
    super_admin: store.users[5],
  };
  const user = userMap[roleKey];
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );
}

async function api(path, { method = "GET", role, token, body, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  if (body !== undefined && !reqHeaders["Content-Type"]) {
    reqHeaders["Content-Type"] = "application/json";
  }
  const authToken = token || (role ? signRoleToken(role) : null);
  if (authToken) {
    reqHeaders.Cookie = `auth_token=${authToken}`;
    reqHeaders.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await res.json().catch(() => null)
    : await res.text().catch(() => "");

  return { status: res.status, ok: res.ok, data, headers: res.headers };
}

beforeAll(async () => {
  resetStore();

  const dalPath = require.resolve("./dal.cjs");
  const realDal = require(dalPath);

  const mockDal = {};
  for (const key of Object.keys(realDal)) {
    mockDal[key] = vi.fn(async () => []);
  }

  Object.assign(mockDal, {
    getAllUsers: vi.fn(async () => [...store.users]),
    getClients: vi.fn(async () =>
      store.users.filter((u) => String(u.role).toLowerCase() === "client")
    ),
    getUserById: vi.fn(async (id) => store.users.find((u) => u.id === id) || null),
    getUserByEmail: vi.fn(
      async (email) =>
        store.users.find(
          (u) => u.email.toLowerCase() === String(email).trim().toLowerCase()
        ) || null
    ),
    getUserByGoogleId: vi.fn(
      async (googleId) =>
        store.users.find(
          (u) => u.googleId && String(u.googleId) === String(googleId)
        ) || null
    ),
    createUser: vi.fn(async (data) => {
      const created = {
        id: data.id || `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        ...data,
        email: data.email ? String(data.email).trim().toLowerCase() : data.email,
      };
      store.users.push(created);
      return created;
    }),
    updateUser: vi.fn(async (id, patch) => {
      const idx = store.users.findIndex((u) => u.id === id);
      if (idx === -1) return null;
      store.users[idx] = { ...store.users[idx], ...patch };
      return store.users[idx];
    }),
    deleteUser: vi.fn(async (id) => {
      const idx = store.users.findIndex((u) => u.id === id);
      if (idx === -1) return false;
      store.users.splice(idx, 1);
      return true;
    }),

    getAllProjects: vi.fn(async () => [...store.projects]),
    getProjectsByUserId: vi.fn(async (userId) =>
      store.projects.filter((p) => p.userId === userId)
    ),
    getProjectsForUser: vi.fn(async ({ userId }) =>
      store.projects.filter((p) => p.userId === userId)
    ),
    getProjectById: vi.fn(
      async (id) => store.projects.find((p) => p.id === id) || null
    ),
    createProject: vi.fn(async (data) => {
      const created = { id: data.id || `proj-${Date.now()}`, ...data };
      store.projects.push(created);
      return created;
    }),
    updateProject: vi.fn(async (id, patch) => {
      const idx = store.projects.findIndex((p) => p.id === id);
      if (idx === -1) return null;
      store.projects[idx] = { ...store.projects[idx], ...patch };
      return store.projects[idx];
    }),
    deleteProject: vi.fn(async (id) => {
      const idx = store.projects.findIndex((p) => p.id === id);
      if (idx === -1) return false;
      store.projects.splice(idx, 1);
      return true;
    }),

    getAllInvoices: vi.fn(async () => [...store.invoices]),
    getInvoices: vi.fn(async () => [...store.invoices]),
    getInvoicesByUserId: vi.fn(async (userId) =>
      store.invoices.filter((i) => i.userId === userId)
    ),
    getInvoiceById: vi.fn(
      async (id) =>
        store.invoices.find((i) => i.id === id || i.referenceNumber === id) ||
        null
    ),
    getInvoiceByReference: vi.fn(
      async (ref) =>
        store.invoices.find((i) => i.referenceNumber === ref || i.id === ref) ||
        null
    ),
    createInvoice: vi.fn(async (data) => {
      const created = {
        id: data.id || `33333333-3333-4333-8333-${String(Date.now()).slice(-12)}`,
        referenceNumber: data.referenceNumber || `INV-${Date.now()}`,
        createdAt: new Date(),
        ...data,
      };
      store.invoices.push(created);
      return created;
    }),
    updateInvoice: vi.fn(async (id, patch) => {
      const idx = store.invoices.findIndex(
        (i) => i.id === id || i.referenceNumber === id
      );
      if (idx === -1) return null;
      store.invoices[idx] = { ...store.invoices[idx], ...patch };
      return store.invoices[idx];
    }),
    deleteInvoice: vi.fn(async (id) => {
      const idx = store.invoices.findIndex(
        (i) => i.id === id || i.referenceNumber === id
      );
      if (idx === -1) return false;
      store.invoices.splice(idx, 1);
      return true;
    }),

    getAllTickets: vi.fn(async () => [...store.tickets]),
    getTicketsByEmail: vi.fn(async (email) =>
      store.tickets.filter(
        (t) => t.userEmail.toLowerCase() === String(email).toLowerCase()
      )
    ),
    getTicketsForUser: vi.fn(async ({ userId, email }) =>
      store.tickets.filter(
        (t) =>
          t.userId === userId ||
          (email && t.userEmail.toLowerCase() === String(email).toLowerCase())
      )
    ),
    getTicketById: vi.fn(
      async (id) => store.tickets.find((t) => t.id === id) || null
    ),
    createTicket: vi.fn(async (data) => {
      const created = {
        id: data.id || `ticket-${Date.now()}`,
        createdAt: new Date(),
        responses: [],
        ...data,
      };
      store.tickets.push(created);
      return created;
    }),
    updateTicket: vi.fn(async (id, patch) => {
      const idx = store.tickets.findIndex((t) => t.id === id);
      if (idx === -1) return null;
      store.tickets[idx] = { ...store.tickets[idx], ...patch };
      return store.tickets[idx];
    }),

    getAllSubscriptions: vi.fn(async () => [...store.subscriptions]),
    getSubscriptions: vi.fn(async () => [...store.subscriptions]),
    getSubscriptionsByUserId: vi.fn(async (userId, email) =>
      store.subscriptions.filter(
        (s) =>
          s.userId === userId ||
          (email &&
            s.userEmail &&
            s.userEmail.toLowerCase() === String(email).toLowerCase())
      )
    ),
    getSubscriptionsForUser: vi.fn(async ({ userId, email }) =>
      store.subscriptions.filter(
        (s) =>
          s.userId === userId ||
          (email &&
            s.userEmail &&
            s.userEmail.toLowerCase() === String(email).toLowerCase())
      )
    ),
    getSubscriptionById: vi.fn(
      async (id) => store.subscriptions.find((s) => s.id === id) || null
    ),
    createSubscription: vi.fn(async (data) => {
      const created = {
        id: data.id || `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date(),
        ...data,
      };
      store.subscriptions.push(created);
      return created;
    }),
    updateSubscription: vi.fn(async (id, patch) => {
      const idx = store.subscriptions.findIndex((s) => s.id === id);
      if (idx === -1) return null;
      store.subscriptions[idx] = { ...store.subscriptions[idx], ...patch };
      return store.subscriptions[idx];
    }),
    deleteSubscription: vi.fn(async (id) => {
      const idx = store.subscriptions.findIndex((s) => s.id === id);
      if (idx === -1) return false;
      store.subscriptions.splice(idx, 1);
      return true;
    }),

    deleteTicket: vi.fn(async (id) => {
      const idx = store.tickets.findIndex((t) => t.id === id);
      if (idx === -1) return false;
      store.tickets.splice(idx, 1);
      return true;
    }),
    getAllMessages: vi.fn(async () => [...store.messages]),
    createMessage: vi.fn(async (data) => {
      const msg = { id: `msg-${Date.now()}`, createdAt: new Date(), ...data };
      store.messages.push(msg);
      return msg;
    }),
    getNotificationsByUserId: vi.fn(async () => [...store.notifications]),
    createNotification: vi.fn(async (data) => {
      const n = { id: `notif-${Date.now()}`, createdAt: new Date(), ...data };
      store.notifications.push(n);
      return n;
    }),
    getAllAuditLogs: vi.fn(async () => [...store.auditLogs]),
    getAuditLogs: vi.fn(async () => [...store.auditLogs]),
    createAuditLog: vi.fn(async (data) => {
      const log = { id: `log-${Date.now()}`, createdAt: new Date(), ...data };
      store.auditLogs.push(log);
      return log;
    }),
    getSettings: vi.fn(async () => ({ ...store.settings })),
    updateSettings: vi.fn(async (patch) => {
      store.settings = { ...store.settings, ...patch };
      return store.settings;
    }),
    getDashboardStats: vi.fn(async () => ({
      totalUsers: store.users.length,
      activeProjects: store.projects.length,
      totalRevenue: 500,
      outstandingRevenue: 1500,
      pendingTickets: 1,
    })),
    getSyncState: vi.fn(async () => ({
      version: `p(${store.projects.length})|i(${store.invoices.length})|s(${store.subscriptions.length})|t(${store.tickets.length})`,
      latestNotification:
        store.notifications[store.notifications.length - 1] || null,
    })),
    getSystemHealth: vi.fn(async () => ({
      status: "healthy",
      latency: 4,
      dbSize: "8 MB",
      dbUsage: 2,
    })),
    warmDatabase: vi.fn(async () => ({
      status: "warm",
      warmed: true,
      latency: 3,
    })),
    upsertSignupProgress: vi.fn(async (email, data, status = "draft") => {
      const record = {
        email,
        data,
        status,
        updatedAt: new Date(),
      };
      const idx = store.signups.findIndex(
        (s) => s.email.toLowerCase() === String(email).toLowerCase()
      );
      if (idx >= 0) {
        store.signups[idx] = record;
      } else {
        store.signups.push(record);
      }
      return record;
    }),
    getSignupProgress: vi.fn(
      async (email) =>
        store.signups.find(
          (s) => s.email.toLowerCase() === String(email).toLowerCase()
        ) || null
    ),
    getSignupByEmail: vi.fn(
      async (email) =>
        store.signups.find(
          (s) => s.email.toLowerCase() === String(email).toLowerCase()
        ) || null
    ),
  });

  require.cache[dalPath].exports = mockDal;

  const emailPath = require.resolve("./emailService.cjs");
  require(emailPath);
  require.cache[emailPath].exports = {
    sendEmail: vi.fn(async () => ({ success: true })),
    sendLoginNotification: vi.fn(async () => ({ success: true })),
    sendInvoiceEmail: vi.fn(async () => ({ success: true })),
    sendWelcomeEmail: vi.fn(async () => ({ success: true })),
    sendAdminNotification: vi.fn(async () => ({ success: true })),
  };

  const app = require("./server.cjs");
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

beforeEach(() => {
  resetStore();
});

describe("Cross-Role RBAC & Workflow API", () => {
  describe("Staff & Admin access matrix", () => {
    it("blocks guests (401) and clients (403) from staff endpoints", async () => {
      const guestClients = await api("/api/admin/clients");
      expect(guestClients.status).toBe(401);

      const clientClients = await api("/api/admin/clients", { role: "client" });
      expect(clientClients.status).toBe(403);

      const clientStats = await api("/api/admin/stats", { role: "client" });
      expect(clientStats.status).toBe(403);
    });

    it("allows finance, project_manager, admin, and super_admin to read /api/admin/clients and /api/admin/stats", async () => {
      for (const role of ["finance", "project_manager", "admin", "super_admin"]) {
        const res = await api("/api/admin/clients", { role });
        expect(res.status).toBe(200);
        expect(Array.isArray(res.data)).toBe(true);

        const statsRes = await api("/api/admin/stats", { role });
        expect(statsRes.status).toBe(200);
      }
    });

    it("restricts audit logs and user management strictly to admin/super_admin", async () => {
      for (const role of ["client", "finance", "project_manager"]) {
        const logs = await api("/api/admin/audit-logs", { role });
        expect(logs.status).toBe(403);

        const legacyLogs = await api("/api/audit-logs", { role });
        expect(legacyLogs.status).toBe(403);

        const editUser = await api("/api/users/user-client-1", {
          method: "PUT",
          role,
          body: { name: "Tampered" },
        });
        expect(editUser.status).toBe(403);

        const delUser = await api("/api/users/user-client-1", {
          method: "DELETE",
          role,
        });
        expect(delUser.status).toBe(403);
      }

      const adminLogs = await api("/api/admin/audit-logs", { role: "admin" });
      expect(adminLogs.status).toBe(200);

      const updateRes = await api("/api/users/user-client-1", {
        method: "PUT",
        role: "admin",
        body: { name: "Updated Client Name", role: "client" },
      });
      expect(updateRes.status).toBe(200);
      expect(updateRes.data.user.name).toBe("Updated Client Name");

      const selfDelete = await api("/api/users/user-admin-1", {
        method: "DELETE",
        role: "admin",
      });
      expect(selfDelete.status).toBe(400);

      const deleteClient = await api("/api/users/user-client-2", {
        method: "DELETE",
        role: "super_admin",
      });
      expect(deleteClient.status).toBe(200);
    });
  });

  describe("Project & Ticket RBAC", () => {
    it("allows project_manager and admin on project/ticket routes while blocking finance and client", async () => {
      for (const blockedRole of ["client", "finance"]) {
        expect(
          (await api("/api/admin/projects", { role: blockedRole })).status
        ).toBe(403);
        expect(
          (await api("/api/projects", { role: blockedRole })).status
        ).toBe(403);
        expect(
          (await api("/api/tickets", { role: blockedRole })).status
        ).toBe(403);
      }

      for (const allowedRole of ["project_manager", "admin", "super_admin"]) {
        expect(
          (await api("/api/admin/projects", { role: allowedRole })).status
        ).toBe(200);
        expect(
          (await api("/api/tickets", { role: allowedRole })).status
        ).toBe(200);
      }
    });

    it("requires authentication on POST /api/tickets and lets clients submit tickets", async () => {
      const guestTicket = await api("/api/tickets", {
        method: "POST",
        body: { subject: "Anon", message: "Help" },
      });
      expect(guestTicket.status).toBe(401);

      const clientTicket = await api("/api/tickets", {
        method: "POST",
        role: "client",
        body: {
          subject: "Portal slow",
          priority: "High",
          message: "Dashboard takes 10s",
        },
      });
      expect([200, 201]).toContain(clientTicket.status);
    });
  });

  describe("Finance & Subscription workflows", () => {
    it("allows finance and admin on billing/subscription endpoints while blocking project_manager and client", async () => {
      for (const blockedRole of ["client", "project_manager"]) {
        expect(
          (await api("/api/subscriptions", { role: blockedRole })).status
        ).toBe(403);
        expect(
          (await api("/api/admin/invoices", { role: blockedRole })).status
        ).toBe(403);
        expect(
          (await api("/api/subscriptions/export", { role: blockedRole })).status
        ).toBe(403);
      }

      for (const allowedRole of ["finance", "admin", "super_admin"]) {
        expect(
          (await api("/api/subscriptions", { role: allowedRole })).status
        ).toBe(200);
        expect(
          (await api("/api/admin/invoices", { role: allowedRole })).status
        ).toBe(200);
      }
    });

    it("scopes GET /api/client/subscriptions strictly to the logged-in client", async () => {
      const res = await api("/api/client/subscriptions", { role: "client" });
      expect(res.status).toBe(200);
      expect(Array.isArray(res.data)).toBe(true);
      expect(res.data).toHaveLength(1);
      expect(res.data[0].userId).toBe("user-client-1");
    });

    it("allows finance to approve a pending subscription and generate an invoice", async () => {
      const approveRes = await api("/api/subscriptions/sub-1/action", {
        method: "PATCH",
        role: "finance",
        body: { action: "approve" },
      });
      expect(approveRes.status).toBe(200);
      expect(store.subscriptions.find((s) => s.id === "sub-1")?.status).toBe(
        "active"
      );

      const genRes = await api("/api/invoices/generate", {
        method: "POST",
        role: "finance",
        body: {
          userId: "user-client-1",
          projectId: "proj-1",
          items: [{ description: "Milestone 2", quantity: 1, price: 2200 }],
          amount: 2200,
          dueDate: "2026-03-01",
          description: "Milestone 2",
        },
      });
      expect([200, 201]).toContain(genRes.status);
    });
  });

  describe("Client profile, invoice payment & signup protection", () => {
    it("allows client to update own profile via PATCH /api/auth/profile", async () => {
      const res = await api("/api/auth/profile", {
        method: "PATCH",
        role: "client",
        body: { name: "Client One Updated", phone: "0249999999" },
      });
      expect(res.status).toBe(200);
      expect(res.data.user.name).toBe("Client One Updated");
      expect(res.data.user.passwordHash).toBeUndefined();
    });

    it("enforces invoice ownership and prevents double payment on POST /api/client/invoices/:id/pay", async () => {
      const forbidden = await api(`/api/client/invoices/${INV_1_UUID}/pay`, {
        method: "POST",
        role: "client2",
        body: { method: "momo", reference: "41827593012" },
      });
      expect(forbidden.status).toBe(403);

      const invalidMethod = await api(`/api/client/invoices/${INV_1_UUID}/pay`, {
        method: "POST",
        role: "client",
        body: { method: "crypto", reference: "REF-BAD" },
      });
      expect(invalidMethod.status).toBe(400);

      const tenDigitMomo = await api("/api/client/invoices/INV-1001/pay", {
        method: "POST",
        role: "client",
        body: { method: "momo", reference: "0241234567" },
      });
      expect(tenDigitMomo.status).toBe(400);

      const payRes = await api("/api/client/invoices/INV-1001/pay", {
        method: "POST",
        role: "client",
        body: { method: "momo", reference: "41827593012" },
      });
      expect(payRes.status).toBe(200);

      const doublePay = await api(`/api/client/invoices/${INV_1_UUID}/pay`, {
        method: "POST",
        role: "client",
        body: { method: "momo", reference: "41827593019" },
      });
      expect(doublePay.status).toBe(400);
    });

    it("enforces 11-digit MTN MoMo Transaction ID on Admin invoice create/update when paymentMethod is momo", async () => {
      const badCreate = await api("/api/admin/invoices", {
        method: "POST",
        role: "admin",
        body: {
          amount: 250,
          status: "Paid",
          paymentMethod: "momo",
          momoReference: "0241234567",
        },
      });
      expect(badCreate.status).toBe(400);

      const goodCreate = await api("/api/admin/invoices", {
        method: "POST",
        role: "admin",
        body: {
          amount: 250,
          status: "Paid",
          paymentMethod: "momo",
          momoReference: "41827593012",
          description: "Paid via MOMO. Ref: 41827593012",
        },
      });
      expect(goodCreate.status).toBe(201);
    });

    it("enforces signed signup token on signup progress/completion routes", async () => {
      const unauthGet = await api("/api/signup/progress?email=new@example.com");
      expect(unauthGet.status).toBe(401);

      const unauthPost = await api("/api/signup/progress", {
        method: "POST",
        body: { email: "new@example.com", data: { step: 2 } },
      });
      expect(unauthPost.status).toBe(401);

      const signupToken = jwt.sign(
        { email: "new@example.com", verified: true, purpose: "signup" },
        process.env.JWT_SECRET,
        { expiresIn: "15m" }
      );
      const authPost = await api("/api/signup/progress", {
        method: "POST",
        headers: { "x-signup-token": signupToken },
        body: { email: "new@example.com", data: { step: 2 } },
      });
      expect([200, 201]).toContain(authPost.status);
    });

    it("verifies audience, email_verified, and production config on POST /api/signup/verify-google", async () => {
      const prevNodeEnv = process.env.NODE_ENV;
      const prevGoogleClientId = process.env.GOOGLE_CLIENT_ID;
      const prevViteGoogleClientId = process.env.VITE_GOOGLE_CLIENT_ID;
      const originalFetch = globalThis.fetch;

      try {
        process.env.NODE_ENV = "production";
        delete process.env.GOOGLE_CLIENT_ID;
        delete process.env.VITE_GOOGLE_CLIENT_ID;

        const unconfigured = await api("/api/signup/verify-google", {
          method: "POST",
          body: { token: "ya29.access-token" },
        });
        expect(unconfigured.status).toBe(503);

        process.env.NODE_ENV = "test";
        process.env.GOOGLE_CLIENT_ID = "expected-client.apps.googleusercontent.com";

        let mockTokenInfo = {
          aud: "wrong-client.apps.googleusercontent.com",
          sub: "g-1",
          email: "client1@example.com",
          email_verified: "true",
        };
        let mockUserInfo = {
          sub: "g-1",
          email: "client1@example.com",
          name: "Client One",
          email_verified: true,
        };

        globalThis.fetch = vi.fn(async (url, init) => {
          const urlStr = String(url);
          if (urlStr.startsWith("https://oauth2.googleapis.com/tokeninfo")) {
            return new Response(JSON.stringify(mockTokenInfo), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          }
          if (urlStr.startsWith("https://www.googleapis.com/oauth2/v3/userinfo")) {
            return new Response(JSON.stringify(mockUserInfo), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          }
          return originalFetch(url, init);
        });

        // Audience mismatch rejected
        const wrongAud = await api("/api/signup/verify-google", {
          method: "POST",
          body: { token: "ya29.wrong-aud" },
        });
        expect(wrongAud.status).toBe(401);

        // Unverified email rejected
        mockTokenInfo = {
          aud: "expected-client.apps.googleusercontent.com",
          sub: "g-1",
          email: "client1@example.com",
          email_verified: "false",
        };
        mockUserInfo = {
          sub: "g-1",
          email: "client1@example.com",
          name: "Client One",
          email_verified: false,
        };
        const unverified = await api("/api/signup/verify-google", {
          method: "POST",
          body: { token: "ya29.unverified" },
        });
        expect(unverified.status).toBe(401);

        // Valid audience + verified email succeeds
        mockTokenInfo.email_verified = "true";
        mockUserInfo.email_verified = true;
        const okRes = await api("/api/signup/verify-google", {
          method: "POST",
          body: { token: "ya29.valid" },
        });
        expect(okRes.status).toBe(200);
        expect(okRes.data.user.email).toBe("client1@example.com");
        expect(okRes.data.signupToken).toBeTruthy();
      } finally {
        globalThis.fetch = originalFetch;
        process.env.NODE_ENV = prevNodeEnv;
        if (prevGoogleClientId !== undefined) {
          process.env.GOOGLE_CLIENT_ID = prevGoogleClientId;
        } else {
          delete process.env.GOOGLE_CLIENT_ID;
        }
        if (prevViteGoogleClientId !== undefined) {
          process.env.VITE_GOOGLE_CLIENT_ID = prevViteGoogleClientId;
        } else {
          delete process.env.VITE_GOOGLE_CLIENT_ID;
        }
      }
    });

    it("returns 200 authenticated:false on GET /api/auth/session when anonymous while /api/auth/me returns 401", async () => {
      const anonSession = await api("/api/auth/session");
      expect(anonSession.status).toBe(200);
      expect(anonSession.data).toEqual({ authenticated: false, user: null });

      const anonMe = await api("/api/auth/me");
      expect(anonMe.status).toBe(401);

      const invalidSession = await api("/api/auth/session", {
        token: "invalid.jwt.token",
      });
      expect(invalidSession.status).toBe(200);
      expect(invalidSession.data).toEqual({ authenticated: false, user: null });

      const authedSession = await api("/api/auth/session", { role: "client" });
      expect(authedSession.status).toBe(200);
      expect(authedSession.data.authenticated).toBe(true);
      expect(authedSession.data.user.email).toBe("client1@example.com");
      expect(authedSession.data.user.passwordHash).toBeUndefined();
    });

    it("reports Neon DB health on GET /api/health/db and loads api/index.js cleanly under ESM", async () => {
      const dbOk = await api("/api/health/db");
      expect(dbOk.status).toBe(200);
      expect(dbOk.data).toMatchObject({
        status: "healthy",
        database: "connected",
        latency: 4,
      });

      const dalMod = require("./dal.cjs");
      dalMod.getSystemHealth.mockResolvedValueOnce({
        status: "unhealthy",
        error: "DATABASE_URL missing",
      });
      const dbFail = await api("/api/health/db");
      expect(dbFail.status).toBe(503);
      expect(dbFail.data.status).toBe("unhealthy");

      const vercelEntry = await import("../api/index.js");
      expect(typeof vercelEntry.default).toBe("function");
    });

    it("handles full Google OAuth 2.0 lifecycle: auth-code registration, login, safe account linking, RBAC, invalid attempts, logout, and session expiration", async () => {
      const { OAuth2Client } = require("google-auth-library");
      const { hashPassword } = require("./security.cjs");

      const prevClientId = process.env.GOOGLE_CLIENT_ID;
      const prevClientSecret = process.env.GOOGLE_CLIENT_SECRET;
      process.env.GOOGLE_CLIENT_ID = "test-client.apps.googleusercontent.com";
      process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";

      // Give client1 a real bcrypt password hash to test preserving email/password login
      store.users[0].passwordHash = await hashPassword("StrongPass123!");
      store.users[0].accountType = "email";

      let mockIdPayload = {
        sub: "google-sub-new-1",
        email: "NewGoogleUser@Example.com",
        name: "New Google User",
        picture: "https://lh3.googleusercontent.com/a/new-user",
        email_verified: true,
        aud: "test-client.apps.googleusercontent.com",
        iss: "https://accounts.google.com",
      };

      const getTokenSpy = vi
        .spyOn(OAuth2Client.prototype, "getToken")
        .mockImplementation(async ({ code }) => {
          if (code === "invalid-code") {
            throw new Error("invalid_grant");
          }
          return {
            tokens: {
              id_token: `ey.mock-id-token-${code}`,
            },
          };
        });

      const verifyIdTokenSpy = vi
        .spyOn(OAuth2Client.prototype, "verifyIdToken")
        .mockImplementation(async () => ({
          getPayload: () => mockIdPayload,
        }));

      try {
        // 1. New Google user registration via auth-code exchange (POST /api/auth/google)
        const registerRes = await api("/api/auth/google", {
          method: "POST",
          body: { code: "valid-new-user-code" },
        });
        expect(registerRes.status).toBe(200);
        expect(registerRes.data.user).toMatchObject({
          email: "newgoogleuser@example.com",
          name: "New Google User",
          googleId: "google-sub-new-1",
          avatarUrl: "https://lh3.googleusercontent.com/a/new-user",
          role: "client",
          accountType: "google",
          hasPassword: false,
        });
        expect(registerRes.data.user.passwordHash).toBeUndefined();
        expect(registerRes.headers.get("set-cookie")).toContain("auth_token=");

        const createdUserCount = store.users.filter(
          (u) => u.email === "newgoogleuser@example.com"
        ).length;
        expect(createdUserCount).toBe(1);

        // RBAC check for newly registered Google client
        const googleToken = registerRes.data.token;
        const clientProjectsRes = await api("/api/client/projects", {
          token: googleToken,
        });
        expect(clientProjectsRes.status).toBe(200);

        const adminStatsForbidden = await api("/api/admin/stats", {
          token: googleToken,
        });
        expect(adminStatsForbidden.status).toBe(403);

        // 2. Existing Google user login (no duplicate record created)
        const existingGoogleLogin = await api("/api/auth/google", {
          method: "POST",
          body: { code: "valid-existing-google-code" },
        });
        expect(existingGoogleLogin.status).toBe(200);
        expect(existingGoogleLogin.data.user.id).toBe(registerRes.data.user.id);
        expect(
          store.users.filter((u) => u.email === "newgoogleuser@example.com")
            .length
        ).toBe(1);

        // 3. Existing email/password account linking + role preservation + continued password login
        mockIdPayload = {
          sub: "google-sub-finance-1",
          email: "FINANCE@akatech.com",
          name: "Finance Officer Google",
          picture: "https://lh3.googleusercontent.com/a/finance",
          email_verified: true,
          aud: "test-client.apps.googleusercontent.com",
          iss: "https://accounts.google.com",
        };
        const linkedFinanceRes = await api("/api/auth/google", {
          method: "POST",
          body: { code: "link-finance-code" },
        });
        expect(linkedFinanceRes.status).toBe(200);
        expect(linkedFinanceRes.data.user.id).toBe("user-finance-1");
        expect(linkedFinanceRes.data.user.role).toBe("finance");
        expect(linkedFinanceRes.data.user.googleId).toBe("google-sub-finance-1");
        expect(linkedFinanceRes.data.user.avatarUrl).toBe(
          "https://lh3.googleusercontent.com/a/finance"
        );

        // Linked finance user retains finance RBAC permissions
        const financeInvoices = await api("/api/admin/invoices", {
          token: linkedFinanceRes.data.token,
        });
        expect(financeInvoices.status).toBe(200);

        // Link existing client1 email account and verify password login still works
        mockIdPayload = {
          sub: "google-sub-client-1",
          email: "Client1@Example.com",
          name: "Client One",
          picture: "https://lh3.googleusercontent.com/a/client1",
          email_verified: true,
          aud: "test-client.apps.googleusercontent.com",
          iss: "https://accounts.google.com",
        };
        const linkedClientRes = await api("/api/auth/google", {
          method: "POST",
          body: { code: "link-client1-code" },
        });
        expect(linkedClientRes.status).toBe(200);
        expect(linkedClientRes.data.user.id).toBe("user-client-1");
        expect(linkedClientRes.data.user.hasPassword).toBe(true);

        const passwordLoginAfterLink = await api("/api/login", {
          method: "POST",
          body: { username: "Client1@Example.com", password: "StrongPass123!" },
        });
        expect(passwordLoginAfterLink.status).toBe(200);
        expect(passwordLoginAfterLink.data.user.id).toBe("user-client-1");

        // 4. Conflicting Google sub for already-linked email rejected with 409
        mockIdPayload = {
          sub: "different-google-sub-attacker",
          email: "client1@example.com",
          name: "Attacker",
          picture: "https://lh3.googleusercontent.com/a/attacker",
          email_verified: true,
          aud: "test-client.apps.googleusercontent.com",
          iss: "https://accounts.google.com",
        };
        const conflictRes = await api("/api/auth/google", {
          method: "POST",
          body: { code: "conflict-code" },
        });
        expect(conflictRes.status).toBe(409);

        // 5. Invalid authentication attempts
        const missingCreds = await api("/api/auth/google", {
          method: "POST",
          body: {},
        });
        expect(missingCreds.status).toBe(400);

        const badCode = await api("/api/auth/google", {
          method: "POST",
          body: { code: "invalid-code" },
        });
        expect(badCode.status).toBe(401);

        delete process.env.GOOGLE_CLIENT_SECRET;
        const missingSecret = await api("/api/auth/google", {
          method: "POST",
          body: { code: "valid-code" },
        });
        expect(missingSecret.status).toBe(503);
        process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";

        // 6. Logout clears auth_token cookie
        const logoutRes = await api("/api/logout", {
          method: "POST",
          token: googleToken,
        });
        expect(logoutRes.status).toBe(200);
        const setCookieHeader = logoutRes.headers.get("set-cookie") || "";
        expect(setCookieHeader).toContain("auth_token=;");

        // 7. Session expiration rejects protected routes and clears session check
        const expiredToken = jwt.sign(
          { id: "user-client-1", email: "client1@example.com", role: "client" },
          process.env.JWT_SECRET,
          { expiresIn: -10 }
        );
        const expiredMe = await api("/api/auth/me", { token: expiredToken });
        expect(expiredMe.status).toBe(403);
        expect(expiredMe.data.code).toBe("SESSION_EXPIRED");

        const expiredSession = await api("/api/auth/session", {
          token: expiredToken,
        });
        expect(expiredSession.status).toBe(200);
        expect(expiredSession.data).toEqual({ authenticated: false, user: null });
        expect(expiredSession.headers.get("set-cookie") || "").toContain(
          "auth_token=;"
        );

        // 8. Redirect callback route handles OAuth errors cleanly
        const redirectStartRes = await fetch(
          `${baseUrl}/api/auth/google/start`,
          { redirect: "manual" }
        );
        expect(redirectStartRes.status).toBe(302);
        const authLocation = redirectStartRes.headers.get("location") || "";
        expect(authLocation).toContain("accounts.google.com");
      } finally {
        getTokenSpy.mockRestore();
        verifyIdTokenSpy.mockRestore();
        if (prevClientId !== undefined) {
          process.env.GOOGLE_CLIENT_ID = prevClientId;
        } else {
          delete process.env.GOOGLE_CLIENT_ID;
        }
        if (prevClientSecret !== undefined) {
          process.env.GOOGLE_CLIENT_SECRET = prevClientSecret;
        } else {
          delete process.env.GOOGLE_CLIENT_SECRET;
        }
      }
    });

    it("returns structured JSON 404 for unknown /api routes and full system-health fields", async () => {
      const unknownApi = await api("/api/non-existent-endpoint");
      expect(unknownApi.status).toBe(404);
      expect(unknownApi.data).toMatchObject({
        error: "Not Found",
      });

      const sysHealth = await api("/api/admin/system-health", {
        role: "admin",
      });
      expect(sysHealth.status).toBe(200);
      expect(typeof sysHealth.data.serverLoad).toBe("number");
      expect(typeof sysHealth.data.memoryUsage).toBe("number");
      expect(typeof sysHealth.data.databaseStorage).toBe("number");
      expect(sysHealth.data.server).toBeDefined();
      expect(sysHealth.data.database).toBeDefined();
    });

    it("logs audit entries in Neon audit_logs for registration, projects, tickets, messages, resource mutations, and logout", async () => {
      store.auditLogs = [];

      // 1. User registration
      const regRes = await api("/api/auth/register", {
        method: "POST",
        body: {
          name: "Audit Client",
          email: "auditclient@example.com",
          password: "StrongPassword123!",
        },
      });
      expect([200, 201]).toContain(regRes.status);

      // 2. Project creation (admin)
      const projRes = await api("/api/admin/projects", {
        method: "POST",
        role: "admin",
        body: {
          title: "Audit Project",
          clientId: "user-client-1",
          description: "Audit project scope",
          status: "pending",
        },
      });
      expect([200, 201]).toContain(projRes.status);
      const createdProjectId = projRes.data?.id || projRes.data?.project?.id;
      expect(createdProjectId).toBeTruthy();

      // 3. Ticket creation (client)
      const ticketRes = await api("/api/tickets", {
        method: "POST",
        role: "client",
        body: {
          subject: "Audit Ticket",
          priority: "Medium",
          message: "Verifying audit trail",
        },
      });
      expect([200, 201]).toContain(ticketRes.status);

      // 4. Client message submission
      const msgRes = await api("/api/client-messages", {
        method: "POST",
        body: {
          name: "Audit Visitor",
          email: "visitor@example.com",
          subject: "Inquiry",
          message: "Hello AkaTech",
        },
      });
      expect([200, 201]).toContain(msgRes.status);

      // 5. Generic resource PATCH & DELETE
      const patchRes = await api(`/api/projects/${createdProjectId}`, {
        method: "PATCH",
        role: "admin",
        body: { status: "in-progress" },
      });
      expect(patchRes.status).toBe(200);

      const delRes = await api(`/api/projects/${createdProjectId}`, {
        method: "DELETE",
        role: "admin",
      });
      expect(delRes.status).toBe(200);

      // 6. Logout
      const logoutRes = await api("/api/logout", {
        method: "POST",
        role: "client",
      });
      expect(logoutRes.status).toBe(200);

      const actions = store.auditLogs.map((entry) => entry.action);
      expect(actions).toContain("USER_REGISTER");
      expect(actions).toContain("CREATE_PROJECT");
      expect(actions).toContain("CREATE_TICKET");
      expect(actions).toContain("CLIENT_MESSAGE_SUBMITTED");
      expect(actions.some((a) => a.startsWith("UPDATE_PROJECT"))).toBe(true);
      expect(actions.some((a) => a.startsWith("DELETE_PROJECT"))).toBe(true);
      expect(actions).toContain("USER_LOGOUT");

      // Admin can retrieve audit logs via API
      const logsRes = await api("/api/admin/audit-logs", { role: "admin" });
      expect(logsRes.status).toBe(200);
      expect(Array.isArray(logsRes.data)).toBe(true);
      expect(logsRes.data.length).toBeGreaterThanOrEqual(7);
    });

    it("supports project deliverables with RBAC, outbound email persistence, and authenticated client project creation", async () => {
      // 1. Authenticated client creates a new project request -> linked to user-client-1
      const reqProjRes = await api("/api/projects", {
        method: "POST",
        role: "client",
        body: {
          name: "Client Portal Extension",
          plan: "Business & Company Growth",
          notes: "Custom dashboard module",
        },
      });
      expect(reqProjRes.status).toBe(201);
      expect(reqProjRes.data.project?.userId).toBe("user-client-1");
      const newProjId = reqProjRes.data.project.id;

      // 2. Owner and project_manager can add deliverables; another client is blocked (403)
      const otherClientAttempt = await api(`/api/projects/${newProjId}/deliverables`, {
        method: "POST",
        role: "client2",
        body: { name: "Unauthorized File", url: "https://example.com/a.pdf" },
      });
      expect(otherClientAttempt.status).toBe(403);

      const ownerUpload = await api(`/api/projects/${newProjId}/deliverables`, {
        method: "POST",
        role: "client",
        body: {
          name: "Requirements Spec",
          url: "https://example.com/spec.pdf",
          size: "External Link",
        },
      });
      expect(ownerUpload.status).toBe(201);
      expect(ownerUpload.data.files).toHaveLength(1);
      const fileId = ownerUpload.data.deliverable.id;

      // Delete deliverable by admin
      const delFile = await api(`/api/projects/${newProjId}/deliverables/${fileId}`, {
        method: "DELETE",
        role: "admin",
      });
      expect(delFile.status).toBe(200);
      expect(delFile.data.files).toHaveLength(0);

      // 3. Outbound staff email persists into messages table with direction='outbound'
      const emailRes = await api("/api/send-email", {
        method: "POST",
        role: "admin",
        body: {
          to: "client1@example.com",
          subject: "Project Kickoff",
          message: "Welcome aboard!",
        },
      });
      expect(emailRes.status).toBe(200);
      expect(emailRes.data.record?.direction).toBe("outbound");
      expect(store.messages.some((m) => m.direction === "outbound" && m.email === "client1@example.com")).toBe(true);
    });

    it("creates linked project, subscription, and invoice records on POST /api/signup/complete", async () => {
      // 1. Existing authenticated client completing package selection
      const clientCompleteRes = await api("/api/signup/complete", {
        method: "POST",
        role: "client",
        body: {
          email: "client1@example.com",
          finalData: {
            name: "Client One",
            phone: "0240000001",
            companyName: "Client One Ltd",
            selectedPackage: "Business & Company Growth",
            notes: "Launch new corporate site with client portal",
          },
        },
      });
      expect(clientCompleteRes.status).toBe(200);
      expect(clientCompleteRes.data.project).toBeTruthy();
      expect(clientCompleteRes.data.project.plan).toBe("Business & Company Growth");
      expect(clientCompleteRes.data.project.userId).toBe("user-client-1");
      expect(clientCompleteRes.data.subscription).toBeTruthy();
      expect(clientCompleteRes.data.subscription.plan).toBe("Business & Company Growth");
      expect(clientCompleteRes.data.invoice).toBeTruthy();
      expect(clientCompleteRes.data.invoice.projectId).toBe(clientCompleteRes.data.project.id);
      expect(clientCompleteRes.data.invoice.amount).toBe("6500");

      // 2. Newly verified Google signup completing package selection via signupToken
      const signupToken = jwt.sign(
        { email: "fresh.pkg@example.com", verified: true },
        process.env.JWT_SECRET,
        { expiresIn: "1h" },
      );
      const freshCompleteRes = await api("/api/signup/complete", {
        method: "POST",
        body: {
          email: "fresh.pkg@example.com",
          signupToken,
          finalData: {
            name: "Fresh Google Client",
            phone: "0551234567",
            companyName: "Fresh Co",
            selectedPackage: "Startup & Individual",
            notes: "Need landing page and branding",
          },
        },
      });
      expect(freshCompleteRes.status).toBe(200);
      expect(freshCompleteRes.data.user.email).toBe("fresh.pkg@example.com");
      expect(freshCompleteRes.data.project).toBeTruthy();
      expect(freshCompleteRes.data.project.userId).toBe(freshCompleteRes.data.user.id);
      expect(freshCompleteRes.data.invoice.projectId).toBe(freshCompleteRes.data.project.id);
      expect(freshCompleteRes.data.invoice.amount).toBe("2500");

      // 3. New management system packages resolve exact pricing
      const expectedSystemPlans = [
        { name: "Restaurant Management System", amount: "8500" },
        { name: "School Management System", amount: "10000" },
        { name: "Learning Management System", amount: "15000" },
      ];
      for (const pkg of expectedSystemPlans) {
        const res = await api("/api/signup/complete", {
          method: "POST",
          role: "client",
          body: {
            email: "client1@example.com",
            finalData: {
              name: "Client One",
              phone: "0240000001",
              selectedPackage: pkg.name,
            },
          },
        });
        expect(res.status).toBe(200);
        expect(res.data.project.plan).toBe(pkg.name);
        expect(res.data.subscription.plan).toBe(pkg.name);
        expect(res.data.invoice.amount).toBe(pkg.amount);
        expect(res.data.invoice.projectId).toBe(res.data.project.id);
      }
    });

    it("automatically creates client notifications when admin updates project stage or attaches deliverables", async () => {
      const beforeCount = store.notifications.length;

      const stageRes = await api("/api/admin/projects/proj-1", {
        method: "PUT",
        role: "admin",
        body: {
          title: "Client One Site",
          clientId: "user-client-1",
          description: "Moved into active engineering",
          status: "In Progress",
        },
      });
      expect(stageRes.status).toBe(200);

      const delivRes = await api("/api/projects/proj-1/deliverables", {
        method: "POST",
        role: "admin",
        body: {
          name: "Staging Preview Link",
          url: "https://staging.example.com",
        },
      });
      expect(delivRes.status).toBe(201);

      const added = store.notifications.slice(beforeCount);
      expect(added.some((n) => n.userId === "user-client-1" && /In Progress/i.test(n.title))).toBe(true);
      expect(added.some((n) => n.userId === "user-client-1" && /Deliverable Ready/i.test(n.title))).toBe(true);
    });

    it("notifies admin on new user/client project requests and notifies client when admin declines or responds", async () => {
      const beforeCount = store.notifications.length;

      // 1. Direct project request creates admin notification
      const projReqRes = await api("/api/projects", {
        method: "POST",
        role: "client",
        body: {
          name: "New POS System",
          email: "client1@example.com",
          plan: "Restaurant Management System",
          notes: "Need table ordering and MoMo checkout",
        },
      });
      expect(projReqRes.status).toBe(201);
      const createdProjId = projReqRes.data.project.id;

      // 2. Signup completion with package creates admin notification
      const signupRes = await api("/api/signup/complete", {
        method: "POST",
        role: "client",
        body: {
          email: "client1@example.com",
          finalData: {
            name: "Client One",
            phone: "0240000001",
            selectedPackage: "School Management System",
          },
        },
      });
      expect(signupRes.status).toBe(200);

      // 3. Admin declines the project request with a response reason -> notifies client
      const declineRes = await api(`/api/admin/projects/${createdProjId}`, {
        method: "PUT",
        role: "admin",
        body: {
          title: "New POS System",
          clientId: "user-client-1",
          status: "Declined",
          adminResponse: "Needs full scope details before kickoff",
        },
      });
      expect(declineRes.status).toBe(200);

      const added = store.notifications.slice(beforeCount);
      expect(
        added.some(
          (n) =>
            n.target === "admin" &&
            /New Project Request/i.test(n.title) &&
            /New POS System/i.test(n.message)
        )
      ).toBe(true);
      expect(
        added.some(
          (n) =>
            n.target === "admin" &&
            /New User Project Request/i.test(n.title) &&
            /School Management System/i.test(n.message)
        )
      ).toBe(true);
      expect(
        added.some(
          (n) =>
            n.userId === "user-client-1" &&
            n.type === "error" &&
            /Project Request Declined/i.test(n.title) &&
            /Needs full scope details before kickoff/i.test(n.message)
        )
      ).toBe(true);
    });

    it("enforces authentication and streams SSE sync events on /api/sync/version and /api/sync/events", async () => {
      const unauthVersion = await api("/api/sync/version");
      expect(unauthVersion.status).toBe(401);

      const unauthStream = await api("/api/sync/events?once=1");
      expect(unauthStream.status).toBe(401);

      const adminVersion = await api("/api/sync/version", { role: "admin" });
      expect(adminVersion.status).toBe(200);
      expect(typeof adminVersion.data?.version).toBe("string");
      expect(adminVersion.data?.parts).toBeTruthy();

      const streamRes = await api("/api/sync/events?once=1", { role: "client" });
      expect(streamRes.status).toBe(200);
      expect(streamRes.headers.get("content-type")).toContain("text/event-stream");
      expect(streamRes.data).toContain("event: connected");
      expect(streamRes.data).toContain("version");

      const catchupRes = await api("/api/sync/events?once=1&since=stale-ver", {
        role: "admin",
      });
      expect(catchupRes.status).toBe(200);
      expect(catchupRes.data).toContain("event: dashboard_update");
      expect(catchupRes.data).toContain("reconnect-catchup");
    });

    it("creates real-time notifications on contact messages, client ticket replies, and admin ticket replies", async () => {
      const beforeCount = store.notifications.length;

      const msgRes = await api("/api/client-messages", {
        method: "POST",
        body: {
          name: "Visitor One",
          email: "visitor@example.com",
          subject: "Instant Quote",
          message: "Need help with web app",
        },
      });
      expect(msgRes.status).toBe(201);

      const ticketId = store.tickets[0]?.id;
      const clientReply = await api(`/api/client/tickets/${ticketId}`, {
        method: "PATCH",
        role: "client",
        body: { response: "Following up right away" },
      });
      expect(clientReply.status).toBe(200);

      const adminReply = await api(`/api/tickets/${ticketId}`, {
        method: "PATCH",
        role: "admin",
        body: { response: "We received your update and started working on it" },
      });
      expect(adminReply.status).toBe(200);

      const added = store.notifications.slice(beforeCount);
      expect(added.some((n) => n.target === "admin" && /New Contact Message/i.test(n.title))).toBe(true);
      expect(added.some((n) => n.target === "admin" && /Client Replied to Ticket/i.test(n.title))).toBe(true);
      expect(added.some((n) => n.userId === "user-client-1" && /New Support Reply/i.test(n.title))).toBe(true);
    });

    it("resolves prices for all /api/projects/options items and auto-fills POST /api/invoices/request amounts", async () => {
      const optRes = await api("/api/projects/options");
      expect(optRes.status).toBe(200);
      expect(Array.isArray(optRes.data)).toBe(true);
      expect(optRes.data.length).toBeGreaterThan(0);
      for (const cat of optRes.data) {
        for (const item of cat.items || []) {
          expect(typeof item.price).toBe("number");
          expect(item.price).toBeGreaterThan(0);
        }
      }

      const projReq = await api("/api/invoices/request", {
        method: "POST",
        role: "client",
        body: {
          subject: "Invoice for existing project",
          projectId: "proj-1",
          message: "Please bill me for Client One Portal",
          amount: 0,
        },
      });
      expect(projReq.status).toBe(201);
      expect(projReq.data.invoice.amount).toBe("3500");

      const createdProj = await api("/api/projects", {
        method: "POST",
        role: "client",
        body: {
          name: "Golden Spoon POS",
          email: "client1@example.com",
          plan: "Restaurant Management System",
          notes: "Table & POS setup",
        },
      });
      expect(createdProj.status).toBe(201);

      const newProjReq = await api("/api/invoices/request", {
        method: "POST",
        role: "client",
        body: {
          subject: "Invoice Request",
          projectId: createdProj.data.project.id,
          message: "Invoice for my new restaurant project",
        },
      });
      expect(newProjReq.status).toBe(201);
      expect(newProjReq.data.invoice.amount).toBe("8500");

      const pkgReq = await api("/api/invoices/request", {
        method: "POST",
        role: "client",
        body: {
          subject: "Invoice Request",
          message: "[Project Type: School Management System]\n\nPlease issue invoice",
        },
      });
      expect(pkgReq.status).toBe(201);
      expect(pkgReq.data.invoice.amount).toBe("10000");

      // Submitting 11-digit MoMo ref on a priced requested invoice moves it to Pending Verification
      const reqInvId = pkgReq.data.invoice.id;
      const submitRef = await api(`/api/client/invoices/${reqInvId}/pay`, {
        method: "POST",
        role: "client",
        body: { method: "momo", reference: "41827593012" },
      });
      expect(submitRef.status).toBe(200);
      expect(submitRef.data.invoice.status).toBe("Pending Verification");

      // Duplicate submission while Pending Verification is blocked
      const dupRef = await api(`/api/client/invoices/${reqInvId}/pay`, {
        method: "POST",
        role: "client",
        body: { method: "momo", reference: "41827593099" },
      });
      expect(dupRef.status).toBe(400);

      // Admin confirms payment -> marks Paid and notifies client
      const beforeNotifs = store.notifications.length;
      const confirmPaid = await api(`/api/admin/invoices/${reqInvId}`, {
        method: "PATCH",
        role: "admin",
        body: { status: "Paid" },
      });
      expect(confirmPaid.status).toBe(200);
      expect(confirmPaid.data.status).toBe("Paid");
      expect(
        store.notifications
          .slice(beforeNotifs)
          .some((n) => n.userId === "user-client-1" && /Payment Confirmed/i.test(n.title))
      ).toBe(true);
    });
  });

  describe("Extensible API Versioning (v1..v∞) & Neon DB Retry", () => {
    it("supports /api/v1, /api/v2, /api/v3, /api/v4 and arbitrary high versions up to v∞", async () => {
      for (const ver of ["v1", "v2", "v3", "v4", "v42", "v9999999999999999"]) {
        const res = await api(`/api/${ver}/versions`);
        expect(res.status).toBe(200);
        expect(res.headers.get("x-api-version")).toBe(ver);
        expect(res.headers.get("x-api-supported-versions")).toBe("v1..vInfinity");
        expect(res.data.version).toBe(ver);
        expect(res.data.explicitlyVersioned).toBe(true);
        expect(res.data.supportedRange).toBe("v1..v∞");

        const invRes = await api(`/api/${ver}/client/invoices`, { role: "client" });
        expect(invRes.status).toBe(200);
        expect(invRes.headers.get("x-api-version")).toBe(ver);
        expect(Array.isArray(invRes.data)).toBe(true);
      }
    });

    it("supports X-API-Version / Accept-Version header negotiation and preserves unversioned defaults", async () => {
      const legacy = await api("/api/versions");
      expect(legacy.status).toBe(200);
      expect(legacy.data.version).toBe("v1");
      expect(legacy.data.explicitlyVersioned).toBe(false);

      const viaHeader = await api("/api/versions", {
        headers: { "X-API-Version": "v4" },
      });
      expect(viaHeader.status).toBe(200);
      expect(viaHeader.headers.get("x-api-version")).toBe("v4");
      expect(viaHeader.data.version).toBe("v4");
      expect(viaHeader.data.explicitlyVersioned).toBe(true);
    });

    it("rejects invalid version numbers like v0, v-1, v1.5 while allowing normal paths like /api/versions", async () => {
      for (const invalidPath of ["/api/v0/versions", "/api/v-1/health", "/api/v1.5/health"]) {
        const bad = await api(invalidPath);
        expect(bad.status).toBe(400);
        expect(bad.data.error).toBe("Unsupported API Version");
      }

      const badHeader = await api("/api/health", {
        headers: { "Accept-Version": "v0" },
      });
      expect(badHeader.status).toBe(400);
    });

    it("retries transient Neon compute wakeup / network errors cleanly via withDbRetry", async () => {
      const { withDbRetry, isTransientDbError } = require("./db/index.cjs");

      expect(isTransientDbError({ code: "57P03", message: "cannot connect now" })).toBe(true);
      expect(isTransientDbError(new Error("fetch failed"))).toBe(true);
      expect(isTransientDbError({ code: "23505", message: "duplicate key" })).toBe(false);

      let attempts = 0;
      const result = await withDbRetry(
        async () => {
          attempts += 1;
          if (attempts < 3) {
            const err = new Error("fetch failed during Neon wakeup");
            err.code = "ETIMEDOUT";
            throw err;
          }
          return "recovered";
        },
        { maxRetries: 2, baseDelayMs: 5 }
      );
      expect(result).toBe("recovered");
      expect(attempts).toBe(3);
    });

    it("supports Neon warm-ping on /api/health/warm and additive v2+ contract evolution via versionedHandler", async () => {
      const warmV1 = await api("/api/health/warm");
      expect(warmV1.status).toBe(200);
      expect(warmV1.data).toMatchObject({ status: "warm", warmed: true, latency: 3 });

      const warmV4 = await api("/api/v4/health/warm");
      expect(warmV4.status).toBe(200);
      expect(warmV4.data.apiVersion).toBe("v4");

      const healthV1 = await api("/api/v1/health/db");
      expect(healthV1.status).toBe(200);
      expect(healthV1.data.pooler).toBeUndefined();

      const healthV3 = await api("/api/v3/health/db");
      expect(healthV3.status).toBe(200);
      expect(healthV3.data.apiVersion).toBe("v3");
      expect(typeof healthV3.data.pooler).toBe("boolean");
      expect(typeof healthV3.data.readReplica).toBe("boolean");

      const versionsV2 = await api("/api/v2/versions");
      expect(versionsV2.status).toBe(200);
      expect(versionsV2.data.contractPolicy).toBe("additive-evolution");
      expect(versionsV2.data.topology).toBeDefined();
    });

    it("computes getSyncState via aggregate SQL without full-table row scans", async () => {
      const dbIdxPath = require.resolve("./db/index.cjs");
      const dalRealPath = require.resolve("./dal.cjs");
      const prevDbModule = require.cache[dbIdxPath]?.exports;
      const prevDalModule = require.cache[dalRealPath];

      const makeChain = (rows) => {
        const chain = Promise.resolve(rows);
        chain.where = () => chain;
        chain.orderBy = () => chain;
        chain.limit = () => chain;
        return chain;
      };

      let callCount = 0;
      const mockAggResponses = [
        [{ cnt: 2, maxMs: "1767000001000", statuses: "in-progress,pending" }],
        [{ cnt: 1, maxMs: "1767000002000", statuses: "unpaid" }],
        [{ cnt: 1, maxMs: "1767000003000", statuses: "active" }],
        [{ cnt: 0, maxMs: "0", statuses: "" }],
        [{ id: "notif-99", createdAt: new Date(1767000004000), title: "Sync" }],
        [{ cnt: 3, maxMs: "1767000005000" }],
        [{ cnt: 4, maxMs: "1767000006000" }],
        [{ cnt: 1, maxMs: "1767000007000" }],
      ];

      const fakeReader = {
        select: () => ({
          from: () => makeChain(mockAggResponses[callCount++] || []),
        }),
      };

      try {
        delete require.cache[dalRealPath];
        require.cache[dbIdxPath].exports = {
          db: fakeReader,
          dbRead: fakeReader,
          withDbRetry: (fn) => fn(),
        };
        const freshDal = require("./dal.cjs");
        const state = await freshDal.getSyncState({
          userId: "admin-1",
          email: "admin@akatech.com",
          role: "admin",
        });

        expect(callCount).toBe(8);
        expect(state.parts.projects).toBe("2:1767000001000:in-progress,pending");
        expect(state.parts.invoices).toBe("1:1767000002000:unpaid");
        expect(state.parts.users).toBe("3:1767000005000");
        expect(state.version).toContain("n(notif-99:1767000004000)");
      } finally {
        if (prevDbModule) require.cache[dbIdxPath].exports = prevDbModule;
        if (prevDalModule) require.cache[dalRealPath] = prevDalModule;
        else delete require.cache[dalRealPath];
      }
    });

    it("executes full authenticated end-to-end billing & projects workflow across v1 and v2+ contracts", async () => {
      // 1. Auth session & profile v2+ capabilities vs v1 baseline
      const sessV1 = await api("/api/v1/auth/session", { role: "client" });
      expect(sessV1.status).toBe(200);
      expect(sessV1.data.authenticated).toBe(true);
      expect(sessV1.data.capabilities).toBeUndefined();

      const sessV2 = await api("/api/v2/auth/session", { role: "client" });
      expect(sessV2.status).toBe(200);
      expect(sessV2.data.apiVersion).toBe("v2");
      expect(sessV2.data.capabilities).toMatchObject({
        isStaff: false,
        isAdmin: false,
        isFinance: false,
      });

      const meV3 = await api("/api/v3/auth/me", { role: "admin" });
      expect(meV3.status).toBe(200);
      expect(meV3.data.apiVersion).toBe("v3");
      expect(meV3.data.capabilities).toMatchObject({
        isStaff: true,
        isAdmin: true,
        isFinance: true,
      });

      // 2. Client requests priced invoice via v2, checks v1 vs v4 array enrichment
      const reqInv = await api("/api/v2/invoices/request", {
        method: "POST",
        role: "client",
        body: {
          subject: "Invoice Request",
          message: "[Project Type: Restaurant Management System]\n\nReady to pay",
        },
      });
      expect(reqInv.status).toBe(201);
      const createdId = reqInv.data.invoice.id;
      expect(reqInv.data.invoice.amount).toBe("8500");

      const clientInvsV1 = await api("/api/v1/client/invoices", { role: "client" });
      expect(clientInvsV1.status).toBe(200);
      expect(clientInvsV1.headers.get("x-api-contract")).toBeNull();

      const clientInvsV4 = await api("/api/v4/client/invoices", { role: "client" });
      expect(clientInvsV4.status).toBe(200);
      expect(clientInvsV4.headers.get("x-api-contract")).toBe("v2-enriched-array");
      expect(Number(clientInvsV4.headers.get("x-total-count"))).toBeGreaterThanOrEqual(2);
      const createdV4 = clientInvsV4.data.find((inv) => inv.id === createdId);
      expect(createdV4).toMatchObject({
        amountNumeric: 8500,
        normalizedStatus: "requested",
        apiVersion: "v4",
      });

      const clientProjsV4 = await api("/api/v4/client/projects", { role: "client" });
      expect(clientProjsV4.status).toBe(200);
      expect(clientProjsV4.headers.get("x-api-contract")).toBe("v2-enriched-array");
      expect(clientProjsV4.data[0].apiVersion).toBe("v4");

      // 3. Admin reads v2+ admin invoices & stats
      const adminInvsV2 = await api("/api/v2/admin/invoices", { role: "admin" });
      expect(adminInvsV2.status).toBe(200);
      expect(adminInvsV2.headers.get("x-api-contract")).toBe("v2-enriched-array");

      const statsV2 = await api("/api/v2/admin/stats", { role: "admin" });
      expect(statsV2.status).toBe(200);
      expect(statsV2.data.apiVersion).toBe("v2");
      expect(statsV2.data.topology).toBeDefined();

      // 4. Client submits 11-digit MoMo payment via v3 -> Pending Verification -> Admin confirms via v4
      const payV3 = await api(`/api/v3/client/invoices/${createdId}/pay`, {
        method: "POST",
        role: "client",
        body: { method: "momo", reference: "51827593019" },
      });
      expect(payV3.status).toBe(200);
      expect(payV3.data.invoice.status).toBe("Pending Verification");

      const confirmV4 = await api(`/api/v4/admin/invoices/${createdId}`, {
        method: "PATCH",
        role: "admin",
        body: { status: "Paid" },
      });
      expect(confirmV4.status).toBe(200);
      expect(confirmV4.data.status).toBe("Paid");
    });
  });
});
