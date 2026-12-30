import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "./App.jsx";

// Provide matchMedia mock
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

describe("App Root Component", () => {
  it("renders landing page elements without crashing and keeps transparent Ghana flag visible above sections", async () => {
    window.history.pushState({}, "", "/");
    const { container } = render(<App />);
    expect(container).toBeTruthy();

    const flag = screen.getByTestId("ghana-flag-accent");
    expect(flag.className).toContain("fixed");
    expect(flag.className).toContain("bottom-0");
    expect(flag.className).toContain("left-0");
    expect(flag.className).toContain("pointer-events-none");
    expect(flag.className).toContain("z-[2]");
    expect(flag.querySelector("img")?.getAttribute("src")).toBe(
      "/background-accent.png"
    );
  });

  it("resolves direct SPA paths, updates SEO title, and renders 404 for unknown routes", async () => {
    window.history.pushState({}, "", "/privacy");
    render(<App />);
    expect(
      await screen.findByRole("heading", { name: /Privacy Policy/i }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(document.title).toContain("Privacy Policy");

    window.history.pushState({}, "", "/does-not-exist");
    render(<App />);
    expect(
      await screen.findByRole("heading", { name: /Page Not Found/i }, { timeout: 5000 }),
    ).toBeInTheDocument();
  });
});
