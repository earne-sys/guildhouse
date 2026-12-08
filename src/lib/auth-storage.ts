// On the web, the browser's own localStorage keeps the session. During static
// rendering there is no window, so fall back to a throwaway in-memory store.
const memory = new Map<string, string>();
const fallback = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
  removeItem: (key: string) => void memory.delete(key),
};

export const authStorage = typeof window !== 'undefined' && window.localStorage ? window.localStorage : fallback;
