import React, { useState, useEffect, Suspense, lazy } from "react";
import { MotionConfig } from "framer-motion";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { ToastProvider } from "@components/ui/ToastProvider";
import { SyncStatusProvider } from "@components/ui/SyncStatusProvider";
import { Toaster } from "react-hot-toast";
import { ScrollProgress } from "@components/ui/ScrollProgress";
import { AdinkraBackground } from "@components/ui/AdinkraBackground";
import { Navbar } from "@components/layout/Navbar";
import { Hero } from "@components/sections/Hero";
import { ErrorBoundary } from "./components/shared/ErrorBoundary";
import { useTheme } from "./hooks/useTheme";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";

// Lazy load below-the-fold sections & deferred overlays
const Services = lazy(() =>
  import("@components/sections/Services").then((m) => ({ default: m.Services }))
);
const Recommendations = lazy(() =>
  import("@components/sections/Recommendations").then((m) => ({
    default: m.Recommendations,
  }))
);
const Pricing = lazy(() =>
  import("@components/sections/Pricing").then((m) => ({ default: m.Pricing }))
);
const Contact = lazy(() =>
  import("@components/sections/Contact").then((m) => ({ default: m.Contact }))
);
const Footer = lazy(() =>
  import("@components/layout/Footer").then((m) => ({ default: m.Footer }))
);
const AuthModal = lazy(() =>
  import("@components/ui/AuthModal").then((m) => ({ default: m.AuthModal }))
);
const FloatingAssistant = lazy(() =>
  import("@components/ui/FloatingAssistant").then((m) => ({
    default: m.FloatingAssistant,
  }))
);
const CookieConsent = lazy(() =>
  import("@components/ui/CookieConsent").then((m) => ({
    default: m.CookieConsent,
  }))
);

// Lazy load pages
const Dashboard = lazy(() =>
  import("./pages/Dashboard").then((module) => ({ default: module.Dashboard }))
);
const About = lazy(() =>
  import("./pages/About").then((module) => ({ default: module.About }))
);
const ComponentsPage = lazy(() =>
  import("./pages/ComponentsPage").then((module) => ({
    default: module.ComponentsPage,
  }))
);
const DocsPage = lazy(() =>
  import("./pages/DocsPage").then((module) => ({ default: module.DocsPage }))
);
const ThemesPage = lazy(() =>
  import("./pages/ThemesPage").then((module) => ({
    default: module.ThemesPage,
  }))
);
const PerformancePage = lazy(() =>
  import("./pages/PerformancePage").then((module) => ({
    default: module.PerformancePage,
  }))
);
const Careers = lazy(() =>
  import("./pages/Careers").then((module) => ({ default: module.Careers }))
);
const PrivacyPolicy = lazy(() =>
  import("./pages/PrivacyPolicy").then((module) => ({
    default: module.PrivacyPolicy,
  }))
);
const CookiePolicy = lazy(() =>
  import("./pages/CookiePolicy").then((module) => ({
    default: module.CookiePolicy,
  }))
);
const TermsOfService = lazy(() =>
  import("./pages/TermsOfService").then((module) => ({
    default: module.TermsOfService,
  }))
);
const PlanCompletion = lazy(() =>
  import("./pages/PlanCompletion").then((module) => ({
    default: module.PlanCompletion,
  }))
);
const ShowcaseNav = lazy(() =>
  import("@components/ui/ShowcaseNav").then((module) => ({
    default: module.ShowcaseNav,
  }))
);

const VIEW_PATHS = {
  landing: "/",
  dashboard: "/dashboard",
  about: "/about",
  careers: "/careers",
  privacy: "/privacy",
  cookie: "/cookie",
  terms: "/terms",
  docs: "/docs",
  components: "/components",
  themes: "/themes",
  performance: "/performance",
  "plan-completion": "/plan-completion",
};

const SITE_ORIGIN = "https://akatechcompany.vercel.app";

