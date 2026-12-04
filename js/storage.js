// localStorage wrapper that never throws (private mode, sandboxed frames, etc).
export function createStorage(scope = globalThis) {
  function ls() {
    try { return scope.localStorage || null; } catch { return null; }
  }
  return {
    get(key, fallback) {
      try {
        const raw = ls()?.getItem('geloina:' + key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch { return fallback; }
    },
    set(key, value) {
      try { ls()?.setItem('geloina:' + key, JSON.stringify(value)); } catch { /* ignore */ }
    },
    // Keys (without the 'geloina:' prefix) that start with `prefix`.
    keys(prefix = '') {
      try {
        const store = ls(), out = [];
        for (let i = 0; i < (store?.length || 0); i++) {
          const k = store.key(i);
          if (k?.startsWith('geloina:' + prefix)) out.push(k.slice(8));
        }
        return out;
      } catch { return []; }
    },
    remove(key) {
      try { ls()?.removeItem('geloina:' + key); } catch { /* ignore */ }
    },
  };
}

export const storage = createStorage();
