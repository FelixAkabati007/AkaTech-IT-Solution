import React, { useState, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Icons } from "@components/ui/Icons";
import { useOnlineStatus } from "@hooks/useOnlineStatus";

// Isolated error boundary for Spline 3D canvas
class SplineErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.warn("Spline 3D avatar load failed, falling back to 2D avatar:", error);
    if (this.props.onError) {
      this.props.onError();
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

// Lazy load Spline to avoid heavy initial load
const Spline = React.lazy(() => import("@splinetool/react-spline"));

export const FloatingAssistant = () => {
  const [isHovered, setIsHovered] = useState(false);
  const [enable3D, setEnable3D] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const online = useOnlineStatus();

  React.useEffect(() => {
    const checkEnvironment = () => {
      const userAgent =
        navigator.userAgent || navigator.vendor || window.opera || "";
      // Strict mobile check to avoid false positives on desktops
      const isMobileUA =
        /android|ipad|iphone|ipod|blackberry|iemobile|opera mini/i.test(
          userAgent.toLowerCase()
        );
      const isSmallScreen = window.innerWidth < 768;

      const newIsMobile = isMobileUA || isSmallScreen;
      setIsMobile(newIsMobile);

      // Check WebGL support only for desktop 3D robot rendering
      try {
        const canvas = document.createElement("canvas");
        const hasWebGL = !!(
          window.WebGLRenderingContext &&
          (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
        );
        if (!hasWebGL) {
          setHasError(true);
          return;
        }
      } catch {
        setHasError(true);
        return;
      }

      if (!newIsMobile) {
        setHasError(false);
      }
    };

    checkEnvironment();
    window.addEventListener("resize", checkEnvironment);
    return () => window.removeEventListener("resize", checkEnvironment);
  }, []);

  const handleClick = () => {
    window.open(
      "https://wa.me/233244027477?text=Hello%20AkaTech%20IT%20Solutions,%20I%20would%20like%20to%20inquire%20about%20your%20services.&utm_source=floating_assistant",
      "_blank"
    );
  };

  const handleIntent = () => {
    setIsHovered(true);
    if (!enable3D && !hasError && !isMobile && online) {
      setEnable3D(true);
    }
  };

  const fallbackBotIcon = (
    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-akatech-gold/10 to-akatech-gold/30 dark:from-akatech-gold/20 dark:to-akatech-gold/5 text-akatech-gold">
      <Icons.Bot size={32} />
    </div>
  );

  const mobileWhatsappIcon = (
    <picture
      data-testid="mobile-whatsapp-icon"
      className="w-full h-full flex items-center justify-center drop-shadow-[0_8px_18px_rgba(0,0,0,0.28)]"
    >
      <source
        type="image/webp"
        srcSet="/whatsapp-icon.webp 1x, /whatsapp-icon-2x.webp 2x"
      />
      <img
        src="/whatsapp-icon.png"
        srcSet="/whatsapp-icon.png 1x, /whatsapp-icon-2x.png 2x"
        alt="WhatsApp"
        width="64"
        height="64"
        decoding="async"
        draggable={false}
        className="w-full h-full object-contain"
      />
    </picture>
  );

  return (
    <div className="fixed bottom-5 right-5 z-[70] flex items-center justify-center">
      <AnimatePresence>
        {isHovered && (
          <motion.div
            initial={{ opacity: 0, x: 20, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 20, scale: 0.9 }}
            className="absolute right-full mr-4 bg-white dark:bg-gray-800 text-gray-900 dark:text-white px-4 py-2 rounded-xl shadow-xl border border-gray-100 dark:border-gray-700 whitespace-nowrap text-sm font-bold"
          >
            Chat with us
            <div className="absolute right-[-6px] top-1/2 -translate-y-1/2 w-3 h-3 bg-white dark:bg-gray-800 rotate-45 border-r border-t border-gray-100 dark:border-gray-700"></div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        onClick={handleClick}
        onMouseEnter={handleIntent}
        onFocus={handleIntent}
        onMouseLeave={() => setIsHovered(false)}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.94 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className={`relative w-16 h-16 md:w-20 md:h-20 cursor-pointer group ${
          isMobile
            ? "bg-transparent border-0 shadow-none p-0 flex items-center justify-center"
            : "rounded-full bg-white dark:bg-gray-800 shadow-2xl border-2 border-akatech-gold/20 overflow-hidden"
        }`}
        aria-label={
          isMobile
            ? "Chat with us on WhatsApp"
            : "Chat with our AI Assistant on WhatsApp"
        }
      >
        {!isMobile && (
          <div className="absolute inset-0 bg-gradient-to-tr from-akatech-gold/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
        )}

        {isMobile ? (
          mobileWhatsappIcon
        ) : !enable3D || hasError || !online ? (
          fallbackBotIcon
        ) : (
          <div className="relative w-full h-full">
            {/* Show Icon while loading for seamless transition */}
            {!isLoaded && (
              <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-akatech-gold/10 to-akatech-gold/30 dark:from-akatech-gold/20 dark:to-akatech-gold/5 text-akatech-gold transition-opacity duration-300">
                <Icons.Bot size={32} />
              </div>
            )}
            <SplineErrorBoundary
              fallback={fallbackBotIcon}
              onError={() => setHasError(true)}
            >
              <Suspense fallback={null}>
                <Spline
                  scene="https://prod.spline.design/gg8wAlCUGNYmIMlR/scene.splinecode"
                  className={`w-full h-full transform scale-125 translate-y-2 transition-opacity duration-500 ${
                    isLoaded ? "opacity-100" : "opacity-0"
                  }`}
                  onLoad={() => setIsLoaded(true)}
                />
              </Suspense>
            </SplineErrorBoundary>
          </div>
        )}
      </motion.button>
    </div>
  );
};
