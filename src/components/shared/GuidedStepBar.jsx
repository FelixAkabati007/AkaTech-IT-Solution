import React from "react";
import { Icons } from "@components/ui/Icons";

/**
 * GuidedStepBar
 * Shared layman-friendly step-by-step workflow card for both Client and Admin portals.
 * Uses native semantic <progress> per modern accessibility guidelines.
 */
export const GuidedStepBar = ({
  eyebrow = "Step-by-Step Guide",
  title,
  subtitle,
  steps = [],
}) => {
  if (!Array.isArray(steps) || steps.length === 0) return null;

  const completedCount = steps.filter((s) => s.status === "done").length;
  const progressId = `${eyebrow.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-progress`;

  return (
    <section
      aria-label={title || eyebrow}
      className="bg-white dark:bg-akatech-card border border-gray-200/80 dark:border-white/10 rounded-2xl p-5 md:p-6 shadow-sm"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-akatech-gold block mb-1">
            {eyebrow}
          </span>
          <h3 className="text-lg md:text-xl font-serif font-bold text-gray-900 dark:text-white">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs md:text-sm text-gray-600 dark:text-gray-400 mt-0.5">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex flex-col items-start md:items-end gap-1.5 min-w-[180px]">
          <label
            htmlFor={progressId}
            className="text-xs font-bold text-gray-700 dark:text-gray-300"
          >
            {completedCount} of {steps.length} steps complete
          </label>
          <progress
            id={progressId}
            max={steps.length}
            value={completedCount}
            className="w-full md:w-48 h-2 rounded-full overflow-hidden accent-akatech-gold"
          />
        </div>
      </div>

      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {steps.map((step, index) => {
          const stepNumber = step.number ?? index + 1;
          const isDone = step.status === "done";
          const isCurrent = step.status === "current";

          return (
            <li
              key={step.id || stepNumber}
              className={`rounded-xl p-4 border transition-all flex flex-col justify-between ${
                isCurrent
                  ? "bg-amber-50/70 dark:bg-akatech-gold/10 border-akatech-gold shadow-sm"
                  : isDone
                    ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-800/40"
                    : "bg-gray-50/80 dark:bg-white/5 border-gray-200/70 dark:border-white/10"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      isDone
                        ? "bg-emerald-600 text-white"
                        : isCurrent
                          ? "bg-akatech-gold text-black"
                          : "bg-gray-200 dark:bg-white/10 text-gray-600 dark:text-gray-300"
                    }`}
                  >
                    {isDone ? <Icons.Check size={14} /> : stepNumber}
                  </span>

                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                      isDone
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                        : isCurrent
                          ? "bg-akatech-gold text-black"
                          : "bg-gray-200/80 dark:bg-white/10 text-gray-600 dark:text-gray-400"
                    }`}
                  >
                    {step.badge ||
                      (isDone ? "Done" : isCurrent ? "Do Next" : "Later")}
                  </span>
                </div>

                <h4 className="text-sm font-bold text-gray-900 dark:text-white mb-1">
                  {step.title}
                </h4>
                <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
                  {step.description}
                </p>
              </div>

              {step.actionLabel && step.onAction && (
                <button
                  type="button"
                  onClick={step.onAction}
                  className={`mt-4 w-full py-2 px-3 min-h-[38px] rounded-lg text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                    isCurrent
                      ? "bg-akatech-gold text-black hover:bg-akatech-goldDark hover:text-white"
                      : "bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-gray-800 dark:text-gray-200 hover:border-akatech-gold hover:text-akatech-gold"
                  }`}
                >
                  <span>{step.actionLabel}</span>
                  <span aria-hidden="true">→</span>
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
};
