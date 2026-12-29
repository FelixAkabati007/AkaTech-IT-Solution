import React, { useEffect, useState } from "react";
import { Icons } from "@components/ui/Icons";
import { Card } from "@components/ui/Card";
import { useSyncStatus } from "@components/ui/SyncStatusProvider";
import { useToast } from "@components/ui/ToastProvider";

export const AdminDashboard = () => {
  const { addToast } = useToast();
  const { socket } = useSyncStatus();
  const [stats, setStats] = useState({
    totalUsers: 0,
    activeProjects: 0,
    totalRevenue: 0,
    outstandingRevenue: 0,
    pendingTickets: 0,
  });
  const [recentLogs, setRecentLogs] = useState([]);
  const [systemHealth, setSystemHealth] = useState({
    serverLoad: 24,
    memoryUsage: 58,
    databaseStorage: 45,
  });

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [statsRes, logsRes, healthRes] = await Promise.all([
          fetch("/api/admin/stats", { credentials: "include" }),
          fetch("/api/admin/audit-logs", { credentials: "include" }).catch(
            () => null
          ),
          fetch("/api/admin/system-health", { credentials: "include" }).catch(
            () => null
          ),
        ]);

        if (!statsRes.ok) throw new Error("Failed to fetch stats");

        const data = await statsRes.json();
        setStats(data);

        if (logsRes && logsRes.ok) {
          const logsData = await logsRes.json();
          if (Array.isArray(logsData)) {
            setRecentLogs(logsData.slice(0, 5));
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
                    24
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
                    58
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
                    45
                )
              )
            );
            setSystemHealth({
              serverLoad: Number.isFinite(serverLoad) ? serverLoad : 24,
              memoryUsage: Number.isFinite(memoryUsage) ? memoryUsage : 58,
              databaseStorage: Number.isFinite(databaseStorage)
                ? databaseStorage
                : 45,
            });
          }
        }
      } catch (e) {
        console.error("Dashboard fetch failed", e);
        addToast("Failed to load dashboard stats", "error");
      }
    };

    if (socket) {
      // Listen for new user registrations
      socket.on("new_user", (data) => {
        addToast(`New registration: ${data.user.name || "Client"}`, "success");
        fetchData();
      });

      // Listen for generic dashboard updates and invoice events
      socket.on("dashboard_update", fetchData);
      socket.on("invoice_generated", fetchData);
      socket.on("invoice_created", fetchData);
      socket.on("invoice_updated", fetchData);
      socket.on("invoice_paid", fetchData);
      socket.on("new_invoice_request", fetchData);
      socket.on("user_registered", fetchData);
    }

    fetchData();

    // Real-time sync listeners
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

    // Poll system health every 30 seconds while tab is visible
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
  }, [socket]);

  const statCards = [
    {
      label: "Total Users",
      val: stats.totalUsers,
      icon: Icons.Users,
      change: "+12%",
    },
    {
      label: "Active Projects",
      val: stats.activeProjects,
      icon: Icons.Briefcase,
      change: "+5%",
    },
    {
      label: "Total Revenue",
      val: `GH₵ ${stats.totalRevenue.toLocaleString()}`,
      icon: Icons.CreditCard,
      change: "+24%",
    },
    {
      label: "Outstanding",
      val: `GH₵ ${(stats.outstandingRevenue || 0).toLocaleString()}`,
      icon: Icons.Clock, // Or another icon
      change: "Due",
      isNegative: true,
    },
    {
      label: "Pending Tickets",
      val: stats.pendingTickets,
      icon: Icons.LifeBuoy,
      change: "-2%",
      isNegative: false,
    },
  ];

  return (
    <div className="p-8 space-y-8">
      <h2 className="text-3xl font-serif text-gray-900 dark:text-white">
        Admin Dashboard
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat, i) => (
          <Card
            key={i}
            hoverEffect={true}
            glass={false}
            className="bg-white dark:bg-akatech-card"
          >
            <div className="flex justify-between items-start mb-4">
              <span className="text-gray-500 text-xs uppercase tracking-widest">
                {stat.label}
              </span>
              <div className="p-2 bg-akatech-gold/10 rounded-lg text-akatech-gold">
                <stat.icon className="w-5 h-5" />
              </div>
            </div>
            <div className="flex items-end gap-3">
              <span className="text-2xl font-bold text-gray-900 dark:text-white">
                {stat.val}
              </span>
              <span
                className={`text-xs font-medium mb-1 ${
                  stat.isNegative ? "text-red-500" : "text-green-500"
                }`}
              >
                {stat.change}
              </span>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Recent Activity */}
        <Card glass={false} className="bg-white dark:bg-akatech-card">
          <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-6">
            Recent Activity
          </h3>
          <div className="space-y-6">
            {recentLogs.length > 0 ? (
              recentLogs.map((log) => {
                const logDate = log.createdAt || log.timestamp;
                return (
                  <div key={log.id} className="flex gap-4">
                    <div className="w-2 h-2 mt-2 rounded-full bg-akatech-gold shrink-0"></div>
                    <div>
                      <p className="text-sm text-gray-900 dark:text-white font-medium">
                        {log.action || "System activity"}
                      </p>
                      <p className="text-xs text-gray-500">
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
          <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-6">
            System Health
          </h3>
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
                  Memory Usage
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
                  Database Storage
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
