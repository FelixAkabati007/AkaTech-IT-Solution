import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { About } from "./About.jsx";

describe("About Page Layout & Optimized Images", () => {
  it("displays the company logo at the top header and positions Felix Akabati portrait below the leadership bio", () => {
    render(<About onNavigate={vi.fn()} />);

    const logoEl = screen.getByTestId("about-company-logo");
    expect(logoEl.className).not.toContain("border");
    expect(logoEl.className).not.toContain("bg-gradient");
    expect(logoEl.className).not.toContain("rounded");
    const companyImg = logoEl.querySelector("img");
    expect(companyImg?.getAttribute("alt")).toBe("AkaTech Logo");
    expect(companyImg?.getAttribute("src")).toBe("/logo.png");

    const bioText = screen.getByTestId("leadership-bio-text");
    expect(bioText.textContent).toContain(
      "Led by Felix Akabati, an experienced Software Engineer and System Architect"
    );

    const founderCard = screen.getByTestId("founder-profile-card");
    const founderImg = founderCard.querySelector("img");
    expect(founderImg?.getAttribute("src")).toBe("/felix-akabati-320.jpg");

    // Verify founder portrait sits below the leadership bio in document order
    const position = bioText.compareDocumentPosition(founderCard);
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("renders optimized self-hosted project images and filters projects cleanly by category", async () => {
    render(<About onNavigate={vi.fn()} />);

    expect(screen.getByText("Hotel Management System")).toBeInTheDocument();
    expect(
      screen.getByText("School Website and Management System")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Restaurant Management System and POS")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Optical Service and Booking System")
    ).toBeInTheDocument();

    const hotelImg = screen.getByAltText("Hotel Management System");
    expect(hotelImg.getAttribute("src")).toBe(
      "/projects/hotel-management-960.jpg"
    );
    expect(hotelImg.getAttribute("loading")).toBe("lazy");

    // Filter to Education
    fireEvent.click(screen.getByRole("tab", { name: "Education" }));
    expect(
      screen.getByText("School Website and Management System")
    ).toBeInTheDocument();
    expect(screen.queryByText("Hotel Management System")).not.toBeInTheDocument();

    // Reset filter and open project details modal
    fireEvent.click(screen.getByRole("tab", { name: /All/i }));
    fireEvent.click(
      screen.getAllByRole("button", { name: /View Project Details/i })[0]
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // Escape key closes modal
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });
});
