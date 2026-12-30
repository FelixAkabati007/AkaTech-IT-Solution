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

const SSE_EVENTS = [
  "dashboard_update",
  "notification",
  "new_user",
  "user_registered",
  "new_project",
  "update_projects",
  "delete_projects",
  "invoice_generated",
  "invoice_created",
  "invoice_updated",
  "invoice_paid",
  "invoice_deleted",
  "invoice_verified",
  "new_invoice_request",
  "subscription_created",
  "subscription_updated",
  "delete_subscriptions",
  "new_ticket",
  "update_tickets",
  "delete_tickets",
  "new_message",
  "project_options_updated",
];

const createSseEventBus = () => {
  const listeners = new Map();
  return {
    on(event, fn) {
      if (!event || typeof fn !== "function") return;
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
    },
    off(event, fn) {
      if (!listeners.has(event)) return;
      if (fn) listeners.get(event).delete(fn);
      else listeners.delete(event);
    },
    emit(event, data) {
      const fns = listeners.get(event);
      if (!fns) return;
      fns.forEach((fn) => {
        try {
          fn(data);
        } catch {
          // Ignore listener callback errors
        }
      });
    },
    disconnect() {
      listeners.clear();
    },
  };
};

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
    let eventSource = null;
    let sseBus = null;
    let activeSseStarting = false;

    let lastKnownVersion = "";
    let lastKnownParts = {};
    let lastKnownNotifId = null;
    let cycleReconnectTimer = null;
    let fastPollTimer = null;
    let sseHandshakeTimer = null;
    let sseStreamVerified = false;

    const emitStateDiff = (nextState) => {
      if (!nextState) return;
      if (nextState.version && nextState.version !== lastKnownVersion) {
        const nextParts = nextState.parts || {};
        if (lastKnownVersion) {
          if (nextParts.projects !== lastKnownParts.projects) {
            sseBus?.emit("update_projects", { source: "neon" });
          }
          if (nextParts.invoices !== lastKnownParts.invoices) {
            sseBus?.emit("invoice_updated", { source: "neon" });
          }
          if (nextParts.subscriptions !== lastKnownParts.subscriptions) {
            sseBus?.emit("subscription_updated", { source: "neon" });
          }
          if (nextParts.tickets !== lastKnownParts.tickets) {
            sseBus?.emit("update_tickets", { source: "neon" });
          }
          if (nextParts.users !== lastKnownParts.users) {
            sseBus?.emit("user_registered", { source: "neon" });
          }
          if (nextParts.messages !== lastKnownParts.messages) {
            sseBus?.emit("new_message", { source: "neon" });
          }
          if (nextParts.options !== lastKnownParts.options) {
            sseBus?.emit("project_options_updated", { source: "neon" });
          }
          sseBus?.emit("dashboard_update", {
            version: nextState.version,
            source: "neon",
            timestamp: Date.now(),
          });
          window.dispatchEvent(new CustomEvent("dashboardUpdated"));
          setStatus("syncing");
          setLastSync(new Date());
          setTimeout(() => {
            if (isMountedRef.current) {
              setStatus((prev) => (prev === "syncing" ? "synced" : prev));
            }
          }, 600);
        }
        lastKnownVersion = nextState.version;
        lastKnownParts = nextParts;
      }

      const notif = nextState.latestNotification;
      if (notif?.id && notif.id !== lastKnownNotifId) {
        const shouldEmit = lastKnownNotifId !== null;
        lastKnownNotifId = notif.id;
        if (shouldEmit) {
          sseBus?.emit("notification", notif);
          window.dispatchEvent(new CustomEvent("dashboardUpdated"));
        }
      }
    };

    let syncPollFailures = 0;
    const BASE_SYNC_POLL_MS = 4000;
    const MAX_SYNC_POLL_MS = 15000;

    const startFastSyncPoll = () => {
      clearTimeout(fastPollTimer);
      if (!isMountedRef.current) return;
      if (!sseBus) {
        sseBus = createSseEventBus();
        setSocket(sseBus);
      }
      const tick = async () => {
        if (!isMountedRef.current || sseStreamVerified) return;
        let nextDelay = BASE_SYNC_POLL_MS;
        if (typeof document === "undefined" || !document.hidden) {
          try {
            const res = await fetch("/api/sync/version", {
              credentials: "include",
              cache: "no-store",
            });
            if (res.status === 401 || res.status === 403) {
              closeSse(false);
              if (IS_SERVERLESS_HOST) setSocket(null);
              return;
            }
            if (res.ok) {
              syncPollFailures = 0;
              const data = await res.json().catch(() => null);
              emitStateDiff(data);
              setStatus((prev) => (prev === "error" ? prev : "synced"));
            } else {
              syncPollFailures += 1;
              nextDelay = Math.min(
                MAX_SYNC_POLL_MS,
                BASE_SYNC_POLL_MS * Math.pow(1.5, syncPollFailures)
              );
            }
          } catch {
            syncPollFailures += 1;
            nextDelay = Math.min(
              MAX_SYNC_POLL_MS,
              BASE_SYNC_POLL_MS * Math.pow(1.5, syncPollFailures)
            );
          }
        }
        if (isMountedRef.current && !sseStreamVerified) {
          fastPollTimer = setTimeout(tick, nextDelay);
        }
      };
      fastPollTimer = setTimeout(tick, BASE_SYNC_POLL_MS);
    };

    const closeSse = (keepBus = false) => {
      clearTimeout(cycleReconnectTimer);
      clearTimeout(fastPollTimer);
      clearTimeout(sseHandshakeTimer);
      sseStreamVerified = false;
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      if (!keepBus && sseBus) {
        sseBus.disconnect();
        sseBus = null;
      }
    };

    const openEventSource = () => {
      if (!isMountedRef.current || typeof EventSource === "undefined") return;
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
      if (!sseBus) {
        sseBus = createSseEventBus();
        setSocket(sseBus);
      }

      const streamUrl = lastKnownVersion
        ? `/api/sync/events?since=${encodeURIComponent(lastKnownVersion)}`
        : "/api/sync/events";

      sseStreamVerified = false;
      eventSource = new EventSource(streamUrl, {
        withCredentials: true,
      });

      // If SSE host buffers chunked responses (e.g. @vercel/node), switch to 1.5s diff sync automatically
      clearTimeout(sseHandshakeTimer);
      sseHandshakeTimer = setTimeout(() => {
        if (isMountedRef.current && !sseStreamVerified) {
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          startFastSyncPoll();
        }
      }, 2000);

      eventSource.addEventListener("connected", (evt) => {
        if (!isMountedRef.current) return;
        sseStreamVerified = true;
        clearTimeout(sseHandshakeTimer);
        clearTimeout(fastPollTimer);
        try {
          const data = evt?.data ? JSON.parse(evt.data) : {};
          if (data?.version) lastKnownVersion = data.version;
        } catch {
          // Ignore parse error
        }
        setStatus((prev) => (prev === "error" ? prev : "synced"));
        setLastSync(new Date());
      });

      eventSource.addEventListener("cycle", (evt) => {
        if (!isMountedRef.current) return;
        try {
          const data = evt?.data ? JSON.parse(evt.data) : {};
          if (data?.version) lastKnownVersion = data.version;
        } catch {
          // Ignore parse error
        }
        closeSse(true);
        cycleReconnectTimer = setTimeout(() => {
          openEventSource();
        }, 100);
      });

      SSE_EVENTS.forEach((evtName) => {
        eventSource.addEventListener(evtName, (evt) => {
          if (!isMountedRef.current) return;
          sseStreamVerified = true;
          clearTimeout(sseHandshakeTimer);
          clearTimeout(fastPollTimer);
          let parsed = {};
          try {
            parsed = evt?.data ? JSON.parse(evt.data) : {};
          } catch {
            parsed = {};
          }
          if (parsed?.version) lastKnownVersion = parsed.version;
          if (evtName === "notification" && parsed?.id) {
            lastKnownNotifId = parsed.id;
          }
          setStatus("syncing");
          setLastSync(new Date());
          sseBus?.emit(evtName, parsed);
          window.dispatchEvent(new CustomEvent("dashboardUpdated"));
          setTimeout(() => {
            if (isMountedRef.current) {
              setStatus((prev) => (prev === "syncing" ? "synced" : prev));
            }
          }, 800);
        });
      });

      eventSource.onerror = () => {
        if (isMountedRef.current && !sseStreamVerified) {
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          startFastSyncPoll();
        }
      };
    };

    const startSseIfAuthenticated = async () => {
      if (
        !isMountedRef.current ||
        typeof EventSource === "undefined" ||
        activeSseStarting
      ) {
        return;
      }
      activeSseStarting = true;
      try {
        // Check anonymous-safe session endpoint first so unauthenticated pages never emit 401 console errors
        const sessionRes = await fetch("/api/auth/session", {
          credentials: "include",
          cache: "no-store",
        }).catch(() => null);

        if (!isMountedRef.current) return;
        if (sessionRes && sessionRes.ok) {
          const sessionJson = await sessionRes.json().catch(() => null);
          if (!sessionJson?.authenticated) {
            closeSse(false);
            if (IS_SERVERLESS_HOST) setSocket(null);
            return;
          }
        } else if (sessionRes && !sessionRes.ok) {
          return;
        }

        const res = await fetch("/api/sync/version", {
          credentials: "include",
          cache: "no-store",
        }).catch(() => null);

        if (!isMountedRef.current) return;
        if (!res || !res.ok) {
          closeSse(false);
          if (IS_SERVERLESS_HOST) setSocket(null);
          return;
        }

        const versionJson = await res.json().catch(() => null);
        if (versionJson?.version) {
          lastKnownVersion = versionJson.version;
          lastKnownParts = versionJson.parts || {};
          lastKnownNotifId = versionJson.latestNotification?.id || null;
        }

        if (eventSource || fastPollTimer) return;
        openEventSource();
      } finally {
        activeSseStarting = false;
      }
    };

    const handleAuthChanged = (e) => {
      if (e?.detail?.authenticated === false) {
        closeSse();
        if (IS_SERVERLESS_HOST) setSocket(null);
        return;
      }
      if (IS_SERVERLESS_HOST || !newSocketRef) {
        void startSseIfAuthenticated();
      }
    };

    let newSocketRef = null;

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
      if (IS_SERVERLESS_HOST || !newSocketRef) {
        void startSseIfAuthenticated();
      }
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    window.addEventListener("authChanged", handleAuthChanged);

    if (IS_SERVERLESS_HOST) {
      void startSseIfAuthenticated();
      return () => {
        isMountedRef.current = false;
        clearTimeout(bootTimer);
        clearTimeout(pollTimer);
        window.removeEventListener("offline", handleOffline);
        window.removeEventListener("online", handleOnline);
        window.removeEventListener("authChanged", handleAuthChanged);
        closeSse();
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
    newSocketRef = newSocket;

    setSocket(newSocket);

    newSocket.on("connect", () => {
      closeSse();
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
      newSocketRef = null;
      setSocket(null);
      void startSseIfAuthenticated();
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
      "invoice_deleted",
      "new_message",
      "new_project",
      "update_projects",
      "delete_projects",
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
      window.removeEventListener("authChanged", handleAuthChanged);
      closeSse();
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
