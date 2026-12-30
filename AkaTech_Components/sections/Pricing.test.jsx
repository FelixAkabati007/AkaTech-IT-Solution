import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Pricing } from "./Pricing.jsx";

describe("Pricing packages section", () => {
  it("renders all 6 packages including Restaurant, School, and Learning Management Systems", () => {
    const onSelectPlan = vi.fn();
    render(<Pricing onSelectPlan={onSelectPlan} />);

    expect(screen.getByText("Startup & Individual")).toBeTruthy();
    expect(screen.getByText("Business & Company Growth")).toBeTruthy();
    expect(screen.getByText("Online Business & Commerce")).toBeTruthy();
    expect(screen.getByText("Restaurant Management System")).toBeTruthy();
    expect(screen.getByText("School Management System")).toBeTruthy();
    expect(screen.getByText("Learning Management System")).toBeTruthy();

    const selectButtons = screen.getAllByRole("button", { name: /Select Plan/i });
    expect(selectButtons).toHaveLength(6);

    fireEvent.click(selectButtons[3]);
    expect(onSelectPlan).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Restaurant Management System",
        price: "8,500",
      })
    );
  });
});
