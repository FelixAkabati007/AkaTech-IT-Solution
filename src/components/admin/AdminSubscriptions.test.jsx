import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AdminSubscriptions } from "./AdminSubscriptions.jsx";

describe("AdminSubscriptions 1-Click Approval Workflow", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("displays unified 1-click workflow banner and navigates to Projects or Invoices", async () => {
    global.fetch = vi.fn((url) => {
      if (url.includes("/api/subscriptions?") || url.endsWith("/api/subscriptions")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            data: [
              {
                id: "sub-1",
                userId: "u-1",
                userName: "Ama Serwaa",
                userEmail: "ama@example.com",
                plan: "Restaurant Management System",
                status: "pending",
                amount: "GH₵ 8,500",
                startDate: "2026-12-20T00:00:00Z",
                endDate: "2027-12-20T00:00:00Z",
              },
            ],
            total: 1,
          }),
        });
      }
      if (url.includes("/api/subscriptions/sub-1/action")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            subscription: { id: "sub-1", status: "active" },
            project: {
              id: "proj-1",
              name: "Restaurant Management System",
            },
          }),
        });
      }
      if (url.includes("/api/invoices/generate")) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: "inv-1",
            referenceNumber: "INV-2026-88",
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    const onNavigateTab = vi.fn();
    render(<AdminSubscriptions onNavigateTab={onNavigateTab} />);

    const approveBtn = await screen.findByRole("button", { name: "Approve" });
    fireEvent.click(approveBtn);

    const banner = await screen.findByTestId("approval-workflow-banner");
    expect(banner).toBeInTheDocument();
    expect(banner.textContent).toContain("INV-2026-88");
    expect(banner.textContent).toContain("Restaurant Management System");

    fireEvent.click(
      screen.getByRole("button", { name: /Open Project Pipeline/i })
    );
    expect(onNavigateTab).toHaveBeenCalledWith("projects");

    fireEvent.click(screen.getByRole("button", { name: /View Invoices/i }));
    await waitFor(() => {
      expect(onNavigateTab).toHaveBeenCalledWith("billing");
    });
  });
});
