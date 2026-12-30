import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ClientDashboard } from "./ClientDashboard.jsx";

describe("ClientDashboard Step-by-Step Guide", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("shows 4-step launch guide and prompts invoice payment when a balance is due", async () => {
    global.fetch = vi.fn((url) => {
      if (url.includes("/api/client/projects")) {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              id: "proj-1",
              name: "Kumbi POS",
              status: "pending",
              createdAt: "2026-12-20T10:00:00Z",
            },
          ],
        });
      }
      if (url.includes("/api/client/tickets")) {
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      if (url.includes("/api/client/invoices")) {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: "inv-1", amount: 8500, status: "sent" },
          ],
        });
      }
      if (url.includes("/api/client/subscriptions")) {
        return Promise.resolve({
          ok: true,
          json: async () => [
            { id: "sub-1", plan: "Restaurant Management System", status: "pending" },
          ],
        });
      }
      return Promise.resolve({ ok: true, json: async () => [] });
    });

    const setActiveTab = vi.fn();
    render(
      <ClientDashboard
        user={{ name: "Kwame Mensah", email: "kwame@example.com" }}
        setActiveTab={setActiveTab}
      />
    );

    expect(
      await screen.findByText("Your Step-by-Step Launch Guide")
    ).toBeInTheDocument();
    expect(screen.getByText("1 of 4 steps complete")).toBeInTheDocument();
    expect(screen.getByText("Submit Project Request")).toBeInTheDocument();
    expect(screen.getByText("Pay Your Invoice")).toBeInTheDocument();
    expect(screen.getByText("Share Files & Track Build")).toBeInTheDocument();
    expect(screen.getByText("Review & Launch")).toBeInTheDocument();

    const payBtn = screen.getByRole("button", { name: /Pay GH₵ 8500 Now/i });
    fireEvent.click(payBtn);
    await waitFor(() => {
      expect(setActiveTab).toHaveBeenCalledWith("billing");
    });
  });
});
