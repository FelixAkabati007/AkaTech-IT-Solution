import React, { useState, useEffect, useMemo } from "react";
import { Icons } from "@components/ui/Icons";
import { useToast } from "@components/ui/ToastProvider";
import { useSyncStatus } from "@components/ui/SyncStatusProvider";
import { formatPackagePrice } from "@lib/constants";
import { ClientSelectionModal } from "./ClientSelectionModal";

/**
 * AdminProjects Component
 *
 * Manages the full lifecycle of client projects.
 * Features:
 * - List view of all projects with status, phase, and deliverables
 * - Create/Edit functionality via modal (including Accept / Decline with notes)
 * - Delete capability synced with Operations Overview
 * - Integration with secure API for data persistence
 */
export const AdminProjects = () => {
  const { addToast } = useToast();
  const { socket } = useSyncStatus() || {};
  // State for project list and UI controls
  const [projects, setProjects] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [currentProject, setCurrentProject] = useState(null);

  // Deliverable attachment state (for editing existing project)
  const [deliverableForm, setDeliverableForm] = useState({ name: "", url: "" });
  const [isUploadingDeliverable, setIsUploadingDeliverable] = useState(false);

  // Search, Filter, Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);

  // Form state for creating/editing projects
  const [formData, setFormData] = useState({
    title: "",
    clientId: "",
    description: "",
    status: "Pending",
    adminResponse: "",
  });

  // Available clients for assignment
  const [clients, setClients] = useState([]);
  const [isLoadingClients, setIsLoadingClients] = useState(false);
  const [isLoadingProjects, setIsLoadingProjects] = useState(false);

  const notifyDashboardSync = () => {
    window.dispatchEvent(new CustomEvent("dashboardUpdated"));
    window.dispatchEvent(new CustomEvent("projectsUpdated"));
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const handleSync = () => loadData();
    socket.on("new_project", handleSync);
    socket.on("update_projects", handleSync);
    socket.on("delete_projects", handleSync);
    socket.on("dashboard_update", handleSync);
    return () => {
      socket.off("new_project", handleSync);
      socket.off("update_projects", handleSync);
      socket.off("delete_projects", handleSync);
      socket.off("dashboard_update", handleSync);
    };
  }, [socket]);

  const normalizeProjectStatus = (status) => {
    const normalized = String(status || "").trim().toLowerCase();
    if (normalized === "completed") return "Completed";
    if (normalized === "in progress" || normalized === "in-progress") {
      return "In Progress";
    }
    if (normalized === "declined" || normalized === "rejected") {
      return "Declined";
    }
    return "Pending";
  };

  /**
   * Loads projects and clients from the API
   */
  const loadData = async () => {
    setIsLoadingClients(true);
    setIsLoadingProjects(true);
    try {
      // Fetch Clients
      const clientsRes = await fetch("/api/admin/clients", {
        credentials: "include",
        cache: "no-store",
      });
      if (!clientsRes.ok) throw new Error("Failed to fetch clients");
      const clientsData = await clientsRes.json();

      // Map clients data to include status based on verification
      const mappedClients = clientsData.map((c) => ({
        ...c,
        status: c.googleId ? "Verified" : "Active",
      }));
      setClients(mappedClients);

      // Fetch Projects
      const projectsRes = await fetch("/api/admin/projects", {
        credentials: "include",
        cache: "no-store",
      });
      if (!projectsRes.ok) throw new Error("Failed to fetch projects");
      const projectsData = await projectsRes.json();

      // Map projects data to frontend model
      const mappedProjects = projectsData.map((p) => ({
        id: p.id,
        clientId: p.userId,
        title: p.name,
        description: p.notes,
        status: normalizeProjectStatus(p.status),
        currentPhase: p.plan,
        files: Array.isArray(p.files) ? p.files : [],
      }));
      setProjects(mappedProjects);
    } catch (error) {
      console.error("Error loading data:", error);
      addToast("Failed to load projects or clients", "error");
    } finally {
      setIsLoadingClients(false);
      setIsLoadingProjects(false);
    }
  };

  /**
   * Opens the modal for creating or editing a project
   * @param {Object} project - The project to edit (null for new project)
   */
  const handleOpenModal = (project = null) => {
    setDeliverableForm({ name: "", url: "" });
    if (project) {
      setCurrentProject(project);
      setFormData({
        title: project.title,
        clientId: project.clientId || "",
        description: project.description || "",
        status: normalizeProjectStatus(project.status),
        adminResponse: "",
      });
    } else {
      setCurrentProject(null);
      setFormData({
        title: "",
        clientId: "",
        description: "",
        status: "Pending",
        adminResponse: "",
      });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.clientId) {
      addToast("Please select a client before saving the project", "error");
      return;
    }
    try {
      const method = currentProject ? "PUT" : "POST";
      const url = currentProject
        ? `/api/admin/projects/${currentProject.id}`
        : "/api/admin/projects";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(formData),
      });

      if (!res.ok) throw new Error("Failed to save project");

      addToast(
        currentProject ? "Project updated successfully" : "Project created successfully",
        "success"
      );
      notifyDashboardSync();
      loadData();
      setIsModalOpen(false);
    } catch (error) {
      console.error("Save error:", error);
      addToast(error.message || "Failed to save project", "error");
    }
  };

  const handleAddDeliverable = async () => {
    if (!currentProject || !deliverableForm.name.trim() || !deliverableForm.url.trim()) {
      addToast("Enter both deliverable title and link URL", "error");
      return;
    }
    setIsUploadingDeliverable(true);
    try {
      const res = await fetch(`/api/projects/${currentProject.id}/deliverables`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: deliverableForm.name.trim(),
          url: deliverableForm.url.trim(),
          size: "External Link",
          type: "link",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to attach deliverable");
      setCurrentProject((prev) => ({ ...prev, files: data.files || [] }));
      setProjects((prev) =>
        prev.map((p) =>
          p.id === currentProject.id ? { ...p, files: data.files || [] } : p
        )
      );
      setDeliverableForm({ name: "", url: "" });
      notifyDashboardSync();
      addToast("Deliverable attached to project", "success");
    } catch (err) {
      addToast(err.message || "Failed to attach deliverable", "error");
    } finally {
      setIsUploadingDeliverable(false);
    }
  };

  const handleRemoveDeliverable = async (fileId) => {
    if (!currentProject) return;
    try {
      const res = await fetch(
        `/api/projects/${currentProject.id}/deliverables/${fileId}`,
        { method: "DELETE", credentials: "include" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to remove deliverable");
      setCurrentProject((prev) => ({ ...prev, files: data.files || [] }));
      setProjects((prev) =>
        prev.map((p) =>
          p.id === currentProject.id ? { ...p, files: data.files || [] } : p
        )
      );
      notifyDashboardSync();
      addToast("Deliverable removed", "success");
    } catch (err) {
      addToast(err.message || "Failed to remove deliverable", "error");
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm("Are you sure you want to delete this project?")) {
      try {
        const res = await fetch(`/api/admin/projects/${id}`, {
          method: "DELETE",
          credentials: "include",
        });
        if (!res.ok) throw new Error("Failed to delete project");
        addToast("Project deleted", "success");
        notifyDashboardSync();
        loadData();
      } catch (error) {
        console.error("Delete error:", error);
        addToast("Failed to delete project", "error");
      }
    }
  };

  const handleStatusChange = async (project, newStatus, adminResponse = "") => {
    try {
      const res = await fetch(`/api/admin/projects/${project.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: project.title,
          clientId: project.clientId,
          description: project.description,
          status: newStatus,
          ...(adminResponse ? { adminResponse } : {}),
        }),
      });
      if (!res.ok) throw new Error("Failed to update status");
      addToast(`Project status updated to ${newStatus}`, "success");
      notifyDashboardSync();
      loadData();
    } catch (error) {
      console.error("Status update error:", error);
      addToast("Failed to update status", "error");
    }
  };

  const getClientName = (clientId) => {
    const client = clients.find((c) => c.id === clientId);
    return client ? client.name : "Unknown Client";
  };

  const handleClientSelect = (client) => {
    setFormData({ ...formData, clientId: client.id });
    setIsClientModalOpen(false);
  };

  // --- Pagination & Filtering Logic ---
  const filteredProjects = useMemo(() => {
    return projects.filter((project) => {
      const clientName = getClientName(project.clientId).toLowerCase();
      const matchesSearch =
        project.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        clientName.includes(searchQuery.toLowerCase()) ||
        (project.description &&
          project.description
            .toLowerCase()
            .includes(searchQuery.toLowerCase()));
      const matchesStatus =
        statusFilter === "all" || project.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [projects, searchQuery, statusFilter, clients]);

  const totalPages = Math.ceil(filteredProjects.length / itemsPerPage);
  const currentProjects = filteredProjects.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div className="p-8 space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-3xl font-serif text-gray-900 dark:text-white">
          Project Management
        </h2>
        <button
          onClick={() => handleOpenModal()}
          className="px-4 py-2 bg-akatech-gold text-white text-sm font-bold uppercase tracking-widest hover:bg-akatech-goldDark transition-colors flex items-center gap-2"
        >
          <Icons.Plus className="w-4 h-4" /> Create Project
        </button>
      </div>

      {/* Search & Filter Controls */}
      <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-akatech-card p-4 rounded-lg border border-gray-200 dark:border-white/10 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Icons.Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search projects..."
            className="w-full pl-9 pr-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-transparent text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
          />
        </div>
        <select
          data-testid="status-filter"
          className="px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none cursor-pointer"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setCurrentPage(1);
          }}
        >
          <option value="all">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="In Progress">In Progress</option>
          <option value="Completed">Completed</option>
          <option value="Declined">Declined</option>
        </select>
      </div>

      <div className="bg-white dark:bg-akatech-card rounded-lg border border-gray-200 dark:border-white/10 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 dark:bg-white/5 border-b border-gray-200 dark:border-white/10">
              <tr>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Project
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Client
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Status
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider">
                  Phase
                </th>
                <th className="px-6 py-4 font-bold text-gray-900 dark:text-white uppercase text-xs tracking-wider text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-white/5">
              {isLoadingProjects ? (
                <tr>
                  <td
                    colSpan="5"
                    className="px-6 py-8 text-center text-gray-500"
                  >
                    Loading projects...
                  </td>
                </tr>
              ) : (
                currentProjects.map((project) => (
                  <tr
                    key={project.id}
                    className="hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-900 dark:text-white">
                        {project.title}
                      </div>
                      <div className="text-xs text-gray-500 line-clamp-1">
                        {project.description}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-gray-500 dark:text-gray-400">
                      {getClientName(project.clientId)}
                    </td>
                    <td className="px-6 py-4">
                      <select
                        value={project.status}
                        onChange={(e) =>
                          handleStatusChange(project, e.target.value)
                        }
                        className={`cursor-pointer inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border outline-none focus:ring-2 focus:ring-offset-1 focus:ring-akatech-gold ${
                          project.status === "Completed"
                            ? "bg-green-100 text-green-800 border-green-200"
                            : project.status === "In Progress"
                              ? "bg-akatech-gold/10 text-akatech-gold border-akatech-gold/20"
                              : project.status === "Declined"
                                ? "bg-red-100 text-red-800 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800/40"
                                : "bg-gray-100 text-gray-800 border-gray-200"
                        }`}
                      >
                        <option value="Pending">Pending</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Completed">Completed</option>
                        <option value="Declined">Declined</option>
                      </select>
                    </td>
                    <td className="px-6 py-4 text-gray-500 dark:text-gray-400">
                      <div>{project.currentPhase || "N/A"}</div>
                      {project.currentPhase &&
                        formatPackagePrice(project.currentPhase) && (
                          <div className="text-xs font-semibold text-akatech-goldDark dark:text-akatech-gold">
                            GH₵ {formatPackagePrice(project.currentPhase)}
                          </div>
                        )}
                    </td>
                    <td className="px-6 py-4 text-right flex justify-end gap-2">
                      {project.status === "Pending" && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(project, "Declined")}
                          className="text-xs font-semibold text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-300 px-2 py-0.5 rounded border border-red-200 dark:border-red-800/40 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                          title="Decline Project Request"
                        >
                          Decline
                        </button>
                      )}
                      <button
                        onClick={() => handleOpenModal(project)}
                        className="text-gray-400 hover:text-akatech-gold transition-colors"
                        title="Edit"
                      >
                        <Icons.PenTool className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(project.id)}
                        className="text-gray-400 hover:text-red-500 transition-colors"
                        title="Delete"
                      >
                        <Icons.Trash className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
              {!isLoadingProjects && projects.length === 0 && (
                <tr>
                  <td
                    colSpan="5"
                    className="px-6 py-8 text-center text-gray-500"
                  >
                    No projects found. Create one to get started.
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-akatech-card w-full max-w-md rounded-lg shadow-xl border border-gray-200 dark:border-white/10">
            <div className="p-6 border-b border-gray-200 dark:border-white/10 flex justify-between items-center">
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                {currentProject ? "Edit Project" : "New Project"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <Icons.X className="w-6 h-6" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="text-[11px] font-medium text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2">
                Step 1: Name &amp; assign client → Step 2: Set current stage → Step 3: Save &amp; attach links.
              </div>
              <div>
                <label
                  htmlFor="project-title"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Project Title
                </label>
                <input
                  id="project-title"
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) =>
                    setFormData({ ...formData, title: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-white dark:bg-akatech-card text-gray-900 dark:text-white border border-gray-200 dark:border-white/10 rounded-lg focus:ring-2 focus:ring-akatech-gold focus:border-transparent outline-none transition-all cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Client
                </label>
                <div
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg cursor-pointer flex justify-between items-center hover:bg-gray-100 dark:hover:bg-white/5 transition-colors"
                  onClick={() => setIsClientModalOpen(true)}
                >
                  <span
                    className={
                      formData.clientId
                        ? "text-gray-900 dark:text-white"
                        : "text-gray-400"
                    }
                  >
                    {formData.clientId
                      ? getClientName(formData.clientId)
                      : "Select Client"}
                  </span>
                  <Icons.ChevronDown className="w-4 h-4 text-gray-400" />
                </div>
                {/* Hidden input for validation if needed, or handle validation manually */}
                <input type="hidden" required value={formData.clientId} />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Status
                </label>
                <select
                  value={formData.status}
                  onChange={(e) =>
                    setFormData({ ...formData, status: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-white dark:bg-akatech-card text-gray-900 dark:text-white border border-gray-200 dark:border-white/10 rounded-lg focus:ring-2 focus:ring-akatech-gold focus:border-transparent outline-none transition-all cursor-pointer"
                >
                  <option value="Pending">Pending (Waiting to Start)</option>
                  <option value="In Progress">In Progress (Actively Building)</option>
                  <option value="Completed">Completed (Ready for Client)</option>
                  <option value="Declined">Declined (Reject Request)</option>
                </select>
              </div>

              {currentProject && (
                <div>
                  <label
                    htmlFor="project-admin-response"
                    className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                  >
                    Admin Response / Decline Note (Sent to Client)
                  </label>
                  <input
                    id="project-admin-response"
                    type="text"
                    value={formData.adminResponse || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, adminResponse: e.target.value })
                    }
                    placeholder={
                      formData.status === "Declined"
                        ? "Explain why the request was declined..."
                        : "Optional message sent to client notification..."
                    }
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-black/20 text-gray-900 dark:text-white border border-gray-200 dark:border-white/10 rounded-lg focus:ring-2 focus:ring-akatech-gold focus:border-transparent outline-none transition-all text-sm"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="project-description"
                  className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                >
                  Description
                </label>
                <textarea
                  id="project-description"
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  rows={3}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg focus:ring-2 focus:ring-akatech-gold focus:border-transparent outline-none transition-all resize-none"
                />
              </div>

              {currentProject && (
                <div className="pt-2 border-t border-gray-200 dark:border-white/10 space-y-3">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Project Deliverables ({currentProject.files?.length || 0})
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      placeholder="Deliverable title"
                      value={deliverableForm.name}
                      onChange={(e) =>
                        setDeliverableForm({ ...deliverableForm, name: e.target.value })
                      }
                      className="flex-1 px-3 py-2 text-xs bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg outline-none focus:ring-2 focus:ring-akatech-gold"
                    />
                    <input
                      type="url"
                      placeholder="https://..."
                      value={deliverableForm.url}
                      onChange={(e) =>
                        setDeliverableForm({ ...deliverableForm, url: e.target.value })
                      }
                      className="flex-1 px-3 py-2 text-xs bg-gray-50 dark:bg-black/20 border border-gray-200 dark:border-white/10 rounded-lg outline-none focus:ring-2 focus:ring-akatech-gold"
                    />
                    <button
                      type="button"
                      onClick={handleAddDeliverable}
                      disabled={isUploadingDeliverable}
                      className="px-3 py-2 text-xs font-bold bg-gray-900 dark:bg-white/10 text-white rounded-lg hover:bg-akatech-gold hover:text-black transition-colors disabled:opacity-50"
                    >
                      {isUploadingDeliverable ? "Saving..." : "Attach"}
                    </button>
                  </div>
                  {Array.isArray(currentProject.files) &&
                    currentProject.files.length > 0 && (
                      <ul className="space-y-1.5 max-h-28 overflow-y-auto">
                        {currentProject.files.map((file) => (
                          <li
                            key={file.id || file.name}
                            className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10"
                          >
                            <span className="truncate text-gray-800 dark:text-gray-200">
                              {file.name}
                            </span>
                            {file.id && (
                              <button
                                type="button"
                                onClick={() => handleRemoveDeliverable(file.id)}
                                className="text-red-500 hover:text-red-700 ml-2 shrink-0"
                              >
                                Remove
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                </div>
              )}

              <div className="flex justify-end pt-4">
                <button
                  type="submit"
                  className="px-6 py-2 bg-akatech-gold text-white font-bold uppercase tracking-widest rounded-lg hover:bg-akatech-goldDark transition-colors"
                >
                  {currentProject ? "Update Project" : "Create Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Client Selection Modal */}
      <ClientSelectionModal
        isOpen={isClientModalOpen}
        onClose={() => setIsClientModalOpen(false)}
        onSelect={handleClientSelect}
        // onDelete={handleClientDelete} // Removed mock deletion
        clients={clients}
        isLoading={isLoadingClients}
      />
    </div>
  );
};
