import { useEffect, useMemo, useState } from "react";
import ResultCard from "./components/ResultCard";
import { EmptyState, RiskBadge, ScorePill, Spinner, classNames, useDarkMode } from "./components/ui";

export default function App() {
  const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:4000";

  const [activePage, setActivePage] = useState("dashboard"); // dashboard | inbox | manual
  const [me, setMe] = useState({ email: "" });
  const [realtimeOn, setRealtimeOn] = useState(false);
  const [lastScannedAt, setLastScannedAt] = useState(null);

  const [emailText, setEmailText] = useState("");
  const [manualResult, setManualResult] = useState(null);

  const [inboxResults, setInboxResults] = useState([]);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [manualLoading, setManualLoading] = useState(false);
  const [error, setError] = useState(null);

  const [riskFilter, setRiskFilter] = useState("All"); // All | High | Medium | Low
  const [search, setSearch] = useState("");

  const { enabled: darkMode, toggle: toggleDarkMode } = useDarkMode();

  async function loadMe() {
    try {
      const res = await fetch(`${API_BASE}/api/me`, { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      setMe({ email: data?.email || "" });
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function loginWithGoogle() {
    window.location.href = `${API_BASE}/auth/google`;
  }

  async function logout() {
    try {
      await fetch(`${API_BASE}/auth/logout`, { method: "POST", credentials: "include" });
    } finally {
      setMe({ email: "" });
      setInboxResults([]);
      setManualResult(null);
      setLastScannedAt(null);
      setError(null);
    }
  }

  async function scanInbox() {
    setInboxLoading(true);
    setError(null);
    setManualResult(null);

    try {
      const res = await fetch(`${API_BASE}/api/emails`, { method: "GET", credentials: "include" });
      if (res.status === 401) {
        setError("Please login with Google first.");
        return;
      }
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Server error: ${res.status} - ${text}`);
      }
      const data = await res.json();
      setInboxResults(Array.isArray(data) ? data : []);
      setLastScannedAt(new Date());
      await loadMe();
    } catch (err) {
      setError(
        err.message?.includes("Failed to fetch")
          ? "Cannot connect to backend. Make sure server is running on port 4000."
          : err.message
      );
    } finally {
      setInboxLoading(false);
    }
  }

  async function analyzeManual() {
    if (!emailText.trim()) {
      setError("Please enter email content.");
      return;
    }

    setManualLoading(true);
    setError(null);
    setManualResult(null);

    try {
      const res = await fetch(`${API_BASE}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emailText }),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Server error: ${res.status} - ${text}`);
      }
      const data = await res.json();
      setManualResult(data);
    } catch (err) {
      setError(
        err.message?.includes("Failed to fetch")
          ? "Cannot connect to backend. Make sure server is running on port 4000."
          : err.message
      );
    } finally {
      setManualLoading(false);
    }
  }

  useEffect(() => {
    if (!realtimeOn) return;
    const t = setInterval(() => {
      if (me.email) scanInbox();
    }, 30000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realtimeOn, me.email]);

  function formatTime(d) {
    if (!d) return "—";
    try {
      return new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(d);
    } catch {
      return String(d);
    }
  }

  const nav = [
    { id: "dashboard", label: "Dashboard" },
    { id: "inbox", label: "Scan Inbox" },
    { id: "manual", label: "Manual Scan" },
  ];

  const visibleEmails = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (inboxResults || []).filter((e) => {
      if (riskFilter !== "All" && e.risk !== riskFilter) return false;
      if (!s) return true;
      return (
        String(e.sender || "").toLowerCase().includes(s) ||
        String(e.subject || "").toLowerCase().includes(s) ||
        String(e.explanation || "").toLowerCase().includes(s)
      );
    });
  }, [inboxResults, riskFilter, search]);

  const riskCounts = useMemo(() => {
    const c = { High: 0, Medium: 0, Low: 0 };
    for (const e of inboxResults || []) {
      if (e?.risk === "High") c.High += 1;
      else if (e?.risk === "Medium") c.Medium += 1;
      else c.Low += 1;
    }
    return c;
  }, [inboxResults]);

  return (
    <div className="min-h-full">
      {/* Gradient header */}
      <div className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-r from-indigo-600 via-violet-600 to-cyan-500 dark:border-slate-800">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-white/15 ring-1 ring-white/25" />
            <div>
              <div className="text-lg font-semibold text-white">PhishGuard AI</div>
              <div className="text-sm text-white/80">AI-powered phishing detection for Gmail</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleDarkMode}
              className="rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/20 hover:bg-white/15"
            >
              {darkMode ? "Light" : "Dark"}
            </button>

            {me.email ? (
              <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm text-white ring-1 ring-white/20">
                <span className="hidden sm:inline">Logged in as</span>
                <span className="font-semibold">{me.email}</span>
                <button type="button" onClick={logout} className="ml-2 rounded-lg bg-white/15 px-2 py-1 text-xs font-semibold hover:bg-white/20">
                  Logout
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={loginWithGoogle}
                className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-soft hover:bg-slate-50"
              >
                Login with Google
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-6 py-6 md:grid-cols-[240px_1fr]">
        {/* Sidebar */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-3 shadow-soft dark:border-slate-800 dark:bg-slate-950/50">
          <div className="px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Navigation
          </div>
          <nav className="space-y-1">
            {nav.map((n) => {
              const active = n.id === activePage;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setActivePage(n.id)}
                  className={classNames(
                    "w-full rounded-xl px-3 py-2 text-left text-sm font-semibold transition",
                    active
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-900/40"
                  )}
                >
                  {n.label}
                </button>
              );
            })}
          </nav>

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/30 dark:text-slate-200">
            <div className="flex items-center justify-between">
              <div className="font-semibold">Real-time (demo)</div>
              <button
                type="button"
                onClick={() => setRealtimeOn((v) => !v)}
                className={classNames(
                  "rounded-lg px-2 py-1 text-xs font-semibold ring-1 ring-inset",
                  realtimeOn
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-900/60"
                    : "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-800"
                )}
              >
                {realtimeOn ? "ON" : "OFF"}
              </button>
            </div>
            <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Last scanned at: <span className="font-semibold">{formatTime(lastScannedAt)}</span>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={scanInbox}
                disabled={inboxLoading || !me.email}
                className="flex-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
              >
                {inboxLoading ? "Refreshing…" : "Auto-refresh now"}
              </button>
            </div>
          </div>
        </aside>

        {/* Main */}
        <main className="space-y-6">
          {error && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 shadow-soft dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
              <div className="font-semibold">Error</div>
              <div className="mt-1">{error}</div>
            </div>
          )}

          {activePage === "dashboard" && (
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-slate-950/50">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">Scanned emails</div>
                <div className="mt-2 text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">{inboxResults.length}</div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl bg-red-50 p-3 text-red-700 dark:bg-red-950/40 dark:text-red-200">
                    <div className="font-semibold">High</div>
                    <div className="mt-1 text-lg font-semibold tabular-nums">{riskCounts.High}</div>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-3 text-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
                    <div className="font-semibold">Medium</div>
                    <div className="mt-1 text-lg font-semibold tabular-nums">{riskCounts.Medium}</div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200">
                    <div className="font-semibold">Low</div>
                    <div className="mt-1 text-lg font-semibold tabular-nums">{riskCounts.Low}</div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-slate-950/50 lg:col-span-2">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">Risk distribution</div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Simple bar chart (no libraries)</div>
                  </div>
                  <button
                    type="button"
                    onClick={scanInbox}
                    disabled={inboxLoading || !me.email}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
                  >
                    {inboxLoading ? <Spinner /> : null}
                    Scan inbox
                  </button>
                </div>

                <div className="mt-6 space-y-3">
                  {[
                    { label: "High", value: riskCounts.High, cls: "bg-red-500" },
                    { label: "Medium", value: riskCounts.Medium, cls: "bg-amber-500" },
                    { label: "Low", value: riskCounts.Low, cls: "bg-emerald-500" },
                  ].map((row) => {
                    const max = Math.max(1, inboxResults.length);
                    const w = Math.round((row.value / max) * 100);
                    return (
                      <div key={row.label}>
                        <div className="mb-1 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                          <div className="font-semibold">{row.label}</div>
                          <div className="tabular-nums">{row.value}</div>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-900">
                          <div className={classNames("h-2 rounded-full", row.cls)} style={{ width: `${w}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {activePage === "inbox" && (
            <section className="space-y-4">
              <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-slate-950/50 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">Email dashboard</div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Filter by risk and search across scanned emails.</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search sender, subject, explanation…"
                    className="w-64 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-800 dark:bg-slate-950/50 dark:text-white"
                  />
                  <select
                    value={riskFilter}
                    onChange={(e) => setRiskFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none dark:border-slate-800 dark:bg-slate-950/50 dark:text-white"
                  >
                    <option>All</option>
                    <option>High</option>
                    <option>Medium</option>
                    <option>Low</option>
                  </select>
                  <button
                    type="button"
                    onClick={scanInbox}
                    disabled={!me.email || inboxLoading}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
                  >
                    {inboxLoading ? <Spinner /> : null}
                    {inboxLoading ? "Scanning…" : "Scan inbox"}
                  </button>
                </div>
              </div>

              {!me.email && (
                <EmptyState
                  title="Login required"
                  subtitle="For security, scanning inbox requires Google authentication."
                  action={
                    <button
                      type="button"
                      onClick={loginWithGoogle}
                      className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                    >
                      Login with Google
                    </button>
                  }
                />
              )}

              {me.email && !inboxLoading && visibleEmails.length === 0 && (
                <EmptyState
                  title="No emails to show"
                  subtitle="Scan your inbox to populate the dashboard, then filter by risk level or search."
                  action={
                    <button
                      type="button"
                      onClick={scanInbox}
                      className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                    >
                      Scan inbox
                    </button>
                  }
                />
              )}

              {visibleEmails.length > 0 && (
                <div className="grid grid-cols-1 gap-4">
                  {visibleEmails.map((e, idx) => (
                    <div
                      key={`${e.sender}-${e.subject}-${idx}`}
                      className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lg dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <RiskBadge risk={e.risk} />
                            <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">{e.subject || "(No subject)"}</div>
                          </div>
                          <div className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{e.sender || "(Unknown sender)"}</div>
                        </div>
                        <div className="flex items-center gap-4">
                          <ScorePill score={Number(e.riskScore || 0)} />
                        </div>
                      </div>

                      <div className="mt-4 text-sm text-slate-700 dark:text-slate-200">{e.snippet || "No preview available."}</div>

                      {e.explanation && (
                        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-900/30 dark:text-slate-200">
                          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">AI explanation</div>
                          <div className="mt-1 leading-relaxed">{e.explanation}</div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {activePage === "manual" && (
            <section className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-slate-950/50">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">Manual scan</div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Paste suspicious content (subject + body) to analyze.</div>
                  </div>
                  <button
                    type="button"
                    onClick={analyzeManual}
                    disabled={manualLoading}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
                  >
                    {manualLoading ? <Spinner /> : null}
                    {manualLoading ? "Analyzing…" : "Analyze"}
                  </button>
                </div>

                <textarea
                  value={emailText}
                  onChange={(e) => setEmailText(e.target.value)}
                  rows={10}
                  placeholder="Paste email content here…"
                  className="mt-4 w-full rounded-2xl border border-slate-200 bg-white p-4 font-mono text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-800 dark:bg-slate-950/50 dark:text-white"
                />
              </div>

              {!manualResult && <EmptyState title="Ready when you are" subtitle="Run a manual scan to see AI scoring and explanation." />}

              {manualResult && <ResultCard result={manualResult} />}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}