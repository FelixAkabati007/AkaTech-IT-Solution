import React from "react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { FloatingAssistant } from "./FloatingAssistant.jsx";

vi.mock("@components/ui/SyncStatusProvider", () => ({
  useSyncStatus: () => ({ socket: null, status: "synced" }),
}));

vi.mock("@hooks/useOnlineStatus", () => ({
  useOnlineStatus: () => true,
}));

vi.mock("@splinetool/react-spline", () => ({
  default: ({ scene }) => (
    <div data-testid="desktop-spline-robot" data-scene={scene} />
  ),
}));

describe("FloatingAssistant responsive mobile WhatsApp & desktop robot", () => {
  const originalInnerWidth = window.innerWidth;
  const originalUserAgent = navigator.userAgent;

  beforeEach(() => {
    Object.defineProperty(window.navigator, "onLine", {
      value: true,
      configurable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(window, "innerWidth", {
      value: originalInnerWidth,
      configurable: true,
    });
    Object.defineProperty(window.navigator, "userAgent", {
      value: originalUserAgent,
      configurable: true,
    });
    vi.restoreAllMocks();
  });

  it("renders the WhatsApp icon on mobile screens (<768px) without rendering the robot", () => {
    Object.defineProperty(window, "innerWidth", {
      value: 390,
      configurable: true,
    });

    const { container } = render(<FloatingAssistant />);

    const whatsappWrapper = screen.getByTestId("mobile-whatsapp-icon");
    expect(whatsappWrapper).toBeInTheDocument();
    const img = screen.getByAltText("WhatsApp");
    expect(img.getAttribute("src")).toBe("/whatsapp-icon.png");
    expect(container.querySelector("svg")).toBeNull();
    expect(screen.queryByTestId("desktop-spline-robot")).not.toBeInTheDocument();
  });

  it("renders the desktop robot (and loads 3D Spline robot on hover/focus) without the WhatsApp icon", async () => {
    Object.defineProperty(window, "innerWidth", {
      value: 1440,
      configurable: true,
    });
    Object.defineProperty(window.navigator, "userAgent", {
      value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      configurable: true,
    });

    // Simulate WebGL support on desktop canvas
    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag) => {
      const el = originalCreateElement(tag);
      if (tag === "canvas") {
        el.getContext = () => ({});
      }
      return el;
    });
    window.WebGLRenderingContext = function WebGLRenderingContext() {};

    const { container } = render(<FloatingAssistant />);

    expect(screen.queryByTestId("mobile-whatsapp-icon")).not.toBeInTheDocument();
    expect(container.querySelector("svg")).toBeTruthy();

    const btn = screen.getByRole("button", {
      name: /Chat with our AI Assistant on WhatsApp/i,
    });
    fireEvent.mouseEnter(btn);

    expect(screen.getByText("Chat with us")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId("desktop-spline-robot")).toBeInTheDocument();
    });
  });
});
