"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, wsUrl } from "./api";

type Listener = (type: string, data: any) => void;
type Toast = { id: number; title: string; body?: string; severity: string };

type DeskCtx = {
  connected: boolean;
  mode: string;
  setMode: (m: string) => void;
  subscribe: (fn: Listener) => () => void;
  toasts: Toast[];
  unread: number;
  refreshUnread: () => void;
};

const Ctx = createContext<DeskCtx | null>(null);

export function DeskProvider({ children }: { children: React.ReactNode }) {
  const [connected, setConnected] = useState(false);
  const [mode, setMode] = useState("…");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [unread, setUnread] = useState(0);
  const listeners = useRef(new Set<Listener>());

  const refreshUnread = useCallback(() => {
    api("/api/notifications?limit=1").then((r) => setUnread(r.unread)).catch(() => {});
  }, []);

  useEffect(() => {
    api("/api/control").then((c) => setMode(c.mode)).catch(() => setMode("OFFLINE"));
    refreshUnread();
    let ws: WebSocket | null = null;
    let stop = false;
    let ping: any;
    const connect = () => {
      try {
        ws = new WebSocket(wsUrl());
      } catch {
        setTimeout(connect, 3000);
        return;
      }
      ws.onopen = () => {
        setConnected(true);
        ping = setInterval(() => ws?.readyState === 1 && ws.send("ping"), 20000);
      };
      ws.onclose = () => {
        setConnected(false);
        clearInterval(ping);
        if (!stop) setTimeout(connect, 3000);
      };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === "control" || msg.type === "hello") setMode(msg.data.mode);
        if (msg.type === "notification") {
          setUnread((u) => u + 1);
          const t = { id: msg.data.id, title: msg.data.title, body: msg.data.body, severity: msg.data.severity };
          setToasts((ts) => [...ts.slice(-3), t]);
          setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== t.id)), 7000);
        }
        listeners.current.forEach((fn) => fn(msg.type, msg.data));
      };
    };
    connect();
    return () => {
      stop = true;
      clearInterval(ping);
      ws?.close();
    };
  }, [refreshUnread]);

  const subscribe = useCallback((fn: Listener) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  return (
    <Ctx.Provider value={{ connected, mode, setMode, subscribe, toasts, unread, refreshUnread }}>{children}</Ctx.Provider>
  );
}

export function useDesk() {
  const c = useContext(Ctx);
  if (!c) throw new Error("DeskProvider missing");
  return c;
}

/** Fetch a backend path, refresh on an interval and whenever one of `events` arrives over the WebSocket. */
export function useApi<T = any>(path: string | null, opts: { refreshMs?: number; events?: string[] } = {}) {
  const { subscribe } = useDesk();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<any>(null);
  const load = useCallback(() => {
    if (!path) return;
    api<T>(path)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError(String(e.message || e)));
  }, [path]);
  useEffect(() => {
    load();
    const iv = opts.refreshMs ? setInterval(load, opts.refreshMs) : null;
    const events = opts.events || [];
    const unsub = subscribe((type) => {
      if (events.includes(type)) {
        clearTimeout(timer.current);
        timer.current = setTimeout(load, 400);
      }
    });
    return () => {
      if (iv) clearInterval(iv);
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, opts.refreshMs, (opts.events || []).join(",")]);
  return { data, error, reload: load, setData };
}
