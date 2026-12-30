import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { AdinkraBackground, ADINKRA_SYMBOLS } from "./AdinkraBackground.jsx";

describe("AdinkraBackground realistic golden symbols", () => {
  beforeEach(() => {
    Object.defineProperty(window, "innerWidth", {
      value: 1440,
      configurable: true,
    });
    Object.defineProperty(window, "innerHeight", {
      value: 900,
      configurable: true,
    });
  });

  it("renders realistic golden Adinkra image sprites without SVG paths in light and dark mode", () => {
    const { container } = render(<AdinkraBackground seedKey="landing" />);

    const layer = screen.getByTestId("adinkra-background");
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    expect(layer.className).toContain("pointer-events-none");
    expect(layer.className).not.toContain("dark:hidden");

    // Must use realistic extracted raster images rather than inline vector SVGs
    expect(container.querySelectorAll("svg")).toHaveLength(0);

    const imgs = container.querySelectorAll("img");
    expect(imgs.length).toBeGreaterThanOrEqual(8);

    const validPngPaths = ADINKRA_SYMBOLS.map((s) => `/adinkra/${s.slug}.png`);
    imgs.forEach((img) => {
      expect(validPngPaths).toContain(img.getAttribute("src"));
      expect(img.getAttribute("loading")).toBe("lazy");
      expect(img.getAttribute("decoding")).toBe("async");
      expect(img.getAttribute("alt")).toBe("");
    });

    const sources = container.querySelectorAll("source[type='image/webp']");
    expect(sources).toHaveLength(imgs.length);
  });

  it("re-randomizes rendered symbol positions when seedKey changes across pages", () => {
    const { container, rerender } = render(<AdinkraBackground seedKey="landing" />);
    const firstKeys = Array.from(container.querySelectorAll("picture")).map((el) =>
      el.style.left + "," + el.style.top
    );

    rerender(<AdinkraBackground seedKey="about" />);
    const secondKeys = Array.from(container.querySelectorAll("picture")).map((el) =>
      el.style.left + "," + el.style.top
    );

    expect(secondKeys.length).toBeGreaterThanOrEqual(8);
    expect(secondKeys).not.toEqual(firstKeys);
  });

  it("applies slow staggered floating animation class and custom drift timing variables", () => {
    const { container } = render(<AdinkraBackground seedKey="landing" />);
    const pictures = Array.from(container.querySelectorAll("picture"));
    expect(pictures.length).toBeGreaterThanOrEqual(8);

    pictures.forEach((pic) => {
      expect(pic.className).toContain("adinkra-float");
      const duration = parseFloat(pic.style.getPropertyValue("--adinkra-duration"));
      expect(duration).toBeGreaterThanOrEqual(15);
      expect(duration).toBeLessThanOrEqual(26);
      expect(pic.style.getPropertyValue("--adinkra-dx-1")).toMatch(/^-?\d+px$/);
      expect(pic.style.getPropertyValue("--adinkra-dy-1")).toMatch(/^-?\d+px$/);
    });
  });
});
