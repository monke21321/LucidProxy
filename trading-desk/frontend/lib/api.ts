"use client";

export function operatorToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("desk-operator-token");
}

export async function api<T = any>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  const tok = operatorToken();
  if (tok) headers["x-desk-token"] = tok;
  const r = await fetch(path, { ...init, headers: { ...headers, ...(init?.headers as any) }, cache: "no-store" });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) throw new Error((data && data.detail) || `${r.status} ${r.statusText}`);
  return data as T;
}

export const post = <T = any>(path: string, body?: unknown) =>
  api<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export function wsUrl(): string {
  if (process.env.NEXT_PUBLIC_WS_URL) return process.env.NEXT_PUBLIC_WS_URL;
  const { protocol, hostname } = window.location;
  return `${protocol === "https:" ? "wss" : "ws"}://${hostname}:8000/ws`;
}
