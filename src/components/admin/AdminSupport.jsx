import React, { useState, useEffect, useMemo } from "react";
import { Icons } from "@components/ui/Icons";
import { AnimatePresence, motion } from "framer-motion";
import { useToast } from "@components/ui/ToastProvider";
import { useSyncStatus } from "@components/ui/SyncStatusProvider";

export const AdminSupport = () => {
  const { addToast } = useToast();
  const { socket } = useSyncStatus() || {};
  const [tickets, setTickets] = useState([]);
  const [replyText, setReplyText] = useState("");
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [isSendingReply, setIsSendingReply] = useState(false);

  const fetchTickets = async () => {
    try {
      const res = await fetch("/api/tickets", {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to fetch support tickets");
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setTickets(list);
      setSelectedTicket((prev) => {
        if (!prev) return null;
        return list.find((t) => t.id === prev.id) || null;
      });
    } catch (e) {
      console.error(e);
      addToast("Failed to load support tickets", "error");
    }
  };

  useEffect(() => {
    fetchTickets();
    const handleSync = () => fetchTickets();
    const syncEvents = [
      "new_ticket",
      "update_tickets",
      "delete_tickets",
      "dashboard_update",
    ];
    if (socket) {
      syncEvents.forEach((evt) => socket.on(evt, handleSync));
    }
    const interval = setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) {
        fetchTickets();
      }
    }, 20000);
    return () => {
      if (socket) {
        syncEvents.forEach((evt) => socket.off(evt, handleSync));
      }
      clearInterval(interval);
    };
  }, [socket]);

  const handleUpdateStatus = async (id, newStatus) => {
    try {
      const res = await fetch(`/api/tickets/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error("Failed to update status");
      const updated = await res.json();
      setTickets((prev) => prev.map((t) => (t.id === id ? updated : t)));
      if (selectedTicket?.id === id) setSelectedTicket(updated);
      window.dispatchEvent(new CustomEvent("dashboardUpdated"));
      window.dispatchEvent(new CustomEvent("ticketsUpdated"));
      addToast(`Ticket status updated to ${newStatus}`, "success");
    } catch (e) {
      console.error(e);
      addToast("Failed to update ticket status", "error");
    }
  };

  const handleReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !selectedTicket || isSendingReply) return;
    setIsSendingReply(true);
    try {
      const res = await fetch(`/api/tickets/${selectedTicket.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({ response: replyText }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to send response");
      }
      const updatedTicket = await res.json();
      setReplyText("");
      setSelectedTicket(updatedTicket);
      setTickets((prev) =>
        prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t))
      );
      window.dispatchEvent(new CustomEvent("dashboardUpdated"));
      addToast("Response sent to client", "success");
    } catch (e) {
      console.error(e);
      addToast(e.message || "Failed to send response", "error");
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleDeleteTicket = async (id) => {
    if (!window.confirm("Are you sure you want to delete this ticket?")) return;
    try {
      const res = await fetch(`/api/tickets/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete ticket");
      setTickets((prev) => prev.filter((t) => t.id !== id));
      if (selectedTicket?.id === id) setSelectedTicket(null);
      window.dispatchEvent(new CustomEvent("dashboardUpdated"));
      window.dispatchEvent(new CustomEvent("ticketsUpdated"));
      addToast("Ticket deleted", "success");
    } catch (e) {
      console.error(e);
      addToast("Failed to delete ticket", "error");
    }
  };

  const filteredTickets = useMemo(() => {
    return tickets.filter((ticket) => {
      const matchesStatus =
        statusFilter === "all" ||
        String(ticket.status || "").toLowerCase() === statusFilter;
      const matchesPriority =
        priorityFilter === "all" ||
        String(ticket.priority || "").toLowerCase() === priorityFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        ticket.subject?.toLowerCase().includes(q) ||
        ticket.userName?.toLowerCase().includes(q) ||
        ticket.userEmail?.toLowerCase().includes(q) ||
        ticket.message?.toLowerCase().includes(q);
      return matchesStatus && matchesPriority && matchesSearch;
    });
  }, [tickets, statusFilter, priorityFilter, searchQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-2xl font-serif text-gray-900 dark:text-white">
          Support Tickets
        </h2>
        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
          {filteredTickets.length} of {tickets.length} tickets
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-akatech-card p-4 rounded-lg border border-gray-200 dark:border-white/10 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Icons.Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            aria-label="Search tickets"
            placeholder="Search by subject, client, or message..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-transparent text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none text-sm"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-akatech-card text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-akatech-gold outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="in-progress">In Progress</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-akatech-card text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-akatech-gold outline-none"
        >
          <option value="all">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="normal">Normal</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      <div className="bg-white dark:bg-akatech-card rounded-lg border border-gray-200 dark:border-white/10 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 dark:bg-white/5 border-b border-gray-200 dark:border-white/10">
              <tr>
                <th scope="col" className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Ticket ID
                </th>
                <th scope="col" className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Subject
                </th>
                <th scope="col" className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Client
                </th>
                <th scope="col" className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Priority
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
              {filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-6 py-8 text-center text-gray-500 dark:text-gray-400">
                    No support tickets match your filters.
                  </td>
                </tr>
              ) : (
                filteredTickets.map((ticket) => (
                  <tr
                    key={ticket.id}
                    className="hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                  >
                    <td className="px-6 py-4 font-mono text-gray-600 dark:text-gray-300">
                      #{String(ticket.id).slice(0, 8)}
                    </td>
                    <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">
                      {ticket.subject}
                      <div className="text-xs text-gray-500 font-normal mt-1 line-clamp-1">
                        {ticket.message}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-gray-500 dark:text-gray-400">
                      <div className="font-medium text-gray-900 dark:text-white">
                        {ticket.userName || "Unknown"}
                      </div>
                      <div className="text-xs">{ticket.userEmail}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          String(ticket.priority || "").toLowerCase() === "high"
                            ? "bg-red-100 text-red-800"
                            : String(ticket.priority || "").toLowerCase() === "urgent"
                            ? "bg-purple-100 text-purple-800"
                            : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        {ticket.priority}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <select
                        aria-label={`Status for ticket ${ticket.subject}`}
                        value={ticket.status}
                        onChange={(e) =>
                          handleUpdateStatus(ticket.id, e.target.value)
                        }
                        className="text-xs bg-white dark:bg-akatech-card border border-gray-200 dark:border-white/10 rounded px-2 py-1 font-medium focus:ring-1 focus:ring-akatech-gold cursor-pointer"
                      >
                        <option value="open">Open</option>
                        <option value="in-progress">In Progress</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setSelectedTicket(ticket)}
                          aria-label={`Reply to ${ticket.subject}`}
                          className="p-1.5 text-gray-400 hover:text-akatech-gold transition-colors"
                          title="View & Reply"
                        >
                          <Icons.MessageSquare className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteTicket(ticket.id)}
                          aria-label={`Delete ${ticket.subject}`}
                          className="p-1.5 text-gray-400 hover:text-red-500 transition-colors"
                          title="Delete Ticket"
                        >
                          <Icons.Trash className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AnimatePresence>
        {selectedTicket && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-ticket-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={() => setSelectedTicket(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-akatech-card w-full max-w-2xl rounded-lg shadow-2xl border border-akatech-gold flex flex-col max-h-[80vh]"
            >
              <div className="p-6 border-b border-gray-200 dark:border-white/10 flex justify-between items-start">
                <div>
                  <h3
                    id="admin-ticket-title"
                    className="text-xl font-bold text-gray-900 dark:text-white mb-1"
                  >
                    {selectedTicket.subject}
                  </h3>
                  <div className="text-sm text-gray-500">
                    From:{" "}
                    <span className="text-gray-900 dark:text-white font-medium">
                      {selectedTicket.userName}
                    </span>{" "}
                    ({selectedTicket.userEmail})
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close ticket modal"
                  onClick={() => setSelectedTicket(null)}
                >
                  <Icons.X className="w-6 h-6 text-gray-500 hover:text-red-500" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Original Message */}
                <div className="bg-gray-50 dark:bg-white/5 p-4 rounded-lg border border-gray-200 dark:border-white/10">
                  <div className="text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">
                    Original Message
                  </div>
                  <p className="text-gray-800 dark:text-gray-200 whitespace-pre-wrap">
                    {selectedTicket.message}
                  </p>
                </div>

                {/* Responses */}
                {selectedTicket.responses &&
                  selectedTicket.responses.map((resp, i) => (
                    <div
                      key={resp.id || i}
                      className={`flex gap-4 ${
                        resp.sender === "admin" ? "flex-row-reverse" : ""
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          resp.sender === "admin"
                            ? "bg-akatech-gold text-black"
                            : "bg-gray-200 text-gray-600"
                        }`}
                      >
                        {resp.sender === "admin" ? "A" : "U"}
                      </div>
                      <div
                        className={`p-4 rounded-lg max-w-[80%] ${
                          resp.sender === "admin"
                            ? "bg-akatech-gold/10 border border-akatech-gold/20"
                            : "bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10"
                        }`}
                      >
                        <p className="text-sm text-gray-900 dark:text-gray-100 whitespace-pre-wrap">
                          {resp.message}
                        </p>
                        <div className="text-[10px] text-gray-400 mt-1 text-right">
                          {new Date(resp.timestamp).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>

              <div className="p-6 border-t border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-black/20">
                <form onSubmit={handleReply}>
                  <textarea
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type your response..."
                    className="w-full p-3 rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:border-akatech-gold outline-none h-24 mb-3 resize-none"
                  />
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedTicket(null)}
                      className="px-4 py-2 text-gray-500 hover:text-gray-900 dark:hover:text-white"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={!replyText.trim() || isSendingReply}
                      className="px-6 py-2 bg-akatech-gold text-black font-bold rounded hover:bg-white hover:text-akatech-gold border border-akatech-gold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isSendingReply ? "Sending..." : "Send Response"}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
