import React, { useEffect, useState } from "react";
import { Icons } from "@components/ui/Icons";
import { Card } from "@components/ui/Card";
import { useSyncStatus } from "@components/ui/SyncStatusProvider";
import { useToast } from "@components/ui/ToastProvider";
import { GuidedStepBar } from "../shared/GuidedStepBar";

export const AdminDashboard = ({ user, setActiveTab }) => {
  const { addToast } = useToast();
  const { socket } = useSyncStatus();
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeProjects: 0,
    totalRevenue: 0,
    outstandingRevenue: 0,
    pendingTickets: 0,
  });
  const [workflowCounts, setWorkflowCounts] = useState({
    pendingSubscriptions: 0,
    pendingProjects: 0,
  });
  const [recentLogs, setRecentLogs] = useState([]);
  const [systemHealth, setSystemHealth] = useState({
    serverLoad: 0,
    memoryUsage: 0,
    databaseStorage: 0,
    dbLatency: null,
    dbSize: "Checking...",
    runtime: "node-server",
  });

  const role = user?.role || "admin";
  const isFullAdmin = ["admin", "super_admin"].includes(role);
  const canAccessProjects = isFullAdmin || role === "project_manager";
  const canAccessFinance = isFullAdmin || role === "finance";

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [statsRes, logsRes, healthRes, subsRes, projectsRes] =
          await Promise.all([
            fetch("/api/admin/stats", { credentials: "include" }),
            fetch("/api/admin/audit-logs", { credentials: "include" }).catch(
              () => null
            ),
            fetch("/api/admin/system-health", { credentials: "include" }).catch(
              () => null
            ),
            canAccessFinance
              ? fetch("/api/subscriptions?limit=50&status=pending", {
                  credentials: "include",
                }).catch(() => null)
              : Promise.resolve(null),
            canAccessProjects
              ? fetch("/api/admin/projects", {
                  credentials: "include",
                }).catch(() => null)
              : Promise.resolve(null),
          ]);

        if (!statsRes.ok) throw new Error("Failed to fetch stats");

        const data = await statsRes.json();
        setStats(data);

        let pendingSubscriptions = 0;
        let pendingProjects = 0;

        if (subsRes && subsRes.ok) {
          const subJson = await subsRes.json().catch(() => null);
          const list = Array.isArray(subJson?.data)
            ? subJson.data
            : Array.isArray(subJson)
              ? subJson
              : [];
          pendingSubscriptions = list.filter(
            (s) => String(s.status || "").toLowerCase() === "pending"
          ).length;
        }

        if (projectsRes && projectsRes.ok) {
          const projList = await projectsRes.json().catch(() => []);
          if (Array.isArray(projList)) {
            pendingProjects = projList.filter(
              (p) => String(p.status || "pending").toLowerCase() === "pending"
            ).length;
          }
        }

        setWorkflowCounts({
          pendingSubscriptions,
          pendingProjects,
        });

        if (logsRes && logsRes.ok) {
          const logsData = await logsRes.json();
          if (Array.isArray(logsData)) {
            setRecentLogs(logsData.slice(0, 6));
          }
        }

        if (healthRes && healthRes.ok) {
          const healthData = await healthRes.json();
          if (healthData && typeof healthData === "object") {
            const serverLoad = Math.min(
              100,
              Math.max(
                0,
                Number(
                  healthData.server?.load ??
                    healthData.serverLoad ??
                    healthData.cpuLoad ??
                    healthData.load ??
                    0
                )
              )
            );
            const memoryUsage = Math.min(
              100,
              Math.max(
                0,
                Number(
                  healthData.server?.memory ??
                    healthData.memoryUsage ??
                    healthData.memory?.percentage ??
                    healthData.memory ??
                    0
                )
              )
            );
            const databaseStorage = Math.min(
              100,
              Math.max(
                0,
                Number(
                  healthData.database?.dbUsage ??
                    healthData.databaseStorage ??
                    healthData.dbStorage ??
                    healthData.storage ??
                    0
                )
              )
            );
            setSystemHealth({
              serverLoad: Number.isFinite(serverLoad) ? serverLoad : 0,
              memoryUsage: Number.isFinite(memoryUsage) ? memoryUsage : 0,
              databaseStorage: Number.isFinite(databaseStorage)
                ? databaseStorage
                : 0,
              dbLatency:
                typeof healthData.database?.latency === "number"
                  ? healthData.database.latency
                  : null,
              dbSize: healthData.database?.dbSize || "Connected",
              runtime: healthData.server?.runtime || "node-server",
            });
          }
        }
      } catch (e) {
        console.error("Dashboard fetch failed", e);
        addToast("Failed to load dashboard stats", "error");
      }
    };

    if (socket) {
      socket.on("new_user", (data) => {
        addToast(`New registration: ${data.user.name || "Client"}`, "success");
        fetchData();
      });

      socket.on("dashboard_update", fetchData);
      socket.on("invoice_generated", fetchData);
      socket.on("invoice_created", fetchData);
      socket.on("invoice_updated", fetchData);
      socket.on("invoice_paid", fetchData);
      socket.on("new_invoice_request", fetchData);
      socket.on("user_registered", fetchData);
    }

    fetchData();

    const handleStorageChange = (e) => {
      if (
        ["projects", "tickets", "subscriptions", "users", "invoices"].includes(
          e.key
        )
      ) {
        fetchData();
      }
    };

    const handleCustomEvent = () => {
      fetchData();
    };

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("subscriptionUpdated", handleCustomEvent);

    const healthInterval = setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) {
        fetchData();
      }
    }, 30000);

    return () => {
      if (socket) {
        socket.off("new_user");
        socket.off("dashboard_update");
        socket.off("invoice_generated");
        socket.off("invoice_created");
        socket.off("invoice_updated");
        socket.off("invoice_paid");
        socket.off("new_invoice_request");
        socket.off("user_registered");
      }
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("subscriptionUpdated", handleCustomEvent);
      clearInterval(healthInterval);
    };
  }, [socket, canAccessFinance, canAccessProjects]);

  const statCards = [
    {
      label: "Total Users",
      val: stats.totalUsers,
      icon: Icons.Users,
      subtitle: "Registered accounts",
      tab: "clients",
      allowed: true,
    },
    {
      label: "Active Projects",
      val: stats.activeProjects,
      icon: Icons.Briefcase,
      subtitle: "Pending & in progress",
      tab: "projects",
      allowed: canAccessProjects,
    },
    {
      label: "Total Revenue",
      val: `GH₵ ${(stats.totalRevenue || 0).toLocaleString()}`,
      icon: Icons.CreditCard,
      subtitle: "Paid invoices",
      tab: "billing",
      allowed: canAccessFinance,
    },
    {
      label: "Outstanding",
      val: `GH₵ ${(stats.outstandingRevenue || 0).toLocaleString()}`,
      icon: Icons.Clock,
      subtitle: "Unpaid & overdue",
      isNegative: (stats.outstandingRevenue || 0) > 0,
      tab: "billing",
      allowed: canAccessFinance,
    },
    {
      label: "Pending Tickets",
      val: stats.pendingTickets,
      icon: Icons.LifeBuoy,
      subtitle: "Open support queue",
      isNegative: (stats.pendingTickets || 0) > 0,
      tab: "support",
      allowed: canAccessProjects,
    },
  ];

  const adminWorkflowSteps = [
    {
      id: "admin-step-plans",
      title: "Review Clients & Plans",
      description:
        workflowCounts.pendingSubscriptions > 0
          ? `${workflowCounts.pendingSubscriptions} pending plan request(s) waiting for your approval.`
          : "Approve new client package requests and verify registered users.",
      status: workflowCounts.pendingSubscriptions > 0 ? "current" : "done",
      badge:
        workflowCounts.pendingSubscriptions > 0
          ? `${workflowCounts.pendingSubscriptions} Pending`
          : "Clear",
      actionLabel: canAccessFinance
        ? "Review Plans"
        : "Open Client Directory",
      onAction: () =>
        setActiveTab && setActiveTab(canAccessFinance ? "subscriptions" : "clients"),
    },
    {
      id: "admin-step-billing",
      title: "Collect & Verify Invoices",
      description:
        (stats.outstandingRevenue || 0) > 0
          ? `GH₵ ${(stats.outstandingRevenue || 0).toLocaleString()} unpaid across active client invoices.`
          : "Create invoices, verify MoMo/Card payments, and export PDFs.",
      status: (stats.outstandingRevenue || 0) > 0 ? "current" : "done",
      badge:
        (stats.outstandingRevenue || 0) > 0 ? "Action Needed" : "Settled",
      actionLabel: "Open Invoices",
      onAction: () => setActiveTab && setActiveTab("billing"),
    },
    {
      id: "admin-step-projects",
      title: "Update Builds & Upload Files",
      description:
        workflowCounts.pendingProjects > 0
          ? `${workflowCounts.pendingProjects} project(s) still marked Pending — move to In Progress or upload links.`
          : "Advance project milestones and attach client deliverables.",
      status: workflowCounts.pendingProjects > 0 ? "current" : "done",
      badge:
        workflowCounts.pendingProjects > 0
          ? `${workflowCounts.pendingProjects} Waiting`
          : "On Track",
      actionLabel: "Manage Projects",
      onAction: () => setActiveTab && setActiveTab("projects"),
    },
    {
      id: "admin-step-support",
      title: "Answer Client Support",
      description:
        (stats.pendingTickets || 0) > 0
          ? `${stats.pendingTickets} open ticket(s) waiting for an engineering response.`
          : "All client tickets and help requests are answered.",
      status: (stats.pendingTickets || 0) > 0 ? "current" : "done",
      badge:
        (stats.pendingTickets || 0) > 0
          ? `${stats.pendingTickets} Open`
          : "All Caught Up",
      actionLabel: "Open Support Queue",
      onAction: () => setActiveTab && setActiveTab("support"),
    },
  ].filter((step) => {
    if (step.id === "admin-step-billing" && !canAccessFinance) return false;
    if (
      (step.id === "admin-step-projects" || step.id === "admin-step-support") &&
      !canAccessProjects
    ) {
      return false;
    }
    return true;
  });

  const quickActions = [
    { id: "clients", label: "Manage Clients", icon: Icons.Users, allowed: true },
    { id: "projects", label: "Manage Projects", icon: Icons.Briefcase, allowed: canAccessProjects },
    { id: "billing", label: "Invoices & Billing", icon: Icons.CreditCard, allowed: canAccessFinance },
    { id: "support", label: "Support Queue", icon: Icons.LifeBuoy, allowed: canAccessProjects },
    { id: "messages", label: "Inbox & Emails", icon: Icons.MessageSquare, allowed: true },
    { id: "notifications", label: "Broadcast Alert", icon: Icons.Bell, allowed: isFullAdmin },
  ].filter((a) => a.allowed);

  const formatAuditAction = (raw) => {
    if (!raw) return "System activity";
    const map = {
      SIGNUP_COMPLETED: "New client onboarding completed",
      USER_LOGIN: "User signed in",
      USER_LOGOUT: "User signed out",
      USER_REGISTER: "New account registered",
      CREATE_PROJECT: "New project created",
      CREATE_TICKET: "Support ticket opened",
      CLIENT_MESSAGE_SUBMITTED: "Contact form inquiry received",
      INVOICE_CREATED: "Invoice issued",
      INVOICE_PAID: "Invoice marked as paid",
      UPDATE_PROJECT_OPTIONS: "Package pricing catalog updated",
    };
    if (map[raw]) return map[raw];
    return String(raw)
      .toLowerCase()
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  };

  return (
    <div className="p-4 md:p-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-serif text-gray-900 dark:text-white">
            Operations Overview
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Follow the daily step-by-step workflow below to approve plans, track payments, and deliver projects.
          </p>
        </div>
        {setActiveTab && (
          <div className="flex flex-wrap gap-2">
            {quickActions.map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={() => setActiveTab(action.id)}
                className="px-3 py-2 rounded-lg bg-white dark:bg-akatech-card border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-700 dark:text-gray-200 hover:border-akatech-gold hover:text-akatech-gold transition-colors flex items-center gap-2 shadow-sm"
              >
                <action.icon className="w-4 h-4 text-akatech-gold" />
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Step-by-Step Admin Operations Checklist */}
      {adminWorkflowSteps.length > 0 && (
        <GuidedStepBar
          eyebrow="Daily Operations Workflow"
          title="Step-by-Step Admin Checklist"
          subtitle="Work left-to-right: approve new requests, confirm payment, update build progress, then close tickets."
          steps={adminWorkflowSteps}
        />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6">
        {statCards.map((stat, i) => {
          const isClickable = Boolean(setActiveTab && stat.allowed && stat.tab);
          return (
            <Card
              key={i}
              hoverEffect={isClickable}
              glass={false}
              onClick={() => isClickable && setActiveTab(stat.tab)}
              role={isClickable ? "button" : undefined}
              tabIndex={isClickable ? 0 : undefined}
              onKeyDown={(e) => {
                if (isClickable && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  setActiveTab(stat.tab);
                }
              }}
              className={`bg-white dark:bg-akatech-card ${
                isClickable ? "cursor-pointer focus:ring-2 focus:ring-akatech-gold outline-none" : ""
              }`}
            >
              <div className="flex justify-between items-start mb-4">
                <span className="text-gray-500 text-xs uppercase tracking-widest">
                  {stat.label}
                </span>
                <div className="p-2 bg-akatech-gold/10 rounded-lg text-akatech-gold">
                  <stat.icon className="w-5 h-5" />
                </div>
              </div>
              <div className="space-y-1">
                <span className="block text-2xl font-bold text-gray-900 dark:text-white">
                  {stat.val}
                </span>
                <span
                  className={`block text-xs font-medium ${
                    stat.isNegative ? "text-amber-600 dark:text-amber-400" : "text-gray-500 dark:text-gray-400"
                  }`}
                >
                  {stat.subtitle}
                </span>
              </div>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Activity */}
        <Card glass={false} className="bg-white dark:bg-akatech-card">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                Recent Activity
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Latest client actions, invoices, and staff updates
              </p>
            </div>
            {isFullAdmin && setActiveTab && (
              <button
                type="button"
                onClick={() => setActiveTab("settings")}
                className="text-xs font-bold uppercase tracking-wider text-akatech-gold hover:underline"
              >
                Full Audit Log
              </button>
            )}
          </div>
          <div className="space-y-5">
            {recentLogs.length > 0 ? (
              recentLogs.map((log) => {
                const logDate = log.createdAt || log.timestamp;
                return (
                  <div key={log.id} className="flex gap-4">
                    <div className="w-2 h-2 mt-2 rounded-full bg-akatech-gold shrink-0"></div>
                    <div className="min-w-0">
                      <p className="text-sm text-gray-900 dark:text-white font-medium truncate">
                        {formatAuditAction(log.action)}
                      </p>
                      <p className="text-xs text-gray-500 truncate">
                        {logDate
                          ? new Date(logDate).toLocaleString()
                          : "Recently"}{" "}
                        • by {log.performedBy || "System"}
                      </p>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-sm text-gray-500 dark:text-gray-400">
                No recent activity recorded yet.
              </p>
            )}
          </div>
        </Card>

        {/* System Health */}
        <Card glass={false} className="bg-white dark:bg-akatech-card">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                Platform Status
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Live server, memory, and Neon cloud database capacity
              </p>
            </div>
            <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 font-semibold">
              {systemHealth.dbLatency !== null
                ? `Healthy · ${systemHealth.dbLatency}ms`
                : systemHealth.runtime}
            </span>
          </div>
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-gray-600 dark:text-gray-400">
                  Server Load
                </span>
                <span className="text-green-500 font-bold">
                  {systemHealth.serverLoad}%
                </span>
              </div>
              <div className="h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-500 transition-all duration-300"
                  style={{ width: `${systemHealth.serverLoad}%` }}
                ></div>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-gray-600 dark:text-gray-400">
                  Application Memory
                </span>
                <span className="text-akatech-gold font-bold">
                  {systemHealth.memoryUsage}%
                </span>
              </div>
              <div className="h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-akatech-gold transition-all duration-300"
                  style={{ width: `${systemHealth.memoryUsage}%` }}
                ></div>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-gray-600 dark:text-gray-400">
                  Database Storage ({systemHealth.dbSize})
                </span>
                <span className="text-blue-500 font-bold">
                  {systemHealth.databaseStorage}%
                </span>
              </div>
              <div className="h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 transition-all duration-300"
                  style={{ width: `${systemHealth.databaseStorage}%` }}
                ></div>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
