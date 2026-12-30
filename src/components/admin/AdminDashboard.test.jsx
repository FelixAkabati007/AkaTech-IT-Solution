import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AdminDashboard } from "./AdminDashboard.jsx";

vi.mock("@components/ui/SyncStatusProvider", () => ({
  useSyncStatus: () => ({ socket: null, status: "synced" }),
}));

vi.mock("@components/ui/ToastProvider", () => ({
  useToast: () => ({ addToast: vi.fn() }),
}));

describe("AdminDashboard Step-by-Step Operations Checklist", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("renders the daily step-by-step operations checklist with live action counts", async () => {
    global.fetch = vi.fn((url) => {
      if (url.includes("/api/admin/stats")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            totalUsers: 12,
            activeProjects: 4,
            totalRevenue: 25000,
            outstandingRevenue: 8500,
            pendingTickets: 2,
          }),
        });
      }
      if (url.includes("/api/subscriptions")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            data: [{ id: "sub-1", status: "pending" }],
            total: 1,
          }),
        });
      }
      if (url.includes("/api/admin/projects")) {
        return Promise.resolve({
          ok: true,
          json: async () => [{ id: "p-1", status: "pending" }],
        });
      }
      if (url.includes("/api/admin/audit-logs")) {
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      if (url.includes("/api/admin/system-health")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            server: { load: 12, memory: 45, runtime: "node-server" },
            database: { dbUsage: 8, latency: 11, dbSize: "Connected" },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => [] });
    });

    const setActiveTab = vi.fn();
    render(
      <AdminDashboard
        user={{ name: "Admin User", role: "admin" }}
        setActiveTab={setActiveTab}
      />
    );

    expect(
      await screen.findByText("Step-by-Step Admin Checklist")
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("1 Pending")).toBeInTheDocument();
      expect(screen.getByText("1 Waiting")).toBeInTheDocument();
      expect(screen.getByText("2 Open")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Review Plans/i }));
    expect(setActiveTab).toHaveBeenCalledWith("subscriptions");

    const checklist = screen.getByRole("region", {
      name: /Step-by-Step Admin Checklist/i,
    });
    const supportBtn = Array.from(checklist.querySelectorAll("button")).find(
      (b) => /Open Support Queue/i.test(b.textContent || "")
    );
    fireEvent.click(supportBtn);
    expect(setActiveTab).toHaveBeenCalledWith("support");
  });

  it("bounces checklist cards back to default neutral state instead of glowing green when data is empty or deleted", async () => {
    global.fetch = vi.fn((url) => {
      if (url.includes("/api/admin/stats")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            totalUsers: 1,
            activeProjects: 0,
            totalProjects: 0,
            pendingProjects: 0,
            inProgressProjects: 0,
            completedProjects: 0,
            totalRevenue: 0,
            outstandingRevenue: 0,
            totalInvoices: 0,
            paidInvoicesCount: 0,
            outstandingInvoicesCount: 0,
            requestedInvoicesCount: 0,
            pendingTickets: 0,
            totalTickets: 0,
            resolvedTickets: 0,
          }),
        });
      }
      if (url.includes("/api/subscriptions")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: [], total: 0 }),
        });
      }
      if (url.includes("/api/admin/projects")) {
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      if (url.includes("/api/admin/system-health")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            server: { load: 5, memory: 20, runtime: "node-server" },
            database: { dbUsage: 2, latency: 8, dbSize: "Connected" },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => [] });
    });

    render(
      <AdminDashboard
        user={{ name: "Admin User", role: "admin" }}
        setActiveTab={vi.fn()}
      />
    );

    expect(
      await screen.findByText("Step-by-Step Admin Checklist")
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("0 of 4 steps complete")).toBeInTheDocument();
      expect(screen.getByText("No Requests")).toBeInTheDocument();
      expect(screen.getByText("No Transactions")).toBeInTheDocument();
      expect(screen.getByText("No Projects")).toBeInTheDocument();
      expect(screen.getByText("No Tickets")).toBeInTheDocument();
    });

    expect(screen.queryByText("Settled")).not.toBeInTheDocument();
    expect(screen.queryByText("Clear")).not.toBeInTheDocument();
    expect(screen.queryByText("On Track")).not.toBeInTheDocument();
    expect(screen.queryByText("All Caught Up")).not.toBeInTheDocument();
  });
});
