import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SignupWizard } from "./SignupWizard.jsx";

vi.mock("@components/ui/SyncStatusProvider", () => ({
  useSyncStatus: () => ({ socket: null, status: "connected" }),
}));

describe("SignupWizard package continuation", () => {
  beforeEach(() => {
    Object.defineProperty(window.navigator, "onLine", {
      value: true,
      configurable: true,
    });
  });

  it("advances to Project Details after email/password sign-in when a package is selected", async () => {
    const onComplete = vi.fn();

    global.fetch = vi.fn((url) => {
      if (url.includes("/api/projects/options")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve([]),
        });
      }
      if (url.includes("/api/login")) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              token: "session-token-123",
              user: {
                id: "user-client-1",
                email: "client1@example.com",
                name: "Client One",
                phone: "0240000001",
                company: "Client One Ltd",
                role: "client",
              },
            }),
        });
      }
      if (url.includes("/api/signup/progress")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: null }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    render(
      <SignupWizard
        initialPlan={{ name: "Business & Company Growth", price: "6,500" }}
        onBack={() => {}}
        onComplete={onComplete}
      />
    );

    expect(screen.getByText("Selected Package")).toBeTruthy();
    expect(screen.getByText("Business & Company Growth")).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "client1@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "Secret123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Sign In & Continue/i }));

    await waitFor(() => {
      expect(screen.getByText("Project Details")).toBeTruthy();
    });

    // Must NOT exit early before completing Step 2 & Step 3
    expect(onComplete).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("Client One")).toBeTruthy();
    expect(screen.getByDisplayValue("0240000001")).toBeTruthy();
  });

  it("starts already-authenticated clients on Step 2 and submits selectedPackage on completion", async () => {
    const onComplete = vi.fn();
    let completePayload = null;

    global.fetch = vi.fn((url, opts) => {
      if (url.includes("/api/projects/options")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve([]),
        });
      }
      if (url.includes("/api/signup/progress")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ ok: true }),
        });
      }
      if (url.includes("/api/signup/complete")) {
        completePayload = JSON.parse(opts.body);
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              token: "new-session-token",
              user: {
                id: "user-client-1",
                email: "client1@example.com",
                name: "Client One",
                phone: "0240000001",
                role: "client",
              },
              project: { id: "proj-new-1" },
              invoice: { id: "inv-new-1", projectId: "proj-new-1" },
            }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
    });

    render(
      <SignupWizard
        initialPlan={{ name: "Business & Company Growth", price: "6,500" }}
        currentUser={{
          id: "user-client-1",
          email: "client1@example.com",
          name: "Client One",
          phone: "0240000001",
          company: "Client One Ltd",
          role: "client",
        }}
        onBack={() => {}}
        onComplete={onComplete}
      />
    );

    expect(screen.getByText("Project Details")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: /Continue to Confirmation/i })
    );

    await waitFor(() => {
      expect(screen.getByText("Review & Confirm")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(
      screen.getByRole("button", { name: /Complete Signup & Pay/i })
    );

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    expect(completePayload?.email).toBe("client1@example.com");
    expect(completePayload?.finalData?.selectedPackage).toBe(
      "Business & Company Growth"
    );
  });
});