const ROUTE_SEO = {
  landing: {
    title: "AkaTech IT Solutions | Software, Web Development & IT Services in Ghana",
    description:
      "Ghana's premier software engineering & IT partner. Custom web apps, Restaurant & School Management Systems, LMS portals, POS, and Mobile Money e-commerce in Accra, Kumasi & nationwide.",
  },
  about: {
    title: "About & Portfolio | AkaTech IT Solutions Ghana",
    description:
      "Explore AkaTech IT Solutions' Ghanaian engineering team, portfolio projects, and enterprise software expertise across Kumasi, Accra, and West Africa.",
  },
  careers: {
    title: "Careers in Software Engineering | AkaTech IT Solutions Ghana",
    description:
      "Join AkaTech IT Solutions in Ghana. Open roles in full-stack React, Node.js, UI/UX design, and cloud architecture.",
  },
  docs: {
    title: "Onboarding & Pricing Guide | AkaTech IT Solutions Ghana",
    description:
      "Step-by-step guide to choosing a software package, signing in with Google, and launching your website or POS system with AkaTech.",
  },
  "plan-completion": {
    title: "Complete Your Package | AkaTech IT Solutions Ghana",
    description:
      "Complete your AkaTech software package onboarding and activate your project billing in Ghana Cedis (GH₵).",
  },
  privacy: {
    title: "Privacy Policy | AkaTech IT Solutions Ghana",
    description: "How AkaTech IT Solutions protects client and business data.",
  },
  terms: {
    title: "Terms of Service | AkaTech IT Solutions Ghana",
    description: "Service terms and project engagement policy for AkaTech IT Solutions.",
  },
  cookie: {
    title: "Cookie Policy | AkaTech IT Solutions Ghana",
    description: "Cookie usage and preferences for AkaTech IT Solutions.",
  },
};

const SECTION_TARGETS = new Set(["services", "pricing", "contact"]);
const SHOWCASE_VIEWS = new Set(["components", "docs", "themes", "performance"]);

const resolveRouteFromLocation = () => {
  if (typeof window === "undefined") {
    return { view: "landing", section: null };
  }
  const rawPath = window.location.pathname.replace(/\/+$/, "").toLowerCase() || "/";
  const hashTarget = window.location.hash.replace(/^#/, "").toLowerCase();

  if (rawPath === "/") {
    return {
      view: "landing",
      section: SECTION_TARGETS.has(hashTarget) ? hashTarget : null,
    };
  }

  const slug = rawPath.slice(1);
  if (SECTION_TARGETS.has(slug)) {
    return { view: "landing", section: slug };
  }
  if (slug === "portfolio") {
    return { view: "about", section: null };
  }
  if (Object.prototype.hasOwnProperty.call(VIEW_PATHS, slug)) {
    return { view: slug, section: null };
  }
  return { view: "not-found", section: null };
};

const scrollToSectionById = (sectionId) => {
  if (typeof document === "undefined" || !sectionId) return;
  let attempts = 0;
  const tryScroll = () => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
      return;
    }
    attempts += 1;
    if (attempts < 15) {
      setTimeout(tryScroll, 80);
    }
  };
  setTimeout(tryScroll, 60);
};

const PENDING_PLAN_KEY = "akatech_pending_plan";

const readPendingPlan = () => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_PLAN_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const savePendingPlan = (plan) => {
  if (typeof window === "undefined") return;
  try {
    if (plan) {
      window.sessionStorage.setItem(PENDING_PLAN_KEY, JSON.stringify(plan));
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
};

const clearPendingPlan = () => {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PENDING_PLAN_KEY);
  } catch {
    // Ignore storage errors
  }
};

const STAFF_ROLES = new Set(["admin", "super_admin", "project_manager", "finance"]);

