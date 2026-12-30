import React, { useEffect, useState } from "react";
import { Icons } from "@components/ui/Icons";
import { useSyncStatus } from "@components/ui/SyncStatusProvider";
import { GuidedStepBar } from "../shared/GuidedStepBar";
import {
  ClientQuickGuide,
  getClientGuideStorageKey,
} from "./ClientQuickGuide";

export const ClientDashboard = ({ user, notifications = [], setActiveTab }) => {
  const { socket } = useSyncStatus() || {};
  const [stats, setStats] = useState({
    activeProjects: 0,
    invoicesDue: 0,
    tickets: 0,
    status: "Online",
  });
  const [invoiceSummary, setInvoiceSummary] = useState({
    total: 0,
    paid: 0,
    due: 0,
    requested: 0,
  });
  const [projects, setProjects] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [showQuickGuide, setShowQuickGuide] = useState(() => {
    try {
      return localStorage.getItem(getClientGuideStorageKey(user)) !== "1";
    } catch {
      return true;
    }
  });

  const handleDismissQuickGuide = () => {
    setShowQuickGuide(false);
    try {
      localStorage.setItem(getClientGuideStorageKey(user), "1");
    } catch {
      // Ignore storage failures in restricted contexts
    }
  };

  const handleOpenQuickGuide = () => {
    setShowQuickGuide(true);
    try {
      localStorage.removeItem(getClientGuideStorageKey(user));
    } catch {
      // Ignore storage failures in restricted contexts
    }
  };

  useEffect(() => {
    if (!user?.email) return;
    let isMounted = true;
    let inFlight = false;
    let debounceTimer = null;
    let lastFocusFetchAt = 0;

    const fetchData = async () => {
      if (inFlight || !isMounted) return;
      inFlight = true;
      try {
        const [projRes, tickRes, invRes, subRes] = await Promise.all([
          fetch("/api/client/projects", {
            credentials: "include",
            cache: "no-store",
          }),
          fetch("/api/client/tickets", {
            credentials: "include",
            cache: "no-store",
          }),
          fetch("/api/client/invoices", {
            credentials: "include",
            cache: "no-store",
          }),
          fetch("/api/client/subscriptions", {
            credentials: "include",
            cache: "no-store",
          }).catch(() => null),
        ]);

        if (!isMounted) return;
        let activeProjectsCount = 0;
        let activeTicketsCount = 0;
        let invoicesDueAmount = 0;
        let mappedProjects = [];

        if (projRes.ok) {
          const data = await projRes.json();
          const projectList = Array.isArray(data) ? data : [];
          mappedProjects = projectList.map((p) => {
            const st = (p.status || "pending").toLowerCase();
            return {
              id: p.id,
              title: p.name || (p.plan ? `${p.plan} Project` : "Untitled Project"),
              status: p.status,
              phases: [
                {
                  name: "Request Received",
                  status: "Completed",
                  date: new Date(p.createdAt || Date.now()).toLocaleDateString(),
                },
                {
                  name: "Review",
                  status:
                    st === "pending"
                      ? "In Progress"
                      : st === "declined" || st === "rejected"
                        ? "Declined"
                        : "Completed",
                  date: "-",
                },
                {
                  name: "Development",
                  status:
                    st === "completed"
                      ? "Completed"
                      : st === "in-progress" || st === "in progress"
                        ? "In Progress"
                        : st === "declined" || st === "rejected"
                          ? "Declined"
                          : "Pending",
                  date: "-",
                },
              ],
            };
          });
          activeProjectsCount = projectList.filter((p) => {
            const st = (p.status || "").toLowerCase();
            return st !== "completed" && st !== "rejected" && st !== "declined";
          }).length;
          setProjects(mappedProjects);
        }

        if (tickRes.ok) {
          const data = await tickRes.json();
          activeTicketsCount = (Array.isArray(data) ? data : []).filter((t) => {
            const st = (t.status || "").toLowerCase();
            return st !== "resolved" && st !== "closed";
          }).length;
        }

        if (invRes.ok) {
          const rawInv = await invRes.json();
          const invData = Array.isArray(rawInv) ? rawInv : [];
          const dueList = invData.filter((inv) => {
            const st = (inv.status || "").toLowerCase();
            return st === "sent" || st === "unpaid" || st === "overdue";
          });
          const paidList = invData.filter(
            (inv) => (inv.status || "").toLowerCase() === "paid"
          );
          const requestedList = invData.filter(
            (inv) => (inv.status || "").toLowerCase() === "requested"
          );
          invoicesDueAmount = dueList.reduce(
            (sum, inv) => sum + (parseFloat(inv.amount) || 0),
            0
          );
          setInvoiceSummary({
            total: invData.length,
            paid: paidList.length,
            due: dueList.length,
            requested: requestedList.length,
          });
        }

        if (subRes && subRes.ok) {
          const subData = await subRes.json();
          setSubscriptions(Array.isArray(subData) ? subData : []);
        }

        setStats({
          activeProjects: activeProjectsCount,
          invoicesDue: invoicesDueAmount,
          tickets: activeTicketsCount,
          status: "Online",
        });
      } catch (e) {
        console.error("Dashboard fetch failed", e);
      } finally {
        inFlight = false;
        if (isMounted) setHasLoaded(true);
      }
    };

    const scheduleCoalescedFetch = () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void fetchData();
      }, 250);
    };

    const syncEvents = [
      "dashboard_update",
      "new_project",
      "update_projects",
      "delete_projects",
      "invoice_generated",
      "invoice_created",
      "invoice_updated",
      "invoice_paid",
      "invoice_deleted",
      "invoice_verified",
      "subscription_created",
      "subscription_updated",
      "delete_subscriptions",
      "new_ticket",
      "update_tickets",
      "delete_tickets",
      "notification",
    ];

    if (socket) {
      syncEvents.forEach((evt) => socket.on(evt, scheduleCoalescedFetch));
    }

    const handleRefreshEvent = () => scheduleCoalescedFetch();
    const handleVisibilityOrFocus = () => {
      if (typeof document === "undefined" || !document.hidden) {
        const now = Date.now();
        if (now - lastFocusFetchAt > 8000) {
          lastFocusFetchAt = now;
          scheduleCoalescedFetch();
        }
      }
    };

    window.addEventListener("dashboardUpdated", handleRefreshEvent);
    window.addEventListener("billingUpdated", handleRefreshEvent);
    window.addEventListener("projectsUpdated", handleRefreshEvent);
    window.addEventListener("subscriptionUpdated", handleRefreshEvent);
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    fetchData();
    const interval = setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) {
        void fetchData();
      }
    }, 45000);
    return () => {
      isMounted = false;
      clearTimeout(debounceTimer);
      if (socket) {
        syncEvents.forEach((evt) => socket.off(evt, scheduleCoalescedFetch));
      }
      window.removeEventListener("dashboardUpdated", handleRefreshEvent);
      window.removeEventListener("billingUpdated", handleRefreshEvent);
      window.removeEventListener("projectsUpdated", handleRefreshEvent);
      window.removeEventListener("subscriptionUpdated", handleRefreshEvent);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      clearInterval(interval);
    };
  }, [user?.email, socket]);

  const activeSub =
    subscriptions.find((s) => (s.status || "").toLowerCase() === "active") ||
    subscriptions[0] ||
    null;

  const nonDeclinedProjects = projects.filter((p) => {
    const st = (p.status || "").toLowerCase();
    return st !== "rejected" && st !== "declined";
  });
  const nonRejectedSubs = subscriptions.filter((s) => {
    const st = (s.status || "").toLowerCase();
    return st !== "rejected" && st !== "cancelled";
  });

  const hasStartedRequest =
    nonDeclinedProjects.length > 0 || nonRejectedSubs.length > 0;
  const hasDeclinedProject = projects.some((p) => {
    const st = (p.status || "").toLowerCase();
    return st === "rejected" || st === "declined";
  });
  const hasCompletedProject = nonDeclinedProjects.some(
    (p) => (p.status || "").toLowerCase() === "completed"
  );
  const hasActiveBuild = nonDeclinedProjects.some((p) => {
    const st = (p.status || "").toLowerCase();
    return st === "in-progress" || st === "in progress" || st === "completed";
  });

  const clientJourneySteps = [
    {
      id: "step-request",
      title: "Submit Project Request",
      description: hasStartedRequest
        ? "We have received your software request and details."
        : hasDeclinedProject
          ? "Your previous request was declined — check your project notes or submit a new request."
          : "Tell us what website or system you want built in 3 easy steps.",
      status: hasStartedRequest ? "done" : "current",
      badge: hasStartedRequest
        ? "Done"
        : hasDeclinedProject
          ? "Declined"
          : "Do Next",
      actionLabel: hasStartedRequest ? "View My Projects" : "Start Request",
      onAction: () => setActiveTab && setActiveTab("projects"),
    },
    {
      id: "step-payment",
      title: "Pay Your Invoice",
      description:
        stats.invoicesDue > 0
          ? `GH₵ ${stats.invoicesDue.toFixed(2)} is ready for MTN MoMo, Telecel, or Card.`
          : invoiceSummary.paid > 0
            ? "Your invoice balance is clear and verified."
            : invoiceSummary.requested > 0
              ? "Invoice request received — waiting for billing confirmation."
              : "Once approved, settle your invoice safely in Billing.",
      status:
        stats.invoicesDue > 0
          ? "current"
          : invoiceSummary.paid > 0
            ? "done"
            : "upcoming",
      actionLabel:
        stats.invoicesDue > 0
          ? `Pay GH₵ ${stats.invoicesDue.toFixed(0)} Now`
          : "Open Billing",
      onAction: () => setActiveTab && setActiveTab("billing"),
    },
    {
      id: "step-build",
      title: "Share Files & Track Build",
      description: hasCompletedProject
        ? "Engineering build finished and milestones verified."
        : hasActiveBuild
          ? "Our team is actively building — upload your logo or files anytime."
          : "Upload your logo, photos, or notes inside My Projects.",
      status: hasCompletedProject
        ? "done"
        : hasStartedRequest &&
            (hasActiveBuild || (invoiceSummary.paid > 0 && stats.invoicesDue === 0))
          ? "current"
          : "upcoming",
      actionLabel: "Open My Projects",
      onAction: () => setActiveTab && setActiveTab("projects"),
    },
    {
      id: "step-launch",
      title: "Review & Launch",
      description: hasCompletedProject
        ? "Download your deliverables or message support for training."
        : "Test your finished software, download receipts, and go live.",
      status: hasCompletedProject ? "done" : "upcoming",
      actionLabel: hasCompletedProject ? "View Deliverables" : "Ask Support",
      onAction: () =>
        setActiveTab && setActiveTab(hasCompletedProject ? "projects" : "support"),
    },
  ];

  const statCards = [
      {
        label: "Active Projects",
        val: stats.activeProjects,
        subtext: "Ongoing or pending builds",
        icon: Icons.Code,
        id: "projects",
      },
      {
        label: "Invoices Due",
        val: `GH₵ ${stats.invoicesDue.toFixed(2)}`,
        subtext: stats.invoicesDue > 0 ? "Ready for MoMo or Card pay" : "All invoices settled",
        icon: Icons.CreditCard,
        id: "billing",
      },
      {
        label: "Support Tickets",
        val: stats.tickets,
        subtext: "Open questions with our team",
        icon: Icons.LifeBuoy,
        id: "support",
      },
      {
        label: "Subscription Plan",
        val: activeSub ? activeSub.plan : "No Plan",
        subtext: activeSub ? `Status: ${activeSub.status}` : "Select a package in Billing",
        icon: Icons.Activity,
        textClass:
          activeSub && (activeSub.status || "").toLowerCase() === "active"
            ? "text-green-500"
            : "",
        id: "billing",
      },
    ];

  const firstName = (user?.name || "Client").split(" ")[0];

  return (
    <div className="space-y-8">
      {/* Friendly Welcome Strip */}
      <div className="bg-gradient-to-r from-white via-white to-amber-50/60 dark:from-akatech-card dark:via-akatech-card dark:to-akatech-gold/10 border border-gray-200/80 dark:border-white/10 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-akatech-gold block mb-1">
            Client Workspace
          </span>
          <h2 className="text-2xl md:text-3xl font-serif font-bold text-gray-900 dark:text-white">
            Akwaaba, {firstName}
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Follow the 4 simple steps below to launch and manage your project effortlessly.
          </p>
        </div>
        {setActiveTab && (
          <div className="flex flex-wrap gap-3 shrink-0">
            {!showQuickGuide && (
              <button
                type="button"
                onClick={handleOpenQuickGuide}
                className="px-4 py-2.5 rounded-xl border border-akatech-gold/40 text-xs font-bold uppercase tracking-wider text-akatech-goldDark dark:text-akatech-gold hover:bg-akatech-gold/10 transition-colors cursor-pointer"
              >
                Show Quick Guide
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab("projects")}
              className="px-4 py-2.5 rounded-xl bg-akatech-gold text-black text-xs font-bold uppercase tracking-wider hover:bg-akatech-goldDark hover:text-white transition-colors"
            >
              + Request New Project
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("support")}
              className="px-4 py-2.5 rounded-xl border border-gray-300 dark:border-white/15 text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200 hover:border-akatech-gold hover:text-akatech-gold transition-colors"
            >
              Ask Support
            </button>
          </div>
        )}
      </div>

      {/* First-Time Client Walkthrough */}
      {showQuickGuide && (
        <ClientQuickGuide
          isFirstTime={true}
          onDismiss={handleDismissQuickGuide}
          onNavigate={setActiveTab}
        />
      )}

      {/* Step-by-Step Guide */}
      {hasLoaded && (
        <GuidedStepBar
          eyebrow="Client Roadmap"
          title="Your Step-by-Step Launch Guide"
          subtitle="Always know what is completed and what to click next — no technical knowledge needed."
          steps={clientJourneySteps}
        />
      )}

      {stats.invoicesDue > 0 && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Icons.AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <div>
              <p className="text-sm font-bold text-gray-900 dark:text-white">
                Outstanding Invoice Balance: GH₵ {stats.invoicesDue.toFixed(2)}
              </p>
              <p className="text-xs text-gray-600 dark:text-gray-300">
                Complete payment via Mobile Money or Card in Billing to activate your service plan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("billing")}
            className="px-4 py-2 bg-akatech-gold text-black font-bold text-xs uppercase tracking-wider rounded-lg hover:bg-akatech-goldDark hover:text-white transition-colors shrink-0"
          >
            Review &amp; Pay
          </button>
        </div>
      )}

      {/* Stats Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat, i) => {
          const isClickable = !!stat.id;

          return (
            <div
              key={i}
              onClick={(e) => {
                if (isClickable && setActiveTab) {
                  e.preventDefault();
                  setActiveTab(stat.id);
                }
              }}
              onKeyDown={(e) => {
                if (isClickable && setActiveTab && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  setActiveTab(stat.id);
                }
              }}
              role={isClickable ? "button" : "presentation"}
              tabIndex={isClickable ? 0 : undefined}
              className={`bg-white dark:bg-akatech-card p-6 rounded-xl border border-gray-100 dark:border-white/5 border-l-4 border-l-akatech-gold shadow-md dark:shadow-none transition-all duration-300 transform hover:-translate-y-1 h-full ${
                isClickable
                  ? "cursor-pointer hover:bg-gray-50 dark:hover:bg-[#1a1a1a]"
                  : ""
              }`}
            >
              <div className="flex justify-between items-start mb-4">
                <span className="text-gray-500 dark:text-gray-400 text-[10px] uppercase tracking-widest font-semibold">
                  {stat.label}
                </span>
                <stat.icon className="text-akatech-gold w-5 h-5" />
              </div>
              <div
                className={`text-2xl font-serif font-bold text-gray-900 dark:text-white ${
                  stat.textClass || ""
                }`}
              >
                {stat.val}
              </div>
              {stat.subtext && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5">
                  {stat.subtext}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Main Content Area */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 deferred-panel">
        {/* Project Timeline Preview */}
        <div className="xl:col-span-2 bg-white dark:bg-akatech-card p-6 md:p-8 rounded-xl border border-gray-100 dark:border-white/5 shadow-lg dark:shadow-none transition-all duration-500 h-full flex flex-col">
          <div className="flex justify-between items-end mb-8 border-b border-gray-100 dark:border-white/5 pb-4">
            <div>
              <h2 className="text-xl md:text-2xl font-serif font-bold text-gray-900 dark:text-white">
                Project Milestone Tracker
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Live progress for your primary active build
              </p>
            </div>
            <button
              onClick={() => setActiveTab("projects")}
              className="text-akatech-gold text-xs font-bold uppercase tracking-widest hover:underline"
            >
              View All
            </button>
          </div>

          {/* Simple Timeline for the first active project */}
          <div className="flex-1 overflow-y-auto pr-2">
            {projects[0] ? (
              <div className="space-y-8 pl-6 border-l-2 border-akatech-gold/20 relative ml-2">
                {projects[0].phases.map((phase, i) => (
                  <div key={i} className="relative">
                    <div
                      className={`absolute -left-[29px] top-1.5 w-4 h-4 rounded-full border-2 border-white dark:border-akatech-card shadow-sm ${
                        phase.status === "Completed" ||
                        phase.status === "In Progress"
                          ? "bg-akatech-gold"
                          : "bg-gray-200 dark:bg-gray-700"
                      }`}
                    ></div>
                    <div className="bg-gray-50 dark:bg-white/5 p-4 rounded-lg hover:shadow-md transition-shadow">
                      <h3 className="text-gray-900 dark:text-white font-bold text-base mb-1">
                        {phase.name}
                      </h3>
                      <div className="flex items-center justify-between">
                        <p className="text-gray-500 text-xs font-mono">
                          {phase.date}
                        </p>
                        <span
                          className={`text-[10px] uppercase tracking-widest px-2 py-1 rounded-full font-bold ${
                            phase.status === "In Progress"
                              ? "bg-akatech-gold/20 text-akatech-gold"
                              : phase.status === "Completed"
                                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                : "bg-gray-200 dark:bg-gray-800 text-gray-500 dark:text-gray-400"
                          }`}
                        >
                          {phase.status}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-gray-400 py-8">
                <Icons.Folder className="w-12 h-12 mb-4 opacity-20" />
                <p>No active projects found.</p>
                <button
                  type="button"
                  onClick={() => setActiveTab("projects")}
                  className="mt-3 text-xs font-bold uppercase tracking-wider text-akatech-gold hover:underline"
                >
                  Request a Project
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Quick Actions & Announcements */}
        <div className="space-y-6 flex flex-col">
          <div className="bg-white dark:bg-akatech-card rounded-xl border border-gray-100 dark:border-white/5 p-6 md:p-8 flex flex-col shadow-lg dark:shadow-none transition-all duration-500">
            <h2 className="text-xl font-serif font-bold text-gray-900 dark:text-white mb-6 border-b border-gray-100 dark:border-white/5 pb-4">
              Quick Actions
            </h2>
            <div className="space-y-3">
              <button
                onClick={() => setActiveTab("projects")}
                className="w-full group text-left p-3.5 bg-gray-50 dark:bg-white/5 rounded-xl border border-transparent hover:border-akatech-gold/30 hover:bg-white dark:hover:bg-white/10 hover:shadow-md transition-all duration-300 flex items-center gap-4"
              >
                <div className="bg-white dark:bg-akatech-dark p-2.5 rounded-full shadow-sm">
                  <Icons.Briefcase className="w-5 h-5 text-akatech-gold" />
                </div>
                <div>
                  <span className="block text-sm font-bold text-gray-900 dark:text-white group-hover:text-akatech-gold transition-colors">
                    My Projects
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Track progress or request new work
                  </span>
                </div>
              </button>

              <button
                onClick={() => setActiveTab("billing")}
                className="w-full group text-left p-3.5 bg-gray-50 dark:bg-white/5 rounded-xl border border-transparent hover:border-akatech-gold/30 hover:bg-white dark:hover:bg-white/10 hover:shadow-md transition-all duration-300 flex items-center gap-4"
              >
                <div className="bg-white dark:bg-akatech-dark p-2.5 rounded-full shadow-sm">
                  <Icons.Plus className="w-5 h-5 text-akatech-gold" />
                </div>
                <div>
                  <span className="block text-sm font-bold text-gray-900 dark:text-white group-hover:text-akatech-gold transition-colors">
                    Request Invoice & Billing
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Pay or request invoices
                  </span>
                </div>
              </button>

              <button
                onClick={() => setActiveTab("support")}
                className="w-full group text-left p-3.5 bg-gray-50 dark:bg-white/5 rounded-xl border border-transparent hover:border-akatech-gold/30 hover:bg-white dark:hover:bg-white/10 hover:shadow-md transition-all duration-300 flex items-center gap-4"
              >
                <div className="bg-white dark:bg-akatech-dark p-2.5 rounded-full shadow-sm">
                  <Icons.LifeBuoy className="w-5 h-5 text-akatech-gold" />
                </div>
                <div>
                  <span className="block text-sm font-bold text-gray-900 dark:text-white group-hover:text-akatech-gold transition-colors">
                    Contact Support
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Get help with your project
                  </span>
                </div>
              </button>

              <button
                onClick={() => setActiveTab("profile")}
                className="w-full group text-left p-3.5 bg-gray-50 dark:bg-white/5 rounded-xl border border-transparent hover:border-akatech-gold/30 hover:bg-white dark:hover:bg-white/10 hover:shadow-md transition-all duration-300 flex items-center gap-4"
              >
                <div className="bg-white dark:bg-akatech-dark p-2.5 rounded-full shadow-sm">
                  <Icons.Settings className="w-5 h-5 text-akatech-gold" />
                </div>
                <div>
                  <span className="block text-sm font-bold text-gray-900 dark:text-white group-hover:text-akatech-gold transition-colors">
                    Update Profile
                  </span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Manage account details
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* Recent Notifications Widget */}
          <div className="bg-white dark:bg-akatech-card rounded-xl border border-gray-100 dark:border-white/5 p-6 shadow-lg dark:shadow-none">
            <h3 className="text-base font-serif font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
              <Icons.Bell className="w-4 h-4 text-akatech-gold" />
              Recent Announcements
            </h3>
            {notifications.length > 0 ? (
              <div className="space-y-3">
                {notifications.slice(0, 3).map((n) => (
                  <div
                    key={n.id}
                    className="p-3 rounded-lg bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5"
                  >
                    <p className="text-xs font-bold text-gray-900 dark:text-white">
                      {n.title}
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5 line-clamp-2">
                      {n.message}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                No recent notifications.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
