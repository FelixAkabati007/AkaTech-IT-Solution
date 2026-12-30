import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Hero } from "./Hero.jsx";

describe("Hero section showcase badges", () => {
  it("renders the Analytics card in front of the iPhone frame across viewports", () => {
    render(<Hero />);

    const analyticsBadge = screen.getByTestId("hero-analytics-badge");
    const iphoneFrame = screen.getByTestId("hero-iphone-frame");
    const analyticsImg = screen.getByAltText("Analytics");

    expect(analyticsBadge.className).toContain("z-30");
    expect(analyticsBadge.className).not.toContain("hidden");
    expect(iphoneFrame.className).toContain("z-20");

    expect(analyticsImg.getAttribute("src")).toBe("/analytics-3d.jpg");
    expect(screen.getByText("Analytics")).toBeTruthy();
    expect(screen.getByText("Real-time Data")).toBeTruthy();
  });
});
