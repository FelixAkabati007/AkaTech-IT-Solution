import React, { useState } from "react";
import { motion } from "framer-motion";
import { Icons } from "@components/ui/Icons";
import { RECOMMENDATIONS } from "@lib/data";

const RecommendationAvatar = ({ rec }) => {
  const [imgError, setImgError] = useState(false);

  if (rec.image && !imgError) {
    return (
      <picture>
        {rec.imageWebp && <source srcSet={rec.imageWebp} type="image/webp" />}
        <img
          src={rec.image}
          alt={rec.name}
          loading="lazy"
          decoding="async"
          width="48"
          height="48"
          className="w-12 h-12 rounded-full object-cover border-2 border-akatech-gold"
          onError={() => setImgError(true)}
        />
      </picture>
    );
  }

  return (
    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-akatech-gold to-akatech-goldDark flex items-center justify-center text-white font-bold text-lg">
      {rec.name.charAt(0)}
    </div>
  );
};

export const Recommendations = () => (
  <section className="deferred-section py-16 md:py-24 bg-white/95 dark:bg-[#070709]/90 relative border-t border-gray-200/50 dark:border-white/5 transition-colors duration-300">
    <div className="container mx-auto px-4 relative z-10 max-w-6xl">
      <div className="text-center mb-12">
        <span className="text-akatech-gold text-xs font-bold tracking-[0.2em] uppercase mb-3 block">
          Testimonials
        </span>
        <h2 className="text-3xl md:text-4xl font-serif text-gray-900 dark:text-white mb-3 transition-colors duration-300">
          Client Success Stories
        </h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Verified hospitality, logistics, and retail businesses operating across Ghana
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {RECOMMENDATIONS.map((rec, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            viewport={{ once: true }}
            className="bg-white dark:bg-akatech-card p-6 md:p-8 rounded-2xl border border-gray-200/80 dark:border-white/10 relative shadow-lg dark:shadow-none flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="text-akatech-gold text-xs font-bold tracking-widest">
                  ★★★★★
                </span>
                <Icons.Quote className="text-akatech-gold/25 w-8 h-8" />
              </div>
              <p className="text-gray-600 dark:text-gray-300 mb-6 italic text-sm leading-relaxed">
                &ldquo;{rec.text}&rdquo;
              </p>
            </div>
            <div className="flex items-center gap-4 pt-4 border-t border-gray-100 dark:border-white/5">
              <RecommendationAvatar rec={rec} />
              <div>
                <h4 className="font-bold text-gray-900 dark:text-white text-sm">
                  {rec.name}
                </h4>
                <p className="text-akatech-gold text-[11px] uppercase tracking-wider font-medium">
                  {rec.role}
                </p>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Trust Strip */}
      <div className="mt-12 grid grid-cols-2 md:grid-cols-4 gap-4 bg-gray-50/90 dark:bg-akatech-card/90 border border-gray-200/70 dark:border-white/10 rounded-2xl p-5 text-center">
        <div>
          <div className="text-lg font-serif font-bold text-gray-900 dark:text-white">
            Accra &amp; Kumasi
          </div>
          <div className="text-[11px] text-gray-500 uppercase tracking-wider">
            Nationwide Delivery
          </div>
        </div>
        <div>
          <div className="text-lg font-serif font-bold text-akatech-gold">
            MoMo &amp; Paystack
          </div>
          <div className="text-[11px] text-gray-500 uppercase tracking-wider">
            Native GHS Checkout
          </div>
        </div>
        <div>
          <div className="text-lg font-serif font-bold text-gray-900 dark:text-white">
            99.9% Uptime
          </div>
          <div className="text-[11px] text-gray-500 uppercase tracking-wider">
            Cloud Architecture
          </div>
        </div>
        <div>
          <div className="text-lg font-serif font-bold text-gray-900 dark:text-white">
            24h SLA
          </div>
          <div className="text-[11px] text-gray-500 uppercase tracking-wider">
            Dedicated Engineering
          </div>
        </div>
      </div>
    </div>
  </section>
);
