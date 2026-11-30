// Integration test for api/sync.php and js/sync.js.
// Start a PHP server on a throwaway copy of the site first, e.g.:
//   cp -r . /tmp/mj && php -S 127.0.0.1:8765 -t /tmp/mj
// then:  SYNC_BASE=http://127.0.0.1:8765/ node test/sync.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const BASE = process.env.SYNC_BASE || 'http://127.0.0.1:8765/';
const API = BASE + 'api/sync.php';
const user = 'test' + Date.now().toString(36);

async function post(body) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}

/** A fake browser running js/sync.js, with its own localStorage. */
function device() {
  const storage = new Map();
  const ctx = {
    MJ: {},
    console, JSON, Date, Math, Promise, Set, Map, Object, Error, setTimeout, clearTimeout,
    location: { protocol: 'http:' },
    document: { addEventListener() {}, visibilityState: 'visible' },
    localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)) },
    fetch: (u, o) => fetch(new URL(u, BASE), o),
  };
  ctx.window = ctx;
  ctx.window.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/sync.js'), 'utf8'), ctx);
  const remote = [];
  ctx.MJ.Store.onRemote((names) => remote.push(...names));
  return { Store: ctx.MJ.Store, remote, storage };
}

(async () => {
  // ---- raw API ----
  assert.strictEqual((await (await fetch(API)).json()).ok, true, 'GET ping');
  assert.strictEqual((await post({ action: 'register', user, pin: '12' })).body.error, 'bad_pin_format');
  assert.strictEqual((await post({ action: 'login', user, pin: '1234' })).status, 404, 'login before register');
  const reg = await post({ action: 'register', user, pin: '1234' });
  assert.strictEqual(reg.status, 200); assert.ok(reg.body.token);
  assert.strictEqual((await post({ action: 'register', user, pin: '9999' })).status, 409, 'duplicate register');
  assert.strictEqual((await post({ action: 'login', user, pin: '0000' })).status, 401, 'wrong pin');
  const login = await post({ action: 'login', user: user.toUpperCase(), pin: '1234' });
  assert.strictEqual(login.status, 200, 'usernames are case-insensitive');
  const token = login.body.token;

  let r = await post({ action: 'sync', user, token, sections: { settings: { t: 100, data: { a: 1 } }, junk: { t: 1, data: 1 } } });
  assert.deepStrictEqual(r.body.sections, { settings: { t: 100, data: { a: 1 } } }, 'stores known sections only');
  r = await post({ action: 'sync', user, token, sections: { settings: { t: 50, data: { a: 'old' } } } });
  assert.strictEqual(r.body.sections.settings.data.a, 1, 'older copy is ignored');
  r = await post({ action: 'sync', user, token, sections: { settings: { t: 200, data: { a: 2 } } } });
  assert.strictEqual(r.body.sections.settings.data.a, 2, 'newer copy wins');
  assert.strictEqual((await post({ action: 'sync', user, token: 'nope', sections: {} })).status, 401, 'bad token');
  await post({ action: 'logout', user, token });
  assert.strictEqual((await post({ action: 'sync', user, token, sections: {} })).status, 401, 'token revoked by logout');

  // data files print nothing when opened directly
  const dataDir = process.env.SYNC_DATA_DIR;
  if (dataDir) {
    const f = fs.readdirSync(dataDir).find((x) => x.endsWith('.php'));
    const direct = await (await fetch(BASE + 'api/data/' + f)).text();
    assert.strictEqual(direct, '', 'data file is not readable over HTTP');
  }

  // lockout after 10 wrong PINs
  const lockUser = user + 'l';
  await post({ action: 'register', user: lockUser, pin: '4321' });
  for (let i = 0; i < 10; i++) await post({ action: 'login', user: lockUser, pin: '0000' });
  const locked = await post({ action: 'login', user: lockUser, pin: '4321' });
  assert.strictEqual(locked.status, 429, 'locked even with the right PIN');
  assert.ok(locked.body.retryAfter > 0);
  console.log('API: ok');

  // ---- two devices through js/sync.js ----
  const pc = device();
  pc.Store.set('settings', { pinyin: false });
  pc.Store.set('progress', { tiles: true });
  await pc.Store.login(user, '1234', false);
  assert.strictEqual(pc.Store.status, 'synced');

  const phone = device();
  phone.Store.set('settings', { pinyin: true }); // older local change on the phone…
  await new Promise((res) => setTimeout(res, 5));
  pc.Store.set('settings', { pinyin: false, speed: 'fast' }); // …newer change on the PC
  await pc.Store.syncNow();
  await phone.Store.login(user, '1234', false);
  assert.deepStrictEqual(phone.Store.get('settings'), { pinyin: false, speed: 'fast' }, 'phone got newer PC settings');
  assert.deepStrictEqual(phone.Store.get('progress'), { tiles: true });
  assert.ok(phone.remote.includes('settings') && phone.remote.includes('progress'), 'phone UI told about remote changes');

  phone.Store.set('match', { match: { handNo: 3 }, game: null, resume: null });
  await phone.Store.syncNow();
  await pc.Store.syncNow();
  assert.deepStrictEqual(pc.Store.get('match').match, { handNo: 3 }, 'PC picks up the phone game');
  assert.ok(pc.remote.includes('match'));

  // signed-out session: a revoked token signs the device out without losing local data
  await phone.Store.logout();
  assert.strictEqual(phone.Store.account, null);
  assert.deepStrictEqual(phone.Store.get('progress'), { tiles: true }, 'data stays after sign-out');

  // a device that was offline keeps changes and pushes them later
  const tablet = device();
  await tablet.Store.login(user, '1234', false);
  tablet.Store.set('progress', { tiles: true, sets: true });
  await tablet.Store.syncNow();
  await pc.Store.syncNow();
  assert.deepStrictEqual(pc.Store.get('progress'), { tiles: true, sets: true });
  console.log('Store (3 devices): ok');
})().catch((e) => { console.error(e); process.exit(1); });
