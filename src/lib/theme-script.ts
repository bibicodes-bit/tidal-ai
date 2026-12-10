/** Theme constants shared by the server layout and the client theme store. */
export type ThemePref = "dark" | "light" | "system";

export const THEME_STORAGE_KEY = "tidal-theme";
export const DEFAULT_THEME: ThemePref = "dark";

/**
 * Runs in <head> before first paint so the page never flashes the wrong theme.
 * Kept as a string because it executes before React loads.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem("${THEME_STORAGE_KEY}")||"${DEFAULT_THEME}";var r=p==="system"?(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):p;var d=document.documentElement;d.dataset.theme=r;d.style.colorScheme=r}catch(e){}})();`;

export const ENTRY_STORAGE_KEY = "tidal-entry";

/** Paths that never show the first-visit welcome gate. */
export const ENTRY_EXEMPT_PATH = "^/(login|reset-password|welcome|api)(/|$)";

/**
 * Before first paint: if this device hasn't passed the welcome screen yet,
 * mark <html> so CSS covers the page with the ocean until the gate renders.
 */
export const ENTRY_INIT_SCRIPT = `(function(){try{if(!localStorage.getItem("${ENTRY_STORAGE_KEY}")&&!new RegExp("${ENTRY_EXEMPT_PATH}").test(location.pathname))document.documentElement.dataset.entry="pending"}catch(e){}})();`;
