export const THEME_STORAGE_KEY = "phloton-theme";

export const THEME_INIT_SCRIPT = [
  "(function () {",
  "  var dark = window.matchMedia('(prefers-color-scheme: dark)').matches;",
  "  try {",
  "    var saved = localStorage.getItem(" + JSON.stringify(THEME_STORAGE_KEY) + ");",
  "    if (saved === 'light' || saved === 'dark') dark = saved === 'dark';",
  "  } catch {}",
  "  document.documentElement.classList.toggle('dark', dark);",
  "})();",
].join("\n");
