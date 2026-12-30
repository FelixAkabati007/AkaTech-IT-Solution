import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.unmock("@components/ui/SyncStatusProvider");

import { render, screen, waitFor, fireEvent, act } from "@testing-library/react";
import { SyncStatusProvider, useSyncStatus } from "./SyncStatusProvider.jsx";

vi.mock("socket.io-client", () => ({
  io: () => ({
    on: vi.fn(),
    close: vi.fn(),
    disconnect: vi.fn(),
    connect: vi.fn(),
    io: { on: vi.fn() },
  }),
}));

const Probe = () => {
  const { status, dbConnected } = useSyncStatus();
  return (
    <div data-testid="probe">
      {status}:{String(dbConnected)}
    </div>
  );
};

describe("SyncStatusProvider Neon DB disconnect popup", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    Object.defineProperty(navigator, "onLine", {
      value: true,
      configurable: true,
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("hides the Synced UI completely while Neon database is healthy", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: "healthy", database: "connected" }),
    });

    render(
      <SyncStatusProvider>
        <Probe />
      </SyncStatusProvider>
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });

    await waitFor(() => {
      expect(screen.getByTestId("probe").textContent).toBe("synced:true");
    });

    expect(screen.queryByText("Synced")).not.toBeInTheDocument();
    expect(screen.queryByText("Connecting...")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("neon-db-disconnect-popup")
    ).not.toBeInTheDocument();
  });

  it("pops up the disconnection alert when /api/health/db reports Neon DB disconnected and dismisses when restored", async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({
          status: "unhealthy",
          database: "disconnected",
          error: "Neon endpoint timed out",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ status: "healthy", database: "connected" }),
      });

    render(
      <SyncStatusProvider>
        <Probe />
      </SyncStatusProvider>
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });

    const popup = await screen.findByTestId("neon-db-disconnect-popup");
    expect(popup).toBeInTheDocument();
    expect(screen.getByText("Database Connection Lost")).toBeInTheDocument();
    expect(screen.getByText("Neon endpoint timed out")).toBeInTheDocument();
    expect(screen.getByTestId("probe").textContent).toBe("error:false");

    // Trigger manual retry -> Neon recovers
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /Retry database connection/i })
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId("probe").textContent).toBe("synced:true");
      expect(
        screen.queryByTestId("neon-db-disconnect-popup")
      ).not.toBeInTheDocument();
    });
  });

  it("pops up immediately when the browser loses network connectivity", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: "healthy", database: "connected" }),
    });

    render(
      <SyncStatusProvider>
        <Probe />
      </SyncStatusProvider>
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });

    expect(
      screen.queryByTestId("neon-db-disconnect-popup")
    ).not.toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("offline"));
    });

    expect(
      await screen.findByTestId("neon-db-disconnect-popup")
    ).toBeInTheDocument();
    expect(screen.getByText("Database Connection Lost")).toBeInTheDocument();
  });
});
