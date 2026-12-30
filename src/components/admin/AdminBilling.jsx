import React, { useState, useEffect, useMemo } from "react";
import { Icons } from "@components/ui/Icons";
import { useSyncStatus } from "@components/ui/SyncStatusProvider";
import { useToast } from "@components/ui/ToastProvider";
import {
  PROJECT_TYPES,
  PRICING_PACKAGES,
  CUSTOM_ENTERPRISE_PACKAGE,
  getPackagePrice,
  parseNumericPrice,
} from "../../lib/constants";

export const AdminBilling = () => {
  const { addToast } = useToast();
  const { socket, status: socketStatus } = useSyncStatus(); // Use global socket
  const [invoices, setInvoices] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [newInvoice, setNewInvoice] = useState({
    projectId: "",
    userId: "",
    amount: "",
    dueDate: "",
    status: "Sent",
    description: "", // Added description
    paymentMethod: "",
    momoReference: "",
  });
  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);

  // Search, Filter, Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);

  // New States for Real-time & Audit
  const [auditLogs, setAuditLogs] = useState([]);
  const [showAuditLogs, setShowAuditLogs] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  // socketStatus is now from hook

  const fetchAuditLogs = async () => {
    try {
      const res = await fetch("/api/admin/audit-logs", {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setAuditLogs(data);
      }
    } catch (e) {
      console.error("Failed to fetch audit logs", e);
    }
  };

  const fetchInvoices = async () => {
    try {
      const res = await fetch("/api/admin/invoices", {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        const mapped = data.map((inv) => ({
          uuid: inv.id, // Real ID for API calls
          id: inv.referenceNumber || inv.id, // Display ID
          projectId: inv.projectId,
          userId: inv.userId,
          userName: inv.userName || null,
          userEmail: inv.userEmail || null,
          amount: parseFloat(inv.amount || 0),
          status: inv.status.charAt(0).toUpperCase() + inv.status.slice(1),
          date: new Date(inv.createdAt).toLocaleDateString(),
          // Store date in format for input type="date"
          rawDueDate: inv.dueDate
            ? new Date(inv.dueDate).toISOString().split("T")[0]
            : "",
          dueDate: inv.dueDate
            ? new Date(inv.dueDate).toLocaleDateString()
            : "Pending",
          description: inv.description,
        }));
        setInvoices(mapped);
      } else {
        setInvoices([]);
        addToast("Failed to load invoices from database", "error");
      }
    } catch (e) {
      console.error(e);
      setInvoices([]);
      addToast("Network error loading invoices from database", "error");
    }
  };

  useEffect(() => {
    fetchInvoices();
    fetchAuditLogs(); // Fetch initial logs
    const fetchProjectsAndClients = async () => {
      try {
        const [projRes, clientsRes] = await Promise.all([
          fetch("/api/admin/projects", { credentials: "include" }),
          fetch("/api/admin/clients", { credentials: "include" }).catch(() => null),
        ]);
        if (projRes.ok) {
          const data = await projRes.json();
          setProjects(Array.isArray(data) ? data : []);
        } else {
          setProjects([]);
        }
        if (clientsRes && clientsRes.ok) {
          const clientData = await clientsRes.json();
          setClients(Array.isArray(clientData) ? clientData : []);
        }
      } catch (e) {
        console.error("Failed to fetch admin projects/clients:", e);
        setProjects([]);
      }
    };
    fetchProjectsAndClients();

    if (socket) {
      const handleNewRequest = (newInv) => {
        const clientName = newInv?.user?.name || newInv?.clientName || "Client";
        addToast(`New invoice request from ${clientName}`, "info");
        fetchInvoices();
        fetchAuditLogs(); // Update logs
      };

      const handlePaid = (inv) => {
        const clientName = inv?.user?.name || inv?.clientName || "client";
        const refLabel = inv?.referenceNumber || inv?.id || "";
        addToast(
          `Invoice ${refLabel} paid by ${clientName}`,
          "success"
        );
        fetchInvoices();
        fetchAuditLogs();
      };

      const handleInvoiceSync = () => {
        fetchInvoices();
        fetchAuditLogs();
      };

      socket.on("new_invoice_request", handleNewRequest);
      socket.on("invoice_paid", handlePaid);
      socket.on("invoice_created", handleInvoiceSync);
      socket.on("invoice_updated", handleInvoiceSync);
      socket.on("invoice_deleted", handleInvoiceSync);
      socket.on("dashboard_update", handleInvoiceSync);

      return () => {
        socket.off("new_invoice_request", handleNewRequest);
        socket.off("invoice_paid", handlePaid);
        socket.off("invoice_created", handleInvoiceSync);
        socket.off("invoice_updated", handleInvoiceSync);
        socket.off("invoice_deleted", handleInvoiceSync);
        socket.off("dashboard_update", handleInvoiceSync);
      };
    }
  }, [socket]);

  const resetForm = () => {
    setNewInvoice({
      projectId: "",
      userId: "",
      amount: "",
      dueDate: "",
      status: "Sent",
      description: "",
      paymentMethod: "",
      momoReference: "",
    });
    setIsEditMode(false);
    setEditingId(null);
    setIsVerified(false);
  };

  const handleCreateOrUpdateInvoice = async (e) => {
    e.preventDefault();
    const url = isEditMode
      ? `/api/admin/invoices/${editingId}`
      : "/api/admin/invoices";
    const method = isEditMode ? "PATCH" : "POST";

    // Check if projectId is a valid project ID
    const matchedProject = projects.find(
      (p) => p.id === newInvoice.projectId
    );
    const isExistingProject = Boolean(matchedProject);
    let finalProjectId = newInvoice.projectId;
    let finalDescription = newInvoice.description;
    let finalUserId = newInvoice.userId || matchedProject?.userId || null;

    if (newInvoice.projectId && !isExistingProject) {
      // It's a Project Type string
      finalProjectId = null;
      finalDescription = `[Project Type: ${newInvoice.projectId}]\n\n${
        newInvoice.description || ""
      }`;
    }

    let cleanedMomo = "";
    if (newInvoice.status === "Paid" && newInvoice.paymentMethod === "momo") {
      cleanedMomo = String(newInvoice.momoReference || "")
        .trim()
        .replace(/\s+/g, "");
      if (!/^\d{11}$/.test(cleanedMomo)) {
        addToast(
          "Please enter a valid 11-digit MTN Mobile Money Transaction ID / Reference.",
          "error"
        );
        return;
      }
      if (!finalDescription?.includes(cleanedMomo)) {
        const refLine = `Paid via MOMO. Ref: ${cleanedMomo}`;
        finalDescription = finalDescription
          ? `${finalDescription}\n${refLine}`
          : refLine;
      }
    }

    const payload = {
      ...newInvoice,
      userId: finalUserId || undefined,
      projectId: finalProjectId,
      description: finalDescription,
      paymentMethod:
        newInvoice.status === "Paid" && newInvoice.paymentMethod
          ? newInvoice.paymentMethod
          : undefined,
      momoReference:
        newInvoice.status === "Paid" && newInvoice.paymentMethod === "momo"
          ? cleanedMomo
          : undefined,
    };

    try {
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        addToast(
          isEditMode
            ? "Invoice updated successfully"
            : "Invoice created successfully",
          "success"
        );
        fetchInvoices();
        setIsModalOpen(false);
        resetForm();
      } else {
        const err = await res.json();
        addToast(err.error || "Operation failed", "error");
      }
    } catch (e) {
      console.error(e);
      addToast("An error occurred", "error");
    }
  };

  const handleApprove = async (invoice) => {
    try {
      const res = await fetch(`/api/admin/invoices/${invoice.uuid}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          status: "Sent", // Approve and Send
        }),
      });

      if (res.ok) {
        addToast("Invoice approved and sent!", "success");
        window.dispatchEvent(new CustomEvent("dashboardUpdated"));
        window.dispatchEvent(new CustomEvent("billingUpdated"));
        fetchInvoices();
      } else {
        addToast("Failed to approve invoice", "error");
      }
    } catch (e) {
      addToast("Error approving invoice", "error");
    }
  };

  const handleConfirmPaid = async (invoice) => {
    try {
      const res = await fetch(`/api/admin/invoices/${invoice.uuid}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          status: "Paid",
        }),
      });

      if (res.ok) {
        addToast(`Payment verified and confirmed for ${invoice.id}!`, "success");
        window.dispatchEvent(new CustomEvent("dashboardUpdated"));
        window.dispatchEvent(new CustomEvent("billingUpdated"));
        fetchInvoices();
      } else {
        addToast("Failed to confirm payment", "error");
      }
    } catch (e) {
      addToast("Error confirming payment", "error");
    }
  };

  const handleDeleteInvoice = async (uuid) => {
    if (!window.confirm("Are you sure you want to delete this invoice?"))
      return;
    try {
      const res = await fetch(`/api/admin/invoices/${uuid}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        addToast("Invoice deleted", "success");
        window.dispatchEvent(new CustomEvent("dashboardUpdated"));
        window.dispatchEvent(new CustomEvent("billingUpdated"));
        fetchInvoices();
      } else {
        addToast("Failed to delete invoice", "error");
      }
    } catch (e) {
      addToast("Error deleting invoice", "error");
    }
  };

  const handleEditClick = (invoice) => {
    const desc = invoice.description || "";
    const momoMatch = desc.match(/Paid via MOMO\.\s*Ref:\s*(\d{11})/i);
    setNewInvoice({
      projectId: invoice.projectId || "",
      userId: invoice.userId || "",
      amount: invoice.amount ?? "",
      dueDate: invoice.rawDueDate || "",
      status: invoice.status || "Sent",
      description: desc,
      paymentMethod: momoMatch ? "momo" : "",
      momoReference: momoMatch ? momoMatch[1] : "",
    });
    setEditingId(invoice.uuid || invoice.id);
    setIsEditMode(true);
    setIsModalOpen(true);
  };

  const handleDownloadInvoice = async (invoice) => {
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF();
      doc.setFontSize(20);
      doc.text("AkaTech IT Solutions", 10, 20);
      doc.setFontSize(14);
      doc.text("INVOICE", 10, 40);
      doc.setFontSize(12);
      doc.text(`Invoice ID: ${invoice.id}`, 10, 50);
      if (invoice.userName || invoice.userEmail) {
        doc.text(`Client: ${invoice.userName || invoice.userEmail}`, 10, 60);
      }
      doc.text(`Date: ${invoice.date}`, 10, 70);
      doc.text(`Due Date: ${invoice.dueDate}`, 10, 80);
      const project = getProjectTitle(invoice);
      doc.text(`Project: ${project}`, 10, 90);
      doc.text(`Amount: GH₵ ${invoice.amount.toFixed(2)}`, 10, 105);
      doc.text(`Status: ${invoice.status}`, 10, 115);
      doc.save(`Invoice-${invoice.id}.pdf`);
    } catch (error) {
      console.error("Error generating PDF:", error);
      addToast("Failed to generate PDF", "error");
    }
  };

  const getProjectTitle = (invoice) => {
    if (!invoice) return "Unknown Project";
    if (invoice.projectId) {
      const project = projects.find((p) => p.id === invoice.projectId);
      if (project) return project.name || project.title || "Untitled Project";
    }
    if (invoice.description) {
      const match = invoice.description.match(/^\[Project Type: (.*?)\]/);
      if (match && match[1]) return match[1];
    }
    return invoice.projectId || "General Invoice";
  };

  // --- Pagination & Filtering Logic ---
  const filteredInvoices = useMemo(() => {
    return invoices.filter((invoice) => {
      const projectTitle = getProjectTitle(invoice).toLowerCase();
      const clientText = `${invoice.userName || ""} ${invoice.userEmail || ""}`.toLowerCase();
      const matchesSearch =
        invoice.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        projectTitle.includes(searchQuery.toLowerCase()) ||
        clientText.includes(searchQuery.toLowerCase()) ||
        (invoice.description &&
          invoice.description
            .toLowerCase()
            .includes(searchQuery.toLowerCase()));
      const matchesStatus =
        statusFilter === "all" || invoice.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [invoices, searchQuery, statusFilter, projects]);

  const totalPages = Math.ceil(filteredInvoices.length / itemsPerPage);
  const currentInvoices = filteredInvoices.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div className="p-8 space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-3xl font-serif text-gray-900 dark:text-white flex items-center gap-3">
          Financial Management
          <span
            className={`flex h-3 w-3 rounded-full ${
              socketStatus === "synced" || socketStatus === "connected"
                ? "bg-green-500"
                : socketStatus === "error"
                ? "bg-red-500"
                : "bg-yellow-500"
            }`}
            title={`Sync Status: ${socketStatus}`}
          />
        </h2>
        <div className="flex gap-2">
          <button
            onClick={() => setShowAuditLogs(!showAuditLogs)}
            className="px-4 py-2 bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 text-sm font-bold uppercase tracking-widest hover:bg-gray-200 dark:hover:bg-white/10 transition-colors flex items-center gap-2 rounded"
          >
            <Icons.History className="w-4 h-4" />{" "}
            {showAuditLogs ? "Hide Logs" : "Audit Logs"}
          </button>
          <button
            onClick={() => {
              resetForm();
              setIsModalOpen(true);
            }}
            className="px-4 py-2 bg-akatech-gold text-white text-sm font-bold uppercase tracking-widest hover:bg-akatech-goldDark transition-colors flex items-center gap-2 rounded"
          >
            <Icons.Plus className="w-4 h-4" /> Create Invoice
          </button>
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-akatech-card p-4 rounded-lg border border-gray-200 dark:border-white/10 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Icons.Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by ID, Project, or Description..."
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-transparent text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
          />
        </div>
        <select
          className="px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-transparent text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
        >
          <option value="all">All Statuses</option>
          <option value="Requested">Requested</option>
          <option value="Pending Verification">Pending Verification</option>
          <option value="Draft">Draft</option>
          <option value="Sent">Sent</option>
          <option value="Paid">Paid</option>
          <option value="Overdue">Overdue</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      {showAuditLogs && (
        <div className="bg-white dark:bg-akatech-card rounded-lg border border-gray-200 dark:border-white/10 overflow-hidden shadow-sm mb-6">
          <div className="p-4 border-b border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/5">
            <h3 className="font-bold text-gray-900 dark:text-white">
              System Audit Logs
            </h3>
          </div>
          <div className="max-h-60 overflow-y-auto p-4 space-y-2">
            {auditLogs.length === 0 ? (
              <p className="text-gray-500 dark:text-gray-400 text-sm">
                No logs available.
              </p>
            ) : (
              auditLogs.map((log) => {
                const logDate = log.createdAt || log.timestamp;
                let formattedDetails = "";
                if (typeof log.details === "string") {
                  try {
                    formattedDetails = JSON.stringify(JSON.parse(log.details || "{}"));
                  } catch {
                    formattedDetails = log.details;
                  }
                } else if (log.details && typeof log.details === "object") {
                  formattedDetails = JSON.stringify(log.details);
                } else {
                  formattedDetails = "{}";
                }
                return (
                <div
                  key={log.id}
                  className="text-sm border-b border-gray-100 dark:border-white/5 last:border-0 pb-2"
                >
                  <span className="font-mono text-xs text-gray-400">
                    {logDate ? new Date(logDate).toLocaleString() : ""}
                  </span>
                  <span className="mx-2 font-bold text-akatech-gold">
                    {log.action}
                  </span>
                  <span className="text-gray-600 dark:text-gray-300">
                    by {log.performedBy || "System"}
                  </span>
                  <div className="text-xs text-gray-500 dark:text-gray-400 pl-4 mt-1">
                    {formattedDetails}
                  </div>
                </div>
                );
              })
            )}
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-akatech-card rounded-lg border border-gray-200 dark:border-white/10 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 dark:bg-white/5 border-b border-gray-200 dark:border-white/10">
              <tr>
                <th scope="col" className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Invoice ID
                </th>
                <th scope="col" className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Client
                </th>
                <th scope="col" className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Project
                </th>
                <th scope="col" className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Date
                </th>
                <th scope="col" className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Amount
                </th>
                <th scope="col" className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Paid
                </th>
                <th scope="col" className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Status
                </th>
                <th scope="col" className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-white/5">
              {currentInvoices.map((invoice) => (
                <tr
                  key={invoice.id}
                  className="hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                >
                  <td className="px-6 py-4 font-mono text-gray-600 dark:text-gray-300">
                    <div>{invoice.id}</div>
                    {(() => {
                      const refMatch = invoice.description?.match(
                        /Ref:\s*([A-Za-z0-9-]+)/i
                      );
                      return refMatch ? (
                        <div className="text-[11px] font-sans text-gray-500 dark:text-gray-400 mt-0.5">
                          Ref: {refMatch[1]}
                        </div>
                      ) : null;
                    })()}
                  </td>
                  <td className="px-6 py-4 text-gray-700 dark:text-gray-300">
                    <div className="font-medium text-gray-900 dark:text-white">
                      {invoice.userName || "Unassigned"}
                    </div>
                    {invoice.userEmail && (
                      <div className="text-xs text-gray-500">{invoice.userEmail}</div>
                    )}
                  </td>
                  <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">
                    {getProjectTitle(invoice)}
                  </td>
                  <td className="px-6 py-4 text-gray-500 dark:text-gray-400">
                    {invoice.date}
                  </td>
                  <td className="px-6 py-4 font-mono font-medium text-gray-900 dark:text-white">
                    GH₵ {invoice.amount.toFixed(2)}
                  </td>
                  <td className="px-6 py-4 font-mono font-medium text-green-600 dark:text-green-400">
                    GH₵{" "}
                    {(invoice.status === "Paid" ? invoice.amount : 0).toFixed(
                      2
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        invoice.status === "Paid"
                          ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                          : invoice.status === "Pending Verification"
                          ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300"
                          : invoice.status === "Overdue"
                          ? "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400"
                          : "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400"
                      }`}
                    >
                      {invoice.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end items-center gap-2">
                      {invoice.status === "Requested" && (
                        <button
                          type="button"
                          onClick={() => handleApprove(invoice)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 hover:bg-emerald-600 hover:text-white text-xs font-bold whitespace-nowrap transition-colors"
                          title="Approve Request and Send to Client"
                        >
                          <Icons.CheckCircle className="w-3.5 h-3.5" />
                          Approve &amp; Send
                        </button>
                      )}
                      {invoice.status === "Pending Verification" && (
                        <button
                          type="button"
                          onClick={() => handleConfirmPaid(invoice)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-600 text-white hover:bg-indigo-700 text-xs font-bold whitespace-nowrap transition-colors shadow-sm"
                          title="Verify Reference and Mark Invoice Paid"
                        >
                          <Icons.CheckCircle className="w-3.5 h-3.5" />
                          Confirm Paid
                        </button>
                      )}
                      <button
                        onClick={() => handleEditClick(invoice)}
                        className="text-gray-400 hover:text-blue-500 transition-colors"
                        title="Edit"
                      >
                        <Icons.Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteInvoice(invoice.uuid)}
                        className={`transition-colors ${
                          invoice.status === "Paid"
                            ? "text-gray-600 cursor-not-allowed"
                            : "text-gray-400 hover:text-red-500"
                        }`}
                        title={
                          invoice.status === "Paid"
                            ? "Cannot delete paid invoice"
                            : "Delete"
                        }
                        disabled={invoice.status === "Paid"}
                      >
                        <Icons.Trash className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDownloadInvoice(invoice)}
                        className="text-gray-400 hover:text-akatech-gold transition-colors"
                        title="Download"
                      >
                        <Icons.Download className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex justify-between items-center mt-4">
          <span className="text-sm text-gray-500 dark:text-gray-400">
            Page {currentPage} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="px-4 py-2 text-sm bg-gray-100 dark:bg-white/10 rounded-lg disabled:opacity-50 hover:bg-gray-200 dark:hover:bg-white/20 transition-colors"
            >
              Previous
            </button>
            <button
              onClick={() =>
                setCurrentPage((prev) => Math.min(prev + 1, totalPages))
              }
              disabled={currentPage === totalPages}
              className="px-4 py-2 text-sm bg-gray-100 dark:bg-white/10 rounded-lg disabled:opacity-50 hover:bg-gray-200 dark:hover:bg-white/20 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-billing-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-akatech-card w-full max-w-lg rounded-lg shadow-xl p-6 border border-gray-200 dark:border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="admin-billing-modal-title"
              className="text-xl font-bold text-gray-900 dark:text-white mb-6"
            >
              {isEditMode ? "Edit Invoice" : "Create New Invoice"}
            </h3>
            <form
              onSubmit={handleCreateOrUpdateInvoice}
              className="space-y-4 overflow-y-scroll no-scrollbar max-h-[60vh]"
              aria-label="create-invoice-form"
            >
              {clients.length > 0 && (
                <div>
                  <label
                    htmlFor="invoiceClient"
                    className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                  >
                    Client
                  </label>
                  <select
                    id="invoiceClient"
                    className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none cursor-pointer"
                    value={newInvoice.userId || ""}
                    onChange={(e) =>
                      setNewInvoice({ ...newInvoice, userId: e.target.value })
                    }
                  >
                    <option value="">Auto / Select Client</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label
                  htmlFor="invoiceProject"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Project
                </label>
                <select
                  id="invoiceProject"
                  required={!newInvoice.projectId}
                  className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none cursor-pointer"
                  value={newInvoice.projectId || ""}
                  onChange={(e) => {
                    const selectedValue = e.target.value;
                    let newAmount = newInvoice.amount;
                    let nextUserId = newInvoice.userId;

                    const linkedProj = projects.find((p) => p.id === selectedValue);
                    if (linkedProj) {
                      if (linkedProj.userId) {
                        nextUserId = linkedProj.userId;
                      }
                      const projPrice = getPackagePrice(
                        linkedProj.plan || linkedProj.name || linkedProj.title
                      );
                      if (projPrice > 0) {
                        newAmount = projPrice;
                      }
                    } else {
                      const directPrice = getPackagePrice(selectedValue);
                      if (directPrice > 0) {
                        newAmount = directPrice;
                      }
                    }

                    setNewInvoice({
                      ...newInvoice,
                      projectId: selectedValue,
                      userId: nextUserId,
                      amount: newAmount,
                    });
                  }}
                >
                  <option value="">Select a Project</option>
                  {projects.length > 0 && (
                    <optgroup label="Active Projects">
                      {projects.map((p) => {
                        const projPrice = getPackagePrice(
                          p.plan || p.name || p.title
                        );
                        return (
                          <option key={p.id} value={p.id}>
                            {p.name || p.title || "Untitled Project"}
                            {projPrice > 0
                              ? ` (${p.plan || "Package"} - GH₵ ${projPrice.toLocaleString()})`
                              : ""}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                  <optgroup label="Featured Packages">
                    {PRICING_PACKAGES.map((pkg) => (
                      <option key={pkg.name} value={pkg.name}>
                        {pkg.name} - GH₵ {pkg.price}
                      </option>
                    ))}
                    <option value={CUSTOM_ENTERPRISE_PACKAGE.name}>
                      {CUSTOM_ENTERPRISE_PACKAGE.name} - GH₵{" "}
                      {CUSTOM_ENTERPRISE_PACKAGE.price}
                    </option>
                  </optgroup>
                  {PROJECT_TYPES.map((cat) => (
                    <optgroup key={cat.category} label={cat.category}>
                      {cat.items.map((item) => (
                        <option key={item.name} value={item.name}>
                          {item.name} - GH₵{" "}
                          {(
                            parseNumericPrice(item.price) ||
                            getPackagePrice(item.name)
                          ).toLocaleString()}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                {/* If projectId is missing but we have a description, it might be a new project request type */}
                {!newInvoice.projectId && newInvoice.description && (
                  <p className="text-xs text-yellow-600 mt-1">
                    * This might be a generic request. Please assign a project
                    if applicable.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="invoiceAmount"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Amount (GH₵)
                </label>
                <input
                  id="invoiceAmount"
                  type="number"
                  step="0.01"
                  required
                  className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none cursor-pointer"
                  value={newInvoice.amount}
                  onChange={(e) =>
                    setNewInvoice({ ...newInvoice, amount: e.target.value })
                  }
                />
              </div>

              <div>
                <label
                  htmlFor="invoiceDueDate"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Due Date
                </label>
                <input
                  id="invoiceDueDate"
                  type="date"
                  required
                  className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none cursor-pointer"
                  value={newInvoice.dueDate}
                  onChange={(e) =>
                    setNewInvoice({ ...newInvoice, dueDate: e.target.value })
                  }
                />
              </div>

              <div>
                <label
                  htmlFor="invoiceStatus"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Status
                </label>
                <select
                  id="invoiceStatus"
                  required
                  className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none cursor-pointer"
                  value={newInvoice.status}
                  onChange={(e) =>
                    setNewInvoice({ ...newInvoice, status: e.target.value })
                  }
                >
                  <option value="Requested">Requested</option>
                  <option value="Pending Verification">Pending Verification</option>
                  <option value="Draft">Draft</option>
                  <option value="Sent">Sent</option>
                  <option value="Paid">Paid</option>
                  <option value="Overdue">Overdue</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>

              {newInvoice.status === "Paid" && (
                <div className="space-y-4 p-4 rounded-xl bg-amber-50/60 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/40">
                  <div>
                    <label
                      htmlFor="adminPaymentMethod"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                    >
                      Payment Method
                    </label>
                    <select
                      id="adminPaymentMethod"
                      className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none"
                      value={newInvoice.paymentMethod || ""}
                      onChange={(e) =>
                        setNewInvoice({
                          ...newInvoice,
                          paymentMethod: e.target.value,
                          momoReference:
                            e.target.value === "momo"
                              ? newInvoice.momoReference || ""
                              : "",
                        })
                      }
                    >
                      <option value="">General / Already Recorded</option>
                      <option value="momo">
                        MTN Mobile Money (11-digit Transaction ID)
                      </option>
                      <option value="bank">Bank Transfer</option>
                      <option value="card">Card</option>
                    </select>
                  </div>

                  {newInvoice.paymentMethod === "momo" && (
                    <div>
                      <label
                        htmlFor="adminMomoReference"
                        className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                      >
                        MTN MoMo Transaction ID / Reference (11 Digits)
                      </label>
                      <input
                        id="adminMomoReference"
                        type="text"
                        inputMode="numeric"
                        maxLength={11}
                        pattern="\d{11}"
                        required
                        className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-white/5 text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none font-mono"
                        value={newInvoice.momoReference || ""}
                        onChange={(e) =>
                          setNewInvoice({
                            ...newInvoice,
                            momoReference: e.target.value,
                          })
                        }
                        placeholder="Enter 11-digit Transaction ID (e.g. 41827593012)"
                      />
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                        MTN Mobile Money Transaction IDs are 11 digits (not 10).
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Description / Request Details Field */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Description / Request Details
                </label>
                <textarea
                  className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-gray-50 dark:bg-white/5 text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none min-h-[100px]"
                  value={newInvoice.description || ""}
                  onChange={(e) =>
                    setNewInvoice({
                      ...newInvoice,
                      description: e.target.value,
                    })
                  }
                  placeholder="Invoice details or client request message..."
                />
              </div>

              {/* Verification Checkbox for Requests/Approvals */}
              {(newInvoice.status === "Paid" ||
                newInvoice.status === "Sent") && (
                <div className="flex items-center gap-2 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-100 dark:border-blue-800">
                  <input
                    type="checkbox"
                    id="verifyTransaction"
                    checked={isVerified}
                    onChange={(e) => setIsVerified(e.target.checked)}
                    className="w-4 h-4 text-akatech-gold border-gray-300 rounded focus:ring-akatech-gold"
                  />
                  <label
                    htmlFor="verifyTransaction"
                    className="text-sm text-gray-700 dark:text-gray-300 cursor-pointer select-none"
                  >
                    I have verified the transaction details and project
                    deliverables.
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    resetForm();
                  }}
                  className="px-4 py-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    (newInvoice.status === "Paid" ||
                      newInvoice.status === "Sent") &&
                    !isVerified
                  }
                  className={`px-6 py-2 rounded-lg font-bold transition-colors ${
                    (newInvoice.status === "Paid" ||
                      newInvoice.status === "Sent") &&
                    !isVerified
                      ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                      : "bg-akatech-gold text-white hover:bg-akatech-goldDark"
                  }`}
                >
                  {isEditMode ? "Update Invoice" : "Generate Invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
