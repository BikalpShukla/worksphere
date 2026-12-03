"use client";
import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
type Theme = "light" | "dark";
const storageKey = "worksphere-theme";
const themeEvent = "worksphere-theme-change";
function getTheme(): Theme {
  return document.documentElement.dataset.theme === "dark"
    ? "dark"
    : "light";
}
function getServerTheme(): Theme {
  return "light";
}
function subscribe(callback: () => void) {
  function restoreTheme() {
    try {
      const saved = localStorage.getItem(storageKey);
      document.documentElement.dataset.theme =
        saved === "dark" ? "dark" : "light";
    } catch {
      // Theme remains usable when storage is unavailable.
    }
    callback();
  }
  window.addEventListener(themeEvent, callback);
  window.addEventListener("storage", restoreTheme);
  restoreTheme();
  return () => {
    window.removeEventListener(themeEvent, callback);
    window.removeEventListener("storage", restoreTheme);
  };
}
export function ThemeToggle() {
  const theme = useSyncExternalStore(
    subscribe,
    getTheme,
    getServerTheme
  );
  function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Theme switching does not depend on persistent storage.
    }
    window.dispatchEvent(new Event(themeEvent));
  }
  return (
    <button
      type="button"
      aria-label={
        theme === "dark"
          ? "Switch to light mode"
          : "Switch to dark mode"
      }
      title={
        theme === "dark"
          ? "Switch to light mode"
          : "Switch to dark mode"
      }
      onClick={toggleTheme}
      className="ws-theme-toggle"
    >
      {theme === "dark" ? (
        <Sun size={19} aria-hidden="true" />
      ) : (
        <Moon size={19} aria-hidden="true" />
      )}
    </button>
  );
}
