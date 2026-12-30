import React, { createContext, useContext, useEffect, useState } from "react";
import { io } from "socket.io-client";
import { motion, AnimatePresence } from "framer-motion";
import { Icons } from "@components/ui/Icons";

const SyncStatusContext = createContext();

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

export const SyncStatusProvider = ({ children }) => {
  const [status, setStatus] = useState("connecting"); // connecting, synced, syncing, error, offline
  const [lastSync, setLastSync] = useState(null);
  const [socket, setSocket] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let pollTimer = null;
    let bootTimer = null;
    let isCancelled = false;

    const checkHttpHealth = async () => {
      if (isCancelled) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setStatus("offline");
        return;
      }
      try {
        const res = await fetch("/api/health", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });
        if (!isCancelled) {
          if (res.ok) {
            setStatus("synced");
            setLastSync(new Date());
            setErrorMessage("");
          } else {
            setStatus("error");
            setErrorMessage("Server unavailable");
          }
        }
      } catch {
        if (!isCancelled) {
          setStatus("offline");
        }
      }
    };

    const startHttpFallback = () => {
      if (pollTimer) return;
      bootTimer = setTimeout(() => {
        void checkHttpHealth();
      }, 400);
      pollTimer = setInterval(() => {
        if (typeof document === "undefined" || !document.hidden) {
          void checkHttpHealth();
        }
      }, 60000);
    };

    if (IS_SERVERLESS_HOST) {
      startHttpFallback();
      return () => {
        isCancelled = true;
        if (bootTimer) clearTimeout(bootTimer);
        if (pollTimer) clearInterval(pollTimer);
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
      setErrorMessage("");
    });

    newSocket.on("disconnect", (reason) => {
      setStatus("offline");
      if (reason === "io server disconnect") {
        newSocket.connect();
      }
    });

    newSocket.on("connect_error", () => {
      startHttpFallback();
    });

    newSocket.io.on("reconnect_failed", () => {
      newSocket.close();
      setSocket(null);
      startHttpFallback();
    });

    newSocket.on("heartbeat", (data) => {
      setStatus("synced");
      setLastSync(new Date(data.timestamp));
    });

    // Listen for data events to show "Syncing..." state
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
        // Revert to synced after a short delay to show the activity
        setTimeout(() => {
          setStatus((prev) => (prev === "syncing" ? "synced" : prev));
          setLastSync(new Date());
        }, 1500);
      });
    });

    return () => {
      isCancelled = true;
      if (bootTimer) clearTimeout(bootTimer);
      if (pollTimer) clearInterval(pollTimer);
      newSocket.disconnect();
    };
  }, []);

  const getStatusDisplay = () => {
    switch (status) {
      case "syncing":
        return {
          icon: <Icons.Loader className="animate-spin" size={16} />,
          text: "Syncing...",
          color: "text-blue-500",
          bg: "bg-blue-500/10 border-blue-500/20",
        };
      case "synced":
        return {
          icon: <Icons.CheckCircle size={16} />,
          text: "Synced",
          color: "text-emerald-700 dark:text-emerald-400",
          bg: "bg-white/95 dark:bg-neutral-900/95 border-emerald-500/30",
        };
      case "error":
        return {
          icon: <Icons.AlertTriangle size={16} />,
          text: "Sync Failed",
          color: "text-red-600 dark:text-red-400",
          bg: "bg-white/95 dark:bg-neutral-900/95 border-red-500/30",
        };
      case "offline":
        return {
          icon: <Icons.Server size={16} />,
          text: "Offline",
          color: "text-gray-600 dark:text-gray-400",
          bg: "bg-white/95 dark:bg-neutral-900/95 border-gray-500/30",
        };
      default:
        return {
          icon: <Icons.Loader className="animate-spin" size={16} />,
          text: "Connecting...",
          color: "text-amber-600 dark:text-amber-400",
          bg: "bg-white/95 dark:bg-neutral-900/95 border-amber-500/30",
        };
    }
  };

  const display = getStatusDisplay();

  return (
    <SyncStatusContext.Provider value={{ status, lastSync, socket }}>
      {children}
      <div className="fixed bottom-4 right-24 sm:bottom-5 sm:right-28 z-40 pointer-events-none">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`pointer-events-auto px-3 py-1.5 rounded-full border backdrop-blur-md flex items-center gap-2 shadow-lg transition-colors duration-300 ${display.bg} ${display.color}`}
        >
          {display.icon}
          <div className="flex flex-col leading-none">
            <span className="text-xs font-bold">{display.text}</span>
            {lastSync && status === "synced" && (
              <span className="text-[10px] opacity-80">
                {lastSync.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </span>
            )}
          </div>
        </motion.div>
      </div>
    </SyncStatusContext.Provider>
  );
};

export const useSyncStatus = () => useContext(SyncStatusContext);