export default function App() {
  const initialRoute = resolveRouteFromLocation();
  const [view, setView] = useState(initialRoute.view);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState(() => readPendingPlan());
  const [clientInitialTab, setClientInitialTab] = useState("dashboard");
  const { mode, cycleTheme } = useTheme();

  const syncBrowserHistory = (nextView, hash = "") => {
    if (typeof window === "undefined") return;
    const basePath = VIEW_PATHS[nextView] || "/";
    const targetUrl = `${basePath}${hash ? `#${hash}` : ""}`;
    if (
      `${window.location.pathname}${window.location.hash}` !== targetUrl
    ) {
      window.history.pushState({ view: nextView, hash }, "", targetUrl);
    }
  };

  useEffect(() => {
    if (initialRoute.section) {
      scrollToSectionById(initialRoute.section);
    }

    const handlePopState = () => {
      const next = resolveRouteFromLocation();
      setView(next.view);
      if (next.section) {
        scrollToSectionById(next.section);
      } else {
        window.scrollTo(0, 0);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    const params =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : null;
    const oauthResult = params?.get("auth");
    const oauthError = params?.get("auth_error");

    if (params && (oauthResult || oauthError)) {
      params.delete("auth");
      params.delete("auth_error");
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
      window.history.replaceState({}, document.title, nextUrl);
    }

    if (oauthError) {
      console.error("Google OAuth redirect error:", oauthError);
      setAuthModalOpen(true);
    }

    // Attempt to fetch user session without triggering 401 errors for anonymous visitors
    fetch("/api/auth/session", {
      credentials: "include",
    })
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error("Session check failed");
      })
      .then((data) => {
        if (data?.authenticated && data?.user) {
          setUser(data.user);
          if (oauthResult === "google_success") {
            setAuthModalOpen(false);
            const pending = readPendingPlan();
            if (pending && !STAFF_ROLES.has(data.user.role)) {
              setSelectedPlan(pending);
              setView("plan-completion");
              syncBrowserHistory("plan-completion");
            } else {
              setView("dashboard");
              syncBrowserHistory("dashboard");
            }
          }
        } else {
          setUser(null);
        }
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => {
        setIsLoadingUser(false);
      });
  }, []);

  // Prevent dead-end view traps if not authenticated
  useEffect(() => {
    if (view === "dashboard" && !user && !isLoadingUser) {
      setView("landing");
      syncBrowserHistory("landing");
      setAuthModalOpen(true);
    }
  }, [view, user, isLoadingUser]);

  // Keep SEO metadata synchronized across SPA views for search crawlers & social shares
  useEffect(() => {
    if (typeof document === "undefined") return;
    const seo = ROUTE_SEO[view] || ROUTE_SEO.landing;
    const canonicalPath = VIEW_PATHS[view] || "/";
    const canonicalUrl = `${SITE_ORIGIN}${canonicalPath === "/" ? "/" : canonicalPath}`;

    document.title = seo.title;

    const setMeta = (selector, attr, value) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute(attr, value);
    };
    setMeta('meta[name="description"]', "content", seo.description);
    setMeta('meta[property="og:title"]', "content", seo.title);
    setMeta('meta[property="og:description"]', "content", seo.description);
    setMeta('meta[property="og:url"]', "content", canonicalUrl);
    setMeta('meta[property="twitter:url"]', "content", canonicalUrl);
    setMeta('link[rel="canonical"]', "href", canonicalUrl);
  }, [view]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("authChanged", {
        detail: { authenticated: Boolean(user?.id) },
      })
    );
  }, [user?.id]);

  const routeAfterAuth = (loggedInUser) => {
    const pending = selectedPlan || readPendingPlan();
    if (pending && !STAFF_ROLES.has(loggedInUser?.role)) {
      setSelectedPlan(pending);
      setView("plan-completion");
      syncBrowserHistory("plan-completion");
      window.scrollTo(0, 0);
      return;
    }
    setClientInitialTab("dashboard");
    setView("dashboard");
    syncBrowserHistory("dashboard");
  };

  const handleLogin = (email, password) => {
    return fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: email, password }),
      credentials: "include",
    })
      .then(async (res) => {
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || errData.message || "Login failed");
        }
        return res.json();
      })
      .then((data) => {
        setUser(data.user);
        setAuthModalOpen(false);
        routeAfterAuth(data.user);
      });
  };

  const handleUserUpdate = (updatedUser) => {
    setUser(updatedUser);
  };

  const handleLogout = () => {
    return fetch("/api/logout", { method: "POST", credentials: "include" })
      .then(() => {
        clearPendingPlan();
        setSelectedPlan(null);
        setClientInitialTab("dashboard");
        setUser(null);
        setView("landing");
        syncBrowserHistory("landing");
      })
      .catch((err) => console.error("Logout failed", err));
  };

  const handleSelectPlan = (plan) => {
    savePendingPlan(plan);
    setSelectedPlan(plan);
    setView("plan-completion");
    syncBrowserHistory("plan-completion");
    window.scrollTo(0, 0);
  };

  const handleNavigate = (target) => {
    const normalized = (target || "landing").toLowerCase();
    if (SECTION_TARGETS.has(normalized)) {
      setView("landing");
      syncBrowserHistory("landing", normalized);
      scrollToSectionById(normalized);
      return;
    }

    const mappedView = normalized === "portfolio" ? "about" : normalized;
    const nextView = Object.prototype.hasOwnProperty.call(VIEW_PATHS, mappedView)
      ? mappedView
      : "not-found";

    if (nextView === "dashboard" && !user && !isLoadingUser) {
      setAuthModalOpen(true);
      return;
    }

    if (nextView !== "dashboard") {
      setClientInitialTab("dashboard");
    }

    setView(nextView);
    if (nextView !== "not-found") {
      syncBrowserHistory(nextView);
    }
    window.scrollTo(0, 0);
    if (nextView !== "plan-completion") {
      setSelectedPlan(null);
      clearPendingPlan();
    }
  };

  const handleGoogleLogin = (oauthResponse) => {
    const code = oauthResponse?.code || null;
    const token =
      oauthResponse?.credential ||
      oauthResponse?.id_token ||
      oauthResponse?.access_token ||
      (typeof oauthResponse === "string" ? oauthResponse : null);

    if (!code && !token) {
      return Promise.reject(
        new Error("No valid authorization code or token received from Google")
      );
    }

    return fetch("/api/auth/google", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(code ? { code } : { token }),
      credentials: "include",
    })
      .then(async (res) => {
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(
            errData.error || errData.details || "Google auth verification failed"
          );
        }
        return res.json();
      })
      .then((data) => {
        setUser(data.user);
        setAuthModalOpen(false);
        routeAfterAuth(data.user);
        return data.user;
      });
  };

  const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
  const isGoogleConfigured = Boolean(googleClientId);

  useEffect(() => {
    if (!isGoogleConfigured && import.meta.env.MODE !== "test") {
      console.warn(
        "VITE_GOOGLE_CLIENT_ID is not configured. Google Sign-In will remain disabled until configured."
      );
    }
  }, [isGoogleConfigured]);

  return (
    <GoogleOAuthProvider
      clientId={googleClientId || "unconfigured"}
      onScriptLoadError={() => {
        if (isGoogleConfigured) {
          console.error("Google Sign-In script failed to load");
        }
      }}
    >
      <MotionConfig reducedMotion="user">
        <div className={`min-h-screen ${mode} transition-colors duration-300`}>
          <Analytics />
          <SpeedInsights />
          <ToastProvider>
            <SyncStatusProvider>
              <div
                className={`text-gray-900 dark:text-white min-h-screen transition-colors duration-300 relative ${
                  view === "landing"
                    ? "bg-neutral-950"
                    : "bg-white dark:bg-akatech-black"
                }`}
              >
                {view === "landing" && (
                  <div
                    className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-neutral-950"
                    aria-hidden="true"
                  >
                    <picture>
                      <source srcSet="/akatech-hq-bg.webp" type="image/webp" />
                      <img
                        src="/akatech-hq-bg.jpg"
                        alt="AkaTech IT Solutions Headquarters"
                        width="1024"
                        height="571"
                        fetchPriority="high"
                        loading="eager"
                        decoding="async"
                        className="w-full h-full object-cover object-center opacity-70 filter brightness-[0.70] contrast-[1.05]"
                      />
                    </picture>
                    {/* Dark overlay for contrast and legibility */}
                    <div className="absolute inset-0 bg-black/45 dark:bg-black/65"></div>
                  </div>
                )}
                <picture
                  data-testid="ghana-flag-accent"
                  aria-hidden="true"
                  className="fixed bottom-0 left-0 pointer-events-none select-none w-[220px] md:w-[340px] opacity-20 dark:opacity-20 z-[2]"
                  style={{
                    WebkitMaskImage:
                      "radial-gradient(ellipse 100% 100% at 0% 100%, rgba(0,0,0,1) 58%, rgba(0,0,0,0.65) 80%, rgba(0,0,0,0) 98%)",
                    maskImage:
                      "radial-gradient(ellipse 100% 100% at 0% 100%, rgba(0,0,0,1) 58%, rgba(0,0,0,0.65) 80%, rgba(0,0,0,0) 98%)",
                  }}
                >
                  <source srcSet="/background-accent.webp" type="image/webp" />
                  <img
                    src="/background-accent.png"
                    alt=""
                    width="340"
                    height="227"
                    fetchPriority="low"
                    decoding="async"
                    className="w-full h-auto block"
                  />
                </picture>
                <AdinkraBackground seedKey={view} />
                {view === "landing" && <ScrollProgress />}
                {view !== "dashboard" && (
                  <Navbar
                    toggleAuth={() =>
                      view === "dashboard"
                        ? handleNavigate("landing")
                        : user
                        ? handleNavigate("dashboard")
                        : setAuthModalOpen(true)
                    }
                    isLoggedIn={!!user}
                    user={user}
                    mode={mode}
                    cycleTheme={cycleTheme}
                    onViewChange={handleNavigate}
                  />
                )}
                {view === "dashboard" && isLoadingUser && (
                  <div className="min-h-screen flex flex-col items-center justify-center bg-white dark:bg-akatech-dark">
                    <div className="w-12 h-12 border-4 border-akatech-gold border-t-transparent rounded-full animate-spin mb-4"></div>
                    <p className="text-gray-500 dark:text-gray-400 text-sm font-medium tracking-wide">
                      Authenticating session...
                    </p>
                  </div>
                )}

                {view === "landing" && (
                  <ErrorBoundary>
                    <Hero />
                    <Suspense fallback={null}>
                      <Services />
                      <Recommendations />
                      <Pricing onSelectPlan={handleSelectPlan} />
                      <Contact />
                    </Suspense>
                  </ErrorBoundary>
                )}
                <ErrorBoundary>
                  <Suspense
                    fallback={
                      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-akatech-dark">
                        <div className="w-12 h-12 border-4 border-akatech-gold border-t-transparent rounded-full animate-spin"></div>
                      </div>
                    }
                  >
                    {SHOWCASE_VIEWS.has(view) && (
                      <div className="pt-20 relative z-10">
                        <ShowcaseNav onNavigate={handleNavigate} active={view} />
                      </div>
                    )}

                    {view === "dashboard" && user && (
                      <Dashboard
                        user={user}
                        onLogout={handleLogout}
                        onUserUpdate={handleUserUpdate}
                        initialTab={clientInitialTab}
                      />
                    )}

                    {view === "about" && (
                      <About user={user} onNavigate={handleNavigate} />
                    )}
                    {view === "components" && <ComponentsPage />}
                    {view === "docs" && <DocsPage />}
                    {view === "themes" && (
                      <ThemesPage mode={mode} cycleTheme={cycleTheme} />
                    )}
                    {view === "performance" && <PerformancePage />}

                    {view === "careers" && (
                      <Careers onHome={() => handleNavigate("landing")} />
                    )}

                    {view === "privacy" && (
                      <PrivacyPolicy onHome={() => handleNavigate("landing")} />
                    )}

                    {view === "cookie" && (
                      <CookiePolicy onHome={() => handleNavigate("landing")} />
                    )}

                    {view === "terms" && (
                      <TermsOfService onHome={() => handleNavigate("landing")} />
                    )}

                    {view === "plan-completion" && (
                      <PlanCompletion
                        plan={selectedPlan}
                        currentUser={user}
                        onBack={() => handleNavigate("pricing")}
                        onNavigate={handleNavigate}
                        onUserUpdate={handleUserUpdate}
                        onComplete={(completedUser) => {
                          clearPendingPlan();
                          setSelectedPlan(null);
                          if (completedUser) {
                            setUser(completedUser);
                          }
                          setClientInitialTab("billing");
                          setView("dashboard");
                          syncBrowserHistory("dashboard");
                        }}
                      />
                    )}

                    {view === "not-found" && (
                      <section className="min-h-[70vh] flex flex-col items-center justify-center px-4 pt-28 pb-16 text-center">
                        <span className="text-akatech-gold text-xs font-bold uppercase tracking-[0.3em] mb-3">
                          404 — Route Not Found
                        </span>
                        <h1 className="text-4xl md:text-5xl font-serif text-gray-900 dark:text-white mb-4">
                          Page Not Found
                        </h1>
                        <p className="text-gray-600 dark:text-gray-400 max-w-md mb-8 text-sm">
                          The page you requested does not exist or has moved. Use the button below to return to the AkaTech home page.
                        </p>
                        <button
                          onClick={() => handleNavigate("landing")}
                          className="bg-gold-gradient text-black font-bold px-8 py-3 uppercase tracking-widest text-xs hover:opacity-90 transition shadow-lg"
                        >
                          Return Home
                        </button>
                      </section>
                    )}
                  </Suspense>
                </ErrorBoundary>
                {view !== "dashboard" && (
                  <Suspense fallback={null}>
                    <Footer onNavigate={handleNavigate} />
                  </Suspense>
                )}
                {view === "landing" && (
                  <ErrorBoundary fallback={null}>
                    <Suspense fallback={null}>
                      <FloatingAssistant />
                    </Suspense>
                  </ErrorBoundary>
                )}
                <Suspense fallback={null}>
                  <CookieConsent />
                </Suspense>
                {authModalOpen && (
                  <Suspense fallback={null}>
                    <AuthModal
                      isOpen={authModalOpen}
                      onClose={() => setAuthModalOpen(false)}
                      onLogin={handleLogin}
                      onGoogleLogin={handleGoogleLogin}
                      isGoogleConfigured={isGoogleConfigured}
                      pendingPlan={selectedPlan || readPendingPlan()}
                    />
                  </Suspense>
                )}
                <Toaster position="top-center" />
              </div>
            </SyncStatusProvider>
          </ToastProvider>
        </div>
      </MotionConfig>
    </GoogleOAuthProvider>
  );
}
