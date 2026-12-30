import React, { useState, useEffect, Suspense, lazy } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Icons } from "@components/ui/Icons";
import { Logo } from "@components/ui/Logo";
import { ConnectionStatus } from "../shared/ConnectionStatus";
import { ErrorBoundary } from "../shared/ErrorBoundary";
import { useSyncStatus as useGlobalSync } from "@components/ui/SyncStatusProvider";
import { useToast } from "@components/ui/ToastProvider";
import {
  useSyncStatus,
  SyncStatusIndicator,
} from "../../hooks/useSyncStatus.jsx";

import { AdminDashboard } from "./AdminDashboard";
const AdminClients = lazy(() =>
  import("./AdminClients").then((m) => ({ default: m.AdminClients }))
);
const AdminBilling = lazy(() =>
  import("./AdminBilling").then((m) => ({ default: m.AdminBilling }))
);
const AdminSupport = lazy(() =>
  import("./AdminSupport").then((m) => ({ default: m.AdminSupport }))
);
const AdminSettings = lazy(() =>
  import("./AdminSettings").then((m) => ({ default: m.AdminSettings }))
);
const AdminProfile = lazy(() =>
  import("./AdminProfile").then((m) => ({ default: m.AdminProfile }))
);
const AdminProjects = lazy(() =>
  import("./AdminProjects").then((m) => ({ default: m.AdminProjects }))
);
const AdminMessages = lazy(() =>
  import("./AdminMessages").then((m) => ({ default: m.AdminMessages }))
);
const AdminSubscriptions = lazy(() =>
  import("./AdminSubscriptions").then((m) => ({ default: m.AdminSubscriptions }))
);
const AdminNotifications = lazy(() => import("./AdminNotifications"));

const ADMIN_TAB_PREFETCH = {
  clients: () => import("./AdminClients"),
  billing: () => import("./AdminBilling"),
  support: () => import("./AdminSupport"),
  settings: () => import("./AdminSettings"),
  profile: () => import("./AdminProfile"),
  projects: () => import("./AdminProjects"),
  messages: () => import("./AdminMessages"),
  subscriptions: () => import("./AdminSubscriptions"),
  notifications: () => import("./AdminNotifications"),
};

