"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { api, post } from "@/lib/api";
import { useDesk } from "@/lib/desk";
import { time } from "@/lib/format";
import { ModeBadge } from "./ui";

const NAV = [
  ["/", "◈", "Dashboard"],
  ["/team", "◉", "AI Team Room"],
  ["/scanner", "⌖", "Token Terminal"],
  ["/watchlist", "★", "Watchlist"],
  ["/trades", "⇅", "Trade History"],
  ["/cases", "⚖", "Decisions"],
  ["/strategy", "∿", "Strategy Lab"],
  ["/control", "⏻", "Control Center"],
  ["/settings", "⚙", "Risk & Settings"],
  ["/audit", "≡", "Audit Log"],
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { connected, mode, toasts, unread, refreshUnread } = useDesk();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<any[]>([]);
  const title = NAV.find(([href]) => (href === "/" ? path === "/" : path.startsWith(href)))?.[2] || "";

  const toggle = async () => {
    if (!open) {
      const r = await api("/api/notifications?limit=100");
      setNotes(r.items);
      await post("/api/notifications/read");
      refreshUnread();
    }
    setOpen(!open);
  };

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">◆ MEMECOIN AI DESK</div>
        <div className="brand-sub">Claude-coordinated · paper trading</div>
        <nav className="nav">
          {NAV.map(([href, ico, label]) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link key={href} href={href} className={active ? "active" : ""}>
                <span className="ico">{ico}</span>
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="paper-badge">
          SIMULATION ONLY. Virtual funds, no wallet, no real transactions. Simulated results are not a promise of future profit.
        </div>
      </aside>
      <main className="main">
        <div className="topbar">
          <h1>{title}</h1>
          <div className="spacer" />
          <span className="badge" title="Live updates channel">
            <span className={`dot ${connected ? "live" : "bad"}`} /> {connected ? "LIVE" : "RECONNECTING"}
          </span>
          <ModeBadge mode={mode} />
          <button className="bell" onClick={toggle} aria-label="Notifications">
            🔔{unread > 0 && <span className="n">{unread > 99 ? "99+" : unread}</span>}
          </button>
        </div>
        {mode === "EMERGENCY_STOPPED" && (
          <div className="banner red">
            <b>EMERGENCY STOP ACTIVE.</b> No simulated trades will be made and all pending simulated actions were cancelled.{" "}
            <Link href="/control">Control Center</Link>
          </div>
        )}
        {children}
      </main>
      {open && (
        <div className="drawer">
          <div style={{ display: "flex", alignItems: "center", marginBottom: 14 }}>
            <b style={{ flex: 1 }}>Notifications</b>
            <button className="btn sm" onClick={() => setOpen(false)}>Close</button>
          </div>
          {notes.length === 0 && <div className="empty">No notifications yet.</div>}
          {notes.map((n) => (
            <div key={n.id} className={`toast ${n.severity}`} style={{ marginBottom: 8, minWidth: 0, maxWidth: "none", animation: "none" }}>
              <div className="t">{n.title}</div>
              {n.body && <div className="b">{n.body}</div>}
              <div className="dim small mono" style={{ marginTop: 4 }}>{n.kind} · {time(n.ts)}</div>
            </div>
          ))}
        </div>
      )}
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.severity}`}>
            <div className="t">{t.title}</div>
            {t.body && <div className="b">{t.body}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
