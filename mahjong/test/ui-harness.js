// Run the whole app in Node with a minimal fake page, play a few turns, and print what the coach says.
//   node test/ui-harness.js [guobiao|hongkong|basic] [turns]
// Useful to read the coach's explanations and as a smoke test of the play screen (any error is printed).
const path = require('path'), fs = require('fs'), vm = require('vm');
const rules = process.argv[2] || 'guobiao', turns = +(process.argv[3] || 4);

// --- a tiny fake DOM: elements are objects with innerHTML; events go to registered handlers ---
const handlers = {};
const els = {};
const el = (id) => (els[id] = els[id] || { id, innerHTML: '', hidden: false, style: {}, dataset: {}, className: '', classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0, bottom: 0 }), offsetWidth: 0, offsetHeight: 0 });
const storage = {};
const window = {
  MJ: undefined, innerWidth: 1200, innerHeight: 900,
  addEventListener: (t, f) => { (handlers['w' + t] = handlers['w' + t] || []).push(f); },
  scrollTo() {},
};
const context = {
  window, console, setTimeout, clearTimeout, Promise, Math, JSON, Date, Map, Set, Array, Object, Number, String, Float64Array, Int8Array, Uint8Array,
  location: { hash: '#play' },
  localStorage: { getItem: (k) => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: (k) => { delete storage[k]; } },
  document: {
    getElementById: el, querySelector: () => null, querySelectorAll: () => [], activeElement: null,
    documentElement: { classList: { toggle() {} }, dataset: {} },
    addEventListener: (t, f) => { (handlers[t] = handlers[t] || []).push(f); },
  },
  fetch: async () => { throw new Error('offline'); },
  speechSynthesis: undefined, navigator: {},
};
context.globalThis = context;
window.document = context.document;
vm.createContext(context);
// settings: chosen rules, coach shows its suggestion right away
storage['mj.store'] = JSON.stringify({ sections: { settings: { t: 1, data: { rules, coachMode: 'show', speed: 'fast' } } }, account: null });

const order = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/js\/[a-z0-9-]+\.js/g);
for (const f of order) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), context, { filename: f });

const text = (html) => html.replace(/<rt>[^<]*<\/rt>/g, '').replace(/<span class="gloss">[^<]*<\/span>/g, '').replace(/<li>/g, '\n  • ').replace(/<\/(p|h3|li)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\n\s*\n+/g, '\n').trim();
const click = (dataset) => { for (const f of handlers.click || []) f({ target: { closest: (sel) => (sel === '[data-act]' ? { dataset, disabled: false } : null) }, preventDefault() {} }); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let shown = 0;
  for (let i = 0; i < 400 && shown < turns; i++) {
    await sleep(50);
    const html = els.app.innerHTML;
    if (html.includes('class="overlay"')) { click({ act: 'nexthand' }); continue; }
    const claim = html.includes('data-act="c-pass"');
    const turn = html.includes('data-act="discard"');
    if (!claim && !turn) continue;
    const coach = html.slice(html.indexOf('<aside class="coach">'), html.indexOf('</aside>'));
    const why = coach.indexOf('<h3>');
    console.log(`\n=== ${claim ? 'claim decision' : 'your turn'} ===\n` + text(coach.slice(coach.indexOf('coach-big') - 10, coach.indexOf('牌局记录') > 0 ? coach.indexOf('<h3>', why + 1) > 0 ? coach.lastIndexOf('<h3>') : undefined : undefined)).split('\n').filter((l) => !/^打\s|^\d|^向听|^进张|^目标|^危险$/.test(l.trim())).join('\n'));
    shown++;
    if (claim) click({ act: 'c-pass' });
    else {
      // discard a different tile from the suggestion now and then, to see the review
      const picks = [...html.matchAll(/data-act="pick" data-i="(\d+)"/g)].map((m) => m[1]);
      const i2 = shown % 2 ? picks[0] : picks[picks.length - 1];
      click({ act: 'pick', i: i2, t: '0' }); click({ act: 'pick', i: i2, t: '0' });
    }
  }
  await sleep(300);
  const coach = els.app.innerHTML.slice(els.app.innerHTML.indexOf('<aside class="coach">'));
  const fb = coach.indexOf('class="feedback"');
  if (fb > 0) console.log('\n=== review ===\n' + text(coach.slice(fb - 20, coach.indexOf('</ul>', fb))));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
