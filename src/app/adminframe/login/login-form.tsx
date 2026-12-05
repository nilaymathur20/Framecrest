"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FramecrestMark } from "@/components/FramecrestMark";

/**
 * Client sign-in form: email/password, show-password toggle, and the generic
 * error / lockout message surfaced from the route's query params or the fetch
 * response. Posts via the JSON login endpoint and routes to the dashboard.
 */
export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const error = params.get("error");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const expired = error === "expired";
  const locked = error === "locked";
  const failed = error === "invalid" || inlineError !== null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setInlineError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (res.ok) {
        const next = params.get("next");
        router.replace(next && /^\/adminframe(?:\/|\?|$)/.test(next) && !next.includes("\\") && !next.startsWith("/adminframe/login") ? next : "/adminframe/dashboard");
        router.refresh();
        return;
      }
      if (res.status === 429) {
        setInlineError("Too many sign-in attempts. Please wait a few minutes and try again.");
      } else {
        setInlineError("Email or password is incorrect.");
      }
    } catch {
      setInlineError("Email or password is incorrect.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-login flex min-h-screen items-center justify-center bg-black px-6">
      <div className="login-box w-full max-w-sm">
        <div className="mb-8 text-center">
          <FramecrestMark prominent />
          <p className="mt-3 text-[10px] uppercase tracking-[0.3em] text-white/40">Admin</p>
        </div>

        <div className="rule-red mb-8" />

        {expired && <p className="mb-4 text-sm text-warning" role="status">Session expired. Sign in again to continue.</p>}
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <div>
            <label htmlFor="email" className="mb-2 block text-[10px] uppercase tracking-[0.22em] text-white/45">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={failed || undefined}
              aria-describedby={failed ? "login-error" : undefined}
              className="w-full border border-white/15 bg-neutral-950 px-4 py-3 text-sm text-white placeholder:text-white/25 focus:border-white/40 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-2 block text-[10px] uppercase tracking-[0.22em] text-white/45">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={show ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={failed || undefined}
                aria-describedby={failed ? "login-error" : undefined}
                className="w-full border border-white/15 bg-neutral-950 py-3 pl-4 pr-16 text-sm text-white placeholder:text-white/25 focus:border-white/40 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-pressed={show}
                aria-label={show ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-[10px] uppercase tracking-[0.14em] text-white/40 hover:text-white"
              >
                {show ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {(locked || failed) && (
            <p id="login-error" role="alert" className="text-xs text-[#e0a030]">
              {locked
                ? "Too many sign-in attempts. Please wait a few minutes and try again."
                : (inlineError ?? "Email or password is incorrect.")}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full bg-[var(--color-red)] px-4 py-3 text-[11px] uppercase tracking-[0.22em] text-white transition-colors hover:bg-[#c00500] disabled:opacity-60"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-center text-[11px] text-white/30">Studio staff only.</p>
      </div>
    </div>
  );
}