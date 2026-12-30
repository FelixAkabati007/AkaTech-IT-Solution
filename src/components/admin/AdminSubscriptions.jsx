import React, { useState, useEffect } from "react";
import { Icons } from "@components/ui/Icons";
import { Pencil, Trash2, X } from "lucide-react";
import {
  PROJECT_TYPES,
  PRICING_PACKAGES,
  CUSTOM_ENTERPRISE_PACKAGE,
  getPackagePrice,
  parseNumericPrice,
} from "../../lib/constants";
import { useSyncStatus } from "@components/ui/SyncStatusProvider";

const API_URL = "/api";

export const AdminSubscriptions = ({ onNavigateTab }) => {
  const { socket } = useSyncStatus() || {};
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [notification, setNotification] = useState(null);
  const [approvalResult, setApprovalResult] = useState(null);
  const [token, setToken] = useState(localStorage.getItem("adminToken"));
  const [processingId, setProcessingId] = useState(null);

  // Edit/Delete State
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [selectedSub, setSelectedSub] = useState(null);
  const [editFormData, setEditFormData] = useState({
    plan: "",
    status: "",
    startDate: "",
    endDate: "",
    amount: "",
  });

  const handleEditClick = (sub) => {
    setSelectedSub(sub);
    setEditFormData({
      plan: sub.plan,
      status: sub.status,
      startDate: sub.startDate
        ? new Date(sub.startDate).toISOString().split("T")[0]
        : "",
      endDate: sub.endDate
        ? new Date(sub.endDate).toISOString().split("T")[0]
        : "",
      amount: sub.amount,
    });
    setEditModalOpen(true);
  };

  const handleDeleteClick = (sub) => {
    setSelectedSub(sub);
    setDeleteModalOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL}/subscriptions/${selectedSub.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(editFormData),
      });

      if (!res.ok) throw new Error("Update failed");

      showNotification("Subscription updated successfully");
      setEditModalOpen(false);
      window.dispatchEvent(new CustomEvent("subscriptionUpdated"));
      window.dispatchEvent(new CustomEvent("dashboardUpdated"));
      fetchSubscriptions();
    } catch (err) {
      showNotification(err.message, "error");
    }
  };

  const handleDeleteConfirm = async () => {
    try {
      const res = await fetch(`${API_URL}/subscriptions/${selectedSub.id}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (!res.ok) throw new Error("Delete failed");

      showNotification("Subscription deleted successfully");
      setDeleteModalOpen(false);
      window.dispatchEvent(new CustomEvent("subscriptionUpdated"));
      window.dispatchEvent(new CustomEvent("dashboardUpdated"));
      fetchSubscriptions();
    } catch (err) {
      showNotification(err.message, "error");
    }
  };

  const fetchSubscriptions = async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `${API_URL}/subscriptions?page=${page}&limit=${limit}&status=${statusFilter}`,
        {
          credentials: "include",
          cache: "no-store",
        }
      );

      if (!res.ok) throw new Error("Failed to fetch subscriptions");

      const data = await res.json();
      setSubscriptions(Array.isArray(data.data) ? data.data : []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error("Failed to fetch subscriptions from server:", err.message);
      setSubscriptions([]);
      setTotal(0);
      showNotification("Failed to load subscriptions from database", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubscriptions();
  }, [page, statusFilter]);

  useEffect(() => {
    const handleSync = () => fetchSubscriptions();
    const syncEvents = [
      "subscription_created",
      "subscription_updated",
      "delete_subscriptions",
      "invoice_paid",
      "new_invoice_request",
      "dashboard_update",
    ];
    if (socket) {
      syncEvents.forEach((evt) => socket.on(evt, handleSync));
    }
    window.addEventListener("subscriptionUpdated", handleSync);
    return () => {
      if (socket) {
        syncEvents.forEach((evt) => socket.off(evt, handleSync));
      }
      window.removeEventListener("subscriptionUpdated", handleSync);
    };
  }, [socket, page, statusFilter]);

  const handleApprove = async (sub) => {
    if (processingId === sub.id) return;
    setProcessingId(sub.id);

    try {
      // 1. Approve Subscription
      const res = await fetch(`${API_URL}/subscriptions/${sub.id}/action`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ action: "approve" }),
      });

      if (!res.ok) throw new Error("Approval failed");

      const data = await res.json();
      const project = data.project;

      // 2. Generate Invoice (Automated with Retries)
      if (project) {
        let attempts = 0;
        const maxAttempts = 3;
        let invoiceCreated = false;

        while (attempts < maxAttempts && !invoiceCreated) {
          try {
            // 30s timeout signal
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 30000);

            const invRes = await fetch(`${API_URL}/invoices/generate`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              credentials: "include",
              body: JSON.stringify({
                userId: sub.userId,
                projectId: project.id,
                plan: sub.plan,
              }),
              signal: controller.signal,
            });

            clearTimeout(timeoutId);

            if (invRes.ok) {
              const invData = await invRes.json();
              showNotification(
                `Approved & Invoice ${invData.referenceNumber} generated`,
                "success"
              );
              setApprovalResult({
                clientName: sub.userName || sub.userEmail || "Client",
                plan: sub.plan,
                invoiceRef: invData.referenceNumber,
                projectName: project.name || `${sub.plan} Project`,
                invoiceOk: true,
              });
              invoiceCreated = true;
            } else {
              throw new Error("Invoice generation failed");
            }
          } catch (e) {
            attempts++;
            console.error(`Invoice generation attempt ${attempts} failed:`, e);
            if (attempts === maxAttempts) {
              showNotification(
                "Approved but invoice generation failed. Please try manually.",
                "error"
              );
              setApprovalResult({
                clientName: sub.userName || sub.userEmail || "Client",
                plan: sub.plan,
                invoiceRef: null,
                projectName: project.name || `${sub.plan} Project`,
                invoiceOk: false,
              });
            } else {
              // Exponential backoff: 1s, 2s, 4s...
              await new Promise((r) =>
                setTimeout(r, Math.pow(2, attempts) * 1000)
              );
            }
          }
        }
      } else {
        showNotification("Approved (No Project Created)", "success");
        setApprovalResult({
          clientName: sub.userName || sub.userEmail || "Client",
          plan: sub.plan,
          invoiceRef: null,
          projectName: null,
          invoiceOk: false,
        });
      }

      fetchSubscriptions();
    } catch (err) {
      showNotification(err.message || "Error approving subscription", "error");
    } finally {
      setProcessingId(null);
    }
  };

  const handleAction = async (id, action, details = {}) => {
    try {
      const res = await fetch(`${API_URL}/subscriptions/${id}/action`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ action, details }),
      });

      if (!res.ok) throw new Error("Action failed");

      const actionPastTense =
        {
          approve: "approved",
          reject: "rejected",
          cancel: "cancelled",
          extend: "extended",
        }[action] || `${action}d`;

      showNotification(`Subscription ${actionPastTense} successfully`);
      fetchSubscriptions();
    } catch (err) {
      showNotification("Error performing action", "error");
    }
  };

  const showNotification = (message, type = "success") => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  const handleExport = async () => {
    try {
      const res = await fetch(`${API_URL}/subscriptions/export`, {
        credentials: "include",
      });
      if (res.ok) {
        const csvText = await res.text();
        const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", "subscriptions.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showNotification("Export successful");
        return;
      }

      const data = subscriptions;
      if (data.length === 0) {
        showNotification("No subscription records available to export", "error");
        return;
      }
      const csvContent =
        "data:text/csv;charset=utf-8," +
        ["User,Email,Plan,Status,Start Date,End Date,Amount"]
          .concat(
            data.map(
              (s) =>
                `"${s.userName || ""}","${s.userEmail || ""}","${s.plan || ""}","${s.status || ""}","${s.startDate || ""}","${s.endDate || ""}","${s.amount || ""}"`
            )
          )
          .join("\n");

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", "subscriptions.csv");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showNotification("Export successful");
    } catch (err) {
      showNotification("Export failed", "error");
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "active":
        return "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400";
      case "pending":
        return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400";
      case "expired":
        return "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400";
      case "cancelled":
        return "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getPlanDetails = (planName) => {
    if (!planName) return null;
    const resolved = getPackagePrice(planName);
    if (resolved > 0) {
      return { name: planName, price: resolved };
    }
    return null;
  };

  return (
    <div className="p-8 space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-3xl font-serif text-gray-900 dark:text-white">
          Subscription Management
        </h2>
        <div className="flex gap-4">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 bg-white dark:bg-akatech-card border border-gray-200 dark:border-white/10 rounded-lg text-sm text-gray-900 dark:text-white cursor-pointer"
          >
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <button
            onClick={handleExport}
            className="px-4 py-2 bg-akatech-gold text-white text-sm font-bold uppercase tracking-widest hover:bg-akatech-goldDark transition-colors flex items-center gap-2 rounded"
          >
            <Icons.Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {notification && (
        <div
          className={`p-4 rounded-lg mb-4 ${
            notification.type === "error"
              ? "bg-red-100 text-red-800"
              : "bg-green-100 text-green-800"
          }`}
        >
          {notification.message}
        </div>
      )}

      {approvalResult && (
        <div
          data-testid="approval-workflow-banner"
          className="p-5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-700/50 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
              <span>1-Click Approval Complete</span>
              <span aria-hidden="true">•</span>
              <span>{approvalResult.clientName}</span>
            </div>
            <p className="text-sm font-bold text-gray-900 dark:text-white">
              ✓ Subscription Approved ({approvalResult.plan}) →{" "}
              {approvalResult.invoiceOk && approvalResult.invoiceRef
                ? `✓ Invoice ${approvalResult.invoiceRef} Sent`
                : "Invoice Pending Manual Retry"}{" "}
              {approvalResult.projectName
                ? `→ ✓ Project "${approvalResult.projectName}" Ready`
                : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onNavigateTab && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateTab("projects")}
                  className="px-3.5 py-2 rounded-lg bg-akatech-gold text-black text-xs font-bold uppercase tracking-wider hover:bg-akatech-goldDark hover:text-white transition-colors cursor-pointer"
                >
                  Open Project Pipeline →
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab("billing")}
                  className="px-3.5 py-2 rounded-lg bg-white dark:bg-white/10 border border-emerald-300 dark:border-white/15 text-xs font-bold uppercase tracking-wider text-gray-800 dark:text-gray-200 hover:border-akatech-gold transition-colors cursor-pointer"
                >
                  View Invoices →
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setApprovalResult(null)}
              aria-label="Dismiss approval summary"
              className="p-2 text-gray-500 hover:text-gray-900 dark:hover:text-white cursor-pointer"
            >
              <Icons.X size={16} />
            </button>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-akatech-card rounded-lg border border-gray-200 dark:border-white/10 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 dark:bg-white/5 border-b border-gray-200 dark:border-white/10">
              <tr>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  User
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Plan Details
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Status
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Duration
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-white/5">
              {loading ? (
                <tr>
                  <td colSpan="5" className="px-6 py-4 text-center">
                    Loading...
                  </td>
                </tr>
              ) : subscriptions.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-6 py-4 text-center">
                    No subscriptions found
                  </td>
                </tr>
              ) : (
                subscriptions.map((sub) => {
                  const plan = getPlanDetails(sub.plan);
                  return (
                    <tr
                      key={sub.id}
                      className="hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                    >
                      <td className="px-6 py-4">
                        <div className="font-medium text-gray-900 dark:text-white">
                          {sub.userName}
                        </div>
                        <div className="text-xs text-gray-500">
                          {sub.userEmail}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-gray-900 dark:text-white">
                          {sub.plan}
                        </div>
                        <div className="text-xs text-gray-500">
                          {(() => {
                            const amountNum = parseNumericPrice(sub.amount);
                            const displayNum = plan?.price || amountNum;
                            return displayNum > 0
                              ? `GHS ${displayNum.toLocaleString()}`
                              : sub.amount || "GHS 0";
                          })()}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                            sub.status
                          )}`}
                        >
                          {sub.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-gray-500 dark:text-gray-400">
                        <div className="text-xs">
                          Start:{" "}
                          {sub.startDate
                            ? new Date(sub.startDate).toLocaleDateString()
                            : "Pending"}
                        </div>
                        <div className="text-xs">
                          End:{" "}
                          {sub.endDate
                            ? new Date(sub.endDate).toLocaleDateString()
                            : "Pending"}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex justify-end items-center gap-2">
                          <div className="flex items-center gap-2">
                            {sub.status === "pending" && (
                              <>
                                <button
                                  onClick={() => handleApprove(sub)}
                                  disabled={processingId === sub.id}
                                  className={`font-bold text-xs uppercase flex items-center gap-1 ${
                                    processingId === sub.id
                                      ? "text-gray-400"
                                      : "text-green-600 hover:text-green-900"
                                  }`}
                                >
                                  {processingId === sub.id && (
                                    <div className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                                  )}
                                  {processingId === sub.id
                                    ? "Processing"
                                    : "Approve"}
                                </button>
                                <button
                                  onClick={() => handleAction(sub.id, "reject")}
                                  className="text-red-600 hover:text-red-900 font-bold text-xs uppercase"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {sub.status === "active" && (
                              <>
                                <button
                                  onClick={() =>
                                    handleAction(sub.id, "extend", {
                                      months: 1,
                                    })
                                  }
                                  className="text-blue-600 hover:text-blue-900 font-bold text-xs uppercase"
                                >
                                  Extend
                                </button>
                                <button
                                  onClick={() => handleAction(sub.id, "cancel")}
                                  className="text-red-600 hover:text-red-900 font-bold text-xs uppercase"
                                >
                                  Cancel
                                </button>
                              </>
                            )}
                          </div>

                          <div className="h-4 w-px bg-gray-300 dark:bg-white/20 mx-1"></div>

                          <button
                            onClick={() => handleEditClick(sub)}
                            className="text-gray-500 hover:text-blue-600 dark:text-gray-400 dark:hover:text-blue-400 p-1 rounded-full hover:bg-gray-100 dark:hover:bg-white/5 transition-colors"
                            aria-label="Edit Subscription"
                            title="Edit"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteClick(sub)}
                            className="text-gray-500 hover:text-red-600 dark:text-gray-400 dark:hover:text-red-400 p-1 rounded-full hover:bg-gray-100 dark:hover:bg-white/5 transition-colors"
                            aria-label="Delete Subscription"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      <div className="flex justify-between items-center text-sm text-gray-500">
        <div>
          Showing {(page - 1) * limit + 1} to {Math.min(page * limit, total)} of{" "}
          {total} results
        </div>
        <div className="space-x-2">
          <button
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-3 py-1 border rounded disabled:opacity-50"
          >
            Previous
          </button>
          <button
            disabled={page * limit >= total}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1 border rounded disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      {/* Edit Modal */}
      {editModalOpen && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setEditModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-akatech-card rounded-lg shadow-xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center p-4 border-b border-gray-200 dark:border-white/10">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                Edit Subscription
              </h3>
              <button
                onClick={() => setEditModalOpen(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Plan
                </label>
                <input
                  type="text"
                  list="admin-subscription-packages"
                  value={editFormData.plan}
                  onChange={(e) => {
                    const nextPlan = e.target.value;
                    const resolved = getPackagePrice(nextPlan);
                    setEditFormData({
                      ...editFormData,
                      plan: nextPlan,
                      ...(resolved > 0 ? { amount: String(resolved) } : {}),
                    });
                  }}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-white/10 rounded-lg bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold focus:border-transparent cursor-pointer"
                />
                <datalist id="admin-subscription-packages">
                  {PRICING_PACKAGES.map((pkg) => (
                    <option key={pkg.name} value={pkg.name}>
                      GH₵ {pkg.price}
                    </option>
                  ))}
                  <option value={CUSTOM_ENTERPRISE_PACKAGE.name}>
                    GH₵ {CUSTOM_ENTERPRISE_PACKAGE.price}
                  </option>
                  {PROJECT_TYPES.flatMap((cat) =>
                    cat.items.map((item) => (
                      <option key={item.name} value={item.name}>
                        GH₵ {item.price.toLocaleString()}
                      </option>
                    ))
                  )}
                </datalist>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Status
                </label>
                <select
                  value={editFormData.status}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, status: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 dark:border-white/10 rounded-lg bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold focus:border-transparent cursor-pointer"
                >
                  <option value="active">Active</option>
                  <option value="pending">Pending</option>
                  <option value="expired">Expired</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={editFormData.startDate}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        startDate: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 dark:border-white/10 rounded-lg bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold focus:border-transparent cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={editFormData.endDate}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        endDate: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 dark:border-white/10 rounded-lg bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold focus:border-transparent cursor-pointer"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Amount
                </label>
                <input
                  type="text"
                  value={editFormData.amount}
                  onChange={(e) =>
                    setEditFormData({ ...editFormData, amount: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 dark:border-white/10 rounded-lg bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold focus:border-transparent cursor-pointer"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-bold text-white bg-akatech-gold hover:bg-akatech-goldDark rounded-lg transition-colors"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModalOpen && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setDeleteModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-akatech-card rounded-lg shadow-xl w-full max-w-sm overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 text-center">
              <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">
                Delete Subscription
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
                Are you sure you want to delete this subscription? This action
                cannot be undone.
              </p>
              <div className="flex justify-center gap-3">
                <button
                  onClick={() => setDeleteModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteConfirm}
                  className="px-4 py-2 text-sm font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
