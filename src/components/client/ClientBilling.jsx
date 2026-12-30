import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Icons } from "@components/ui/Icons";
import { useToast } from "@components/ui/ToastProvider";
import { useSyncStatus } from "@components/ui/SyncStatusProvider";
import {
  PROJECT_TYPES,
  PRICING_PACKAGES,
  CUSTOM_ENTERPRISE_PACKAGE,
  getPackagePrice,
  parseNumericPrice,
} from "../../lib/constants";

export const ClientBilling = ({ user }) => {
  const { addToast } = useToast();
  const { socket } = useSyncStatus();
  const [invoices, setInvoices] = useState([]);
  const [filterStatus, setFilterStatus] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentInvoice, setPaymentInvoice] = useState(null);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [requestData, setRequestData] = useState({
    subject: "Invoice Request",
    message: "",
    projectId: "",
  });
  const [projects, setProjects] = useState([]);
  const [editingInvoiceId, setEditingInvoiceId] = useState(null);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [paymentDetails, setPaymentDetails] = useState({
    cardNumber: "",
    expiry: "",
    cvv: "",
  });
  const [paymentMethod, setPaymentMethod] = useState("momo");
  const [paymentReference, setPaymentReference] = useState("");
  const [socketStatus, setSocketStatus] = useState("disconnected");
  const [projectOptions, setProjectOptions] = useState(PROJECT_TYPES);
  const [subscriptions, setSubscriptions] = useState([]);
  const [isLoadingBilling, setIsLoadingBilling] = useState(false);
  const [billingError, setBillingError] = useState("");
  const [bankDetails, setBankDetails] = useState({
    bankName: "Standard Chartered",
    accountName: "AkaTech Solutions",
    accountNumber: "1234567890",
    branch: "Osu",
    mobileMoneyNumber: "0244027477",
    mobileMoneyName: "Felix Akabati",
  });

  const fetchWithBillingRetry = async (url, retries = 2) => {
    let attempt = 0;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      try {
        const res = await fetch(url, {
          credentials: "include",
          cache: "no-store",
        });
        const transientStatus = [500, 502, 503, 504].includes(res.status);
        if (!transientStatus || attempt >= retries) {
          return res;
        }
      } catch (err) {
        if (attempt >= retries) {
          throw err;
        }
      }
      const delayMs = 120 * Math.pow(2, attempt);
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  };

  const fetchData = useCallback(async () => {
    setIsLoadingBilling(true);
    try {
      const [invRes, projRes, settingsRes, subRes] = await Promise.all([
        fetchWithBillingRetry("/api/client/invoices"),
        fetch("/api/client/projects", {
          credentials: "include",
          cache: "no-store",
        }).catch(() => null),
        fetch("/api/settings", {
          credentials: "include",
          cache: "no-store",
        }).catch(() => null),
        fetch("/api/client/subscriptions", {
          credentials: "include",
          cache: "no-store",
        }).catch(() => null),
      ]);

      if (!invRes.ok) {
        const errPayload = await invRes.json().catch(() => ({}));
        const err = new Error(
          errPayload?.error || errPayload?.message || "Failed to fetch invoices"
        );
        err.status = invRes.status;
        throw err;
      }

      if (!projRes || !projRes.ok) {
        console.warn("Failed to fetch projects");
      }

      const invData = await invRes.json();
      if (!Array.isArray(invData)) {
        throw new Error("Invalid invoices response payload");
      }
      const projData =
        projRes && projRes.ok ? await projRes.json().catch(() => []) : [];

      if (settingsRes && settingsRes.ok) {
        const settingsData = await settingsRes.json().catch(() => null);
        if (settingsData && Object.keys(settingsData).length > 0) {
          setBankDetails((prev) => ({
            ...prev,
            ...settingsData,
          }));
        }
      }

      if (subRes && subRes.ok) {
        const subData = await subRes.json().catch(() => []);
        if (Array.isArray(subData)) {
          setSubscriptions(subData);
        }
      }

      const mapped = invData.map((inv) => {
        const rawStatus = (inv.status || "unpaid").toLowerCase().trim();
        let status =
          rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1);
        if (["sent", "issued", "due"].includes(rawStatus)) status = "Unpaid";
        if (rawStatus === "pending verification") status = "Pending Verification";

        return {
          uuid: inv.id,
          id: inv.referenceNumber || inv.id,
          projectId: inv.projectId,
          amount: parseFloat(inv.amount || 0),
          status: status,
          date: new Date(inv.createdAt).toLocaleDateString(),
          dueDate: inv.dueDate
            ? new Date(inv.dueDate).toLocaleDateString()
            : "Pending",
          description: inv.description,
        };
      });
      setInvoices(mapped);
      setProjects(Array.isArray(projData) ? projData : []);
      setBillingError("");
    } catch (e) {
      console.error("Error fetching billing data:", e);
      const isAuthIssue = e?.status === 401 || e?.status === 403;
      setBillingError(
        isAuthIssue
          ? "Your session needs to be refreshed. Please sign in again and retry."
          : "Unable to load billing data right now. The database may be waking up — please click Retry."
      );
      addToast("Failed to load billing data. Please try again.", "error");
    } finally {
      setIsLoadingBilling(false);
    }
  }, [user?.email, addToast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    fetch("/api/projects/options")
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error("Failed to fetch project options");
      })
      .then((data) => {
        if (data && Array.isArray(data)) {
          setProjectOptions(data);
        }
      })
      .catch((e) => console.error(e));
  }, []);

  useEffect(() => {
    if (!socket) return;

    const handleInvoiceCreated = () => {
      fetchData();
      addToast("New invoice received", "info");
    };

    const handleInvoiceUpdated = () => {
      fetchData();
      addToast("Invoice updated", "info");
    };

    const handleInvoicePaid = () => {
      fetchData();
      addToast("Invoice paid successfully", "success");
    };

    const handleInvoiceDeleted = () => {
      fetchData();
      window.dispatchEvent(new CustomEvent("dashboardUpdated"));
    };

    const handleProjectOptionsUpdated = (data) => {
      if (data && Array.isArray(data)) {
        setProjectOptions(data);
      }
    };

    socket.on("invoice_created", handleInvoiceCreated);
    socket.on("invoice_generated", handleInvoiceCreated); // Handle auto-generated invoices
    socket.on("invoice_updated", handleInvoiceUpdated);
    socket.on("invoice_paid", handleInvoicePaid);
    socket.on("invoice_deleted", handleInvoiceDeleted);
    socket.on("dashboard_update", fetchData);
    socket.on("project_options_updated", handleProjectOptionsUpdated);

    socket.on("connect", () => setSocketStatus("connected"));
    socket.on("disconnect", () => setSocketStatus("disconnected"));
    socket.on("connect_error", () => setSocketStatus("error"));

    return () => {
      socket.off("invoice_created", handleInvoiceCreated);
      socket.off("invoice_generated", handleInvoiceCreated);
      socket.off("invoice_updated", handleInvoiceUpdated);
      socket.off("invoice_paid", handleInvoicePaid);
      socket.off("invoice_deleted", handleInvoiceDeleted);
      socket.off("dashboard_update", fetchData);
      socket.off("project_options_updated", handleProjectOptionsUpdated);
      socket.off("connect");
      socket.off("disconnect");
      socket.off("connect_error");
    };
  }, [socket, fetchData, addToast]);

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat("en-GH", {
      style: "currency",
      currency: "GHS",
    }).format(amount);
  };

  const stats = useMemo(() => {
    const totalOutstanding = invoices
      .filter((inv) => ["Unpaid", "Sent", "Overdue"].includes(inv.status))
      .reduce((acc, curr) => acc + curr.amount, 0);

    const totalPaid = invoices
      .filter((inv) => inv.status === "Paid")
      .reduce((acc, curr) => acc + curr.amount, 0);

    const overdueAmount = invoices
      .filter((inv) => inv.status === "Overdue")
      .reduce((acc, curr) => acc + curr.amount, 0);

    // Find next due date
    const unpaidWithDates = invoices
      .filter(
        (inv) =>
          ["Unpaid", "Sent", "Overdue"].includes(inv.status) &&
          inv.dueDate !== "Pending",
      )
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

    const nextDue =
      unpaidWithDates.length > 0 ? unpaidWithDates[0].dueDate : "N/A";

    return { totalOutstanding, totalPaid, overdueAmount, nextDue };
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const projectTitle =
        projects.find((p) => p.id === inv.projectId)?.title ||
        projects.find((p) => p.id === inv.projectId)?.name ||
        inv.projectId ||
        "";
      const matchesSearch =
        inv.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        projectTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (inv.description &&
          inv.description.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesStatus =
        filterStatus === "All" || inv.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [invoices, searchQuery, filterStatus, projects]);

  const totalPages = Math.ceil(filteredInvoices.length / itemsPerPage);
  const currentInvoices = filteredInvoices.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage,
  );

  const getDisplayProject = (invoice) => {
    if (invoice.projectId) {
      const p = projects.find((proj) => proj.id === invoice.projectId);
      if (p) return p.name || p.title || "Untitled Project";
    }
    const match = invoice.description?.match(/^\[Project Type: (.*?)\]/);
    return match ? match[1] : invoice.projectId || "General Invoice";
  };

  const handleDownloadInvoice = (invoice) => {
    setIsDownloading(true);
    // Use setTimeout to allow the UI to update with the loading state before generating PDF
    setTimeout(async () => {
      try {
        const { jsPDF } = await import("jspdf");
        const doc = new jsPDF();

        // Add content to PDF
        doc.setFontSize(20);
        doc.text("AkaTech IT Solutions", 10, 20);

        doc.setFontSize(14);
        doc.text("INVOICE", 10, 40);

        doc.setFontSize(12);
        doc.text(`Invoice ID: ${invoice.id}`, 10, 50);
        doc.text(`Date: ${invoice.date}`, 10, 60);
        doc.text(`Due Date: ${invoice.dueDate}`, 10, 70);

        const project = getDisplayProject(invoice);
        doc.text(`Project: ${project}`, 10, 80);

        doc.text(`Amount: GH₵ ${invoice.amount.toFixed(2)}`, 10, 100);
        doc.text(`Status: ${invoice.status}`, 10, 110);

        // Save the PDF
        doc.save(`Invoice-${invoice.id}.pdf`);
      } catch (error) {
        console.error("Error generating PDF:", error);
        addToast("Failed to generate invoice PDF. Please try again.", "error");
      } finally {
        setIsDownloading(false);
      }
    }, 100);
  };

  const handleDeleteRequest = async (invoiceOrId) => {
    const targetId =
      typeof invoiceOrId === "object"
        ? invoiceOrId.uuid || invoiceOrId.id
        : invoiceOrId;
    if (
      !window.confirm("Are you sure you want to delete this invoice request?")
    )
      return;

    try {
      const res = await fetch(`/api/client/invoices/${targetId}`, {
        method: "DELETE",
        credentials: "include",
      });

      if (res.ok) {
        addToast("Invoice request deleted successfully", "success");
        setInvoices((prev) =>
          prev.filter((inv) => (inv.uuid || inv.id) !== targetId && inv.id !== targetId),
        );
        window.dispatchEvent(new CustomEvent("dashboardUpdated"));
        window.dispatchEvent(new CustomEvent("billingUpdated"));
      } else {
        const data = await res.json();
        addToast(data.error || "Failed to delete request", "error");
      }
    } catch (e) {
      console.error("Delete error:", e);
      addToast("Error deleting request", "error");
    }
  };

  const handleEditRequest = (invoice) => {
    setEditingInvoiceId(invoice.uuid || invoice.id);
    setRequestData({
      subject: "Edit Invoice Request",
      message: invoice.description || "",
      projectId: invoice.projectId || "",
    });
    setIsModalOpen(true);
  };

  const handleRequestInvoice = async (e) => {
    e.preventDefault();
    if (!requestData.projectId) {
      addToast("Please select a project", "error");
      return;
    }
    if (!requestData.message.trim()) {
      addToast("Please provide details for the invoice", "error");
      return;
    }

    setIsSubmittingRequest(true);

    try {
      const linkedProject = projects.find(
        (p) => p.id === requestData.projectId,
      );
      const isExistingProject = Boolean(linkedProject);

      let estimatedAmount = 0;
      if (isExistingProject) {
        estimatedAmount = getPackagePrice(
          linkedProject.plan || linkedProject.title || linkedProject.name,
          projectOptions,
        );
      } else {
        estimatedAmount = getPackagePrice(
          requestData.projectId,
          projectOptions,
        );
      }

      const payload = {
        subject: requestData.subject,
        message: isExistingProject
          ? requestData.message
          : `[Project Type: ${requestData.projectId}]\n\n${requestData.message}`,
        projectId: isExistingProject ? requestData.projectId : null,
        amount: estimatedAmount,
      };

      let res;
      if (editingInvoiceId) {
        res = await fetch(`/api/client/invoices/${editingInvoiceId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(payload),
        });
      } else {
        res = await fetch("/api/invoices/request", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify(payload),
        });
      }

      const data = await res.json();

      if (res.ok) {
        addToast(
          editingInvoiceId
            ? "Invoice request updated successfully!"
            : "Invoice request submitted successfully!",
          "success",
        );
        setIsModalOpen(false);
        const editedId = editingInvoiceId;
        setEditingInvoiceId(null);
        setRequestData({
          subject: "Invoice Request",
          message: "",
          projectId: "",
        });

        if (editedId) {
          setInvoices((prev) =>
            prev.map((inv) =>
              (inv.uuid || inv.id) === editedId
                ? {
                    ...inv,
                    description: payload.message,
                    projectId: payload.projectId || inv.projectId,
                  }
                : inv,
            ),
          );
        } else {
          const newInvoice = data.invoice;
          const rawStatus = (newInvoice.status || "requested").toLowerCase();
          const mapped = {
            uuid: newInvoice.id,
            id: newInvoice.referenceNumber || newInvoice.id,
            projectId: newInvoice.projectId,
            amount: parseFloat(newInvoice.amount || 0),
            status: rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1),
            date: new Date(newInvoice.createdAt).toLocaleDateString(),
            dueDate: "Pending",
            description: payload.message,
          };
          setInvoices((prev) => [mapped, ...prev]);
        }
      } else {
        addToast(data.error || "Failed to submit request", "error");
      }
    } catch (e) {
      addToast("Error submitting request", "error");
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  const isPayableInvoice = (invoice) =>
    ["Unpaid", "Sent", "Overdue", "Issued", "Due"].includes(invoice?.status) ||
    (invoice?.status === "Requested" && Number(invoice?.amount || 0) > 0);

  const payableInvoices = useMemo(
    () => invoices.filter(isPayableInvoice),
    [invoices],
  );

  const handlePayNow = (invoice, preferredMethod = null) => {
    if (!invoice) return;
    setPaymentMethod(preferredMethod || "momo");
    setPaymentInvoice(invoice);
    setIsPaymentModalOpen(true);
  };

  const handleInvoiceSelect = (invoice) => {
    if (!invoice) return;
    if (isPayableInvoice(invoice)) {
      handlePayNow(invoice);
      return;
    }
    if (invoice.status === "Pending Verification") {
      addToast(
        `Payment reference for Invoice #${invoice.id} is submitted and awaiting admin verification.`,
        "info",
      );
      return;
    }
    if (invoice.status === "Requested" || invoice.status === "Draft") {
      addToast(
        `Invoice #${invoice.id} is awaiting admin price confirmation. Once set or sent, click it to pay.`,
        "info",
      );
      return;
    }
    if (invoice.status === "Paid") {
      addToast(
        `Invoice #${invoice.id} is already paid. Click Download to save your receipt.`,
        "info",
      );
    }
  };

  const processPayment = async (e) => {
    e.preventDefault();
    setIsProcessingPayment(true);

    // Validation
    const normalizedReference =
      paymentMethod === "momo"
        ? paymentReference.trim().replace(/\s+/g, "")
        : paymentReference.trim();

    if (paymentMethod === "momo") {
      const momoRefRegex = /^\d{11}$/;
      if (!momoRefRegex.test(normalizedReference)) {
        addToast(
          "Please enter a valid 11-digit MTN Mobile Money Transaction ID / Reference.",
          "error",
        );
        setIsProcessingPayment(false);
        return;
      }
    } else if (paymentMethod === "bank") {
      if (!normalizedReference || normalizedReference.length < 5) {
        addToast("Please enter a valid transaction reference.", "error");
        setIsProcessingPayment(false);
        return;
      }
    } else if (paymentMethod === "card") {
      const digitsOnly = String(paymentDetails.cardNumber || "").replace(/\s+/g, "");
      if (
        !digitsOnly ||
        digitsOnly.length < 16 ||
        !paymentDetails.expiry ||
        !paymentDetails.cvv
      ) {
        addToast("Please enter valid card details.", "error");
        setIsProcessingPayment(false);
        return;
      }
    }

    try {
      const payload = {
        method: paymentMethod,
        reference: normalizedReference,
        details:
          paymentMethod === "card"
            ? {
                last4: paymentDetails.cardNumber.slice(-4),
                expiry: paymentDetails.expiry,
              }
            : paymentDetails,
      };

      const targetInvoiceId = paymentInvoice.uuid || paymentInvoice.id;
      const res = await fetch(`/api/client/invoices/${targetInvoiceId}/pay`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (res.ok) {
        const nextStatus =
          data?.invoice?.status ||
          (paymentInvoice.status === "Requested"
            ? "Pending Verification"
            : "Paid");
        const updatedInvoices = invoices.map((inv) =>
          (inv.uuid || inv.id) === targetInvoiceId
            ? { ...inv, status: nextStatus }
            : inv,
        );
        setInvoices(updatedInvoices);

        addToast(
          nextStatus === "Pending Verification"
            ? "Payment reference submitted! Admin will verify shortly."
            : "Payment successful!",
          "success",
        );
        window.dispatchEvent(new CustomEvent("billingUpdated"));
        window.dispatchEvent(new CustomEvent("dashboardUpdated"));
        setIsPaymentModalOpen(false);
        setPaymentInvoice(null);
        setPaymentDetails({ cardNumber: "", expiry: "", cvv: "" });
        setPaymentReference("");
        setPaymentMethod("momo");
      } else {
        addToast(data.error || "Payment failed", "error");
      }
    } catch (e) {
      console.error(e);
      addToast("Error processing payment", "error");
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "Paid":
        return "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400";
      case "Pending Verification":
        return "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300";
      case "Unpaid":
      case "Sent": // Treat Sent as Unpaid for color
        return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400";
      case "Overdue":
        return "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400";
      case "Requested":
        return "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400";
      default:
        return "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-400";
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <h2 className="text-2xl font-serif text-gray-900 dark:text-white flex items-center gap-3">
          Billing & Invoices
          <span
            className={`flex h-3 w-3 rounded-full ${
              socketStatus === "connected"
                ? "bg-green-500"
                : socketStatus === "error"
                  ? "bg-red-500"
                  : "bg-yellow-500"
            }`}
            title={`Live Sync: ${socketStatus}`}
          />
        </h2>
        <div className="flex gap-2 flex-wrap md:flex-nowrap">
          <div className="flex bg-gray-100 dark:bg-white/5 p-1 rounded-lg overflow-x-auto">
            {["All", "Paid", "Unpaid", "Requested", "Overdue"].map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`px-4 py-3 min-h-[48px] text-xs font-bold rounded-md transition-all whitespace-nowrap ${
                  filterStatus === status
                    ? "bg-white dark:bg-akatech-card text-akatech-gold shadow-sm"
                    : "text-gray-500 hover:text-gray-900 dark:hover:text-white"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              setEditingInvoiceId(null);
              setIsModalOpen(true);
            }}
            className="flex items-center justify-center gap-2 px-6 py-3 min-h-[48px] bg-akatech-gold text-white rounded-lg hover:bg-akatech-goldDark transition-colors text-sm font-bold uppercase tracking-wide whitespace-nowrap flex-grow md:flex-grow-0"
          >
            <Icons.Plus className="w-5 h-5" />
            Request Invoice
          </button>
        </div>
      </div>

      <div className="flex items-center gap-4 bg-white dark:bg-akatech-card p-4 rounded-lg border border-gray-200 dark:border-white/10 shadow-sm">
        <Icons.Search className="w-5 h-5 text-gray-400" />
        <input
          type="text"
          placeholder="Search invoices, projects, or descriptions..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="flex-1 bg-transparent border-none focus:ring-0 text-gray-900 dark:text-white placeholder-gray-400 min-h-[48px]"
        />
      </div>

      {billingError && (
        <div
          data-testid="billing-load-error-banner"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-500/30 text-red-800 dark:text-red-200 px-4 py-3 rounded-lg"
          role="alert"
        >
          <div className="flex items-start gap-3 text-sm">
            <Icons.AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <span>{billingError}</span>
          </div>
          <button
            type="button"
            data-testid="retry-billing-btn"
            disabled={isLoadingBilling}
            onClick={() => void fetchData()}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-bold uppercase tracking-wider rounded-lg transition-colors shrink-0"
          >
            {isLoadingBilling ? "Retrying..." : "Retry"}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <div className="bg-white dark:bg-akatech-card p-6 rounded-lg border border-gray-200 dark:border-white/10 shadow-sm">
          <div className="flex justify-between items-start mb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Total Outstanding
              </p>
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                {formatCurrency(stats.totalOutstanding)}
              </h3>
            </div>
            <div className="p-3 bg-red-50 dark:bg-red-900/10 rounded-lg text-red-500">
              <Icons.CreditCard className="w-6 h-6" />
            </div>
          </div>
          <div className="text-xs text-red-500 font-medium">
            Action Required
          </div>
        </div>

        <div className="bg-white dark:bg-akatech-card p-6 rounded-lg border border-gray-200 dark:border-white/10 shadow-sm">
          <div className="flex justify-between items-start mb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Total Paid
              </p>
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                {formatCurrency(stats.totalPaid)}
              </h3>
            </div>
            <div className="p-3 bg-green-50 dark:bg-green-900/10 rounded-lg text-green-500">
              <Icons.DollarSign className="w-6 h-6" />
            </div>
          </div>
          <div className="text-xs text-green-500 font-medium">
            Lifetime Value
          </div>
        </div>

        <div className="bg-white dark:bg-akatech-card p-6 rounded-lg border border-gray-200 dark:border-white/10 shadow-sm">
          <div className="flex justify-between items-start mb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Overdue
              </p>
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                {formatCurrency(stats.overdueAmount)}
              </h3>
            </div>
            <div className="p-3 bg-orange-50 dark:bg-orange-900/10 rounded-lg text-orange-500">
              <Icons.AlertCircle className="w-6 h-6" />
            </div>
          </div>
          <div className="text-xs text-orange-500 font-medium">
            Please settle immediately
          </div>
        </div>

        <div className="bg-white dark:bg-akatech-card p-6 rounded-lg border border-gray-200 dark:border-white/10 shadow-sm">
          <div className="flex justify-between items-start mb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Next Due Date
              </p>
              <h3 className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                {stats.nextDue}
              </h3>
            </div>
            <div className="p-3 bg-blue-50 dark:bg-blue-900/10 rounded-lg text-blue-500">
              <Icons.Calendar className="w-6 h-6" />
            </div>
          </div>
          <div className="text-xs text-blue-500 font-medium">
            Upcoming Payment
          </div>
        </div>
      </div>

      {subscriptions.length > 0 && (
        <div className="bg-white dark:bg-akatech-card p-5 rounded-lg border border-gray-200 dark:border-white/10 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-gray-900 dark:text-white flex items-center gap-2">
              <Icons.Activity className="w-4 h-4 text-akatech-gold" />
              Active & Requested Subscriptions
            </h3>
            <span className="text-xs text-gray-500">
              {subscriptions.length} plan{subscriptions.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {subscriptions.map((sub) => {
              const resolvedSubAmount =
                parseNumericPrice(sub.amount) ||
                getPackagePrice(sub.plan, projectOptions);
              return (
                <div
                  key={sub.id}
                  className="p-3.5 rounded-lg bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
                      {sub.plan}
                    </p>
                    <p className="text-xs text-gray-500">
                      {resolvedSubAmount > 0
                        ? formatCurrency(resolvedSubAmount)
                        : "Custom"}
                      {sub.endDate
                        ? ` • Ends ${new Date(sub.endDate).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                      String(sub.status || "").toLowerCase() === "active"
                        ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                        : String(sub.status || "").toLowerCase() === "pending"
                          ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                          : "bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-400"
                    }`}
                  >
                    {sub.status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Accepted Payment Methods (Always Visible on Billing & Invoices) */}
      <section
        aria-label="Accepted Payment Methods"
        data-testid="client-payment-methods"
        className="bg-white dark:bg-akatech-card p-5 md:p-6 rounded-lg border border-gray-200 dark:border-white/10 shadow-sm space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-gray-900 dark:text-white flex items-center gap-2">
              <Icons.CreditCard className="w-4 h-4 text-akatech-gold" />
              Accepted Payment Methods
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Pay invoices securely using MTN Mobile Money, Bank Transfer, or Credit / Debit Card.
            </p>
          </div>
          {payableInvoices.length > 0 ? (
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 px-3 py-1 rounded-full border border-emerald-200 dark:border-emerald-800/40 self-start sm:self-center">
              Ready to pay #{payableInvoices[0].id} (GH₵{" "}
              {payableInvoices[0].amount.toFixed(2)})
            </span>
          ) : invoices.some((inv) => inv.status === "Pending Verification") ? (
            <span className="text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-900/20 px-3 py-1 rounded-full border border-indigo-200 dark:border-indigo-800/40 self-start sm:self-center">
              Payment reference submitted — awaiting admin verification
            </span>
          ) : invoices.some((inv) => inv.status === "Requested") ? (
            <span className="text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 px-3 py-1 rounded-full border border-amber-200 dark:border-amber-800/40 self-start sm:self-center">
              Invoice pending price confirmation — payment unlocks once priced or sent
            </span>
          ) : (
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Select an unpaid invoice below or pick a method to pay
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* MTN Mobile Money */}
          <div className="p-4 rounded-xl border border-amber-200/80 dark:border-akatech-gold/30 bg-amber-50/40 dark:bg-akatech-gold/5 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-akatech-goldDark dark:text-akatech-gold">
                  MTN Mobile Money
                </span>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-100 dark:bg-akatech-gold/20 text-amber-800 dark:text-akatech-gold">
                  MoMo
                </span>
              </div>
              <p className="font-mono text-base font-bold text-gray-900 dark:text-white">
                {bankDetails.mobileMoneyNumber || "0244027477"}
              </p>
              <p className="text-xs text-gray-600 dark:text-gray-300">
                Name: <span className="font-semibold">{bankDetails.mobileMoneyName || "Felix Akabati"}</span>
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Submit your 11-digit MTN MoMo Transaction ID after transfer.
              </p>
            </div>
            {payableInvoices.length > 0 && (
              <button
                type="button"
                onClick={() => handlePayNow(payableInvoices[0], "momo")}
                className="w-full py-2.5 min-h-[42px] bg-akatech-gold text-black rounded-lg text-xs font-bold uppercase tracking-wider hover:bg-akatech-goldDark hover:text-white transition-colors"
              >
                Pay with MoMo
              </button>
            )}
          </div>

          {/* Bank Transfer */}
          <div className="p-4 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50/70 dark:bg-white/5 flex flex-col justify-between gap-3">
            <div className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-bold uppercase tracking-wider text-gray-900 dark:text-white">
                  Bank Transfer
                </span>
                <Icons.Briefcase className="w-4 h-4 text-gray-400" />
              </div>
              <p className="text-gray-700 dark:text-gray-300">
                Bank: <span className="font-semibold">{bankDetails.bankName}</span>
              </p>
              <p className="text-gray-700 dark:text-gray-300">
                Account: <span className="font-semibold">{bankDetails.accountName}</span>
              </p>
              <p className="font-mono font-bold text-gray-900 dark:text-white">
                {bankDetails.accountNumber}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Branch: {bankDetails.branch}
              </p>
            </div>
            {payableInvoices.length > 0 && (
              <button
                type="button"
                onClick={() => handlePayNow(payableInvoices[0], "bank")}
                className="w-full py-2.5 min-h-[42px] border border-gray-300 dark:border-white/15 text-gray-800 dark:text-white rounded-lg text-xs font-bold uppercase tracking-wider hover:border-akatech-gold hover:text-akatech-gold transition-colors"
              >
                Pay via Bank
              </button>
            )}
          </div>

          {/* Credit / Debit Card */}
          <div className="p-4 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50/70 dark:bg-white/5 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-900 dark:text-white">
                  Credit / Debit Card
                </span>
                <Icons.CreditCard className="w-4 h-4 text-gray-400" />
              </div>
              <p className="text-sm font-semibold text-gray-900 dark:text-white">
                Visa, Mastercard &amp; Verve
              </p>
              <p className="text-xs text-gray-600 dark:text-gray-300">
                Instant card payment confirmation with encrypted checkout.
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Receipt generated automatically on payment.
              </p>
            </div>
            {payableInvoices.length > 0 && (
              <button
                type="button"
                onClick={() => handlePayNow(payableInvoices[0], "card")}
                className="w-full py-2.5 min-h-[42px] border border-gray-300 dark:border-white/15 text-gray-800 dark:text-white rounded-lg text-xs font-bold uppercase tracking-wider hover:border-akatech-gold hover:text-akatech-gold transition-colors"
              >
                Pay by Card
              </button>
            )}
          </div>
        </div>
      </section>

      {isModalOpen && (
        <div
          id="request-invoice-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-akatech-card p-6 rounded-lg w-full max-w-md"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="modal-title"
              className="text-xl font-bold mb-4 text-gray-900 dark:text-white"
            >
              {editingInvoiceId ? "Edit Invoice Request" : "Request Invoice"}
            </h3>
            <form onSubmit={handleRequestInvoice} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  value={requestData.subject}
                  onChange={(e) =>
                    setRequestData({ ...requestData, subject: e.target.value })
                  }
                  className="w-full px-4 py-2 min-h-[48px] rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Project
                </label>
                <select
                  required
                  value={requestData.projectId}
                  onChange={(e) =>
                    setRequestData({
                      ...requestData,
                      projectId: e.target.value,
                    })
                  }
                  className="w-full px-4 py-2 min-h-[48px] rounded-lg border border-gray-300 dark:border-white/10 bg-gray-50 dark:bg-white/5 text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none"
                >
                  <option
                    value=""
                    className="text-gray-900 dark:text-gray-100 bg-white dark:bg-[#18181b]"
                  >
                    Select a project
                  </option>
                  {projects.length > 0 && (
                    <optgroup label="My Projects">
                      {projects.map((p) => {
                        const projPrice = getPackagePrice(
                          p.plan || p.title || p.name,
                          projectOptions,
                        );
                        return (
                          <option
                            key={p.id}
                            value={p.id}
                            className="text-gray-900 dark:text-gray-100 bg-white dark:bg-[#18181b]"
                          >
                            {p.title || p.name}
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
                      <option
                        key={pkg.name}
                        value={pkg.name}
                        className="text-gray-900 dark:text-gray-100 bg-white dark:bg-[#18181b]"
                      >
                        {pkg.name} - GH₵ {pkg.price}
                      </option>
                    ))}
                    <option
                      value={CUSTOM_ENTERPRISE_PACKAGE.name}
                      className="text-gray-900 dark:text-gray-100 bg-white dark:bg-[#18181b]"
                    >
                      {CUSTOM_ENTERPRISE_PACKAGE.name} - GH₵{" "}
                      {CUSTOM_ENTERPRISE_PACKAGE.price}
                    </option>
                  </optgroup>
                  {projectOptions.map((cat) => (
                    <optgroup key={cat.category} label={cat.category}>
                      {cat.items.map((item) => {
                        const itemPrice =
                          parseNumericPrice(item.price) ||
                          getPackagePrice(item.name, projectOptions);
                        return (
                          <option
                            key={item.name}
                            value={item.name}
                            className="text-gray-900 dark:text-gray-100 bg-white dark:bg-[#18181b]"
                          >
                            {item.name}
                            {itemPrice > 0
                              ? ` - GH₵ ${itemPrice.toLocaleString()}`
                              : ""}
                          </option>
                        );
                      })}
                    </optgroup>
                  ))}
                </select>
                {(() => {
                  if (!requestData.projectId) return null;
                  const linkedProj = projects.find(
                    (p) => p.id === requestData.projectId,
                  );
                  const previewPrice = linkedProj
                    ? getPackagePrice(
                        linkedProj.plan || linkedProj.title || linkedProj.name,
                        projectOptions,
                      )
                    : getPackagePrice(requestData.projectId, projectOptions);
                  if (!previewPrice) return null;
                  return (
                    <div className="mt-2 px-3 py-2 rounded-lg bg-akatech-gold/10 border border-akatech-gold/25 flex items-center justify-between text-xs">
                      <span className="text-gray-700 dark:text-gray-300 font-medium">
                        Package Price
                      </span>
                      <span className="font-bold text-akatech-goldDark dark:text-akatech-gold">
                        {formatCurrency(previewPrice)}
                      </span>
                    </div>
                  );
                })()}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Message / Details
                </label>
                <textarea
                  required
                  placeholder="Please describe what you need an invoice for..."
                  className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-transparent text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none h-32 resize-none"
                  value={requestData.message}
                  onChange={(e) =>
                    setRequestData({ ...requestData, message: e.target.value })
                  }
                />
              </div>
              <div className="flex justify-end gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSubmittingRequest}
                  className="px-4 py-2 min-h-[48px] text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRequest}
                  className="px-4 py-2 min-h-[48px] bg-akatech-gold text-white rounded-lg font-bold hover:bg-akatech-goldDark transition-colors disabled:opacity-70 flex items-center gap-2"
                >
                  {isSubmittingRequest ? (
                    <>
                      <Icons.Loader className="w-4 h-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    "Submit Request"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {isPaymentModalOpen && paymentInvoice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-modal-title"
          data-testid="payment-methods-modal"
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setIsPaymentModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-akatech-card p-6 rounded-lg w-full max-w-md border border-gray-200 dark:border-white/10 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-5">
              <div>
                <h3
                  id="payment-modal-title"
                  className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2"
                >
                  <Icons.CreditCard className="w-5 h-5 text-akatech-gold" />
                  Pay Invoice #{paymentInvoice.id}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Select an accepted payment method below to complete payment
                </p>
              </div>
              <button
                type="button"
                aria-label="Close payment modal"
                onClick={() => setIsPaymentModalOpen(false)}
                className="text-gray-400 hover:text-red-500"
              >
                <Icons.X className="w-5 h-5" />
              </button>
            </div>

            <div className="mb-5 bg-gray-50 dark:bg-white/5 p-4 rounded-lg border border-gray-100 dark:border-white/5 space-y-1.5">
              <div className="flex justify-between items-center text-xs text-gray-500 dark:text-gray-400">
                <span>Project:</span>
                <span className="font-semibold text-gray-900 dark:text-white truncate max-w-[230px]">
                  {getDisplayProject(paymentInvoice)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500 text-sm">Amount Due:</span>
                <span className="font-bold text-xl text-gray-900 dark:text-white">
                  GH₵ {paymentInvoice.amount.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-gray-400">
                <span>Due Date: {paymentInvoice.dueDate}</span>
                <span>Status: {paymentInvoice.status}</span>
              </div>
            </div>

            <div className="mb-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                Choose Accepted Payment Method
              </p>
              <div className="flex gap-2">
                {["momo", "bank", "card"].map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`flex-1 py-2 min-h-[48px] text-xs font-bold uppercase rounded-md border transition-all ${
                      paymentMethod === method
                        ? "border-akatech-gold bg-akatech-gold/10 text-akatech-gold"
                        : "border-gray-200 dark:border-white/10 text-gray-500 hover:border-gray-300 dark:hover:border-white/20"
                    }`}
                  >
                    {method === "momo"
                      ? "Mobile Money"
                      : method === "bank"
                        ? "Bank Transfer"
                        : "Credit Card"}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={processPayment} className="space-y-4">
              {paymentMethod === "card" && (
                <>
                  <div>
                    <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                      Card Number
                    </label>
                    <div className="relative">
                      <Icons.CreditCard className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="text"
                        required
                        placeholder="0000 0000 0000 0000"
                        className="w-full pl-10 pr-4 py-2 min-h-[48px] rounded-lg border border-gray-300 dark:border-white/10 bg-transparent text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none"
                        value={paymentDetails.cardNumber}
                        onChange={(e) =>
                          setPaymentDetails({
                            ...paymentDetails,
                            cardNumber: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                        Expiry Date
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="MM/YY"
                        className="w-full px-4 py-2 min-h-[48px] rounded-lg border border-gray-300 dark:border-white/10 bg-transparent text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none"
                        value={paymentDetails.expiry}
                        onChange={(e) =>
                          setPaymentDetails({
                            ...paymentDetails,
                            expiry: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                        CVV
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="123"
                        maxLength="3"
                        className="w-full px-4 py-2 min-h-[48px] rounded-lg border border-gray-300 dark:border-white/10 bg-transparent text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none"
                        value={paymentDetails.cvv}
                        onChange={(e) =>
                          setPaymentDetails({
                            ...paymentDetails,
                            cvv: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                </>
              )}

              {paymentMethod === "momo" && (
                <div className="space-y-4">
                  <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg border border-blue-100 dark:border-blue-900/30">
                    <h4 className="font-bold text-blue-900 dark:text-blue-100 mb-2">
                      Instructions
                    </h4>
                    <p className="text-sm text-blue-800 dark:text-blue-200">
                      Please send{" "}
                      <strong>GH₵ {paymentInvoice.amount.toFixed(2)}</strong> to
                      the following Mobile Money number:
                    </p>
                    <div className="my-3 font-mono text-lg font-bold text-center">
                      {bankDetails.mobileMoneyNumber}
                    </div>
                    <p className="text-xs text-blue-700 dark:text-blue-300">
                      Name: {bankDetails.mobileMoneyName}
                    </p>
                  </div>
                  <div>
                    <label
                      htmlFor="momoTransactionId"
                      className="block text-xs font-bold uppercase text-gray-500 mb-1"
                    >
                      MTN MoMo Transaction ID / Reference (11 Digits)
                    </label>
                    <input
                      id="momoTransactionId"
                      type="text"
                      inputMode="numeric"
                      maxLength={11}
                      pattern="\d{11}"
                      required
                      placeholder="Enter 11-digit Transaction ID (e.g. 41827593012)"
                      className="w-full px-4 py-2 min-h-[48px] rounded-lg border border-gray-300 dark:border-white/10 bg-transparent text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none"
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                    />
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Enter the 11-digit Transaction ID from your MTN Mobile Money SMS confirmation.
                    </p>
                  </div>
                </div>
              )}

              {paymentMethod === "bank" && (
                <div className="space-y-4">
                  <div className="bg-purple-50 dark:bg-purple-900/20 p-4 rounded-lg border border-purple-100 dark:border-purple-900/30">
                    <h4 className="font-bold text-purple-900 dark:text-purple-100 mb-2">
                      Bank Details
                    </h4>
                    <div className="text-sm text-purple-800 dark:text-purple-200 space-y-1">
                      <p>
                        Bank: <strong>{bankDetails.bankName}</strong>
                      </p>
                      <p>
                        Account Name: <strong>{bankDetails.accountName}</strong>
                      </p>
                      <p>
                        Account Number:{" "}
                        <strong>{bankDetails.accountNumber}</strong>
                      </p>
                      <p>
                        Branch: <strong>{bankDetails.branch}</strong>
                      </p>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                      Transaction Reference / Note
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Enter Reference Number"
                      className="w-full px-4 py-2 min-h-[48px] rounded-lg border border-gray-300 dark:border-white/10 bg-transparent text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none"
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div className="pt-4">
                <button
                  type="submit"
                  disabled={isProcessingPayment}
                  className="w-full py-3 min-h-[48px] bg-akatech-gold text-white rounded-lg font-bold hover:bg-akatech-goldDark transition-colors disabled:opacity-70 flex justify-center items-center gap-2"
                >
                  {isProcessingPayment ? (
                    <>
                      <span className="w-4 h-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <Icons.Lock className="w-4 h-4" />
                      Proceed
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Card View */}
      <div className="md:hidden space-y-4 mb-6">
        {currentInvoices.length > 0 ? (
          currentInvoices.map((invoice) => {
            const payable = isPayableInvoice(invoice);
            return (
              <div
                key={invoice.id}
                onClick={() => handleInvoiceSelect(invoice)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleInvoiceSelect(invoice);
                  }
                }}
                role="button"
                tabIndex={0}
                className={`bg-white dark:bg-akatech-card p-4 rounded-lg border shadow-sm transition-all cursor-pointer ${
                  payable
                    ? "border-akatech-gold/40 hover:border-akatech-gold hover:shadow-md"
                    : "border-gray-200 dark:border-white/10"
                }`}
              >
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <span className="text-xs font-mono text-gray-500 dark:text-gray-400 block mb-1">
                      #{invoice.id}
                    </span>
                    <h4 className="font-bold text-gray-900 dark:text-white">
                      {getDisplayProject(invoice)}
                    </h4>
                    {payable && (
                      <span className="text-[11px] font-medium text-akatech-goldDark dark:text-akatech-gold">
                        Tap invoice to choose payment method
                      </span>
                    )}
                  </div>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                      invoice.status,
                    )}`}
                  >
                    {invoice.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-4 text-sm">
                  <div>
                    <p className="text-gray-500 dark:text-gray-400 text-xs">
                      Due Date
                    </p>
                    <p className="font-medium text-gray-900 dark:text-white">
                      {invoice.dueDate}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-gray-500 dark:text-gray-400 text-xs">
                      Amount
                    </p>
                    <p className="font-mono font-bold text-gray-900 dark:text-white">
                      GH₵ {invoice.amount.toFixed(2)}
                    </p>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-gray-100 dark:border-white/5">
                  {payable && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePayNow(invoice);
                      }}
                      className="flex-1 py-3 bg-green-600/10 text-green-600 hover:bg-green-600/20 rounded-lg text-xs font-bold uppercase transition-colors min-h-[48px] flex items-center justify-center"
                    >
                      Pay Now
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDownloadInvoice(invoice);
                    }}
                    className="p-3 text-gray-400 hover:text-akatech-gold bg-gray-50 dark:bg-white/5 rounded-lg transition-colors min-h-[48px] min-w-[48px] flex items-center justify-center"
                    title="Download"
                  >
                    <Icons.Download className="w-5 h-5" />
                  </button>
                  {(invoice.status === "Requested" ||
                    invoice.status === "Draft") && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEditRequest(invoice);
                        }}
                        className="p-3 text-blue-400 hover:text-blue-600 bg-blue-50 dark:bg-blue-900/10 rounded-lg transition-colors min-h-[48px] min-w-[48px] flex items-center justify-center"
                        title="Edit"
                      >
                        <Icons.Edit className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteRequest(invoice);
                        }}
                        className="p-3 text-red-400 hover:text-red-600 bg-red-50 dark:bg-red-900/10 rounded-lg transition-colors min-h-[48px] min-w-[48px] flex items-center justify-center"
                        title="Delete"
                      >
                        <Icons.Trash className="w-5 h-5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="text-center py-8 text-gray-500 dark:text-gray-400">
            <Icons.ShoppingBag className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p>No invoices found.</p>
          </div>
        )}
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block bg-white dark:bg-akatech-card rounded-lg border border-gray-200 dark:border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 dark:bg-white/5 border-b border-gray-200 dark:border-white/10">
              <tr>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Invoice ID
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Project
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Date
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Due Date
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Amount
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Paid
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Status
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-white/5">
              {currentInvoices.length > 0 ? (
                currentInvoices.map((invoice) => {
                  const payable = isPayableInvoice(invoice);
                  return (
                    <tr
                      key={invoice.id}
                      onClick={() => handleInvoiceSelect(invoice)}
                      title={
                        payable
                          ? "Click to choose an accepted payment method"
                          : undefined
                      }
                      className={`transition-colors cursor-pointer ${
                        payable
                          ? "hover:bg-amber-50/70 dark:hover:bg-akatech-gold/10"
                          : "hover:bg-gray-50 dark:hover:bg-white/5"
                      }`}
                    >
                      <td className="px-6 py-4 font-mono text-gray-600 dark:text-gray-300">
                        {invoice.id}
                      </td>
                      <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">
                        <div>{getDisplayProject(invoice)}</div>
                        {payable && (
                          <span className="text-[11px] font-normal text-akatech-goldDark dark:text-akatech-gold">
                            Click row to choose payment method
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-gray-500 dark:text-gray-400">
                        {invoice.date}
                      </td>
                      <td className="px-6 py-4 text-gray-500 dark:text-gray-400">
                        {invoice.dueDate}
                      </td>
                      <td className="px-6 py-4 font-mono font-medium text-gray-900 dark:text-white">
                        GH₵ {invoice.amount.toFixed(2)}
                      </td>
                      <td className="px-6 py-4 font-mono font-medium text-green-600 dark:text-green-400">
                        GH₵{" "}
                        {(invoice.status === "Paid" ? invoice.amount : 0).toFixed(
                          2,
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(
                            invoice.status,
                          )}`}
                        >
                          {invoice.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        {payable && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlePayNow(invoice);
                            }}
                            className="text-green-600 hover:text-green-900 font-bold text-xs uppercase"
                          >
                            Pay
                          </button>
                        )}
                        {!payable && invoice.status === "Requested" && (
                          <span
                            className="text-xs text-gray-500 italic mr-2"
                            title="Waiting for admin price confirmation"
                          >
                            Pending Approval
                          </span>
                        )}
                        {invoice.status === "Pending Verification" && (
                          <span
                            className="text-xs text-indigo-600 dark:text-indigo-300 font-medium mr-2"
                            title="Payment reference submitted for admin verification"
                          >
                            Awaiting Verification
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadInvoice(invoice);
                          }}
                          className="text-gray-400 hover:text-akatech-gold transition-colors"
                          title="Download"
                        >
                          <Icons.Download className="w-4 h-4" />
                        </button>
                        {(invoice.status === "Requested" ||
                          invoice.status === "Draft") && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleEditRequest(invoice);
                              }}
                              className="text-blue-400 hover:text-blue-600 transition-colors"
                              title="Edit"
                            >
                              <Icons.Edit className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteRequest(invoice);
                              }}
                              className="text-red-400 hover:text-red-600 transition-colors"
                              title="Delete"
                            >
                              <Icons.Trash className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan="8"
                    className="px-6 py-12 text-center text-gray-500 dark:text-gray-400"
                  >
                    <Icons.ShoppingBag className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p>No invoices found.</p>
                  </td>
                </tr>
              )}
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
              className="px-4 py-2 min-h-[48px] flex items-center text-sm bg-gray-100 dark:bg-white/10 rounded-lg disabled:opacity-50 hover:bg-gray-200 dark:hover:bg-white/20 transition-colors"
            >
              Previous
            </button>
            <button
              onClick={() =>
                setCurrentPage((prev) => Math.min(prev + 1, totalPages))
              }
              disabled={currentPage === totalPages}
              className="px-4 py-2 min-h-[48px] flex items-center text-sm bg-gray-100 dark:bg-white/10 rounded-lg disabled:opacity-50 hover:bg-gray-200 dark:hover:bg-white/20 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
