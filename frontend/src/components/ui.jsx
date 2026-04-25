import { useEffect, useMemo, useState } from "react";

export function classNames(...xs) {
  return xs.filter(Boolean).join(" ");
}

export function Spinner({ className }) {
  return (
    <div
      className={classNames(
        "h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900 dark:border-slate-700 dark:border-t-white",
        className
      )}
      aria-label="Loading"
      role="status"
    />
  );
}

export function RiskBadge({ risk }) {
  const cfg = useMemo(() => {
    switch (risk) {
      case "High":
        return { text: "High", cls: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950/40 dark:text-red-200 dark:ring-red-900/60" };
      case "Medium":
        return { text: "Medium", cls: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900/60" };
      default:
        return { text: "Low", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:ring-emerald-900/60" };
    }
  }, [risk]);

  return (
    <span className={classNames("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", cfg.cls)}>
      {cfg.text}
    </span>
  );
}

export function ScorePill({ score }) {
  const c =
    score >= 70
      ? "text-red-600 dark:text-red-300"
      : score >= 40
        ? "text-amber-600 dark:text-amber-300"
        : "text-emerald-700 dark:text-emerald-300";

  return (
    <div className="flex items-center gap-2">
      <div className={classNames("text-sm font-semibold tabular-nums", c)}>{score}</div>
      <div className="text-xs text-slate-500 dark:text-slate-400">/100</div>
    </div>
  );
}

export function EmptyState({ title, subtitle, action }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-soft dark:border-slate-800 dark:bg-slate-950/50">
      <div className="mx-auto mb-3 h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400" />
      <div className="text-base font-semibold text-slate-900 dark:text-white">{title}</div>
      {subtitle && <div className="mt-1 text-sm text-slate-600 dark:text-slate-300">{subtitle}</div>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function useDarkMode() {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("darkMode");
    const isOn = saved === "1";
    setEnabled(isOn);
    document.documentElement.classList.toggle("dark", isOn);
  }, []);

  function toggle() {
    setEnabled((prev) => {
      const next = !prev;
      localStorage.setItem("darkMode", next ? "1" : "0");
      document.documentElement.classList.toggle("dark", next);
      return next;
    });
  }

  return { enabled, toggle };
}

