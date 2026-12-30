import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { io } from "socket.io-client";
import { motion, AnimatePresence } from "framer-motion";
import { Icons } from "@components/ui/Icons";

const SyncStatusContext = createContext({
  status: "synced",
  dbConnected: true,
  isRetrying: false,
  lastSync: null,
  socket: null,
  errorMessage: "",
  checkDbHealth: async () => true,
});

const SOCKET_URL =
  import.meta.env.VITE_API_URL ||
  (typeof window !== "undefined"
    ? window.location.origin
    : "http://localhost:3001");

const IS_SERVERLESS_HOST =
  typeof window !== "undefined" &&
  import.meta.env.PROD &&
  !import.meta.env.VITE_SOCKET_URL &&
  !import.meta.env.VITE_API_URL;

const HEALTHY_POLL_MS = 30000;
const RETRY_POLL_MS = 10000;

export const SyncStatusProvider = ({ children }) => {
  const [status, setStatus] = useState("connecting"); // connecting, synced, syncing, error, offline
  const [dbConnected, setDbConnected] = useState(true);
  const [isRetrying, setIsRetrying] = useState(false);
  const [lastSync, setLastSync] = useState(null);
  const [socket, setSocket] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const isMountedRef = useRef(true);

  const checkDbHealth = useCallback(async () => {
    if (!isMountedRef.current) return true;

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setDbConnected(false);
      setStatus("offline");
      setErrorMessage("Network offline — Neon database unreachable.");
      return false;
    }

    setIsRetrying(true);
    try {
      const res = await fetch("/api/health/db", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });

      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }

      if (!isMountedRef.current) return true;

      const isHealthy =
        res.ok &&
        data?.status === "healthy" &&
        data?.database !== "disconnected" &&
        data?.database !== "error";

      if (isHealthy) {
        setDbConnected(true);
        setStatus((prev) => (prev === "syncing" ? "syncing" : "synced"));
        setLastSync(new Date());
        setErrorMessage("");
        return true;
      }

      setDbConnected(false);
      setStatus("error");
      setErrorMessage(
        data?.error || "Neon database disconnected. Reconnecting..."
      );
      return false;
    } catch {
      if (!isMountedRef.current) return false;
      setDbConnected(false);
      setStatus(
        typeof navigator !== "undefined" && navigator.onLine === false
          ? "offline"
          : "error"
      );
      setErrorMessage("Unable to reach Neon database. Reconnecting...");
      return false;
    } finally {
      if (isMountedRef.current) {
        setIsRetrying(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    let pollTimer = null;
    let bootTimer = null;

    const scheduleNextPoll = (healthy) => {
      if (!isMountedRef.current) return;
      clearTimeout(pollTimer);
      pollTimer = setTimeout(async () => {
        if (!isMountedRef.current) return;
        if (typeof document !== "undefined" && document.hidden) {
          scheduleNextPoll(healthy);
          return;
        }
        const nextHealthy = await checkDbHealth();
        scheduleNextPoll(nextHealthy);
      }, healthy ? HEALTHY_POLL_MS : RETRY_POLL_MS);
    };

    bootTimer = setTimeout(async () => {
      const healthy = await checkDbHealth();
      scheduleNextPoll(healthy);
    }, 350);

    const handleOffline = () => {
      setDbConnected(false);
      setStatus("offline");
      setErrorMessage("Network offline — Neon database unreachable.");
      scheduleNextPoll(false);
    };

    const handleOnline = async () => {
      const healthy = await checkDbHealth();
      scheduleNextPoll(healthy);
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    if (IS_SERVERLESS_HOST) {
      return () => {
        isMountedRef.current = false;
        clearTimeout(bootTimer);
        clearTimeout(pollTimer);
        window.removeEventListener("offline", handleOffline);
        window.removeEventListener("online", handleOnline);
      };
    }

    const newSocket = io(SOCKET_URL, {
      path: "/socket.io",
      transports: ["websocket", "polling"],
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 2,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      randomizationFactor: 0.5,
    });

    setSocket(newSocket);

    newSocket.on("connect", () => {
      setStatus("synced");
      setLastSync(new Date());
      void checkDbHealth();
    });

    newSocket.on("disconnect", (reason) => {
      void checkDbHealth();
      if (reason === "io server disconnect") {
        newSocket.connect();
      }
    });

    newSocket.on("connect_error", () => {
      void checkDbHealth();
    });

    newSocket.io.on("reconnect_failed", () => {
      newSocket.close();
      setSocket(null);
    });

    newSocket.on("heartbeat", (data) => {
      setStatus((prev) => (prev === "error" ? prev : "synced"));
      if (data?.timestamp) {
        setLastSync(new Date(data.timestamp));
      }
    });

    // Track real-time activity status for portal header indicators
    const dataEvents = [
      "new_invoice_request",
      "invoice_paid",
      "invoice_generated",
      "invoice_created",
      "invoice_updated",
      "new_message",
      "new_project",
      "user_registered",
    ];

    dataEvents.forEach((event) => {
      newSocket.on(event, () => {
        setStatus("syncing");
        setTimeout(() => {
          setStatus((prev) => (prev === "syncing" ? "synced" : prev));
          setLastSync(new Date());
        }, 1500);
      });
    });

    return () => {
      isMountedRef.current = false;
      clearTimeout(bootTimer);
      clearTimeout(pollTimer);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      newSocket.disconnect();
    };
  }, [checkDbHealth]);

  return (
    <SyncStatusContext.Provider
      value={{
        status,
        lastSync,
        socket,
        dbConnected,
        errorMessage,
        checkDbHealth,
      }}
    >
      {children}
      <AnimatePresence>
        {!dbConnected && (
          <div className="fixed bottom-4 left-4 right-20 sm:left-auto sm:bottom-5 sm:right-28 sm:max-w-sm z-40 pointer-events-none">
            <motion.div
              key="neon-db-alert"
              data-testid="neon-db-disconnect-popup"
              role="alert"
              aria-live="assertive"
              initial={{ opacity: 0, y: 20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.96 }}
              transition={{ duration: 0.25 }}
              className="pointer-events-auto px-4 py-3 rounded-2xl border border-red-500/40 bg-red-50/95 dark:bg-red-950/95 text-red-900 dark:text-red-100 backdrop-blur-md flex items-center gap-3 shadow-2xl"
            >
              <div className="w-8 h-8 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <Icons.AlertTriangle size={16} />
              </div>
              <div className="flex-1 min-w-0 leading-tight">
                <div className="text-xs font-bold tracking-wide">
                  Database Connection Lost
                </div>
                <div className="text-[11px] text-red-700 dark:text-red-300 truncate mt-0.5">
                  {errorMessage || "Neon database disconnected. Retrying..."}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void checkDbHealth()}
                disabled={isRetrying}
                className="shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-red-600 text-white hover:bg-red-700 disabled:opacity-60 transition-colors cursor-pointer"
                aria-label="Retry database connection"
              >
                {isRetrying ? "..." : "Retry"}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </SyncStatusContext.Provider>
  );
};

export const useSyncStatus = () => useContext(SyncStatusContext);
