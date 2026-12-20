"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { THEME_STORAGE_KEY } from "@/lib/theme";

export default function ThemeToggle() {
  const [dark, setDark] = useState(false);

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

  function switchTheme() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    setDark(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // A session-only selection remains usable.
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
