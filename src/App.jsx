import React, { useState, useEffect, Suspense, lazy } from "react";
import { MotionConfig } from "framer-motion";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { ToastProvider } from "@components/ui/ToastProvider";
import { SyncStatusProvider } from "@components/ui/SyncStatusProvider";
import { Toaster } from "react-hot-toast";
import { ScrollProgress } from "@components/ui/ScrollProgress";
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

export default function App() {
  const [view, setView] = useState("landing"); // landing | dashboard | portfolio | plan-completion | careers | privacy | cookie | terms
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [isLoadingUser, setIsLoadingUser] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const { mode, cycleTheme } = useTheme();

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
            setView("dashboard");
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
      setAuthModalOpen(true);
    }
  }, [view, user, isLoadingUser]);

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
        // Token is now in HTTP-only cookie
        setUser(data.user);
        setAuthModalOpen(false);
        // Correctly route to dashboard for both admin and client
        // The Dashboard component handles the inner routing based on role
        setView("dashboard");
      });
  };

  const handleUserUpdate = (updatedUser) => {
    setUser(updatedUser);
  };

  const handleLogout = () => {
    return fetch("/api/logout", { method: "POST", credentials: "include" })
      .then(() => {
        setUser(null);
        setView("landing");
      })
      .catch((err) => console.error("Logout failed", err));
  };

  const handleSelectPlan = (plan) => {
    setSelectedPlan(plan);
    setView("plan-completion");
    window.scrollTo(0, 0);
  };

  const handleNavigate = (newView) => {
    setView(newView);
    window.scrollTo(0, 0);
    if (newView !== "plan-completion") setSelectedPlan(null);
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
        // Token is now in HTTP-only cookie
        setUser(data.user);
        setAuthModalOpen(false);
        setView("dashboard");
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
                <picture>
                  <source srcSet="/background-accent.webp" type="image/webp" />
                  <img
                    src="/background-accent.jpg"
                    alt=""
                    width="340"
                    height="227"
                    fetchPriority="low"
                    decoding="async"
                    className="fixed bottom-0 left-0 pointer-events-none w-[220px] md:w-[340px] opacity-15 dark:opacity-15 z-0"
                  />
                </picture>
                {view === "landing" && <ScrollProgress />}
                {view !== "dashboard" && (
                  <Navbar
                    toggleAuth={() =>
                      view === "dashboard"
                        ? setView("landing")
                        : user
                        ? setView("dashboard")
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
                    {view === "dashboard" && user && (
                      <Dashboard
                        user={user}
                        onLogout={handleLogout}
                        onUserUpdate={handleUserUpdate}
                      />
                    )}

                    {view === "about" && <About />}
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

                    {view === "plan-completion" && selectedPlan && (
                      <PlanCompletion
                        plan={selectedPlan}
                        onBack={() => handleNavigate("landing")}
                        onNavigate={handleNavigate}
                        onUserUpdate={handleUserUpdate}
                      />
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
