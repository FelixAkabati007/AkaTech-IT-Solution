import { describe, it, expect } from "vitest";
import {
  PRICING_PACKAGES,
  PROJECT_TYPES,
  CUSTOM_ENTERPRISE_PACKAGE,
  LEGACY_PACKAGE_PRICES,
  getPackagePrice,
  formatPackagePrice,
  findPackageByName,
} from "./constants";

describe("Package pricing catalog completeness", () => {
  it("gives every featured package and Custom Enterprise Solution a positive price", () => {
    expect(PRICING_PACKAGES.length).toBeGreaterThanOrEqual(6);
    for (const pkg of PRICING_PACKAGES) {
      const price = getPackagePrice(pkg.name);
      expect(price).toBeGreaterThan(0);
      expect(formatPackagePrice(pkg)).toBeTruthy();
      expect(findPackageByName(pkg.name)).toBeTruthy();
    }

    expect(getPackagePrice("Restaurant Management System")).toBe(8500);
    expect(getPackagePrice("School Management System")).toBe(10000);
    expect(getPackagePrice("Learning Management System")).toBe(15000);
    expect(getPackagePrice(CUSTOM_ENTERPRISE_PACKAGE.name)).toBe(15000);
    expect(formatPackagePrice(CUSTOM_ENTERPRISE_PACKAGE)).toBe("15,000+");
  });

  it("ensures every item in every PROJECT_TYPES category and legacy plan has a positive numeric price", () => {
    for (const cat of PROJECT_TYPES) {
      expect(Array.isArray(cat.items)).toBe(true);
      expect(cat.items.length).toBeGreaterThan(0);
      for (const item of cat.items) {
        expect(typeof item.price).toBe("number");
        expect(item.price).toBeGreaterThan(0);
        expect(getPackagePrice(item.name)).toBe(item.price);
        expect(formatPackagePrice(item)).toBeTruthy();
      }
    }

    for (const [legacyName, expectedPrice] of Object.entries(LEGACY_PACKAGE_PRICES)) {
      expect(getPackagePrice(legacyName)).toBe(expectedPrice);
    }
  });
});
