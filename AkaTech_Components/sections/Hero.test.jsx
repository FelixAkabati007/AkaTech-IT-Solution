import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Hero } from "./Hero.jsx";

describe("Hero section showcase badges and iPhone websites", () => {
  it("renders the Analytics card in front of the iPhone frame on desktop and cleanly below on mobile", () => {
    render(<Hero />);

    const analyticsBadge = screen.getByTestId("hero-analytics-badge");
    const mobileBadges = screen.getByTestId("hero-mobile-badges");
    const iphoneFrame = screen.getByTestId("hero-iphone-frame");
    const analyticsImg = screen.getByAltText("Analytics");

    expect(analyticsBadge.className).toContain("z-30");
    expect(mobileBadges.className).toContain("md:hidden");
    expect(iphoneFrame.className).toContain("z-20");

    expect(analyticsImg.getAttribute("src")).toBe("/analytics-3d.jpg");
    expect(screen.getAllByText("Analytics").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Real-time Data").length).toBeGreaterThanOrEqual(2);
  });

  it("cycles through 4 realistic Ghanaian websites inside iOS browser chrome", async () => {
    render(<Hero />);

    expect(screen.getByText("kumbisaly.com")).toBeTruthy();
    expect(screen.getByText("Heritage Courtyard Suites")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: /View Golden Spoon Bistro preview/i })
    );
    await waitFor(() => {
      expect(screen.getByText("goldenspoon.gh")).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /View PayHub Merchant preview/i })
    );
    await waitFor(() => {
      expect(screen.getByText("payhub.akatech.gh")).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole("button", { name: /View ScholarHub Portal preview/i })
    );
    await waitFor(() => {
      expect(screen.getByText("portal.akatech.edu.gh")).toBeTruthy();
    });
  });
});
