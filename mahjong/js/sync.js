/* Store: keeps the app's data (settings, progress, match) in the browser and, when signed in,
 * syncs it with api/sync.php on your website. Each section carries a timestamp "t";
 * on sync the newer copy of each section wins.
 */
(function () {
  const MJ = window.MJ;
  const KEY = 'mj.store';
  const API = 'api/sync.php';
  const PUSH_DELAY = 2000;

  function readJSON(key) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  let state = readJSON(KEY) || { sections: {}, account: null };
  if (!state.sections) state.sections = {};
  // carry over data saved by the earlier version of the app
  for (const [name, old] of [['settings', 'mj.settings'], ['progress', 'mj.progress']]) {
    if (!state.sections[name]) { const v = readJSON(old); if (v) state.sections[name] = { t: 1, data: v }; }
  }
  function saveLocal() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ }
  }

  const dirty = new Set(Object.keys(state.dirty || {}));
  const remoteListeners = [];
  const statusListeners = [];
  let status = state.account ? 'idle' : 'off';
  let pushTimer = null;
  let inflight = null;

  function setStatus(s, detail) {
    status = s;
    for (const fn of statusListeners) fn(s, detail);
  }

  async function call(body, keepalive) {
    let res;
    try {
      res = await fetch(API, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), cache: 'no-store', keepalive: !!keepalive,
      });
    } catch (e) {
      const err = new Error('offline'); err.code = 'offline'; throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* not JSON: sync.php missing or PHP not running */ }
    if (!data) { const err = new Error('unavailable'); err.code = 'unavailable'; throw err; }
    if (!res.ok) { const err = new Error(data.error || 'error'); err.code = data.error || 'error'; err.data = data; throw err; }
    return data;
  }

  /** Take sections from the server where they are newer; returns the names that changed locally. */
  function mergeIn(serverSections) {
    const changed = [];
    for (const [name, s] of Object.entries(serverSections || {})) {
      const local = state.sections[name];
      if (!local || s.t > local.t) { state.sections[name] = s; dirty.delete(name); changed.push(name); }
      else if (local.t > s.t) dirty.add(name);
    }
    for (const name of Object.keys(state.sections)) if (!(serverSections || {})[name]) dirty.add(name);
    persistDirty();
    if (changed.length) for (const fn of remoteListeners) fn(changed);
    return changed;
  }

  function persistDirty() {
    state.dirty = Object.fromEntries([...dirty].map((n) => [n, 1]));
    saveLocal();
  }

  async function sync(keepalive) {
    if (!state.account) return;
    if (inflight) { schedulePush(); return inflight; }
    const sent = {};
    for (const name of dirty) if (state.sections[name]) sent[name] = state.sections[name];
    setStatus('syncing');
    inflight = (async () => {
      try {
        const res = await call({ action: 'sync', user: state.account.user, token: state.account.token, sections: sent }, keepalive);
        // sections edited again while the request was running stay dirty
        for (const [name, s] of Object.entries(sent)) if (state.sections[name] && state.sections[name].t === s.t) dirty.delete(name);
        mergeIn(res.sections);
        setStatus(dirty.size ? 'idle' : 'synced');
        if (dirty.size) schedulePush();
      } catch (e) {
        if (e.code === 'bad_token' || e.code === 'no_user') {
          state.account = null; saveLocal();
          setStatus('off', 'signed_out');
        } else {
          setStatus(e.code === 'offline' ? 'offline' : 'error', e.code);
        }
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  }

  function schedulePush() {
    if (!state.account || pushTimer) return;
    pushTimer = setTimeout(() => { pushTimer = null; sync(); }, PUSH_DELAY);
  }

  const Store = {
    get(name) { const s = state.sections[name]; return s ? s.data : undefined; },
    set(name, data) {
      state.sections[name] = { t: Date.now(), data };
      dirty.add(name);
      persistDirty();
      schedulePush();
    },
    get account() { return state.account ? state.account.user : null; },
    get status() { return status; },
    onRemote(fn) { remoteListeners.push(fn); },
    onStatus(fn) { statusListeners.push(fn); },

    /** Is api/sync.php reachable from this page? */
    async available() {
      if (location.protocol === 'file:') return false;
      try {
        const r = await fetch(API, { cache: 'no-store' });
        const d = await r.json();
        return !!(d && d.ok);
      } catch (e) { return false; }
    },

    async login(user, pin, create) {
      const res = await call({ action: create ? 'register' : 'login', user: user.trim().toLowerCase(), pin });
      state.account = { user: user.trim().toLowerCase(), token: res.token };
      saveLocal();
      mergeIn(res.sections);
      setStatus('idle');
      await sync();
    },

    async logout() {
      const acct = state.account;
      if (dirty.size) await sync();
      state.account = null;
      saveLocal();
      setStatus('off');
      if (acct) call({ action: 'logout', user: acct.user, token: acct.token }).catch(() => {});
    },

    syncNow() { return sync(); },
  };

  // Pull when you come back to the app; push before it goes to the background.
  document.addEventListener('visibilitychange', () => {
    if (!state.account) return;
    if (document.visibilityState === 'visible') sync();
    else if (dirty.size) { clearTimeout(pushTimer); pushTimer = null; sync(true); }
  });
  window.addEventListener('online', () => { if (state.account) sync(); });

  MJ.Store = Store;
  MJ.Store.start = () => { if (state.account) sync(); };
})();
