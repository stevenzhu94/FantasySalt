/** Which site's tab "Find your league" opens on (Sleeper when unset). */
export const SOURCE_KEY = "fantasysalt:source";

/** localStorage that fails quietly, so the app still works where storage is blocked. */
export const storage = {
  get(key: string) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key: string, value: string | null) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch { /* storage unavailable; the app still works without it */ }
  },
};
