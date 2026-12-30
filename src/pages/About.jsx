import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Icons } from "@components/ui/Icons";
import { Logo } from "@components/ui/Logo";
import { PORTFOLIO_DATA } from "../lib/data";

const SKILL_ICON_MAP = {
  Languages: Icons.Code,
  Frameworks: Icons.Monitor,
  "Tools & DevOps": Icons.Server,
  Professional: Icons.Briefcase,
};

export const About = ({ user = null, onNavigate }) => {
  const [selectedProject, setSelectedProject] = useState(null);
  const [projectCategory, setProjectCategory] = useState("All");
  const [hasActiveSubscription, setHasActiveSubscription] = useState(false);

  useEffect(() => {
    if (!user) {
      setHasActiveSubscription(false);
      return;
    }

    const checkSubscriptionStatus = async () => {
      try {
        const res = await fetch("/api/client/subscriptions", {
          credentials: "include",
        });
        if (res.ok) {
          const subscriptions = await res.json();
          const active =
            Array.isArray(subscriptions) &&
            subscriptions.some(
              (sub) => (sub.status || "").toLowerCase() === "active"
            );
          setHasActiveSubscription(active);
        } else {
          setHasActiveSubscription(false);
        }
      } catch {
        setHasActiveSubscription(false);
      }
    };

    checkSubscriptionStatus();

    const handleSubscriptionUpdate = () => {
      checkSubscriptionStatus();
    };

    window.addEventListener("subscriptionUpdated", handleSubscriptionUpdate);
    window.addEventListener("storage", handleSubscriptionUpdate);

    return () => {
      window.removeEventListener(
        "subscriptionUpdated",
        handleSubscriptionUpdate
      );
      window.removeEventListener("storage", handleSubscriptionUpdate);
    };
  }, [user]);

  useEffect(() => {
    if (!selectedProject) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setSelectedProject(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedProject]);

  const categories = useMemo(
    () => [
      "All",
      ...Array.from(
        new Set(PORTFOLIO_DATA.projects.map((p) => p.category).filter(Boolean))
      ),
    ],
    []
  );

  const visibleProjects = useMemo(() => {
    if (projectCategory === "All") return PORTFOLIO_DATA.projects;
    return PORTFOLIO_DATA.projects.filter(
      (p) => p.category === projectCategory
    );
  }, [projectCategory]);

  const phoneNumbers = useMemo(
    () =>
      PORTFOLIO_DATA.profile.phone
        .split(/\s+or\s+/i)
        .map((n) => n.trim())
        .filter(Boolean),
    []
  );

  const scrollToSection = (sectionId) => {
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="min-h-screen relative bg-gray-50/95 dark:bg-akatech-dark/95 pt-28 pb-16 transition-colors duration-500">
      <div className="container mx-auto px-4 max-w-6xl relative z-10">
        {/* Company Overview Hero Card (Company Logo in place of founder photo) */}
        <motion.section
          aria-labelledby="about-company-heading"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white dark:bg-akatech-card rounded-2xl p-6 md:p-10 lg:p-12 shadow-lg dark:shadow-none border border-gray-200/80 dark:border-white/10 mb-8"
        >
          <div className="flex flex-col md:flex-row gap-8 lg:gap-10 items-center md:items-start">
            <div
              data-testid="about-company-logo"
              className="w-32 h-32 md:w-44 md:h-44 shrink-0 rounded-2xl bg-gradient-to-br from-akatech-gold/10 via-white to-akatech-gold/20 dark:from-akatech-gold/15 dark:via-[#181818] dark:to-akatech-gold/5 border-2 border-akatech-gold/30 shadow-inner flex items-center justify-center p-5 relative"
            >
              <Logo className="w-full h-full" />
              <span className="sr-only">AkaTech IT Solutions Official Logo</span>
            </div>

            <div className="text-center md:text-left flex-1 min-w-0">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-akatech-gold/10 border border-akatech-gold/25 text-akatech-goldDark dark:text-akatech-gold text-[11px] font-bold uppercase tracking-widest mb-4">
                <span>Est. 2023</span>
                <span aria-hidden="true">•</span>
                <span>Ghana Tech Partner</span>
              </div>

              <h1
                id="about-company-heading"
                className="font-serif font-bold text-gray-900 dark:text-white mb-4 leading-tight"
                style={{ fontSize: "clamp(1.85rem, 1.35rem + 2vw, 3rem)" }}
              >
                {PORTFOLIO_DATA.profile.name}
              </h1>

              <p className="text-gray-700 dark:text-gray-300 leading-relaxed mb-6 max-w-3xl text-sm md:text-base">
                {PORTFOLIO_DATA.profile.name} {PORTFOLIO_DATA.profile.title}
              </p>

              {/* Contact & Reach Row */}
              <div className="flex flex-wrap gap-3 justify-center md:justify-start text-xs md:text-sm text-gray-600 dark:text-gray-300">
                <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200/70 dark:border-white/10">
                  <Icons.Users size={15} className="text-akatech-gold shrink-0" />
                  <span>{PORTFOLIO_DATA.profile.location}</span>
                </span>
                <a
                  href={`mailto:${PORTFOLIO_DATA.profile.email}`}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200/70 dark:border-white/10 hover:border-akatech-gold/50 hover:text-akatech-gold transition-colors"
                >
                  <Icons.Mail size={15} className="text-akatech-gold shrink-0" />
                  <span>{PORTFOLIO_DATA.profile.email}</span>
                </a>
                {phoneNumbers.map((num) => (
                  <a
                    key={num}
                    href={`tel:${num.replace(/\s+/g, "")}`}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-white/5 border border-gray-200/70 dark:border-white/10 hover:border-akatech-gold/50 hover:text-akatech-gold transition-colors"
                  >
                    <Icons.Smartphone
                      size={15}
                      className="text-akatech-gold shrink-0"
                    />
                    <span>{num}</span>
                  </a>
                ))}
              </div>

              <div className="mt-7 flex flex-wrap gap-3 justify-center md:justify-start">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate
                      ? onNavigate("contact")
                      : (window.location.href = `mailto:${PORTFOLIO_DATA.profile.email}`)
                  }
                  className="bg-gold-gradient text-black font-bold px-6 py-3.5 min-h-[48px] rounded-xl uppercase tracking-widest text-xs hover:shadow-lg transition-all cursor-pointer"
                >
                  Contact Us
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate && onNavigate("pricing")}
                  className="border border-akatech-gold/50 text-akatech-goldDark dark:text-akatech-gold font-bold px-6 py-3.5 min-h-[48px] rounded-xl uppercase tracking-widest text-xs hover:bg-akatech-gold/10 transition-all cursor-pointer"
                >
                  View Packages
                </button>
              </div>
            </div>
          </div>

          {/* Quick Jump Navigation for Easy Browsing */}
          <nav
            aria-label="About page sections"
            className="mt-8 pt-6 border-t border-gray-200/80 dark:border-white/10 flex flex-wrap items-center justify-center md:justify-between gap-3"
          >
            <span className="text-[11px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400">
              Explore Profile
            </span>
            <div className="flex flex-wrap gap-2 justify-center">
              {[
                { id: "about-leadership", label: "Leadership" },
                { id: "about-skills", label: "Technical Stack" },
                { id: "about-projects", label: "Featured Projects" },
                { id: "about-journey", label: "Experience & Education" },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className="px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold text-gray-600 dark:text-gray-300 bg-gray-100/80 dark:bg-white/5 hover:bg-akatech-gold/15 hover:text-akatech-gold transition-colors cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </nav>
        </motion.section>

        {/* Leadership Section: Bio first, existing Felix Akabati portrait positioned cleanly below */}
        <motion.section
          id="about-leadership"
          aria-labelledby="leadership-heading"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="bg-white dark:bg-akatech-card rounded-2xl p-6 md:p-10 shadow-md dark:shadow-none border border-akatech-gold/25 mb-14"
        >
          <div className="flex items-center gap-4 mb-4">
            <span className="text-akatech-gold text-xs font-bold uppercase tracking-[0.2em]">
              Leadership &amp; System Architecture
            </span>
            <div className="h-[1px] bg-akatech-gold/25 flex-1"></div>
          </div>

          <h2
            id="leadership-heading"
            className="text-2xl md:text-3xl font-serif font-bold text-gray-900 dark:text-white mb-4"
          >
            Engineering Leadership
          </h2>

          <p
            data-testid="leadership-bio-text"
            className="text-gray-700 dark:text-gray-300 leading-relaxed max-w-4xl text-sm md:text-base mb-8 border-l-2 border-akatech-gold pl-5"
          >
            {PORTFOLIO_DATA.profile.bio}
          </p>

          {/* Existing portrait positioned directly below the "Led by Felix Akabati..." bio */}
          <div
            data-testid="founder-profile-card"
            className="bg-gray-50/90 dark:bg-[#1a1a1d] rounded-2xl p-5 md:p-6 border border-gray-200/80 dark:border-white/10 flex flex-col sm:flex-row items-center sm:items-start gap-6"
          >
            <div className="w-32 h-32 sm:w-36 sm:h-36 shrink-0 rounded-2xl overflow-hidden border-2 border-akatech-gold/40 shadow-lg bg-gray-200 dark:bg-neutral-800">
              <picture className="w-full h-full block">
                <source
                  type="image/webp"
                  srcSet="/felix-akabati-320.webp 1x, /felix-akabati-640.webp 2x"
                />
                <img
                  src="/felix-akabati-320.jpg"
                  srcSet="/felix-akabati-320.jpg 1x, /felix-akabati-640.jpg 2x"
                  alt="Felix Akabati — Founder, Software Engineer & System Architect"
                  width="144"
                  height="144"
                  loading="eager"
                  decoding="async"
                  className="w-full h-full object-cover object-top"
                />
              </picture>
            </div>

            <div className="flex-1 text-center sm:text-left">
              <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-akatech-gold/15 text-akatech-goldDark dark:text-akatech-gold text-[10px] font-bold uppercase tracking-widest mb-2">
                Founder &amp; Principal Architect
              </div>
              <h3 className="text-xl md:text-2xl font-serif font-bold text-gray-900 dark:text-white mb-1">
                Felix Akabati
              </h3>
              <p className="text-xs md:text-sm text-gray-600 dark:text-gray-400 mb-4">
                Software Engineer • System Architect • IT &amp; EdTech Strategist
              </p>

              <div className="flex flex-wrap gap-2 justify-center sm:justify-start mb-4">
                {[
                  "Enterprise Architecture",
                  "Hospitality & POS Systems",
                  "EdTech & School Portals",
                  "Cloud & Neon PostgreSQL",
                ].map((focus) => (
                  <span
                    key={focus}
                    className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-white/5 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-white/10"
                  >
                    {focus}
                  </span>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  onNavigate
                    ? onNavigate("contact")
                    : (window.location.href = `mailto:${PORTFOLIO_DATA.profile.email}`)
                }
                className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-akatech-gold hover:underline cursor-pointer min-h-[40px]"
              >
                <span>Schedule an Architecture Consultation</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        </motion.section>

        {/* Technical Capabilities Section */}
        <section id="about-skills" className="mb-16">
          <div className="flex items-center gap-4 mb-8">
            <h2 className="text-2xl md:text-3xl font-serif text-gray-900 dark:text-white">
              Technical Skills
            </h2>
            <div className="h-[1px] bg-gray-200 dark:bg-white/10 flex-1"></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {PORTFOLIO_DATA.skills.map((skillGroup, idx) => {
              const CategoryIcon =
                SKILL_ICON_MAP[skillGroup.category] || Icons.Code;
              return (
                <motion.div
                  key={skillGroup.category}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: idx * 0.08 }}
                  className="bg-white dark:bg-akatech-card p-6 border border-gray-200/80 dark:border-white/10 hover:border-akatech-gold/40 transition-all rounded-2xl shadow-sm dark:shadow-none"
                >
                  <div className="flex items-center gap-2.5 mb-4">
                    <div className="w-8 h-8 rounded-lg bg-akatech-gold/10 text-akatech-gold flex items-center justify-center shrink-0">
                      <CategoryIcon size={16} />
                    </div>
                    <h3 className="text-akatech-goldDark dark:text-akatech-gold font-bold uppercase tracking-wider text-xs">
                      {skillGroup.category}
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {skillGroup.items.map((item) => (
                      <span
                        key={item}
                        className="bg-gray-100 dark:bg-white/5 text-gray-700 dark:text-gray-300 px-3 py-1 text-xs font-medium rounded-full border border-gray-200/80 dark:border-white/10"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* Featured Projects Grid with Category Filter & Responsive Local Images */}
        <section id="about-projects" className="mb-16">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <div className="flex items-center gap-4 flex-1">
              <h2 className="text-2xl md:text-3xl font-serif text-gray-900 dark:text-white whitespace-nowrap">
                Featured Projects
              </h2>
              <div className="h-[1px] bg-gray-200 dark:bg-white/10 flex-1 hidden sm:block"></div>
            </div>

            <div
              role="tablist"
              aria-label="Filter featured projects by industry"
              className="flex flex-wrap gap-2"
            >
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={projectCategory === cat}
                  onClick={() => setProjectCategory(cat)}
                  className={`px-3.5 py-2 min-h-[40px] rounded-full text-xs font-bold transition-all cursor-pointer ${
                    projectCategory === cat
                      ? "bg-akatech-gold text-black shadow-sm"
                      : "bg-white dark:bg-akatech-card border border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300 hover:border-akatech-gold/50"
                  }`}
                >
                  {cat === "All"
                    ? `All (${PORTFOLIO_DATA.projects.length})`
                    : cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {visibleProjects.map((project, idx) => (
              <motion.article
                key={project.title}
                initial={{ opacity: 0, scale: 0.97 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.06 }}
                className="group bg-white dark:bg-akatech-card border border-gray-200/80 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm hover:shadow-xl dark:hover:shadow-[0_0_30px_rgba(0,0,0,0.5)] hover:border-akatech-gold/40 transition-all duration-300 flex flex-col"
              >
                <div className="aspect-[16/8] w-full overflow-hidden relative bg-gray-100 dark:bg-neutral-900">
                  <div className="absolute inset-0 bg-black/15 group-hover:bg-transparent transition-colors z-10 pointer-events-none"></div>
                  {project.category && (
                    <span className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-black/75 text-akatech-goldLight backdrop-blur-xs">
                      {project.category}
                    </span>
                  )}
                  <picture className="w-full h-full block">
                    {project.imageBase && (
                      <source
                        type="image/webp"
                        srcSet={`${project.imageBase}-480.webp 480w, ${project.imageBase}-960.webp 960w`}
                        sizes="(max-width: 768px) 100vw, 540px"
                      />
                    )}
                    <img
                      loading="lazy"
                      decoding="async"
                      src={project.image}
                      srcSet={
                        project.imageBase
                          ? `${project.imageBase}-480.jpg 480w, ${project.imageBase}-960.jpg 960w`
                          : undefined
                      }
                      sizes={
                        project.imageBase
                          ? "(max-width: 768px) 100vw, 540px"
                          : undefined
                      }
                      width={project.width || 960}
                      height={project.height || 440}
                      alt={project.title}
                      className="w-full h-full object-cover object-top transform group-hover:scale-105 transition-transform duration-700"
                    />
                  </picture>
                </div>

                <div className="p-6 md:p-7 flex-1 flex flex-col">
                  <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2 group-hover:text-akatech-gold transition-colors">
                    {project.title}
                  </h3>
                  <p className="text-gray-600 dark:text-gray-300 text-sm mb-5 leading-relaxed line-clamp-2 flex-1">
                    {project.description}
                  </p>
                  <div className="flex flex-wrap gap-2 mb-5">
                    {project.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-0.5 rounded-md bg-gray-100 dark:bg-white/5 text-[10px] uppercase font-bold text-gray-600 dark:text-gray-400 tracking-wider"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedProject(project)}
                    className="self-start text-akatech-goldDark dark:text-akatech-gold text-xs font-bold uppercase tracking-widest hover:text-gray-900 dark:hover:text-white transition-colors flex items-center gap-2 min-h-[44px] cursor-pointer"
                  >
                    <span>View Project Details</span>
                    <span className="text-base" aria-hidden="true">
                      →
                    </span>
                  </button>
                </div>
              </motion.article>
            ))}
          </div>
        </section>

        {/* Experience & Education Timeline */}
        <section id="about-journey" className="grid grid-cols-1 md:grid-cols-2 gap-12 mb-14">
          <div className="bg-white dark:bg-akatech-card rounded-2xl p-6 md:p-8 border border-gray-200/80 dark:border-white/10 shadow-sm dark:shadow-none">
            <div className="flex items-center gap-4 mb-8">
              <h2 className="text-2xl font-serif text-gray-900 dark:text-white">
                Experience
              </h2>
              <div className="h-[1px] bg-gray-200 dark:bg-white/10 flex-1"></div>
            </div>
            <div className="space-y-8 border-l border-gray-200 dark:border-white/10 pl-8 ml-2">
              {PORTFOLIO_DATA.experience.map((exp, idx) => (
                <div key={`${exp.role}-${idx}`} className="relative">
                  <div className="absolute -left-[37px] top-1.5 w-4 h-4 rounded-full border-4 border-white dark:border-akatech-card bg-akatech-gold"></div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                    {exp.role}
                  </h3>
                  <div className="text-akatech-goldDark dark:text-akatech-gold text-xs uppercase font-bold tracking-wider mb-2">
                    {exp.company} • {exp.period}
                  </div>
                  <p className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed">
                    {exp.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-akatech-card rounded-2xl p-6 md:p-8 border border-gray-200/80 dark:border-white/10 shadow-sm dark:shadow-none">
            <div className="flex items-center gap-4 mb-8">
              <h2 className="text-2xl font-serif text-gray-900 dark:text-white">
                Education
              </h2>
              <div className="h-[1px] bg-gray-200 dark:bg-white/10 flex-1"></div>
            </div>
            <div className="space-y-8 border-l border-gray-200 dark:border-white/10 pl-8 ml-2">
              {PORTFOLIO_DATA.education.map((edu, idx) => (
                <div key={`${edu.degree}-${idx}`} className="relative">
                  <div className="absolute -left-[37px] top-1.5 w-4 h-4 rounded-full border-4 border-white dark:border-akatech-card bg-gray-400 dark:bg-gray-600"></div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                    {edu.degree}
                  </h3>
                  <div className="text-akatech-goldDark dark:text-akatech-gold text-xs uppercase font-bold tracking-wider mb-2">
                    {edu.school}
                  </div>
                  <p className="text-gray-600 dark:text-gray-400 text-xs font-mono">
                    {edu.period === "2023" && hasActiveSubscription
                      ? "Present"
                      : edu.period}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom Conversion Banner */}
        <section className="rounded-2xl p-6 md:p-8 bg-gradient-to-r from-gray-900 via-[#1b1710] to-gray-900 text-white border border-akatech-gold/30 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="text-center md:text-left">
            <h2 className="text-xl md:text-2xl font-serif font-bold mb-1">
              Ready to Build Your Next System?
            </h2>
            <p className="text-gray-300 text-sm max-w-xl">
              Partner with AkaTech IT Solutions for custom web apps, School &amp;
              Learning portals, or Restaurant POS engineered in Ghana.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 justify-center">
            <button
              type="button"
              onClick={() => onNavigate && onNavigate("pricing")}
              className="bg-gold-gradient text-black font-bold px-6 py-3.5 min-h-[48px] rounded-xl text-xs uppercase tracking-widest hover:shadow-lg transition cursor-pointer"
            >
              Explore Packages
            </button>
            <button
              type="button"
              onClick={() =>
                onNavigate
                  ? onNavigate("contact")
                  : (window.location.href = `mailto:${PORTFOLIO_DATA.profile.email}`)
              }
              className="border border-akatech-gold/60 text-akatech-goldLight font-bold px-6 py-3.5 min-h-[48px] rounded-xl text-xs uppercase tracking-widest hover:bg-akatech-gold/15 transition cursor-pointer"
            >
              Get In Touch
            </button>
          </div>
        </section>
      </div>

      {/* Accessible Project Details Modal */}
      <AnimatePresence>
        {selectedProject && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedProject(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-akatech-card border border-akatech-gold/30 rounded-2xl max-w-xl w-full overflow-hidden shadow-2xl"
            >
              <div className="aspect-[16/8] w-full overflow-hidden relative bg-gray-100 dark:bg-neutral-900">
                <picture className="w-full h-full block">
                  {selectedProject.imageBase && (
                    <source
                      type="image/webp"
                      srcSet={`${selectedProject.imageBase}-960.webp`}
                    />
                  )}
                  <img
                    src={selectedProject.image}
                    width={selectedProject.width || 960}
                    height={selectedProject.height || 440}
                    alt={selectedProject.title}
                    className="w-full h-full object-cover object-top"
                  />
                </picture>
                <button
                  type="button"
                  onClick={() => setSelectedProject(null)}
                  className="absolute top-3 right-3 bg-black/75 text-white min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black transition cursor-pointer"
                  aria-label="Close project details"
                >
                  <Icons.X size={18} />
                </button>
              </div>
              <div className="p-6 md:p-8">
                {selectedProject.category && (
                  <span className="inline-block mb-2 text-[11px] font-bold uppercase tracking-wider text-akatech-gold">
                    {selectedProject.category}
                  </span>
                )}
                <h3
                  id="project-modal-title"
                  className="text-2xl font-serif font-bold text-gray-900 dark:text-white mb-3"
                >
                  {selectedProject.title}
                </h3>
                <p className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed mb-6">
                  {selectedProject.description}
                </p>
                <div className="flex flex-wrap gap-2 mb-6">
                  {selectedProject.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-3 py-1 bg-akatech-gold/10 text-akatech-goldDark dark:text-akatech-gold text-xs font-bold uppercase tracking-wider rounded-full"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-3 justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedProject(null)}
                    className="px-4 py-2.5 min-h-[44px] text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProject(null);
                      if (onNavigate) onNavigate("contact");
                    }}
                    className="bg-gold-gradient text-black font-bold px-6 py-2.5 min-h-[44px] rounded-xl text-xs uppercase tracking-widest hover:opacity-90 transition cursor-pointer"
                  >
                    Request Similar Build
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
