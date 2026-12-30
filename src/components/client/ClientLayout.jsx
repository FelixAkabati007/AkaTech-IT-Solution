import React, { useState, useEffect, Suspense, lazy, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Icons } from "@components/ui/Icons";
import { Logo } from "@components/ui/Logo";
import { ConnectionStatus } from "../shared/ConnectionStatus";
import { ErrorBoundary } from "../shared/ErrorBoundary";
import { ClientDashboard } from "./ClientDashboard";
import { useSyncStatus } from "@components/ui/SyncStatusProvider";
import { useToast } from "@components/ui/ToastProvider";

const ClientProjects = lazy(() =>
  import("./ClientProjects").then((m) => ({ default: m.ClientProjects }))
);
const ClientBilling = lazy(() =>
  import("./ClientBilling").then((m) => ({ default: m.ClientBilling }))
);
const ClientSupport = lazy(() =>
  import("./ClientSupport").then((m) => ({ default: m.ClientSupport }))
);
const ClientProfile = lazy(() =>
  import("./ClientProfile").then((m) => ({ default: m.ClientProfile }))
);

const CLIENT_TAB_PREFETCH = {
  projects: () => import("./ClientProjects"),
  billing: () => import("./ClientBilling"),
  support: () => import("./ClientSupport"),
  profile: () => import("./ClientProfile"),
};

