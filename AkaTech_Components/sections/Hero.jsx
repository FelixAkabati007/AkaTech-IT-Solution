import { useState, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Icons } from "@components/ui/Icons";
import { Button } from "@components/ui/Button";
import { WEBSITE_SAMPLES } from "@lib/data";

/**
 * Hero section component showcasing the brand's value proposition and sample works.
 * Features an auto-rotating showcase of website samples and animated floating elements.
 *
 * @component
 */
export const Hero = () => {
  const [currentSample, setCurrentSample] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(() => {
      setCurrentSample((prev) => (prev + 1) % WEBSITE_SAMPLES.length);
    }, 4500);
    return () => clearInterval(interval);
  }, [isPaused]);

  return (
    <section className="relative min-h-screen flex items-center justify-center pt-20 pb-20 md:pb-24 overflow-hidden bg-hero-glow-light dark:bg-hero-glow transition-colors duration-300">
      <div
        className="absolute inset-0 z-0 opacity-5"
        style={{
          backgroundImage:
            "linear-gradient(#C5A059 1px, transparent 1px), linear-gradient(90deg, #C5A059 1px, transparent 1px)",
          backgroundSize: "60px 60px",
        }}
      ></div>

      <div className="container mx-auto px-4 relative z-10 grid md:grid-cols-2 gap-12 lg:gap-16 items-center">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="text-left"
        >
          <div className="flex items-center gap-3 mb-6">
            <div className="h-[1px] w-16 bg-gradient-to-r from-akatech-gold to-transparent"></div>
            <span className="text-akatech-gold text-xs font-bold tracking-[0.3em] uppercase">
              Est. 2023 | Ghana
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl md:text-5xl lg:text-7xl font-serif font-bold leading-[1.1] mb-6 text-white transition-colors duration-300">
            Digital <br />
            <span className="gold-text-clip">Excellence</span>
          </h1>
          <p className="text-gray-200 text-base sm:text-lg mb-6 max-w-lg font-light leading-relaxed border-l-2 border-akatech-gold/60 pl-6 transition-colors duration-300">
            <strong className="font-bold text-white">
              AkaTech IT Solutions
            </strong>{" "}
            engineers custom web platforms, enterprise software, e-commerce stores,
            and digital payment systems for Ghanaian companies, business owners,
            online merchants, and individual professionals.
          </p>
          <div className="flex flex-wrap gap-2 mb-8 max-w-lg">
            <span className="px-3 py-1 text-[11px] font-semibold tracking-wider uppercase bg-black/40 backdrop-blur-xs text-akatech-goldLight border border-akatech-gold/40 rounded-full">
              Ghanaian Companies
            </span>
            <span className="px-3 py-1 text-[11px] font-semibold tracking-wider uppercase bg-black/40 backdrop-blur-xs text-akatech-goldLight border border-akatech-gold/40 rounded-full">
              Business Owners
            </span>
            <span className="px-3 py-1 text-[11px] font-semibold tracking-wider uppercase bg-black/40 backdrop-blur-xs text-akatech-goldLight border border-akatech-gold/40 rounded-full">
              Online Businesses
            </span>
            <span className="px-3 py-1 text-[11px] font-semibold tracking-wider uppercase bg-black/40 backdrop-blur-xs text-akatech-goldLight border border-akatech-gold/40 rounded-full">
              Individual Portfolios
            </span>
          </div>
          <div className="flex flex-wrap gap-4">
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                const el = document.getElementById("pricing");
                if (el) el.scrollIntoView({ behavior: "smooth" });
              }}
            >
              View Packages
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="!text-akatech-goldLight !border-akatech-gold/60 hover:!bg-akatech-gold/20"
              onClick={() => {
                const el = document.getElementById("contact");
                if (el) el.scrollIntoView({ behavior: "smooth" });
              }}
            >
              Our Work
            </Button>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="relative flex flex-col justify-center min-h-[540px] md:h-[650px] items-center transition-transform duration-300 mt-6 md:mt-0"
        >
          <motion.div
            animate={{ y: [0, -10, 0] }}
            transition={{
              duration: 4,
              repeat: Infinity,
              ease: "easeInOut",
            }}
            whileHover={{ scale: 1.05, y: -5 }}
            className="hidden md:flex absolute top-10 md:-left-10 lg:-left-6 xl:-left-10 z-30 p-4 rounded-2xl shadow-2xl items-center gap-4 border border-gray-200/60 dark:border-white/15 bg-white/95 dark:bg-neutral-900/95 group transition-all duration-300"
          >
            <div className="w-12 h-12 flex items-center justify-center relative rounded-xl bg-blue-500/10 border border-blue-500/20">
              <Icons.Code
                size={24}
                className="text-blue-500 transform group-hover:rotate-12 transition-transform duration-500"
              />
            </div>
            <div>
              <div className="text-sm font-bold text-gray-900 dark:text-white tracking-wide">
                Clean Code
              </div>
              <div className="text-[10px] text-gray-500 font-medium uppercase tracking-wider">
                React & Next.js
              </div>
            </div>
          </motion.div>

          <motion.div
            data-testid="hero-analytics-badge"
            animate={{ y: [0, 15, 0] }}
            transition={{
              duration: 5,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 1,
            }}
            whileHover={{ scale: 1.05 }}
            className="hidden md:flex absolute top-[46%] -translate-y-1/2 md:-right-3 lg:right-0 xl:-right-4 z-30 p-4 rounded-2xl shadow-[0_12px_40px_-8px_rgba(197,160,89,0.38)] items-center gap-4 border border-akatech-gold/40 bg-white/95 dark:bg-[#0a0a0a]/95 backdrop-blur-sm group"
          >
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full border border-akatech-gold/40 bg-white p-1 relative overflow-hidden group-hover:border-akatech-gold transition-colors duration-500 shadow-sm shrink-0">
              <picture className="w-full h-full block">
                <source srcSet="/analytics-3d.webp" type="image/webp" />
                <img
                  src="/analytics-3d.jpg"
                  alt="Analytics"
                  width="48"
                  height="48"
                  decoding="async"
                  className="w-full h-full rounded-full object-contain group-hover:scale-105 transition-transform duration-300"
                />
              </picture>
            </div>
            <div className="hidden sm:block text-left">
              <div className="text-sm font-serif font-bold text-gray-900 dark:text-white mb-0.5">
                Analytics
              </div>
              <div className="text-[10px] text-gray-500 uppercase tracking-widest">
                Real-time Data
              </div>
            </div>
          </motion.div>

          <motion.div
            animate={{ y: [0, -12, 0] }}
            transition={{
              duration: 6,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.5,
            }}
            whileHover={{ scale: 1.05 }}
            className="hidden md:flex absolute bottom-20 md:-left-10 lg:-left-6 xl:-left-10 z-30 p-4 rounded-2xl shadow-2xl items-center gap-4 border border-gray-200/60 dark:border-white/20 bg-white/95 dark:bg-neutral-900/95 group overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-tr from-purple-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
            <div className="w-12 h-12 flex items-center justify-center relative z-10">
              <picture className="w-full h-full flex items-center justify-center">
                <source srcSet="/ui-ux-3d.webp" type="image/webp" />
                <img
                  src="/ui-ux-3d.png"
                  alt="UI/UX"
                  width="48"
                  height="48"
                  decoding="async"
                  className="w-full h-full object-contain drop-shadow-[0_0_10px_rgba(168,85,247,0.4)] transform group-hover:scale-110 transition-transform duration-500"
                />
              </picture>
            </div>
            <div className="relative z-10">
              <div className="text-sm font-bold text-gray-900 dark:text-white tracking-wide">
                UI Design
              </div>
              <div className="text-[10px] text-gray-500 font-light tracking-wider">
                Pixel Perfect
              </div>
            </div>
          </motion.div>

          <div
            data-testid="hero-iphone-frame"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            className="relative w-[280px] h-[580px] md:w-[320px] md:h-[650px] bg-black rounded-[55px] device-frame z-20 shadow-2xl overflow-hidden transition-all duration-500"
          >
            <div className="absolute top-24 -left-[2px] w-[3px] h-8 bg-gray-700 rounded-l-md"></div>
            <div className="absolute top-36 -left-[2px] w-[3px] h-16 bg-gray-700 rounded-l-md"></div>
            <div className="absolute top-28 -right-[2px] w-[3px] h-20 bg-gray-700 rounded-r-md"></div>

            <div className="absolute top-0 left-0 right-0 h-full w-full rounded-[48px] border-[8px] border-black overflow-hidden bg-black">
              <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-24 h-7 bg-black rounded-full z-50 flex items-center justify-end pr-2.5 pointer-events-none">
                <div className="w-2.5 h-2.5 rounded-full bg-[#1a1a1a] border border-white/10"></div>
              </div>

              <div className="w-full h-full relative">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentSample}
                    initial={{ opacity: 0, y: 6, scale: 0.99 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.4 }}
                    className="w-full h-full bg-white dark:bg-akatech-dark"
                  >
                    {WEBSITE_SAMPLES[currentSample].content}
                  </motion.div>
                </AnimatePresence>

                <div className="absolute inset-0 pointer-events-none bg-gradient-to-tr from-white/10 to-transparent z-40 rounded-[40px] opacity-40"></div>

                <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-50 px-2 py-0.5 rounded-full bg-black/25 backdrop-blur-xs">
                  {WEBSITE_SAMPLES.map((sample, idx) => (
                    <button
                      type="button"
                      key={sample.id}
                      aria-label={`View ${sample.name} preview`}
                      aria-pressed={idx === currentSample}
                      onClick={() => setCurrentSample(idx)}
                      className={`h-1.5 rounded-full cursor-pointer transition-all ${
                        idx === currentSample
                          ? "bg-akatech-gold w-4"
                          : "bg-white/60 hover:bg-white w-1.5"
                      }`}
                    />
                  ))}
                </div>

                <div className="absolute bottom-1 left-1/2 -translate-x-1/2 w-28 h-1 bg-slate-400/50 rounded-full z-50 pointer-events-none"></div>
              </div>
            </div>
          </div>

          {/* Mobile-only clean feature strip below iPhone so nothing covers the screen */}
          <div
            data-testid="hero-mobile-badges"
            className="flex flex-wrap justify-center gap-2.5 w-full max-w-[340px] mt-5 md:hidden"
          >
            <div className="bg-white/95 dark:bg-neutral-900/95 border border-white/20 rounded-xl px-3 py-2 flex items-center gap-2 shadow-lg">
              <div className="w-7 h-7 rounded-lg bg-blue-500/15 flex items-center justify-center shrink-0">
                <Icons.Code size={15} className="text-blue-500" />
              </div>
              <div>
                <div className="text-[11px] font-bold text-gray-900 dark:text-white whitespace-nowrap">
                  Clean Code
                </div>
                <div className="text-[9px] text-gray-500 whitespace-nowrap">
                  React &amp; Next.js
                </div>
              </div>
            </div>
            <div className="bg-white/95 dark:bg-neutral-900/95 border border-akatech-gold/40 rounded-xl px-3 py-2 flex items-center gap-2 shadow-lg">
              <div className="w-7 h-7 rounded-full bg-white p-0.5 border border-akatech-gold/40 shrink-0 overflow-hidden">
                <img
                  src="/analytics-3d.jpg"
                  alt=""
                  width="28"
                  height="28"
                  decoding="async"
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
              <div>
                <div className="text-[11px] font-bold text-gray-900 dark:text-white whitespace-nowrap">
                  Analytics
                </div>
                <div className="text-[9px] text-gray-500 whitespace-nowrap">
                  Real-time Data
                </div>
              </div>
            </div>
            <div className="bg-white/95 dark:bg-neutral-900/95 border border-white/20 rounded-xl px-3 py-2 flex items-center gap-2 shadow-lg">
              <div className="w-7 h-7 shrink-0">
                <img
                  src="/ui-ux-3d.png"
                  alt=""
                  width="28"
                  height="28"
                  decoding="async"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <div className="text-[11px] font-bold text-gray-900 dark:text-white whitespace-nowrap">
                  UI Design
                </div>
                <div className="text-[9px] text-gray-500 whitespace-nowrap">
                  Pixel Perfect
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      <div className="absolute bottom-10 left-1/2 -translate-x-1/2 animate-bounce text-akatech-gold/50">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        >
          <path d="M7 13l5 5 5-5M7 6l5 5 5-5" />
        </svg>
      </div>
    </section>
  );
};
