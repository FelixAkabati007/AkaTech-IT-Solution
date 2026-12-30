import React from "react";
import { Icons } from "@components/ui/Icons";

export const getClientGuideStorageKey = (user) =>
  `akatech_client_guide_dismissed_${user?.id || user?.email || "guest"}`;

export const ClientQuickGuide = ({
  onDismiss,
  onNavigate,
  isFirstTime = true,
}) => {
  const walkthroughCards = [
    {
      step: "1",
      title: "Pay Invoice Safely",
      description:
        "Complete GH₵ payment using MTN MoMo, Telecel Cash, or Card in Billing & Invoices to start active engineering.",
      icon: Icons.CreditCard,
      cta: "Open Billing",
      tab: "billing",
    },
    {
      step: "2",
      title: "Share Logos & Documents",
      description:
        "Open My Projects to see live build phases, upload logos or menus (up to 2MB), and download deliverables.",
      icon: Icons.Upload,
      cta: "Open My Projects",
      tab: "projects",
    },
    {
      step: "3",
      title: "Message Support Anytime",
      description:
        "Ask questions or request changes in Support Helpdesk. Updates also appear automatically in your bell icon.",
      icon: Icons.LifeBuoy,
      cta: "Open Support",
      tab: "support",
    },
  ];

  return (
    <section
      data-testid="client-quick-guide"
      aria-label="How Your Client Workspace Works"
      className="bg-gradient-to-br from-amber-50/90 via-white to-white dark:from-[#1f1a12] dark:via-akatech-card dark:to-akatech-card border border-akatech-gold/35 rounded-2xl p-5 md:p-6 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-akatech-goldDark dark:text-akatech-gold">
            <Icons.Info size={14} />
            {isFirstTime ? "Welcome Walkthrough" : "Quick Portal Guide"}
          </span>
          <h3 className="text-lg font-serif font-bold text-gray-900 dark:text-white mt-0.5">
            How Your Client Workspace Works (3 Easy Habits)
          </h3>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="self-start sm:self-center px-3.5 py-2 min-h-[38px] rounded-lg bg-gray-900 dark:bg-white/10 text-white text-xs font-bold hover:bg-akatech-gold hover:text-black transition-colors cursor-pointer shrink-0"
          >
            Got It, Hide Guide
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {walkthroughCards.map((card) => (
          <div
            key={card.step}
            className="bg-white dark:bg-black/20 rounded-xl p-4 border border-gray-200/80 dark:border-white/10 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center gap-2.5 mb-2">
                <div className="w-8 h-8 rounded-lg bg-akatech-gold/15 text-akatech-gold flex items-center justify-center shrink-0">
                  <card.icon size={16} />
                </div>
                <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                  {card.step}. {card.title}
                </h4>
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                {card.description}
              </p>
            </div>

            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate(card.tab)}
                className="mt-3 self-start text-xs font-bold uppercase tracking-wider text-akatech-goldDark dark:text-akatech-gold hover:underline cursor-pointer"
              >
                {card.cta} →
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};
