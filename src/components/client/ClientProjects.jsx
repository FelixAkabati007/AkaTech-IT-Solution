import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Icons } from "@components/ui/Icons";
import { useToast } from "@components/ui/ToastProvider";
import { useSyncStatus } from "@components/ui/SyncStatusProvider";
import {
  PRICING_PACKAGES,
  PROJECT_TYPES,
  CUSTOM_ENTERPRISE_PACKAGE,
  getPackagePrice,
  formatPackagePrice,
} from "@lib/constants";
import ProjectEmptyState from "./ProjectEmptyState";

export const ClientProjects = ({ user }) => {
  const { addToast } = useToast();
  const { socket } = useSyncStatus() || {};
  const [projects, setProjects] = useState([]);
  const [projectOptions, setProjectOptions] = useState(PROJECT_TYPES);
  const [selectedProject, setSelectedProject] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [requestMessage, setRequestMessage] = useState("");
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);
  const [newProjectStep, setNewProjectStep] = useState(1);
  const [newProjectData, setNewProjectData] = useState({
    name: "",
    plan: "Business & Company Growth",
    notes: "",
  });
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    fetch("/api/projects/options")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setProjectOptions(data);
        }
      })
      .catch(() => {});
  }, []);

  const fetchProjects = async () => {
    if (!user?.email) return;
    try {
      const res = await fetch("/api/client/projects", {
        credentials: "include",
        cache: "no-store",
      });

      if (!res.ok) {
        throw new Error(`Failed to fetch projects (${res.status})`);
      }

      const projectData = await res.json();
      const normalizedProjects = projectData.map((project) => {
        const rawStatus = (project.status || "pending").toLowerCase();
        const isInProgress =
          rawStatus === "in-progress" || rawStatus === "in progress";
        const isCompleted = rawStatus === "completed";
        const isDeclined =
          rawStatus === "declined" || rawStatus === "rejected";

        return {
          id: project.id,
          title: project.name || project.plan || "Untitled Project",
          description: project.notes || "No project details available yet.",
          status: project.status || "pending",
          plan: project.plan || null,
          currentPhase: isDeclined
            ? "Declined"
            : isInProgress
              ? "Development"
              : isCompleted
                ? "Completed"
                : "Review",
          phases: [
            {
              name: "Request Received",
              status: "Completed",
              date: new Date(
                project.createdAt || Date.now(),
              ).toLocaleDateString(),
            },
            {
              name: "Review",
              status: isDeclined
                ? "Declined"
                : rawStatus === "pending"
                  ? "In Progress"
                  : "Completed",
              date: "-",
            },
            {
              name: "Delivery",
              status: isDeclined
                ? "Declined"
                : isCompleted
                  ? "Completed"
                  : "Pending",
              date: "-",
            },
          ],
          files: Array.isArray(project.files) ? project.files : [],
        };
      });
      setProjects(normalizedProjects);
      setSelectedProject((prev) => {
        if (prev) {
          const refreshed = normalizedProjects.find((p) => p.id === prev.id);
          if (refreshed) return refreshed;
        }
        return normalizedProjects[0] || null;
      });
    } catch (err) {
      console.error("Failed to fetch projects", err);
      setProjects([]);
      addToast(
        "Unable to load project data from the database. Please try again.",
        "error",
      );
    }
  };

  useEffect(() => {
    fetchProjects();
    if (socket) {
      const handleSync = () => fetchProjects();
      socket.on("new_project", handleSync);
      socket.on("update_projects", handleSync);
      socket.on("delete_projects", handleSync);
      socket.on("notification", handleSync);
      socket.on("dashboard_update", handleSync);
      return () => {
        socket.off("new_project", handleSync);
        socket.off("update_projects", handleSync);
        socket.off("delete_projects", handleSync);
        socket.off("notification", handleSync);
        socket.off("dashboard_update", handleSync);
      };
    }
    const interval = setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) {
        fetchProjects();
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [user.email, socket]);

  const filteredProjects = projects.filter(
    (project) =>
      project.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      project.description.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedProject) return;

    if (file.size > 2 * 1024 * 1024) {
      addToast("Please choose a file smaller than 2MB.", "error");
      e.target.value = "";
      return;
    }

    setIsUploadingFile(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const sizeLabel =
          file.size < 1024 * 1024
            ? `${Math.max(1, Math.round(file.size / 1024))} KB`
            : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

        const res = await fetch(`/api/projects/${selectedProject.id}/deliverables`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            name: file.name,
            dataUrl: reader.result,
            size: sizeLabel,
            type: file.type || "file",
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Upload failed");

        const updatedFiles = data.files || [];
        setSelectedProject((prev) => ({ ...prev, files: updatedFiles }));
        setProjects((prev) =>
          prev.map((p) =>
            p.id === selectedProject.id ? { ...p, files: updatedFiles } : p,
          ),
        );
        addToast("File uploaded and saved to project deliverables!", "success");
      } catch (err) {
        addToast(err.message || "Failed to upload file", "error");
      } finally {
        setIsUploadingFile(false);
        e.target.value = "";
      }
    };
    reader.onerror = () => {
      addToast("Failed to read file", "error");
      setIsUploadingFile(false);
      e.target.value = "";
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadDeliverable = (file) => {
    if (file.url) {
      window.open(file.url, "_blank", "noopener,noreferrer");
      return;
    }
    if (file.dataUrl) {
      const a = document.createElement("a");
      a.href = file.dataUrl;
      a.download = file.name || "deliverable";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    addToast("No downloadable resource attached to this entry.", "warning");
  };

  const handleRequestUpdate = async (e) => {
    e.preventDefault();
    if (!requestMessage.trim() || !selectedProject) return;

    try {
      const res = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          subject: `Update Request: ${selectedProject.title}`,
          message: requestMessage,
          priority: "medium",
          userEmail: user.email,
          userName: user.name,
        }),
      });

      if (res.ok) {
        setIsRequestModalOpen(false);
        setRequestMessage("");
        addToast("Update request ticket sent to support!", "success");
      } else {
        const err = await res.json().catch(() => ({}));
        addToast(err.error || "Failed to send update request.", "error");
      }
    } catch (err) {
      console.error(err);
      addToast("Failed to send update request.", "error");
    }
  };

  const handleCreateProjectRequest = async (e) => {
    e.preventDefault();
    if (!newProjectData.name.trim()) {
      addToast("Please enter a project title.", "error");
      return;
    }
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: newProjectData.name.trim(),
          email: user.email,
          company: user.company || "",
          plan: newProjectData.plan,
          notes: newProjectData.notes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit project request");
      }
      setIsNewProjectModalOpen(false);
      setNewProjectStep(1);
      setNewProjectData({ name: "", plan: "Business & Company Growth", notes: "" });
      addToast("New project request submitted!", "success");
      window.dispatchEvent(new CustomEvent("dashboardUpdated"));
      await fetchProjects();
    } catch (err) {
      addToast(err.message || "Failed to submit project request", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <h2 className="text-2xl font-serif text-gray-900 dark:text-white">
          My Projects
        </h2>
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 md:w-64">
            <Icons.Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search projects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-gray-200 dark:border-white/10 bg-white dark:bg-white/5 text-sm focus:ring-2 focus:ring-akatech-gold outline-none transition-all"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setNewProjectStep(1);
              setIsNewProjectModalOpen(true);
            }}
            className="px-4 py-2 bg-akatech-gold text-black font-bold text-xs uppercase tracking-wider rounded-lg hover:bg-akatech-goldDark hover:text-white transition-colors flex items-center gap-2 shrink-0"
          >
            <Icons.Plus className="w-4 h-4" />
            Request Project
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Project List */}
        <div className="lg:col-span-1 space-y-4">
          {filteredProjects.length > 0 ? (
            filteredProjects.map((project) => {
              const stLower = String(project.status || "").toLowerCase();
              const isInProgress = stLower === "in-progress" || stLower === "in progress";
              const isCompleted = stLower === "completed";
              const isDeclined = stLower === "declined" || stLower === "rejected";
              return (
                <motion.div
                  key={project.id}
                  layoutId={`project-${project.id}`}
                  onClick={() => setSelectedProject(project)}
                  className={`p-6 rounded-lg border cursor-pointer transition-all ${
                    selectedProject?.id === project.id
                      ? "bg-white dark:bg-akatech-card border-akatech-gold shadow-md"
                      : "bg-white dark:bg-akatech-card border-gray-200 dark:border-white/10 hover:border-akatech-gold/50"
                  }`}
                >
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="font-bold text-gray-900 dark:text-white">
                      {project.title}
                    </h3>
                    <span
                      className={`text-[10px] uppercase font-bold px-2 py-1 rounded border ${
                        isCompleted
                          ? "bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800/40"
                          : isDeclined
                            ? "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800/40"
                            : isInProgress
                              ? "bg-akatech-gold/10 text-akatech-gold border-akatech-gold/20"
                              : "bg-gray-100 dark:bg-white/5 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-white/10"
                      }`}
                    >
                      {project.status}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2 mb-4 leading-relaxed">
                    {project.description}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-400">
                    <div className="flex items-center gap-2">
                      <Icons.Activity className="w-3 h-3" />
                      <span>
                        Phase:{" "}
                        <span className="text-gray-600 dark:text-gray-300">
                          {project.currentPhase}
                        </span>
                      </span>
                    </div>
                    {project.plan && (
                      <span className="text-[11px] font-semibold text-akatech-goldDark dark:text-akatech-gold">
                        {project.plan}
                        {formatPackagePrice(project.plan, projectOptions)
                          ? ` • GH₵ ${formatPackagePrice(project.plan, projectOptions)}`
                          : ""}
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })
          ) : (
            <div className="text-center py-8 text-gray-500 dark:text-gray-400">
              No projects found matching your search.
            </div>
          )}
        </div>

        {/* Project Details */}
        <div className="lg:col-span-2">
          <AnimatePresence mode="wait">
            {selectedProject ? (
              <motion.div
                key={selectedProject.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="bg-white dark:bg-akatech-card rounded-lg border border-gray-200 dark:border-white/10 p-8"
              >
                <div className="border-b border-gray-200 dark:border-white/10 pb-6 mb-6">
                  <div className="flex justify-between items-start mb-4 gap-3">
                    <div>
                      <h2 className="text-2xl font-serif text-gray-900 dark:text-white">
                        {selectedProject.title}
                      </h2>
                      {selectedProject.plan && (
                        <p className="text-xs font-semibold text-akatech-goldDark dark:text-akatech-gold mt-1">
                          Package: {selectedProject.plan}
                          {formatPackagePrice(selectedProject.plan, projectOptions)
                            ? ` (GH₵ ${formatPackagePrice(selectedProject.plan, projectOptions)})`
                            : ""}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => setIsRequestModalOpen(true)}
                      className="px-3 py-1.5 bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-white text-xs font-bold uppercase tracking-wider rounded hover:bg-akatech-gold hover:text-white transition-colors flex items-center gap-2 shrink-0"
                    >
                      <Icons.MessageSquare className="w-3 h-3" />
                      Request Update
                    </button>
                  </div>
                  <p className="text-gray-600 dark:text-gray-300">
                    {selectedProject.description}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Timeline */}
                  <div>
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                      <Icons.Clock className="w-4 h-4 text-akatech-gold" />{" "}
                      Timeline
                    </h3>
                    <div className="space-y-6 pl-2 border-l border-gray-200 dark:border-gray-700 ml-2">
                      {selectedProject.phases.map((phase, i) => (
                        <div key={i} className="relative pl-6">
                          <div
                            className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full ${
                              phase.status === "Completed"
                                ? "bg-green-500"
                                : phase.status === "Declined"
                                  ? "bg-red-500"
                                  : phase.status === "In Progress"
                                    ? "bg-akatech-gold"
                                    : "bg-gray-300 dark:bg-gray-700"
                            }`}
                          ></div>
                          <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                            {phase.name}
                          </h4>
                          <div className="flex justify-between items-center text-xs mt-1">
                            <span className="text-gray-500">
                              {phase.status}
                            </span>
                            <span className="text-gray-400 font-mono">
                              {phase.date}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Deliverables */}
                  <div>
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                        <Icons.FileText className="w-4 h-4 text-akatech-gold" />{" "}
                        Deliverables
                      </h3>
                      <button
                        type="button"
                        disabled={isUploadingFile}
                        onClick={() => fileInputRef.current?.click()}
                        className="text-xs text-akatech-gold hover:underline font-bold flex items-center gap-1 disabled:opacity-50"
                      >
                        <Icons.Upload className="w-3 h-3" />{" "}
                        {isUploadingFile ? "Uploading..." : "Upload File"}
                      </button>
                      <input
                        type="file"
                        ref={fileInputRef}
                        className="hidden"
                        onChange={handleFileUpload}
                      />
                    </div>

                    {selectedProject.files &&
                    selectedProject.files.length > 0 ? (
                      <ul className="space-y-3">
                        {selectedProject.files.map((file, i) => (
                          <li
                            key={file.id || i}
                            className="flex items-center justify-between p-3 bg-gray-50 dark:bg-white/5 rounded border border-gray-200 dark:border-white/5 group"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <Icons.FileText className="w-4 h-4 text-gray-400 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                                  {file.name}
                                </p>
                                <p className="text-[10px] text-gray-500">
                                  {file.date ? new Date(file.date).toLocaleDateString() : ""} • {file.size}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDownloadDeliverable(file)}
                              className="text-gray-400 hover:text-akatech-gold transition-colors p-1 rounded hover:bg-gray-100 dark:hover:bg-white/10 shrink-0"
                              title={file.url ? "Open Link" : "Download"}
                            >
                              <Icons.Download className="w-4 h-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="text-center py-8 text-gray-500 bg-gray-50 dark:bg-white/5 rounded border border-dashed border-gray-300 dark:border-gray-700">
                        <Icons.FileText className="w-8 h-8 mx-auto mb-2 opacity-20" />
                        <p className="text-sm">No deliverables uploaded yet.</p>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            ) : (
              <ProjectEmptyState />
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Request Update Modal */}
      {isRequestModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setIsRequestModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-akatech-card p-6 rounded-lg w-full max-w-md border border-gray-200 dark:border-white/10 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                Request Project Update
              </h3>
              <button
                onClick={() => setIsRequestModalOpen(false)}
                className="text-gray-400 hover:text-red-500 transition-colors"
              >
                <Icons.X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRequestUpdate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Message
                </label>
                <textarea
                  required
                  placeholder="What specific update would you like to request?"
                  className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-transparent text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none h-32 resize-none"
                  value={requestMessage}
                  onChange={(e) => setRequestMessage(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsRequestModalOpen(false)}
                  className="px-4 py-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-akatech-gold text-white rounded-lg font-bold hover:bg-akatech-goldDark transition-colors text-sm"
                >
                  Send Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Project Request Modal (3-Step Guided Wizard) */}
      {isNewProjectModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-project-wizard-title"
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setIsNewProjectModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-akatech-card p-6 rounded-2xl w-full max-w-md border border-gray-200 dark:border-white/10 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-akatech-gold">
                  Step {newProjectStep} of 3
                </span>
                <h3
                  id="new-project-wizard-title"
                  className="text-xl font-bold text-gray-900 dark:text-white"
                >
                  Request New Project
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close project request wizard"
                onClick={() => setIsNewProjectModalOpen(false)}
                className="text-gray-400 hover:text-red-500 transition-colors p-1"
              >
                <Icons.X className="w-5 h-5" />
              </button>
            </div>

            <progress
              max={3}
              value={newProjectStep}
              aria-label="Project request progress"
              className="w-full h-1.5 rounded-full overflow-hidden accent-akatech-gold mb-5"
            />

            <form onSubmit={handleCreateProjectRequest} className="space-y-4">
              {newProjectStep === 1 && (
                <div className="space-y-3">
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    Give your software or website a simple name so you can recognize it easily.
                  </p>
                  <div>
                    <label
                      htmlFor="client-new-project-name"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                    >
                      Project Title
                    </label>
                    <input
                      id="client-new-project-name"
                      type="text"
                      required
                      value={newProjectData.name}
                      onChange={(e) =>
                        setNewProjectData({ ...newProjectData, name: e.target.value })
                      }
                      placeholder="e.g., Golden Spoon Restaurant POS"
                      className="w-full px-4 py-2.5 rounded-lg border border-gray-300 dark:border-white/10 bg-transparent text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none text-sm"
                    />
                  </div>
                </div>
              )}

              {newProjectStep === 2 && (
                <div className="space-y-3">
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    Pick the service package that best matches what you want us to build.
                  </p>
                  <div>
                    <label
                      htmlFor="client-new-project-plan"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                    >
                      Package / Plan
                    </label>
                    <select
                      id="client-new-project-plan"
                      value={newProjectData.plan}
                      onChange={(e) =>
                        setNewProjectData({ ...newProjectData, plan: e.target.value })
                      }
                      className="w-full px-4 py-2.5 rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-akatech-card text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none text-sm"
                    >
                      <optgroup label="Featured Packages">
                        {PRICING_PACKAGES.map((pkg) => (
                          <option key={pkg.name} value={pkg.name}>
                            {pkg.name} (GH₵ {pkg.price})
                          </option>
                        ))}
                        <option value={CUSTOM_ENTERPRISE_PACKAGE.name}>
                          {CUSTOM_ENTERPRISE_PACKAGE.name} (GH₵ {CUSTOM_ENTERPRISE_PACKAGE.price})
                        </option>
                      </optgroup>
                      {projectOptions.map((cat) => (
                        <optgroup key={cat.category} label={cat.category}>
                          {(cat.items || []).map((item) => (
                            <option key={item.name} value={item.name}>
                              {item.name} (GH₵ {formatPackagePrice(item, projectOptions)})
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    {formatPackagePrice(newProjectData.plan, projectOptions) && (
                      <div className="mt-2 px-3 py-2 rounded-lg bg-akatech-gold/10 border border-akatech-gold/25 flex items-center justify-between text-xs">
                        <span className="text-gray-700 dark:text-gray-300 font-medium">
                          Estimated Package Price
                        </span>
                        <span className="font-bold text-akatech-goldDark dark:text-akatech-gold">
                          GH₵ {formatPackagePrice(newProjectData.plan, projectOptions)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {newProjectStep === 3 && (
                <div className="space-y-3">
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    Briefly describe what your business needs and when you want to launch.
                  </p>
                  <div>
                    <label
                      htmlFor="client-new-project-notes"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
                    >
                      Project Brief &amp; Requirements
                    </label>
                    <textarea
                      id="client-new-project-notes"
                      required
                      rows={4}
                      value={newProjectData.notes}
                      onChange={(e) =>
                        setNewProjectData({ ...newProjectData, notes: e.target.value })
                      }
                      placeholder="Describe your goals, key features, and target timeline..."
                      className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 bg-transparent text-gray-900 dark:text-white focus:ring-2 focus:ring-akatech-gold outline-none resize-none text-sm"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-between items-center gap-3 pt-2">
                {newProjectStep > 1 ? (
                  <button
                    type="button"
                    onClick={() => setNewProjectStep((s) => Math.max(1, s - 1))}
                    className="px-4 py-2 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white text-sm font-medium"
                  >
                    Back
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsNewProjectModalOpen(false)}
                    className="px-4 py-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 text-sm"
                  >
                    Cancel
                  </button>
                )}

                {newProjectStep < 3 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (newProjectStep === 1 && !newProjectData.name.trim()) {
                        addToast("Please enter a project title first.", "error");
                        return;
                      }
                      setNewProjectStep((s) => Math.min(3, s + 1));
                    }}
                    className="px-5 py-2.5 bg-akatech-gold text-black rounded-lg text-sm font-bold hover:bg-akatech-goldDark hover:text-white transition-colors"
                  >
                    Next Step →
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-akatech-gold text-black rounded-lg text-sm font-bold hover:bg-akatech-goldDark hover:text-white transition-colors"
                  >
                    Submit Project Request
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
