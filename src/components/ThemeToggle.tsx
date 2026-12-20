"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Moon, Sun } from "lucide-react";
import { THEME_STORAGE_KEY } from "@/lib/theme";

export default function ThemeToggle() {
  const [dark, setDark] = useState(false);
  const activeTransition = useRef<ViewTransition | null>(null);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    const syncTheme = () => {
      let next = preference.matches;
      try {
        const saved = localStorage.getItem(THEME_STORAGE_KEY);
        if (saved === "light" || saved === "dark") next = saved === "dark";
      } catch {
        // Theme selection still works when local storage is unavailable.
      }
      document.documentElement.classList.toggle("dark", next);
      setDark(next);
    };

    syncTheme();
    preference.addEventListener("change", syncTheme);
    window.addEventListener("storage", syncTheme);
    return () => {
      preference.removeEventListener("change", syncTheme);
      window.removeEventListener("storage", syncTheme);
    };
  }, []);

  function applyTheme(next: boolean) {
    document.documentElement.classList.toggle("dark", next);
    setDark(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // A session-only selection remains usable.
    }
  }

  function switchTheme(event: MouseEvent<HTMLButtonElement>) {
    if (activeTransition.current) return;

    const root = document.documentElement;
    const next = !root.classList.contains("dark");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion || typeof document.startViewTransition !== "function" ||
        typeof CSS.registerProperty !== "function") {
      applyTheme(next);
      return;
    }

    const button = event.currentTarget.getBoundingClientRect();
    const x = button.left + button.width / 2;
    const y = button.top + button.height / 2;
    // The ink must reach the most distant viewport corner, including its
    // feathered edge, so the reveal finishes without a visible seam.
    const radius = Math.ceil(Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    )) + 24;

    root.style.setProperty("--theme-ink-x", x + "px");
    root.style.setProperty("--theme-ink-y", y + "px");
    root.style.setProperty("--theme-ink-end", radius + "px");
    root.classList.add("theme-ink-transition");

    function finishTransition() {
      root.classList.remove("theme-ink-transition");
      root.style.removeProperty("--theme-ink-x");
      root.style.removeProperty("--theme-ink-y");
      root.style.removeProperty("--theme-ink-end");
      activeTransition.current = null;
    }

    try {
      const transition = document.startViewTransition(() => {
        flushSync(() => applyTheme(next));
      });
      activeTransition.current = transition;
      // A browser may skip a transition if its page becomes hidden.
      void transition.ready.catch(() => {});
      void transition.finished.then(finishTransition, finishTransition);
    } catch {
      finishTransition();
      applyTheme(next);
    }
  }

  const label = dark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <button
      type="button"
      onClick={switchTheme}
      aria-label={label}
      title={label}
      aria-pressed={dark}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-navy-100 bg-surface text-navy-800 transition hover:bg-navy-50"
    >
      {dark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}
