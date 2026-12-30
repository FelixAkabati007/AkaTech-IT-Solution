import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AdminBilling } from "./AdminBilling";

// Mock socket.io-client
const mockSocket = {
  on: vi.fn(),
  off: vi.fn(),
  disconnect: vi.fn(),
  emit: vi.fn(),
};

vi.mock("socket.io-client", () => ({
  io: () => mockSocket,
}));

// Mock ToastProvider
const mockAddToast = vi.fn();
vi.mock("@components/ui/ToastProvider", () => ({
  useToast: () => ({
    addToast: mockAddToast,
  }),
}));

// Mock SyncStatusProvider
vi.mock("@components/ui/SyncStatusProvider", () => ({
  useSyncStatus: () => ({
    status: "synced",
    socket: mockSocket,
  }),
}));

// Mock Local Data
vi.mock("@lib/localData", () => ({
  localDataService: {
    getInvoices: () => [],
    getProjects: () => [{ id: "proj1", title: "Test Project" }],
  },
}));

describe("AdminBilling Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default fetch mock returning successful empty response
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve([]),
      })
    );
    window.fetch = global.fetch;

    // Mock localStorage
    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: vi.fn(() => "mock-token"),
        setItem: vi.fn(),
        removeItem: vi.fn(),
        clear: vi.fn(),
      },
      writable: true,
    });

    // Setup default socket.on behavior
    mockSocket.on.mockImplementation((event, callback) => {
      if (event === "connect") callback();
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fetches invoices and audit logs on mount", async () => {
    global.fetch.mockImplementation((url) => {
      if (url.includes("/api/admin/invoices")) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve([
              {
                id: "INV-1",
                referenceNumber: "INV-1",
                amount: 100,
                status: "sent",
                createdAt: new Date().toISOString(),
              },
            ]),
        });
      }
      if (url.includes("/api/admin/audit-logs")) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve([
              {
                id: 1,
                action: "TEST_ACTION",
                timestamp: new Date().toISOString(),
              },
            ]),
        });
      }
      return Promise.resolve({ ok: false });
    });

    render(<AdminBilling />);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/admin/invoices"),
        expect.anything()
      );
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/admin/audit-logs"),
        expect.anything()
      );
    });

    expect(screen.getByText("INV-1")).toBeInTheDocument();
  });

  it("displays sync status indicator", async () => {
    render(<AdminBilling />);
    // Initial render should show status indicator (green if connect callback ran)
    // We mocked connect callback to run immediately in beforeEach

    // Check for title attribute
    const indicator = screen.getByTitle(/Sync Status: synced/i);
    expect(indicator).toBeInTheDocument();
    expect(indicator).toHaveClass("bg-green-500");
  });

  it("toggles audit logs view", async () => {
    // Override fetch for this test
    global.fetch.mockImplementation((url) => {
      if (url.includes("/api/admin/audit-logs")) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve([
              {
                id: 1,
                action: "TEST_LOG",
                timestamp: new Date().toISOString(),
                performedBy: "Admin",
                details: "{}",
              },
            ]),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    });

    render(<AdminBilling />);

    const toggleBtn = screen.getByText(/Audit Logs/i);
    fireEvent.click(toggleBtn);

    // Wait for the section to appear
    const sectionHeader = await screen.findByText("System Audit Logs");
    expect(sectionHeader).toBeInTheDocument();

    // Wait for the specific log entry
    // Using findByText with a regex to be more flexible with surrounding whitespace/elements
    const logEntry = await screen.findByText(/TEST_LOG/);
    expect(logEntry).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Hide Logs/i));
    await waitFor(() => {
      expect(screen.queryByText("System Audit Logs")).not.toBeInTheDocument();
    });
  });

  it("requires verification for approving/sending invoice", async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    });

    render(<AdminBilling />);

    // Open Modal
    const createBtn = screen.getByText("Create Invoice");
    fireEvent.click(createBtn);

    // Wait for modal content
    const modalTitle = await screen.findByText("Create New Invoice");
    expect(modalTitle).toBeInTheDocument();

    // Fill Form
    const amountInput = screen.getByLabelText(/Amount/i);
    fireEvent.change(amountInput, { target: { value: "500" } });

    const dateInput = screen.getByLabelText(/Due Date/i);
    fireEvent.change(dateInput, { target: { value: "2025-01-01" } });

    // Select Status "Sent"
    const statusSelect = screen.getByLabelText(/Status/i);
    fireEvent.change(statusSelect, { target: { value: "Sent" } });

    // Submit button should be disabled initially for "Sent" status without verification
    // Note: The button text is "Generate Invoice" when not in edit mode
    const submitBtn = screen.getByRole("button", { name: /Generate Invoice/i });

    await waitFor(() => {
      expect(submitBtn).toBeDisabled();
    });

    // Check verification box
    const verifyCheckbox = screen.getByLabelText(
      /I have verified the transaction details/i
    );
    fireEvent.click(verifyCheckbox);
    expect(verifyCheckbox).toBeChecked();

    await waitFor(() => {
      expect(submitBtn).not.toBeDisabled();
    });
  });

  it("enforces 11-digit MTN MoMo Transaction ID when Paid invoice selects MTN Mobile Money", async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    });

    render(<AdminBilling />);

    fireEvent.click(screen.getByText("Create Invoice"));
    await screen.findByText("Create New Invoice");

    fireEvent.change(screen.getByLabelText(/Amount/i), {
      target: { value: "500" },
    });
    fireEvent.change(screen.getByLabelText(/Due Date/i), {
      target: { value: "2025-01-01" },
    });
    fireEvent.change(screen.getByLabelText(/Status/i), {
      target: { value: "Paid" },
    });

    fireEvent.click(
      screen.getByLabelText(/I have verified the transaction details/i)
    );

    fireEvent.change(screen.getByLabelText(/Payment Method/i), {
      target: { value: "momo" },
    });

    const momoInput = screen.getByLabelText(
      /MTN MoMo Transaction ID \/ Reference \(11 Digits\)/i
    );
    const form = momoInput.closest("form");

    // 10 digits should be rejected
    fireEvent.change(momoInput, { target: { value: "0241234567" } });
    fireEvent.submit(form);

    expect(mockAddToast).toHaveBeenCalledWith(
      "Please enter a valid 11-digit MTN Mobile Money Transaction ID / Reference.",
      "error"
    );
    expect(global.fetch).not.toHaveBeenCalledWith(
      "/api/admin/invoices",
      expect.objectContaining({ method: "POST" })
    );

    // 11 digits should submit cleanly
    fireEvent.change(momoInput, { target: { value: "41827593012" } });
    fireEvent.submit(form);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/admin/invoices",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining(`"momoReference":"41827593012"`),
        })
      );
    });
  });

  it("renders Approve & Send for Requested invoices and Confirm Paid for Pending Verification invoices", async () => {
    global.fetch.mockImplementation((url, options) => {
      if (url.includes("/api/admin/invoices") && (!options || !options.method)) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve([
              {
                id: "inv-req-1",
                referenceNumber: "REQ-20261230-2F34",
                amount: 6500,
                status: "requested",
                createdAt: new Date().toISOString(),
                description: "Requested Business Website",
              },
              {
                id: "inv-ver-1",
                referenceNumber: "REQ-20261230-9999",
                amount: 8500,
                status: "Pending Verification",
                createdAt: new Date().toISOString(),
                description: "Paid via MOMO. Ref: 41827593012",
              },
            ]),
        });
      }
      if (url.includes("/api/admin/invoices/") && options?.method === "PATCH") {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ id: "inv-updated", status: "Paid" }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    });

    render(<AdminBilling />);

    const approveSendBtn = await screen.findByRole("button", {
      name: /Approve & Send/i,
    });
    const confirmPaidBtn = await screen.findByRole("button", {
      name: /Confirm Paid/i,
    });

    fireEvent.click(approveSendBtn);
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/admin/invoices/inv-req-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.stringContaining(`"status":"Sent"`),
        })
      );
    });

    fireEvent.click(confirmPaidBtn);
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/admin/invoices/inv-ver-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.stringContaining(`"status":"Paid"`),
        })
      );
    });
  });
});