export const ClientLayout = ({ user, onLogout, onUserUpdate, initialTab }) => {
  const [activeTab, setActiveTab] = useState(initialTab || "dashboard");

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const hasCheckedInitialInvoices = useRef(false);
  const syncDebounceRef = useRef(null);
  const { socket } = useSyncStatus();
  const { addToast } = useToast();

  const prefetchTab = (tabId) => {
    const loader = CLIENT_TAB_PREFETCH[tabId];
    if (typeof loader === "function") {
      void loader();
    }
  };

  // Notification & Billing Badge State
  const [notifications, setNotifications] = useState([]);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(true);
  const [notificationError, setNotificationError] = useState(null);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [unpaidInvoicesCount, setUnpaidInvoicesCount] = useState(0);

  const fetchNotifications = async () => {
    try {
      const res = await fetch("/api/notifications", {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to fetch");
      const data = await res.json();
      setNotifications(Array.isArray(data) ? data : []);
      setNotificationError(null);
    } catch (err) {
      console.error("Notification fetch error:", err);
      setNotificationError("Failed to load notifications");
    } finally {
      setIsLoadingNotifications(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) {
        fetchNotifications();
      }
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleMarkNotificationRead = async (id) => {
    try {
      await fetch(`/api/notifications/${id}/read`, {
        method: "PATCH",
        credentials: "include",
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
    } catch (err) {
      console.error("Failed to mark notification read:", err);
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    try {
      await fetch("/api/notifications/read-all", {
        method: "PATCH",
        credentials: "include",
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (err) {
      console.error("Failed to mark all notifications read:", err);
    }
  };

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!socket) return;

    const handleNotification = (newNotification) => {
      const isForAll =
        newNotification.target === "all" ||
        newNotification.recipientId === "all";
      const isForUser =
        user &&
        (newNotification.userId === user.id ||
          newNotification.recipientId === user.id);

      if (isForAll || isForUser) {
        setNotifications((prev) => {
          if (newNotification.id && prev.some((n) => n.id === newNotification.id)) {
            return prev;
          }
          if (newNotification.title) {
            addToast(
              newNotification.message
                ? `${newNotification.title}: ${newNotification.message}`
                : newNotification.title,
              newNotification.type === "error" ? "error" : "info"
            );
          }
          return [newNotification, ...prev];
        });
      }
    };

    const checkInvoices = async () => {
      if (!user) return;
      try {
        const res = await fetch("/api/client/invoices", {
          credentials: "include",
          cache: "no-store",
        });
        if (res.ok) {
          const invoices = await res.json();
          const unpaidCount = (Array.isArray(invoices) ? invoices : []).filter((inv) => {
            const st = (inv.status || "").toLowerCase();
            return st === "sent" || st === "overdue" || st === "unpaid";
          }).length;
          setUnpaidInvoicesCount(unpaidCount);
        }
      } catch (error) {
        console.error("Error checking invoices:", error);
      }
    };

    const scheduleSync = () => {
      clearTimeout(syncDebounceRef.current);
      syncDebounceRef.current = setTimeout(() => {
        fetchNotifications();
        checkInvoices();
      }, 250);
    };

    const scheduleInvoices = () => {
      clearTimeout(syncDebounceRef.current);
      syncDebounceRef.current = setTimeout(() => {
        checkInvoices();
      }, 250);
    };

    socket.on("notification", handleNotification);
    socket.on("dashboard_update", scheduleSync);
    socket.on("invoice_created", scheduleInvoices);
    socket.on("invoice_generated", scheduleInvoices);
    socket.on("invoice_updated", scheduleInvoices);
    socket.on("invoice_paid", scheduleInvoices);
    socket.on("invoice_deleted", scheduleInvoices);

    return () => {
      clearTimeout(syncDebounceRef.current);
      socket.off("notification", handleNotification);
      socket.off("dashboard_update", scheduleSync);
      socket.off("invoice_created", scheduleInvoices);
      socket.off("invoice_generated", scheduleInvoices);
      socket.off("invoice_updated", scheduleInvoices);
      socket.off("invoice_paid", scheduleInvoices);
      socket.off("invoice_deleted", scheduleInvoices);
    };
  }, [socket, user]);

  // Keep unpaid invoices badge synced on initial load and local billing mutations
  useEffect(() => {
    if (!user) return;
    let localTimer = null;
    const checkInvoices = async () => {
      try {
        const res = await fetch("/api/client/invoices", {
          credentials: "include",
          cache: "no-store",
        });
        if (res.ok) {
          const invoices = await res.json();
          const unpaidCount = (Array.isArray(invoices) ? invoices : []).filter((inv) => {
            const st = (inv.status || "").toLowerCase();
            return st === "sent" || st === "overdue" || st === "unpaid";
          }).length;
          setUnpaidInvoicesCount(unpaidCount);
        }
      } catch (error) {
        console.error("Error checking invoices:", error);
      }
    };

    if (!hasCheckedInitialInvoices.current) {
      hasCheckedInitialInvoices.current = true;
      checkInvoices();
    }

    const handleLocalSync = () => {
      clearTimeout(localTimer);
      localTimer = setTimeout(() => {
        checkInvoices();
        fetchNotifications();
      }, 250);
    };
    window.addEventListener("billingUpdated", handleLocalSync);
    window.addEventListener("dashboardUpdated", handleLocalSync);
    return () => {
      clearTimeout(localTimer);
      window.removeEventListener("billingUpdated", handleLocalSync);
      window.removeEventListener("dashboardUpdated", handleLocalSync);
    };
  }, [user]);

  const menuItems = [
    {
      id: "dashboard",
      label: "Overview",
      subtitle: "Track your active projects, unpaid invoices, and recent updates",
      icon: Icons.LayoutDashboard,
    },
    {
      id: "projects",
      label: "My Projects",
      subtitle: "Monitor progress, upload files, or request new software",
      icon: Icons.Briefcase,
    },
    {
      id: "billing",
      label: "Billing & Invoices",
      subtitle: "Pay invoices via Mobile Money or Card and download receipts",
      icon: Icons.CreditCard,
      badge: unpaidInvoicesCount,
    },
    {
      id: "support",
      label: "Support Helpdesk",
      subtitle: "Message our engineering team and track ticket replies",
      icon: Icons.LifeBuoy,
    },
    {
      id: "profile",
      label: "Account & Security",
      subtitle: "Update your contact details, company info, and login settings",
      icon: Icons.User,
    },
  ];

  const renderTabBody = () => {
    switch (activeTab) {
      case "dashboard":
        return (
          <ClientDashboard
            user={user}
            notifications={notifications}
            setActiveTab={setActiveTab}
          />
        );
      case "projects":
        return <ClientProjects user={user} />;
      case "billing":
        return <ClientBilling user={user} />;
      case "support":
        return <ClientSupport user={user} />;
      case "profile":
        return <ClientProfile user={user} onUserUpdate={onUserUpdate} />;
      default:
        return (
          <ClientDashboard
            user={user}
            notifications={notifications}
            setActiveTab={setActiveTab}
          />
        );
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
          width: isSidebarOpen ? (window.innerWidth >= 1920 ? 320 : 280) : 80,
          x: 0,
        }}
        className={`bg-white dark:bg-akatech-card border-r border-gray-200 dark:border-white/5 flex-col z-40
          ${
            isMobileSidebarOpen
              ? "fixed inset-y-0 left-0 flex w-[280px] xs:w-[85vw] shadow-2xl"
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
                AkaTech Client
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        <nav className="flex-1 p-4 space-y-2 overflow-y-auto custom-scrollbar">
          {menuItems.map((item, idx) => (
            <button
              key={item.id}
              onMouseEnter={() => prefetchTab(item.id)}
              onFocus={() => prefetchTab(item.id)}
              onClick={() => {
                setActiveTab(item.id);
                setIsMobileSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3.5 p-3 min-h-[48px] rounded-lg transition-all duration-300 ${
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
                    className="font-medium text-sm whitespace-nowrap overflow-hidden flex-1 text-left"
                  >
                    {item.label}
                  </motion.span>
                )}
              </AnimatePresence>
              {item.badge > 0 && (
                <span className="ml-auto px-2 py-0.5 text-[10px] font-bold rounded-full bg-red-500 text-white">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-gray-200 dark:border-white/5">
          <button
            onClick={onLogout}
            aria-label="Sign Out"
            className="w-full flex items-center gap-4 p-3 min-h-[48px] rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors"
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
          className="hidden md:flex absolute -right-3 top-24 bg-white dark:bg-akatech-card border border-gray-200 dark:border-white/10 min-w-[32px] min-h-[48px] rounded-full shadow-md text-gray-500 hover:text-akatech-gold transition-colors items-center justify-center z-50"
          title={isSidebarOpen ? "Collapse Sidebar" : "Expand Sidebar"}
        >
          {isSidebarOpen ? (
            <Icons.ChevronLeft className="w-4 h-4" />
          ) : (
            <Icons.ChevronRight className="w-4 h-4" />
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
              className="md:hidden p-2 min-h-[48px] min-w-[48px] flex items-center justify-center text-gray-500 hover:text-akatech-gold transition-colors"
              aria-label="Open Menu"
            >
              <Icons.Menu className="w-6 h-6" />
            </button>
            <div>
              <h2 className="text-xl font-serif text-gray-900 dark:text-white leading-tight">
                {menuItems.find((m) => m.id === activeTab)?.label || "Profile"}
              </h2>
              <p className="hidden sm:block text-xs text-gray-500 dark:text-gray-400">
                {menuItems.find((m) => m.id === activeTab)?.subtitle ||
                  "Manage your AkaTech account and preferences"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ConnectionStatus />

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsNotifOpen((prev) => !prev)}
                aria-expanded={isNotifOpen}
                aria-haspopup="true"
                aria-label="Notifications"
                className="relative p-2.5 min-h-[44px] min-w-[44px] rounded-lg hover:bg-gray-100 dark:hover:bg-white/5 text-gray-600 dark:text-gray-300 hover:text-akatech-gold transition-colors flex items-center justify-center"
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
                          Notifications ({unreadNotificationsCount} unread)
                        </span>
                        {unreadNotificationsCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllNotificationsRead}
                            className="text-xs text-akatech-gold hover:underline font-medium"
                          >
                            Mark all read
                          </button>
                        )}
                      </div>
                      <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 dark:divide-white/5">
                        {isLoadingNotifications ? (
                          <div className="p-6 text-center text-xs text-gray-500">
                            Loading notifications...
                          </div>
                        ) : notificationError ? (
                          <div className="p-6 text-center text-xs text-red-500">
                            {notificationError}
                          </div>
                        ) : notifications.length === 0 ? (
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
                className="flex items-center gap-4 hover:bg-gray-100 dark:hover:bg-white/5 p-2 min-h-[48px] rounded-lg transition-colors group outline-none focus:ring-2 focus:ring-akatech-gold"
                aria-label="User Profile"
              >
                <div className="text-right hidden sm:block">
                  <p className="text-sm font-bold text-gray-900 dark:text-white group-hover:text-akatech-gold transition-colors">
                    {user?.name}
                  </p>
                  <p className="text-xs text-gray-500">Client</p>
                </div>
                <div className="w-10 h-10 bg-akatech-gold rounded-full flex items-center justify-center text-black font-bold ring-2 ring-white/10 shadow-lg group-hover:shadow-akatech-gold/20 transition-all overflow-hidden">
                  {user?.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user?.name || "Client Avatar"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    user?.avatar ||
                    (user?.name
                      ? user.name.substring(0, 2).toUpperCase()
                      : "CL")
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
                      className="fixed inset-0 z-40"
                      onClick={() => setIsProfileOpen(false)}
                    />
                    <motion.div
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
                      <div className="p-2">
                        <button
                          onClick={() => {
                            setActiveTab("profile");
                            setIsProfileOpen(false);
                          }}
                          className="w-full flex items-center gap-3 p-3 min-h-[48px] rounded-lg text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 hover:text-akatech-gold transition-colors"
                        >
                          <Icons.User className="w-5 h-5" /> Profile
                        </button>
                      </div>
                      <div className="p-2 border-t border-gray-200 dark:border-white/5">
                        <button
                          onClick={onLogout}
                          className="w-full flex items-center gap-3 p-3 min-h-[48px] rounded-lg text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-colors"
                        >
                          <Icons.LogOut className="w-5 h-5" /> Sign Out
                        </button>
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <div className="p-4 md:p-8 max-w-7xl mx-auto">
          <Suspense
            fallback={
              <div className="flex items-center justify-center h-64">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-akatech-gold" />
              </div>
            }
          >
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              {renderContent()}
            </motion.div>
          </Suspense>
        </div>
      </main>
    </div>
  );
};