export const AdminLayout = ({ user, onLogout, onUserUpdate }) => {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const { socket } = useGlobalSync() || {};
  const { addToast } = useToast();
  const notifInFlightRef = React.useRef(false);
  const notifDebounceRef = React.useRef(null);

  const prefetchTab = (tabId) => {
    const loader = ADMIN_TAB_PREFETCH[tabId];
    if (typeof loader === "function") {
      void loader();
    }
  };

  const isFullAdmin = ["admin", "super_admin"].includes(user?.role);
  const isProjectManager = user?.role === "project_manager";
  const isFinance = user?.role === "finance";

  const fetchAdminNotifications = async () => {
    if (notifInFlightRef.current) return;
    notifInFlightRef.current = true;
    try {
      const res = await fetch("/api/notifications", {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(Array.isArray(data) ? data : []);
    } catch {
      // Ignore background fetch error
    } finally {
      notifInFlightRef.current = false;
    }
  };

  useEffect(() => {
    fetchAdminNotifications();
    const interval = setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) {
        fetchAdminNotifications();
      }
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!socket) return;

    const handleNotification = (incoming) => {
      const isForAdmin =
        incoming?.target === "admin" ||
        incoming?.recipientId === "admin" ||
        incoming?.target === "all" ||
        incoming?.recipientId === "all" ||
        (user?.id && incoming?.userId === user.id);
      if (!isForAdmin) return;

      setNotifications((prev) => {
        if (incoming.id && prev.some((n) => n.id === incoming.id)) return prev;
        return [{ ...incoming, read: false }, ...prev];
      });
      if (incoming.title) {
        addToast(
          incoming.message ? `${incoming.title}: ${incoming.message}` : incoming.title,
          incoming.type === "error" ? "error" : "info"
        );
      }
    };

    const handleRefreshNotifs = () => {
      clearTimeout(notifDebounceRef.current);
      notifDebounceRef.current = setTimeout(() => {
        fetchAdminNotifications();
      }, 250);
    };

    const refreshEvents = [
      "dashboard_update",
      "new_project",
      "new_ticket",
      "new_invoice_request",
      "subscription_created",
      "invoice_paid",
    ];

    socket.on("notification", handleNotification);
    refreshEvents.forEach((evt) => socket.on(evt, handleRefreshNotifs));
    return () => {
      clearTimeout(notifDebounceRef.current);
      socket.off("notification", handleNotification);
      refreshEvents.forEach((evt) => socket.off(evt, handleRefreshNotifs));
    };
  }, [socket, user?.id]);

  const handleMarkNotificationRead = async (id) => {
    try {
      await fetch(`/api/notifications/${id}/read`, {
        method: "PATCH",
        credentials: "include",
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
    } catch {
      // Ignore read toggle error
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      await fetch("/api/notifications/read-all", {
        method: "PATCH",
        credentials: "include",
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // Ignore mark-all error
    }
  };

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  const allMenuItems = [
    { id: "dashboard", label: "Operations Overview", subtitle: "Step-by-step daily checklist, GH₵ revenue, and platform health", icon: Icons.LayoutDashboard, roles: ["admin", "super_admin", "project_manager", "finance"] },
    { id: "clients", label: "Client Directory", subtitle: "Step 1: View registered clients, user roles, and billing access", icon: Icons.Users, roles: ["admin", "super_admin", "project_manager", "finance"] },
    { id: "subscriptions", label: "Subscriptions & Plans", subtitle: "Step 2: Approve pending packages and manage active client plans", icon: Icons.CreditCard, roles: ["admin", "super_admin", "finance"] },
    { id: "billing", label: "Invoices & Payments", subtitle: "Step 3: Issue invoices, confirm MoMo/Card payments, and export PDFs", icon: Icons.CreditCard, roles: ["admin", "super_admin", "finance"] },
    { id: "projects", label: "Project Pipeline", subtitle: "Step 4: Update build progress and attach client deliverables", icon: Icons.Briefcase, roles: ["admin", "super_admin", "project_manager"] },
    { id: "support", label: "Support Queue", subtitle: "Step 5: Reply to client tickets and resolve help requests", icon: Icons.LifeBuoy, roles: ["admin", "super_admin", "project_manager"] },
    { id: "messages", label: "Email Inbox", subtitle: "Read website inquiries and send replies", icon: Icons.MessageSquare, roles: ["admin", "super_admin", "project_manager", "finance"] },
    { id: "notifications", label: "Announcements", subtitle: "Broadcast notices to clients and staff", icon: Icons.Bell, roles: ["admin", "super_admin"] },
    { id: "settings", label: "Platform Settings", subtitle: "Manage package pricing, audit log, and system settings", icon: Icons.Settings, roles: ["admin", "super_admin"] },
  ];

  const menuItems = allMenuItems.filter(
    (item) => isFullAdmin || item.roles.includes(user?.role) || (isProjectManager && item.roles.includes("project_manager")) || (isFinance && item.roles.includes("finance")),
  );

  const componentIds = menuItems.map((item) => item.id);
  const syncStatuses = useSyncStatus(componentIds);

  const renderTabBody = () => {
    switch (activeTab) {
      case "dashboard":
        return <AdminDashboard user={user} setActiveTab={setActiveTab} />;
      case "messages":
        return <AdminMessages />;
      case "notifications":
        return <AdminNotifications />;
      case "clients":
        return <AdminClients />;
      case "projects":
        return <AdminProjects />;
      case "subscriptions":
        return <AdminSubscriptions onNavigateTab={setActiveTab} />;
      case "billing":
        return <AdminBilling />;
      case "support":
        return <AdminSupport />;
      case "settings":
        return <AdminSettings />;
      case "profile":
        return <AdminProfile user={user} onUserUpdate={onUserUpdate} />;
      default:
        return <AdminDashboard user={user} setActiveTab={setActiveTab} />;
    }
  };

  const renderContent = () => (
    <ErrorBoundary>
      <Suspense
        fallback={
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-akatech-gold border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        {renderTabBody()}
      </Suspense>
    </ErrorBoundary>
  );

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-akatech-dark flex overflow-hidden">
      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {isMobileSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMobileSidebarOpen(false)}
            className="fixed inset-0 bg-black/50 z-30 md:hidden backdrop-blur-sm"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        initial={false}
        animate={{
          width: isSidebarOpen ? 280 : 80,
          x: 0,
        }}
        className={`bg-white dark:bg-akatech-card border-r border-gray-200 dark:border-white/5 flex-col z-40
          ${
            isMobileSidebarOpen
              ? "fixed inset-y-0 left-0 flex w-[280px] shadow-2xl"
              : "hidden md:flex relative flex-shrink-0"
          }
        `}
      >
        <div className="p-6 flex items-center gap-4 h-20 border-b border-gray-200 dark:border-white/5">
          <Logo className="w-8 h-8 flex-shrink-0" />
          <AnimatePresence>
            {(isSidebarOpen || isMobileSidebarOpen) && (
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="font-serif font-bold text-lg text-gray-900 dark:text-white whitespace-nowrap"
              >
                AkaTech Admin
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          {menuItems.map((item, idx) => (
            <button
              key={item.id}
              onMouseEnter={() => prefetchTab(item.id)}
              onFocus={() => prefetchTab(item.id)}
              onClick={() => {
                setActiveTab(item.id);
                setIsMobileSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 p-3 rounded-lg transition-all duration-300 ${
                activeTab === item.id
                  ? "bg-akatech-gold text-black shadow-lg shadow-akatech-gold/20"
                  : "text-gray-500 hover:bg-gray-50 dark:hover:bg-white/5 hover:text-gray-900 dark:hover:text-white"
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                  activeTab === item.id
                    ? "bg-black/15 text-black"
                    : "bg-gray-100 dark:bg-white/10 text-gray-500 dark:text-gray-400"
                }`}
              >
                {idx + 1}
              </span>
              <item.icon
                className={`w-5 h-5 flex-shrink-0 ${
                  activeTab === item.id ? "text-black" : ""
                }`}
              />
              <AnimatePresence>
                {(isSidebarOpen || isMobileSidebarOpen) && (
                  <motion.span
                    initial={{ opacity: 0, width: 0 }}
                    animate={{ opacity: 1, width: "auto" }}
                    exit={{ opacity: 0, width: 0 }}
                    className="font-medium text-sm whitespace-nowrap overflow-hidden"
                  >
                    {item.label}
                  </motion.span>
                )}
              </AnimatePresence>
              <SyncStatusIndicator status={syncStatuses[item.id]} />
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-gray-200 dark:border-white/5">
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-4 p-3 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors"
          >
            <Icons.LogOut className="w-5 h-5 flex-shrink-0" />
            <AnimatePresence>
              {(isSidebarOpen || isMobileSidebarOpen) && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="font-medium text-sm"
                >
                  Sign Out
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </div>

        {/* Desktop Collapse Button */}
        <button
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className="hidden md:flex absolute -right-3 top-24 bg-white dark:bg-akatech-card border border-gray-200 dark:border-white/10 p-1.5 rounded-full shadow-md text-gray-500 hover:text-akatech-gold transition-colors"
        >
          {isSidebarOpen ? (
            <Icons.ChevronLeft className="w-3 h-3" />
          ) : (
            <Icons.ChevronRight className="w-3 h-3" />
          )}
        </button>
      </motion.aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto h-screen relative">
        <header className="h-20 bg-white/80 dark:bg-akatech-dark/80 backdrop-blur-md border-b border-gray-200 dark:border-white/5 sticky top-0 z-10 px-4 md:px-8 flex items-center justify-between">
          <div className="flex items-center gap-4">
            {/* Mobile Menu Toggle */}
            <button
              onClick={() => setIsMobileSidebarOpen(true)}
              className="md:hidden p-2 text-gray-500 hover:text-akatech-gold transition-colors"
            >
              <Icons.Menu className="w-6 h-6" />
            </button>
            <div>
              <h2 className="text-xl font-serif text-gray-900 dark:text-white leading-tight">
                {menuItems.find((m) => m.id === activeTab)?.label || "Profile Settings"}
              </h2>
              <p className="hidden sm:block text-xs text-gray-500 dark:text-gray-400">
                {menuItems.find((m) => m.id === activeTab)?.subtitle ||
                  "Manage your administrator profile and security credentials"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <ConnectionStatus />

            {/* Admin Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsNotifOpen((prev) => !prev)}
                aria-expanded={isNotifOpen}
                aria-haspopup="true"
                aria-label="Admin notifications"
                className="relative p-2.5 min-h-[42px] min-w-[42px] rounded-lg hover:bg-gray-100 dark:hover:bg-white/5 text-gray-600 dark:text-gray-300 hover:text-akatech-gold transition-colors flex items-center justify-center"
              >
                <Icons.Bell className="w-5 h-5" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-akatech-gold text-black text-[10px] font-bold flex items-center justify-center">
                    {unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {isNotifOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setIsNotifOpen(false)}
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.96 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 top-full mt-2 w-80 max-w-[90vw] bg-white dark:bg-akatech-card rounded-xl shadow-2xl border border-gray-200 dark:border-white/10 overflow-hidden z-50"
                    >
                      <div className="p-3.5 border-b border-gray-200 dark:border-white/5 flex items-center justify-between bg-gray-50 dark:bg-white/5">
                        <span className="text-xs font-bold uppercase tracking-wider text-gray-900 dark:text-white">
                          Alerts ({unreadNotificationsCount} unread)
                        </span>
                        <div className="flex items-center gap-3">
                          {unreadNotificationsCount > 0 && (
                            <button
                              type="button"
                              onClick={handleMarkAllNotificationsRead}
                              className="text-xs text-akatech-gold hover:underline font-medium"
                            >
                              Mark all read
                            </button>
                          )}
                          {isFullAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab("notifications");
                                setIsNotifOpen(false);
                              }}
                              className="text-xs text-gray-500 hover:text-akatech-gold font-medium"
                            >
                              Open Center
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 dark:divide-white/5">
                        {notifications.length === 0 ? (
                          <div className="p-6 text-center text-xs text-gray-500">
                            No notifications yet.
                          </div>
                        ) : (
                          notifications.slice(0, 15).map((notif) => (
                            <button
                              key={notif.id}
                              type="button"
                              onClick={() => handleMarkNotificationRead(notif.id)}
                              className={`w-full text-left p-3.5 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors ${
                                !notif.read ? "bg-akatech-gold/5" : ""
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold text-gray-900 dark:text-white">
                                  {notif.title}
                                </p>
                                {!notif.read && (
                                  <span className="w-2 h-2 rounded-full bg-akatech-gold shrink-0 mt-1" />
                                )}
                              </div>
                              <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">
                                {notif.message}
                              </p>
                              <p className="text-[10px] text-gray-400 mt-1">
                                {notif.createdAt
                                  ? new Date(notif.createdAt).toLocaleString()
                                  : ""}
                              </p>
                            </button>
                          ))
                        )}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            <div className="relative">
              <button
                onClick={() => setIsProfileOpen(!isProfileOpen)}
                aria-expanded={isProfileOpen}
                aria-haspopup="true"
                aria-label="User menu"
                className="flex items-center gap-4 hover:bg-gray-100 dark:hover:bg-white/5 p-2 rounded-lg transition-colors group outline-none focus:ring-2 focus:ring-akatech-gold"
              >
                <div className="text-right hidden sm:block">
                  <p className="text-sm font-bold text-gray-900 dark:text-white group-hover:text-akatech-gold transition-colors">
                    {user?.name}
                  </p>
                  <p className="text-xs text-gray-500 capitalize">
                    {(user?.role || "admin").replace("_", " ")}
                  </p>
                </div>
                <div className="w-10 h-10 bg-akatech-gold rounded-full flex items-center justify-center text-black font-bold ring-2 ring-white/10 shadow-lg group-hover:shadow-akatech-gold/20 transition-all overflow-hidden">
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user?.name || "Admin Avatar"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    user?.avatar ||
                    (user?.name
                      ? user.name.substring(0, 2).toUpperCase()
                      : "AD")
                  )}
                </div>
                <Icons.ChevronRight
                  className={`w-4 h-4 text-gray-400 transition-transform duration-300 ${
                    isProfileOpen ? "rotate-90" : ""
                  }`}
                />
              </button>

              <AnimatePresence>
                {isProfileOpen && (
                  <>
                    <div
                      key="backdrop"
                      className="fixed inset-0 z-40"
                      onClick={() => setIsProfileOpen(false)}
                    />
                    <motion.div
                      key="dropdown"
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      transition={{ duration: 0.2 }}
                      className="absolute right-0 top-full mt-2 w-56 bg-white dark:bg-akatech-card rounded-xl shadow-2xl border border-gray-200 dark:border-white/10 overflow-hidden z-50"
                    >
                      <div className="p-4 border-b border-gray-200 dark:border-white/5 bg-gray-50 dark:bg-white/5">
                        <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
                          {user?.name}
                        </p>
                        <p className="text-xs text-gray-500 truncate">
                          {user?.email}
                        </p>
                      </div>
                      <div role="menu" aria-label="User profile options">
                        <div className="p-2">
                          <button
                            role="menuitem"
                            onClick={() => {
                              setActiveTab("profile");
                              setIsProfileOpen(false);
                            }}
                            className="w-full flex items-center gap-3 p-2 rounded-lg text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 hover:text-akatech-gold transition-colors focus:outline-none focus:bg-gray-100 dark:focus:bg-white/5"
                          >
                            <Icons.User className="w-4 h-4" /> Profile
                          </button>
                          {isFullAdmin && (
                            <button
                              role="menuitem"
                              onClick={() => {
                                setActiveTab("settings");
                                setIsProfileOpen(false);
                              }}
                              className="w-full flex items-center gap-3 p-2 rounded-lg text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 hover:text-akatech-gold transition-colors focus:outline-none focus:bg-gray-100 dark:focus:bg-white/5"
                            >
                              <Icons.Settings className="w-4 h-4" /> Settings
                            </button>
                          )}
                        </div>
                        <div className="p-2 border-t border-gray-200 dark:border-white/5">
                          <button
                            role="menuitem"
                            onClick={onLogout}
                            className="w-full flex items-center gap-3 p-2 rounded-lg text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors focus:outline-none focus:bg-red-50 dark:focus:bg-red-900/10"
                          >
                            <Icons.LogOut className="w-4 h-4" /> Sign Out
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>
        <div className="p-4 md:p-8 max-w-full mx-auto">
          <Suspense
            fallback={
              <div className="flex items-center justify-center h-full min-h-[400px]">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-akatech-gold"></div>
              </div>
            }
          >
            {renderContent()}
          </Suspense>
        </div>
      </main>
    </div>
  );
};
