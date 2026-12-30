import React, { useState } from "react";
import { PRICING_PACKAGES } from "@lib/constants";
import { Icons } from "@components/ui/Icons";

const MANAGEMENT_SYSTEMS = new Set([
  "Restaurant Management System",
  "School Management System",
  "Learning Management System",
]);

export const Pricing = ({ onSelectPlan }) => {
  const [filter, setFilter] = useState("all");

  const visiblePackages = PRICING_PACKAGES.filter((pkg) => {
    if (filter === "business") return !MANAGEMENT_SYSTEMS.has(pkg.name);
    if (filter === "systems") return MANAGEMENT_SYSTEMS.has(pkg.name);
    return true;
  });

  return (
    <section
      id="pricing"
      className="deferred-section py-16 md:py-24 bg-white/95 dark:bg-[#070709]/90 relative border-t border-gray-200/50 dark:border-white/5 transition-colors duration-300"
    >
      <div className="container mx-auto px-4 relative z-10 max-w-6xl">
        <div className="text-center mb-10 md:mb-14">
          <span className="text-akatech-gold text-xs font-bold tracking-[0.2em] uppercase mb-3 block">
            Investment
          </span>
          <h2 className="text-3xl md:text-4xl font-serif text-gray-900 dark:text-white mb-3 transition-colors duration-300">
            Transparent Packages
          </h2>
          <p className="text-gray-500 dark:text-gray-400 text-sm max-w-xl mx-auto">
            Clear Ghana Cedis (GHS) pricing with MTN MoMo, Telecel Cash, and card payment support. Select a package to launch your project immediately.
          </p>

          <div
            role="tablist"
            aria-label="Filter packages by category"
            className="inline-flex flex-wrap justify-center gap-2 mt-7 p-1.5 rounded-full bg-gray-100 dark:bg-white/5 border border-gray-200/70 dark:border-white/10"
          >
            {[
              { id: "all", label: `All Packages (${PRICING_PACKAGES.length})` },
              { id: "business", label: "Web & Commerce" },
              { id: "systems", label: "Management Systems" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider transition-all ${
                  filter === tab.id
                    ? "bg-akatech-gold text-black shadow-sm"
                    : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {visiblePackages.map((pkg) => (
            <div
              key={pkg.name}
              className={`relative p-8 md:p-9 flex flex-col transition-all duration-300 rounded-2xl ${
                pkg.recommended
                  ? "bg-gradient-to-b from-white dark:from-[#1a1a1a] to-white dark:to-black border-2 border-akatech-gold shadow-[0_0_30px_rgba(197,160,89,0.18)]"
                  : "bg-white dark:bg-akatech-card border border-gray-200/80 dark:border-white/10 hover:border-akatech-gold/50 shadow-lg dark:shadow-none"
              }`}
            >
              {pkg.recommended && (
                <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-gold-gradient text-black text-[10px] font-bold px-6 py-1 uppercase tracking-widest shadow-lg rounded-full">
                  Best Value
                </div>
              )}
              {pkg.audience && (
                <span className="text-[11px] font-semibold text-akatech-gold uppercase tracking-wider mb-2 block">
                  {pkg.audience}
                </span>
              )}
              <h3 className="text-xl md:text-2xl font-serif mb-2 text-gray-900 dark:text-white transition-colors duration-300">
                {pkg.name}
              </h3>
              <div className="flex items-baseline gap-1.5 mb-5">
                <span className="text-sm font-bold text-akatech-gold">GH₵</span>
                <span
                  className={`text-3xl md:text-4xl font-bold ${
                    pkg.recommended
                      ? "text-transparent bg-clip-text bg-gold-gradient"
                      : "text-gray-900 dark:text-white"
                  }`}
                >
                  {pkg.price}
                </span>
              </div>
              <p className="text-gray-600 dark:text-gray-400 text-sm mb-7 min-h-[42px] leading-relaxed">
                {pkg.description}
              </p>

              <ul className="space-y-3.5 mb-8 flex-1">
                {pkg.features.map((feat, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-3 text-sm text-gray-600 dark:text-gray-300"
                  >
                    <div className="mt-1 shrink-0">
                      <Icons.Check className="text-akatech-gold w-3.5 h-3.5" />
                    </div>
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => onSelectPlan && onSelectPlan(pkg)}
                className={`w-full py-4 rounded-xl text-xs font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${
                  pkg.recommended
                    ? "bg-gold-gradient text-black hover:shadow-[0_0_15px_rgba(197,160,89,0.4)]"
                    : "border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white hover:border-akatech-gold hover:bg-akatech-gold/5 hover:text-akatech-gold"
                }`}
              >
                <span>Select Plan</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
