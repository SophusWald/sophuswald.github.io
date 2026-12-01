/* UI: router, views (home, lessons, play, words, prefs), quizzes and the game table. */
(function () {
  const MJ = window.MJ;
  const app = document.getElementById('app');

  // ---------------- storage & settings (MJ.Store keeps them locally and syncs when signed in) ----------------
  const Store = MJ.Store;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const DEFAULTS = { showEn: false, pinyin: true, tileNames: false, coach: true, coachMode: 'think', speak: true, callouts: false, speed: 'normal', rules: 'basic' };
  const rulesOf = (id) => MJ.RULESETS[id] || MJ.RULESETS.basic;
  const isGameTerm = (k) => k.startsWith('gb_') || k.startsWith('hk_');
  const settings = Object.assign({}, DEFAULTS, Store.get('settings') || {});
  const progress = Object.assign({}, Store.get('progress') || {});
  function applySettings() {
    document.documentElement.classList.toggle('show-en', settings.showEn);
    document.documentElement.classList.toggle('no-pinyin', !settings.pinyin);
  }
  function saveSettings() { Store.set('settings', clone(settings)); applySettings(); }
  function saveProgress() { Store.set('progress', clone(progress)); }
  const lessonsDone = () => MJ.LESSONS.filter((l) => progress[l.id]).length;
  function recordStat(gen, ok) {
    const stats = (progress.stats = progress.stats || {});
    const st = (stats[gen] = stats[gen] || { right: 0, total: 0 });
    st.total++;
    if (ok) st.right++;
    saveProgress();
  }
  applySettings();

  // ---------------- helpers ----------------
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const svgCache = Array.from({ length: 34 }, (_, t) => MJ.tileSVG(t));

  function termHTML(zh, py, en) {
    const short = en.split(' – ')[0];
    return `<span class="term" tabindex="0" role="button" data-zh="${esc(zh)}" data-py="${esc(py)}" data-en="${esc(en)}"><ruby>${zh}<rt>${py}</rt></ruby><span class="gloss">${esc(short)}</span></span>`;
  }
  function term(key) {
    const t = MJ.TERMS[key];
    if (!t) return key;
    return termHTML(t.zh, t.py, t.en);
  }
  function tileTerm(t) {
    const n = MJ.tileName(t);
    return termHTML(n.zh, n.py, n.en);
  }
  function tileHTML(t, { size = '', cls = '', btn = false, attrs = '', label } = {}) {
    const n = MJ.tileName(t);
    const showLabel = label === undefined ? settings.tileNames : label;
    const tag = btn ? 'button' : 'span';
    const extra = btn ? ' type="button"' : ' tabindex="0" role="button"';
    return `<${tag}${extra} class="tile ${size} ${cls}" data-t="${t}" aria-label="${esc(n.zh + ' ' + n.py + ', ' + n.en)}" ${attrs}>${svgCache[t]}${showLabel ? `<span class="tl">${n.zh}</span>` : ''}</${tag}>`;
  }
  const backHTML = (size = '') => `<span class="tile back ${size}" aria-hidden="true"></span>`;
  const tilesRow = (tiles, opts) => tiles.map((t) => tileHTML(t, opts)).join('');

  function rich(str) {
    return str
      .replace(/\[\[(\w+)\]\]/g, (_, k) => term(k))
      .replace(/\{\{zh:([^|}]+)\|([^|}]+)\|([^}]+)\}\}/g, (_, a, b, c) => termHTML(a, b, c))
      .replace(/\{\{tiles:([^}]+)\}\}/g, (_, spec) =>
        `<span class="tilerow">${spec.split('|').map((g) => `<span class="tgroup">${g.split(',').map((n) => tileHTML(+n, { size: 'sm' })).join('')}</span>`).join('')}</span>`);
  }

  function btnLabel(zh, py, en) {
    return `<span class="b-zh">${zh}</span><span class="b-py">${py}</span>${en ? `<span class="b-en">${esc(en)}</span>` : ''}`;
  }

  // ---------------- speech ----------------
  let zhVoice = null;
  function pickVoice() {
    try {
      const vs = speechSynthesis.getVoices();
      zhVoice = vs.find((v) => /zh[-_]CN/i.test(v.lang)) || vs.find((v) => /^zh/i.test(v.lang)) || null;
    } catch (e) { zhVoice = null; }
  }
  if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function speak(text, force) {
    if (!(force || settings.speak) || !('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(text.replace(/[？?！!]/g, ''));
      u.lang = 'zh-CN';
      if (zhVoice) u.voice = zhVoice;
      u.rate = 0.85;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch (e) { /* no speech */ }
  }

  // ---------------- tooltip ----------------
  const tip = document.getElementById('tip');
  let tipFor = null;
  function showTip(el, html) {
    tip.innerHTML = html;
    tip.hidden = false;
    tipFor = el;
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2;
    x = Math.max(8, Math.min(window.innerWidth - tw - 8, x));
    let y = r.bottom + 8;
    if (y + th > window.innerHeight - 8) y = r.top - th - 8;
    tip.style.left = x + 'px';
    tip.style.top = Math.max(8, y) + 'px';
  }
  function hideTip() { tip.hidden = true; tipFor = null; }
  window.addEventListener('scroll', hideTip, { passive: true });
  window.addEventListener('resize', hideTip);

  function tipForTerm(el) {
    const { zh, py, en } = el.dataset;
    showTip(el, `<div class="tip-zh">${zh}</div><div class="tip-py">${py}</div><div class="tip-en">${esc(en)}</div>`);
    speak(zh);
  }
  function tipForTile(el) {
    const t = +el.dataset.t;
    const n = MJ.tileName(t);
    const alias = n.alias ? `<div class="tip-alias">${n.alias.zh} <i>${n.alias.py}</i></div>` : '';
    showTip(el, `<div class="tip-zh">${n.zh}</div><div class="tip-py">${n.py}</div><div class="tip-en">${esc(n.en)}</div>${alias}`);
    speak(n.zh);
  }

  // ---------------- router ----------------
  let view = 'home';
  function route() {
    hideTip();
    const h = (location.hash || '#home').slice(1);
    const dash = h.indexOf('-');
    const name = dash < 0 ? h : h.slice(0, dash);
    const arg = dash < 0 ? null : h.slice(dash + 1);
    view = ['home', 'lessons', 'lesson', 'play', 'words', 'prefs', 'fans'].includes(name) ? name : 'home';
    document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('on', a.dataset.v === view || (view === 'lesson' && a.dataset.v === 'lessons')));
    if (view === 'home') renderHome();
    else if (view === 'lessons') renderLessons();
    else if (view === 'lesson') openLesson(arg);
    else if (view === 'play') { if (!play.match) startMatch(Store.get('match')); renderPlay(); }
    else if (view === 'words') renderWords();
    else if (view === 'prefs') renderPrefs();
    else if (view === 'fans') renderFans(arg);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  // ---------------- home ----------------
  function renderHome() {
    const done = lessonsDone();
    const fan = [0, 13, 22, 27, 31, 32, 33].map((t, i) => tileHTML(t, { cls: 'fan-tile', attrs: `style="--i:${i}"`, label: false })).join('');
    app.innerHTML = `
      <section class="hero">
        <div class="hero-fan">${fan}</div>
        <h1 class="display">麻将学堂</h1>
        <p class="hero-py">májiàng xuétáng</p>
        <p class="lede">Learn mahjong and its Mandarin vocabulary. Tap any Chinese word or tile to see the English and hear it spoken.</p>
      </section>
      <section class="cards">
        <a class="card" href="#lessons">
          <span class="card-zh">学习</span><span class="card-py">xuéxí</span>
          <span class="card-title">Lessons</span>
          <span class="card-text">Tiles, sets, winning hands, waits, discards and scoring, each with practice questions.</span>
          <span class="card-meta">${done} / ${MJ.LESSONS.length} done</span>
        </a>
        <a class="card card-play" href="#play">
          <span class="card-zh">对局</span><span class="card-py">duìjú</span>
          <span class="card-title">Play</span>
          <span class="card-text">A full game against three computer players, with a coach that suggests discards and reviews your choices.</span>
          <span class="card-meta">${play.match ? 'Continue game · ' + rulesOf(play.match.rules.id).short.en : rulesOf(settings.rules).en}</span>
        </a>
        <a class="card" href="#words">
          <span class="card-zh">词汇</span><span class="card-py">cíhuì</span>
          <span class="card-title">Vocabulary</span>
          <span class="card-text">Every tile name and mahjong term, with pinyin and audio.</span>
          <span class="card-meta">${Object.keys(MJ.TERMS).filter((k) => !isGameTerm(k)).length + 34} words</span>
        </a>
      </section>
      <p class="note">Play with ${termHTML('基础规则', 'jīchǔ guīzé', 'basic rules')}, ${termHTML('港式', 'Gǎngshì', 'Hong Kong rules')} or ${termHTML('国标', 'guóbiāo', 'Chinese Official rules (MCR)')} scoring (136 tiles, no flowers) – choose in <a href="#prefs">Settings</a>, look up every pattern in the <a href="#fans">番 list</a>. A ${term('hangzhou')} mode with ${term('caishen')} comes once the house rules are known.</p>`;
  }

  // ---------------- lessons ----------------
  const LESSON_GROUPS = [
    { id: 'basics', zh: termHTML('基础', 'jīchǔ', 'basics'), en: 'The basics', intro: 'Tiles, hands and how a game goes. Basic scoring: every complete hand wins.' },
    { id: 'hongkong', zh: term('gangshi'), en: 'Hong Kong scoring', intro: 'You need 3 番 to win and points double as the 番 go up. Three levels – play a few games with these rules between them.' },
    { id: 'guobiao', zh: term('guobiao'), en: 'Chinese Official scoring', intro: 'The competition rules: 81 patterns, 8 番 to win, everything adds up. Three levels – play a few games with these rules between them.' },
    { id: 'preview', zh: termHTML('预告', 'yùgào', 'coming next'), en: 'Coming next', intro: '' },
  ];
  const LEVEL_TERM = { 1: 'rumen', 2: 'jinjie', 3: 'gaoji' };
  const levelChip = (l) => (l.level ? `<span class="level-chip lv${l.level}">${term(LEVEL_TERM[l.level])}</span>` : '');

  function renderLessons() {
    const num = new Map(MJ.LESSONS.map((l, i) => [l.id, i + 1]));
    app.innerHTML = `
      <h1 class="page-title">${term('xuexi')} <span class="sub">Lessons</span></h1>
      ${LESSON_GROUPS.map((g) => {
        const ls = MJ.LESSONS.filter((l) => (l.group || 'basics') === g.id);
        if (!ls.length) return '';
        const rulesBtn = MJ.RULESETS[g.id] ? `<button type="button" class="btn small-btn ghost" data-act="userules" data-v="${g.id}">Play with these rules →</button>` : '';
        return `<section class="lesson-group">
          <h2 class="lg-title">${g.zh} <span class="sub">${g.en}</span></h2>
          ${g.intro ? `<p class="small">${esc(g.intro)}</p>` : ''}
          <ol class="lesson-list">
          ${ls.map((l) => `
            <li><a class="lesson-item ${progress[l.id] ? 'done' : ''}" href="#lesson-${l.id}">
              <span class="li-num">${num.get(l.id)}</span>
              <span class="li-zh"><ruby>${l.zh}<rt>${l.py}</rt></ruby></span>
              <span class="li-en">${l.en} ${levelChip(l)}</span>
              <span class="li-state">${progress[l.id] ? 'Done' : l.steps.length + ' steps'}</span>
            </a></li>`).join('')}
          </ol>${rulesBtn}</section>`;
      }).join('')}`;
  }

  const lessonState = { id: null, step: 0, quiz: null, mcq: null };

  function openLesson(id) {
    const lesson = MJ.LESSONS.find((l) => l.id === id) || MJ.LESSONS[0];
    if (lessonState.id !== lesson.id) Object.assign(lessonState, { id: lesson.id, step: 0, quiz: null, mcq: null });
    renderLesson();
  }

  function renderLesson() {
    const idx = MJ.LESSONS.findIndex((l) => l.id === lessonState.id);
    const lesson = MJ.LESSONS[idx];
    const step = lesson.steps[lessonState.step];
    const last = lessonState.step === lesson.steps.length - 1;
    if (last && !progress[lesson.id]) { progress[lesson.id] = true; saveProgress(); }
    const next = MJ.LESSONS[idx + 1];
    app.innerHTML = `
      <div class="lesson">
        <a class="back" href="#lessons">← All lessons</a>
        <h1 class="page-title"><ruby>${lesson.zh}<rt>${lesson.py}</rt></ruby> <span class="sub">${lesson.en}</span> ${levelChip(lesson)}</h1>
        <nav class="steps" aria-label="Steps">
          ${lesson.steps.map((s, i) => `<button type="button" class="step ${i === lessonState.step ? 'on' : ''} ${i < lessonState.step ? 'seen' : ''}" data-act="step" data-i="${i}">${s.title}</button>`).join('')}
        </nav>
        <article class="step-body">
          <h2>${step.title}</h2>
          ${rich(step.body)}
          ${step.examples ? examplesHTML(step.examples) : ''}
          ${step.widget ? `<div id="widget" class="widget">${widgetHTML(step.widget)}</div>` : ''}
          ${last && lesson.rules && MJ.RULESETS[lesson.rules] ? `<p class="small">Try it out: <button type="button" class="btn small-btn ghost" data-act="userules" data-v="${lesson.rules}">Play a game with ${lesson.rules === 'hongkong' ? '港式' : '国标'} rules →</button></p>` : ''}
        </article>
        <div class="step-nav">
          ${lessonState.step > 0 ? `<button type="button" class="btn ghost" data-act="step" data-i="${lessonState.step - 1}">← Back</button>` : '<span></span>'}
          ${!last ? `<button type="button" class="btn primary" data-act="step" data-i="${lessonState.step + 1}">Next →</button>`
            : next ? `<a class="btn primary" href="#lesson-${next.id}">Next lesson: ${next.zh} →</a>`
            : `<a class="btn primary" href="#play">Play a game →</a>`}
        </div>
      </div>`;
  }

  function widgetHTML(w) {
    if (w.type === 'gallery') {
      return `<div class="gallery">${w.tiles.map((t) => {
        const n = MJ.tileName(t);
        return `<figure>${tileHTML(t, { size: 'lg', label: false })}<figcaption><b>${n.zh}</b><span>${n.py}</span><small>${esc(n.en)}</small></figcaption></figure>`;
      }).join('')}</div>`;
    }
    if (w.type === 'fantable' && w.rules) {
      const rs = MJ.RULESETS[w.rules];
      const rows = MJ.FAN_TABLES[w.rules].map((r) => `<tr><td>${term(r.key)}</td><td class="num">${rs.maxFan && r.fan >= rs.maxFan ? term('baopeng') : r.fan}</td><td class="en-col">${esc(MJ.TERMS[r.key].en)}</td></tr>`).join('');
      return `<div class="table-wrap"><table class="fan-table"><thead><tr><th>Pattern</th><th class="num">${term('fan')}</th><th class="en-col">Meaning</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    }
    if (w.type === 'fantable') {
      const rows = Object.entries(MJ.FAN).map(([k, v]) => `<tr><td>${term(k)}</td><td class="num">${v}</td><td class="en-col">${esc(MJ.TERMS[k].en)}</td></tr>`).join('');
      return `<div class="table-wrap"><table class="fan-table"><thead><tr><th>Pattern</th><th class="num">${term('fan')}</th><th class="en-col">Meaning</th></tr></thead><tbody>${rows}</tbody></table></div>
        <p class="small">${term('minggang')}, ${term('angang')} and ${term('jianke')} count once per set.</p>`;
    }
    if (w.type === 'quiz') {
      const key = w.gen + (w.level || '');
      if (!lessonState.quiz || lessonState.quiz.gen !== key) lessonState.quiz = { gen: key, fn: w.gen, level: w.level, q: MJ.Questions[w.gen](w.level), answer: null, right: 0, total: 0, sel: new Set() };
      return quizHTML(lessonState.quiz);
    }
    if (w.type === 'mcq') {
      if (!lessonState.mcq || lessonState.mcq.set !== (w.set || 'flow')) lessonState.mcq = { set: w.set || 'flow', i: 0, answer: null, right: 0 };
      return mcqHTML(lessonState.mcq);
    }
    return '';
  }

  function rerenderWidget() {
    const el = document.getElementById('widget');
    const lesson = MJ.LESSONS.find((l) => l.id === lessonState.id);
    if (el) el.innerHTML = widgetHTML(lesson.steps[lessonState.step].widget);
  }

  // ---------------- quizzes ----------------
  const zhNeither = termHTML('都不是', 'dōu bú shì', 'neither');

  function allTime(gen) {
    const st = progress.stats && progress.stats[gen];
    return st ? ` · ${termHTML('总共', 'zǒnggòng', 'all time')} ${st.right} / ${st.total}` : '';
  }
  function scoreLine(qz) {
    return `<div class="quiz-score">${termHTML('答对', 'dá duì', 'correct answers')} <b>${qz.right}</b> / ${qz.total}${allTime(qz.gen)}</div>`;
  }
  const verdict = (ok, text) => `<div class="verdict ${ok ? 'good' : 'bad'}"><b>${ok ? termHTML('对', 'duì', 'correct') : termHTML('不对', 'bú duì', 'not quite')}</b> ${text || ''}</div>`;
  const nextBtn = `<button type="button" class="btn primary" data-act="qnext">${btnLabel('下一题', 'xià yì tí', 'next question')}</button>`;

  function groupsHTML(groups, winTile) {
    let marked = winTile == null;
    return `<div class="groups">${groups.map((g) => {
      const tiles = g.tiles.map((t) => {
        let cls = g.open ? 'open' : '';
        if (!marked && t === winTile && !g.open) { cls += ' win'; marked = true; }
        return tileHTML(t, { size: 'sm', cls });
      }).join('');
      return `<span class="grp"><span class="grp-tiles">${tiles}</span>${g.label ? `<span class="grp-label">${g.label}</span>` : ''}</span>`;
    }).join('')}</div>`;
  }

  function decompositionGroups(score, concealedTiles) {
    if (score && (score.form === 'shisanyao' || score.form === 'quanbukao')) {
      return [{ tiles: concealedTiles.slice().sort((a, b) => a - b), label: term('gb_' + (score.form === 'shisanyao' ? 'shisanyao' : 'quanbukao')) }];
    }
    if (!score || score.form === 'qidui' || !score.decomposition) {
      const c = MJ.toCounts(concealedTiles);
      const groups = [];
      for (let t = 0; t < 34; t++) for (let k = 0; k < Math.floor(c[t] / 2); k++) groups.push({ tiles: [t, t], label: term('duizi') });
      return groups;
    }
    const d = score.decomposition;
    const groups = d.sets.map((s) => {
      const tiles = s.type === 'shunzi' ? [s.tile, s.tile + 1, s.tile + 2] : s.type === 'gang' ? [s.tile, s.tile, s.tile, s.tile] : [s.tile, s.tile, s.tile];
      const key = s.type === 'gang' ? (s.gangType === 'angang' ? 'angang' : 'minggang') : s.type;
      return { tiles, label: term(key), open: !s.concealed };
    });
    groups.push({ tiles: [d.pair, d.pair], label: term('jiang') });
    if (d.knit) groups.unshift({ tiles: d.knit.slice().sort((a, b) => a - b), label: term('gb_zuhelong') });
    return groups;
  }

  function quizHTML(qz) {
    const q = qz.q;
    const answered = qz.answer !== null;
    let html = '';
    if (q.type === 'name') {
      if (q.mode === 'tile2name') {
        html += `<p class="q">What is this tile called?</p><div class="q-tile">${tileHTML(q.tile, { size: 'lg', label: false })}</div><div class="choices">`;
        html += q.choices.map((t) => {
          const n = MJ.tileName(t);
          const st = answered ? (t === q.answer ? 'right' : t === qz.answer ? 'wrong' : '') : '';
          return `<button type="button" class="choice ${st}" data-act="qans" data-v="${t}" ${answered ? 'disabled' : ''}>${btnLabel(n.zh, n.py)}</button>`;
        }).join('') + '</div>';
      } else {
        const n = MJ.tileName(q.tile);
        html += `<p class="q">Which tile is <b class="big-zh">${n.zh}</b> <span class="py">${n.py}</span>?</p><div class="choices tiles">`;
        html += q.choices.map((t) => {
          const st = answered ? (t === q.answer ? 'right' : t === qz.answer ? 'wrong' : '') : '';
          return `<button type="button" class="choice tilechoice ${st}" data-act="qans" data-v="${t}" ${answered ? 'disabled' : ''}>${tileHTML(t, { size: 'lg', label: false }).replace('role="button"', '').replace('tabindex="0"', '')}</button>`;
        }).join('') + '</div>';
      }
      if (answered) {
        const n = MJ.tileName(q.tile);
        html += verdict(+qz.answer === q.answer, `${n.zh} <i>${n.py}</i> = ${esc(n.en)}`);
      }
    }

    if (q.type === 'meld') {
      html += `<div class="q-tiles">${tilesRow(q.tiles, { size: 'lg' })}</div><div class="choices">`;
      const opts = [['shunzi', term('shunzi')], ['kezi', term('kezi')], ['none', zhNeither]];
      html += opts.map(([v, lab]) => {
        const st = answered ? (v === q.answer ? 'right' : v === qz.answer ? 'wrong' : '') : '';
        return `<button type="button" class="choice ${st}" data-act="qans" data-v="${v}" ${answered ? 'disabled' : ''}>${lab}</button>`;
      }).join('') + '</div>';
      if (answered) html += verdict(qz.answer === q.answer, esc(q.why));
    }

    if (q.type === 'win') {
      html += `<div class="q-tiles hand-row">${tilesRow(q.tiles, { size: 'md' })}</div><div class="choices">`;
      html += [['yes', btnLabel('胡', 'hú', 'a win')], ['no', btnLabel('不胡', 'bù hú', 'not a win')]].map(([v, lab]) => {
        const right = (v === 'yes') === q.answer;
        const st = answered ? (right ? 'right' : v === qz.answer ? 'wrong' : '') : '';
        return `<button type="button" class="choice ${st}" data-act="qans" data-v="${v}" ${answered ? 'disabled' : ''}>${lab}</button>`;
      }).join('') + '</div>';
      if (answered) {
        const ok = (qz.answer === 'yes') === q.answer;
        if (q.answer) html += verdict(ok, `It splits like this:`) + groupsHTML(decompositionGroups(q.detail, q.tiles));
        else html += verdict(ok, `It can't be split into 4 sets + a pair. ${term('xiangting')}: ${q.detail.shanten}.`);
      }
    }

    if (q.type === 'wait') {
      html += `<div class="q-tiles hand-row">${tilesRow(q.tiles, { size: 'md' })}</div>`;
      html += `<p class="small">Select every tile that would complete the hand.</p><div class="picker">`;
      html += q.picker.map((t) => {
        let st = qz.sel.has(t) ? 'sel' : '';
        if (answered) st += q.waits.includes(t) ? ' right' : qz.sel.has(t) ? ' wrong' : '';
        return `<button type="button" class="pick ${st}" data-act="qpick" data-v="${t}" ${answered ? 'disabled' : ''} aria-pressed="${qz.sel.has(t)}">${tileHTML(t, { size: 'sm', label: false }).replace('role="button"', '').replace('tabindex="0"', '')}</button>`;
      }).join('') + '</div>';
      if (!answered) html += `<div class="choices"><button type="button" class="btn primary" data-act="qwait" ${qz.sel.size ? '' : 'disabled'}>${btnLabel('确定', 'quèdìng', 'check')}</button></div>`;
      else {
        const ok = q.waits.length === qz.sel.size && q.waits.every((t) => qz.sel.has(t));
        html += verdict(ok, `It waits for (${term('ting')}): ${q.waits.map((t) => tileTerm(t)).join(' ')}`);
      }
    }

    if (q.type === 'discard') {
      html += `<div class="q-tiles hand-row">${q.tiles.map((t, i) => {
        let st = '';
        if (answered) st = q.best.includes(t) ? 'right' : t === qz.answer ? 'wrong' : '';
        return `<button type="button" class="choice-tile ${st}" data-act="qans" data-v="${t}" ${answered ? 'disabled' : ''}>${tileHTML(t, { size: 'md' }).replace('role="button"', '').replace('tabindex="0"', '')}</button>`;
      }).join('')}</div>`;
      if (answered) {
        const mine = q.options.find((o) => o.tile === +qz.answer);
        const best = q.options[0];
        const ok = q.best.includes(+qz.answer);
        const top = [];
        for (const o of q.options) { if (top.length >= 3) break; if (!top.some((x) => x.tile === o.tile)) top.push(o); }
        html += verdict(ok, ok
          ? `Discarding ${tileTerm(+qz.answer)} leaves ${term('xiangting')} ${mine.shanten} with ${mine.ukeire} ${term('jinzhang')}.`
          : `Discarding ${tileTerm(+qz.answer)}: ${term('xiangting')} ${mine.shanten}, ${mine.ukeire} ${term('jinzhang')}. Best: ${q.best.map(tileTerm).join(' / ')} gives ${term('xiangting')} ${best.shanten}, ${best.ukeire} ${term('jinzhang')}.`);
        html += optionsTable(top);
      }
    }

    if (q.type === 'score') {
      const W = ['东', '南', '西', '北'];
      const meldGroups = q.melds.map((m) => ({ tiles: m.tiles, open: true, label: term(m.type) }));
      html += `<div class="ctx-chips">
        <span class="chip">${q.selfDraw ? term('zimo') : term('dianpao')}</span>
        <span class="chip">${term('menfeng')} ${W[q.seatWind]}</span>
        <span class="chip">${term('quanfeng')} ${W[q.roundWind]}</span>
      </div>
      <div class="q-tiles hand-row">${tilesRow(q.concealed, { size: 'md' })}${q.melds.length ? `<span class="meld-sep"></span>${groupsHTML(meldGroups)}` : ''}</div>
      <div class="choices">`;
      html += q.choices.map((v) => {
        const st = answered ? (v === q.answer ? 'right' : v === +qz.answer ? 'wrong' : '') : '';
        return `<button type="button" class="choice ${st}" data-act="qans" data-v="${v}" ${answered ? 'disabled' : ''}>${btnLabel(v + ' 番', v + ' fān')}</button>`;
      }).join('') + '</div>';
      if (answered) html += verdict(+qz.answer === q.answer, '') + fanList(q.score);
    }

    if (q.type === 'enough' || q.type === 'rscore') {
      const rules = MJ.RULESETS[q.rules];
      html += situationHTML(q) + '<div class="choices">';
      const opts = q.type === 'enough'
        ? [['yes', btnLabel('够', 'gòu', `enough – ${rules.minFan}+ 番, you can win`), q.answer], ['no', btnLabel('不够', 'bú gòu', 'not enough'), !q.answer]]
        : q.choices.map((v) => [String(v), btnLabel(v + ' 番', v + ' fān'), v === q.answer]);
      html += opts.map(([v, lab, right]) => {
        const st = answered ? (right ? 'right' : v === String(qz.answer) ? 'wrong' : '') : '';
        return `<button type="button" class="choice ${st}" data-act="qans" data-v="${v}" ${answered ? 'disabled' : ''}>${lab}</button>`;
      }).join('') + '</div>';
      if (answered) {
        const ok = q.type === 'enough' ? (qz.answer === 'yes') === q.answer : +qz.answer === q.answer;
        html += verdict(ok, q.type === 'enough' ? `${q.score.fan} 番 – ${q.score.ok ? 'enough to win.' : `${rules.short.zh} needs ${rules.minFan}.`}` : '');
        html += groupsHTML(decompositionGroups(q.score, q.concealed), q.win) + fanList(q.score);
      }
    }

    html += `<div class="quiz-foot">${scoreLine(qz)}${answered ? nextBtn : ''}</div>`;
    return html;
  }

  /** A winning situation: rules, how it was won, winds, winning tile, hand and open melds. */
  function situationHTML(q) {
    const W = ['东', '南', '西', '北'];
    const rules = MJ.RULESETS[q.rules];
    let marked = false;
    const hand = q.concealed.slice().sort((a, b) => a - b).map((t) => {
      const cls = !marked && t === q.win ? 'win' : '';
      if (cls) marked = true;
      return tileHTML(t, { size: 'md', cls });
    }).join('');
    const meldGroups = q.melds.map((m) => ({ tiles: m.tiles, open: true, label: term(m.type) }));
    return `<div class="ctx-chips">
        <span class="chip">${termHTML(rules.short.zh, rules.short.py, rules.en)}</span>
        <span class="chip">${q.selfDraw ? term('zimo') : term('dianpao')}</span>
        <span class="chip">${term('menfeng')} ${W[q.seatWind]}</span>
        <span class="chip">${term('quanfeng')} ${W[q.roundWind]}</span>
        <span class="chip">${termHTML('和张', 'hú zhāng', 'winning tile')} ${tileHTML(q.win, { size: 'xs', label: false })}</span>
      </div>
      <div class="q-tiles hand-row">${hand}${q.melds.length ? `<span class="meld-sep"></span>${groupsHTML(meldGroups)}` : ''}</div>`;
  }

  /** Lesson examples, scored live by the engine: "花龙 8 + 门前清 2 = 10 番 ✓". */
  function examplesHTML(list) {
    return `<div class="examples">${list.map((ex) => {
      const r = MJ.scoreExample(ex);
      const sc = r.score;
      const q = { rules: ex.rules, concealed: r.concealed, melds: r.melds, win: r.win, selfDraw: !!ex.zimo, seatWind: ex.seat || 0, roundWind: ex.round || 0 };
      const sum = sc.items.reduce((a, b) => a + b.fan, 0);
      const line = sc.items.map((it) => `${term(it.key)}${it.count > 1 ? ` ×${it.count}` : ''} ${it.fan}`).join(' + ');
      const capped = sum > sc.fan ? ` → ${term('baopeng')}` : '';
      const verdictTxt = sc.ok ? '<span class="ok-mark">✓ can win</span>' : `<span class="no-mark">✗ needs ${r.rules.minFan}</span>`;
      return `<figure class="example">${situationHTML(q)}
        <figcaption><p class="fan-line">${line} = <b>${sc.fan} 番</b>${capped} ${verdictTxt}</p>${ex.note ? `<p class="small">${esc(ex.note)}</p>` : ''}</figcaption></figure>`;
    }).join('')}</div>`;
  }

  function fanList(score) {
    return `<ul class="fan-list">${score.items.map((it) => `<li><span>${term(it.key)}${it.count > 1 ? ` ×${it.count}` : ''}</span><b>${it.fan} 番</b></li>`).join('')}
      <li class="total"><span>${termHTML('合计', 'héjì', 'total')}</span><b>${score.fan} 番</b></li></ul>`;
  }

  function answerQuiz(v) {
    const qz = lessonState.quiz;
    if (!qz || qz.answer !== null) return;
    qz.answer = v;
    qz.total++;
    const q = qz.q;
    let ok = false;
    if (q.type === 'name') ok = +v === q.answer;
    if (q.type === 'meld') ok = v === q.answer;
    if (q.type === 'win') ok = (v === 'yes') === q.answer;
    if (q.type === 'discard') ok = q.best.includes(+v);
    if (q.type === 'score') ok = +v === q.answer;
    if (q.type === 'rscore') ok = +v === q.answer;
    if (q.type === 'enough') ok = (v === 'yes') === q.answer;
    if (q.type === 'wait') ok = q.waits.length === qz.sel.size && q.waits.every((t) => qz.sel.has(t));
    if (ok) qz.right++;
    recordStat(qz.gen, ok);
    if (q.type === 'name') speak(MJ.tileName(q.tile).zh);
    rerenderWidget();
  }

  function mcqHTML(st) {
    const set = MJ.MCQ[st.set || 'flow'];
    const q = set[st.i];
    const answered = st.answer !== null;
    let html = `<p class="q-count">Question ${st.i + 1} of ${set.length}</p><p class="q">${rich(q.q)}</p><div class="choices col">`;
    html += q.choices.map((c, i) => {
      const s = answered ? (i === q.answer ? 'right' : i === st.answer ? 'wrong' : '') : '';
      return `<button type="button" class="choice ${s}" data-act="mcq" data-v="${i}" ${answered ? 'disabled' : ''}>${rich(c)}</button>`;
    }).join('') + '</div>';
    if (answered) html += verdict(st.answer === q.answer, rich(q.explain));
    const more = st.i < set.length - 1;
    html += `<div class="quiz-foot"><div class="quiz-score">${termHTML('答对', 'dá duì', 'correct answers')} <b>${st.right}</b> / ${st.i + (answered ? 1 : 0)}${allTime(st.set || 'flow')}</div>
      ${answered ? (more ? `<button type="button" class="btn primary" data-act="mcqnext">${btnLabel('下一题', 'xià yì tí', 'next question')}</button>` : `<button type="button" class="btn" data-act="mcqreset">${btnLabel('再来', 'zài lái', 'start over')}</button>`) : ''}</div>`;
    return html;
  }

  // ---------------- words (glossary) ----------------
  let wordsQuery = '';
  function renderWords() {
    app.innerHTML = `
      <h1 class="page-title">${term('cihui')} <span class="sub">Vocabulary</span></h1>
      <label class="search"><span class="sr">Search</span><input id="q" type="search" placeholder="Search 汉字, pinyin or English" value="${esc(wordsQuery)}" autocomplete="off"></label>
      <div id="word-list"></div>`;
    renderWordList();
  }
  function renderWordList() {
    const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const q = norm(wordsQuery.trim());
    const match = (zh, py, en) => !q || norm(zh).includes(q) || norm(py).replace(/\s/g, '').includes(q.replace(/\s/g, '')) || norm(en).includes(q);
    const tiles = [];
    for (let t = 0; t < 34; t++) { const n = MJ.tileName(t); if (match(n.zh, n.py, n.en)) tiles.push(t); }
    const terms = Object.entries(MJ.TERMS).filter(([k, v]) => !isGameTerm(k) && match(v.zh, v.py, v.en));
    const row = (zh, py, en, lead = '') => `<li class="word">${lead}<span class="w-zh">${zh}</span><span class="w-py">${py}</span><span class="w-en">${esc(en)}</span><button type="button" class="say" data-act="say" data-zh="${esc(zh)}" aria-label="Say ${esc(zh)}">${SPEAKER}</button></li>`;
    document.getElementById('word-list').innerHTML = `
      ${terms.length ? `<h2>${termHTML('术语', 'shùyǔ', 'terms')}</h2><ul class="words">${terms.map(([, v]) => row(v.zh, v.py, v.en)).join('')}</ul>` : ''}
      ${tiles.length ? `<h2>${termHTML('牌名', 'pái míng', 'tile names')}</h2><ul class="words">${tiles.map((t) => { const n = MJ.tileName(t); return row(n.zh, n.py, n.en + (n.alias && t === 18 ? ' · ' + n.alias.zh + ' ' + n.alias.py : n.alias ? ' · ' + n.alias.zh : ''), tileHTML(t, { size: 'sm', label: false })); }).join('')}</ul>` : ''}
      ${!terms.length && !tiles.length ? '<p class="small">No matches. Try pinyin without tones, e.g. "peng".</p>' : ''}`;
  }
  const SPEAKER = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

  // ---------------- prefs ----------------
  function renderPrefs() {
    const sw = (key, zh, py, en, help) => `
      <label class="pref" for="pref-${key}">
        <span class="pref-text"><span class="pref-zh">${termHTML(zh, py, en)}</span><span class="pref-en">${esc(en)}</span>${help ? `<span class="pref-help">${esc(help)}</span>` : ''}</span>
        <input type="checkbox" id="pref-${key}" data-pref="${key}" ${settings[key] ? 'checked' : ''}><span class="switch" aria-hidden="true"></span>
      </label>`;
    const hasSpeech = 'speechSynthesis' in window;
    app.innerHTML = `
      <h1 class="page-title">${term('shezhi')} <span class="sub">Settings</span></h1>
      <section id="account" class="account" aria-live="polite">${accountHTML(null)}</section>
      <div class="prefs">
        ${sw('pinyin', '拼音', 'pīnyīn', 'Show pinyin', 'Pinyin above every Chinese word.')}
        ${sw('showEn', '英文', 'yīngwén', 'Always show English', 'Otherwise, tap a word to see its English.')}
        ${sw('tileNames', '牌名', 'pái míng', 'Names under tiles', 'Print the Chinese name under each tile.')}
        ${sw('coach', '教练', 'jiàoliàn', 'Coach during games', 'Suggests discards and reviews your choices.')}
        ${hasSpeech ? sw('speak', '朗读', 'lǎngdú', 'Speak words when tapped', zhVoice ? '' : 'No Chinese voice found on this device; the browser may use a default voice.') : ''}
        ${hasSpeech ? sw('callouts', '报牌', 'bào pái', 'Announce discards and claims', 'Hear "三筒!", "碰!" the way players call them out.') : ''}
        <fieldset class="pref speed rules-pick">
          <legend><span class="pref-zh">${termHTML('规则', 'guīzé', 'rules')}</span><span class="pref-en">Rules and scoring for new games</span>
            <span class="pref-help">${esc(rulesOf(settings.rules).about)} <a href="#fans-${settings.rules}">See every pattern</a>.</span></legend>
          ${Object.values(MJ.RULESETS).map((r) =>
            `<label for="rules-${r.id}"><input type="radio" name="rules" id="rules-${r.id}" value="${r.id}" data-pref="rules" ${settings.rules === r.id ? 'checked' : ''}> ${btnLabel(r.short.zh, r.short.py, r.short.en)}</label>`).join('')}
        </fieldset>
        <fieldset class="pref speed">
          <legend><span class="pref-zh">${termHTML('教练模式', 'jiàoliàn móshì', 'coach mode')}</span><span class="pref-en">When the coach shows its suggestion</span>
            <span class="pref-help">"Think first" hides the suggestion until you tap 提示 (hint); your choices are reviewed either way.</span></legend>
          ${[['think', '先想', 'xiān xiǎng', 'think first'], ['show', '直接', 'zhíjiē', 'show right away']].map(([v, zh, py, en]) =>
            `<label for="cm-${v}"><input type="radio" name="coachMode" id="cm-${v}" value="${v}" data-pref="coachMode" ${settings.coachMode === v ? 'checked' : ''}> ${btnLabel(zh, py, en)}</label>`).join('')}
        </fieldset>
        <fieldset class="pref speed">
          <legend><span class="pref-zh">${termHTML('速度', 'sùdù', 'speed')}</span><span class="pref-en">Computer players' speed</span></legend>
          ${[['slow', '慢', 'màn', 'slow'], ['normal', '中', 'zhōng', 'normal'], ['fast', '快', 'kuài', 'fast']].map(([v, zh, py, en]) =>
            `<label for="speed-${v}"><input type="radio" name="speed" id="speed-${v}" value="${v}" data-pref="speed" ${settings.speed === v ? 'checked' : ''}> ${btnLabel(zh, py, en)}</label>`).join('')}
        </fieldset>
        <div class="pref danger">
          <span class="pref-text"><span class="pref-en">Lesson progress</span><span class="pref-help">${lessonsDone()} of ${MJ.LESSONS.length} lessons done, plus your all-time quiz scores.</span></span>
          <button type="button" class="btn ghost" data-act="resetprogress">Reset</button>
        </div>
      </div>`;
    if (!Store.account && acct.avail === null) {
      Store.available().then((ok) => { acct.avail = ok; if (view === 'prefs') renderAccount(); });
    }
  }

  // ---------------- account & sync ----------------
  const acct = { avail: null, msg: '', busy: false };
  const SYNC_TEXT = {
    off: ['未登录', 'wèi dēnglù', 'not signed in'],
    idle: ['待同步', 'dài tóngbù', 'changes waiting to sync'],
    syncing: ['同步中', 'tóngbù zhōng', 'syncing'],
    synced: ['已同步', 'yǐ tóngbù', 'synced'],
    offline: ['离线', 'líxiàn', 'offline – will sync when back online'],
    error: ['同步出错', 'tóngbù chūcuò', 'sync problem – see Settings'],
  };
  const ERR_TEXT = {
    bad_user: 'Username: 2–32 characters, using letters, digits, ".", "_" or "-".',
    bad_pin_format: 'PIN: 4 to 8 digits.',
    exists: 'That username is taken. Log in instead, or pick another name.',
    no_user: 'There is no account with that name yet. Use "Create account".',
    bad_pin: 'Wrong PIN.',
    locked: 'Too many wrong PINs. Try again in a few minutes.',
    offline: "Can't reach your website. Check the internet connection.",
    unavailable: "api/sync.php isn't answering. Check that it's uploaded and that your host runs PHP.",
    no_data_dir: "The server can't create api/data/. Give the web server write permission on the api folder.",
    not_writable: "The server can't write to api/data/. Give the web server write permission on that folder.",
  };
  const syncLabel = (s) => { const [zh, py, en] = SYNC_TEXT[s] || SYNC_TEXT.idle; return termHTML(zh, py, en); };

  function accountHTML() {
    const user = Store.account;
    const msg = acct.msg ? `<p class="acct-msg">${esc(acct.msg)}</p>` : '';
    if (user) {
      return `<h2>${termHTML('账号', 'zhànghào', 'account')} <span class="sub">Sync</span></h2>
        <p>Signed in as <b>${esc(user)}</b> · <span class="sync-state s-${Store.status}">${syncLabel(Store.status)}</span></p>
        <p class="small">Settings, lesson progress, quiz scores and your game (even mid-hand) sync to every device where you sign in.</p>
        ${msg}
        <div class="acct-actions">
          <button type="button" class="btn" data-act="syncnow" ${acct.busy ? 'disabled' : ''}>${btnLabel('立即同步', 'lìjí tóngbù', 'sync now')}</button>
          <button type="button" class="btn ghost" data-act="logout" ${acct.busy ? 'disabled' : ''}>${btnLabel('退出', 'tuìchū', 'sign out')}</button>
        </div>`;
    }
    if (acct.avail === false) {
      return `<h2>${termHTML('账号', 'zhànghào', 'account')} <span class="sub">Sync</span></h2>
        <p class="small">Syncing between devices works when the app runs on your website with <code>api/sync.php</code> uploaded. Here, everything is saved in this browser only.</p>`;
    }
    return `<h2>${termHTML('账号', 'zhànghào', 'account')} <span class="sub">Sync</span></h2>
      <p class="small">Sign in with the same name and PIN on each device to share your settings, progress and game.</p>
      <form class="acct-form" data-form="account">
        <label for="acct-user"><span>${termHTML('用户名', 'yònghùmíng', 'username')}</span>
          <input id="acct-user" name="user" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="32" required></label>
        <label for="acct-pin"><span>${termHTML('密码', 'mìmǎ', 'PIN / password')}</span>
          <input id="acct-pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="current-password" minlength="4" maxlength="8" required></label>
        ${msg}
        <div class="acct-actions">
          <button type="button" class="btn primary" data-act="login" ${acct.busy || acct.avail === null ? 'disabled' : ''}>${btnLabel('登录', 'dēnglù', 'log in')}</button>
          <button type="button" class="btn" data-act="register" ${acct.busy || acct.avail === null ? 'disabled' : ''}>${btnLabel('注册', 'zhùcè', 'create account')}</button>
        </div>
      </form>`;
  }

  function renderAccount() {
    const el = document.getElementById('account');
    if (!el) return;
    const keep = {};
    for (const id of ['acct-user', 'acct-pin']) { const i = document.getElementById(id); if (i) keep[id] = i.value; }
    el.innerHTML = accountHTML();
    for (const [id, v] of Object.entries(keep)) { const i = document.getElementById(id); if (i) i.value = v; }
  }

  async function doLogin(create) {
    const user = (document.getElementById('acct-user') || {}).value || '';
    const pin = (document.getElementById('acct-pin') || {}).value || '';
    if (!/^[a-zA-Z0-9_.-]{2,32}$/.test(user.trim())) { acct.msg = ERR_TEXT.bad_user; renderAccount(); return; }
    if (!/^\d{4,8}$/.test(pin)) { acct.msg = ERR_TEXT.bad_pin_format; renderAccount(); return; }
    acct.busy = true; acct.msg = ''; renderAccount();
    try {
      await Store.login(user, pin, create);
      acct.msg = create ? 'Account created. This device now syncs.' : 'Signed in. Your data is synced.';
    } catch (e) {
      acct.msg = e.code === 'locked' && e.data && e.data.retryAfter
        ? `Too many wrong PINs. Try again in ${Math.ceil(e.data.retryAfter / 60)} minutes.`
        : ERR_TEXT[e.code] || `Sync failed (${e.code || 'error'}).`;
    }
    acct.busy = false;
    renderAccount();
  }

  const chip = document.getElementById('sync-chip');
  function updateChip() {
    if (!chip) return;
    chip.hidden = !Store.account;
    chip.className = `sync-chip s-${Store.status}`;
    chip.innerHTML = `<span class="dot" aria-hidden="true"></span>${(SYNC_TEXT[Store.status] || SYNC_TEXT.idle)[0]}`;
    chip.title = (SYNC_TEXT[Store.status] || SYNC_TEXT.idle)[2];
  }

  Store.onStatus(() => {
    updateChip();
    if (view === 'prefs' && !acct.busy) renderAccount();
  });

  // Newer data arrived from another device.
  Store.onRemote((names) => {
    if (names.includes('settings')) {
      for (const k of Object.keys(settings)) delete settings[k];
      Object.assign(settings, DEFAULTS, Store.get('settings') || {});
      applySettings();
    }
    if (names.includes('progress')) {
      for (const k of Object.keys(progress)) delete progress[k];
      Object.assign(progress, Store.get('progress') || {});
    }
    if (names.includes('match') && play.match) startMatch(Store.get('match'));
    const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (view === 'play') renderPlay();
    else if (view === 'home') renderHome();
    else if (view === 'lessons') renderLessons();
    else if (view === 'prefs' && !typing) renderPrefs();
  });

  // ======================================================================
  // ---------------- play ----------------
  // ======================================================================
  const SEAT = [
    { zh: '我', py: 'wǒ', en: 'you' },
    MJ.TERMS.xiajia, MJ.TERMS.duijia, MJ.TERMS.shangjia,
  ];
  const WIND = ['东', '南', '西', '北'];
  const WIND_PY = ['dōng', 'nán', 'xī', 'běi'];
  const seatTerm = (s) => termHTML(SEAT[s].zh, SEAT[s].py, SEAT[s].en);
  const DELAY = { slow: 1100, normal: 650, fast: 250 };

  const play = {
    match: null, game: null, token: 0, pending: null, selected: null, advice: null, hint: false,
    feedback: [], handReview: [], log: [], result: null, bubbles: {}, evIdx: 0, animated: 0, nextHand: null, confirmNew: false,
  };

  /** Save the match; `at` is the turn a restored hand resumes from (null = between hands). */
  function saveMatch(at) {
    Store.set('match', { match: play.match.toJSON(), game: at ? play.game.toJSON() : null, resume: at || null });
  }

  /** Start a new match, or continue one from a saved snapshot. */
  function startMatch(snap) {
    let resume = null;
    try {
      if (snap && snap.match) {
        play.match = MJ.Match.fromJSON(snap.match);
        if (snap.game && snap.resume) resume = { game: MJ.Game.fromJSON(snap.game), at: snap.resume };
      } else {
        play.match = new MJ.Match({ rules: rulesOf(settings.rules) });
      }
    } catch (e) {
      console.error('Could not restore the saved game; starting a new one.', e);
      play.match = new MJ.Match({ rules: rulesOf(settings.rules) });
      resume = null;
    }
    play.token++;
    play.hideResult = false;
    runLoop(play.token, resume);
  }

  async function runLoop(token, resume) {
    const alive = () => token === play.token;
    try {
      while (alive()) {
        let game, at = null;
        if (resume) { ({ game, at } = resume); resume = null; } else game = play.match.newGame();
        Object.assign(play, { game, result: null, log: [], feedback: [], handReview: [], pending: null, selected: null, advice: null, hint: false, evIdx: 0, bubbles: {} });
        if (at) {
          play.log = game.events.filter((e) => e.type !== 'draw').reverse().slice(0, 30);
          play.evIdx = game.events.length;
          play.animated = game.eventId;
        }
        const agents = window.MJ_AUTOPLAY ? [MJ.AI, MJ.AI, MJ.AI, MJ.AI] : [Human, Bot, Bot, Bot]; // autoplay is for screenshot tests
        const res = await MJ.playHand(game, agents, {
          update: () => { if (alive()) { processEvents(); renderPlayIfVisible(); } },
          turnStart: (st) => { if (alive()) saveMatch(st); },
          alive,
        }, at);
        if (!alive()) return;
        processEvents();
        play.match.record(res);
        saveMatch(null);
        play.result = res;
        play.pending = null;
        if (res.type === 'win') speak(res.selfDraw ? '自摸' : '胡了', settings.callouts);
        renderPlayIfVisible();
        await new Promise((r) => { play.nextHand = r; });
      }
    } catch (e) {
      if (!(e instanceof MJ.Abort)) { console.error(e); }
    }
  }

  const Bot = {
    async turn(game, seat, opts) {
      await sleep(DELAY[settings.speed] || 650);
      return MJ.AI.turn(game, seat, opts);
    },
    async claim(game, seat, tile, from, opts) {
      return MJ.AI.claim(game, seat, tile, from, opts);
    },
  };

  const Human = {
    turn(game, seat, opts) {
      return new Promise((resolve) => {
        play.pending = { kind: 'turn', opts, resolve };
        play.selected = null;
        play.hint = false;
        play.advice = MJ.Coach.turnAdvice(game, seat, opts);
        renderPlayIfVisible();
      });
    },
    claim(game, seat, tile, from, opts) {
      return new Promise((resolve) => {
        play.pending = { kind: 'claim', opts, tile, from, resolve };
        play.hint = false;
        play.advice = MJ.Coach.claimAdvice(game, seat, tile, opts);
        renderPlayIfVisible();
      });
    },
  };

  function pushFeedback(f) {
    f.hinted = play.hint;
    play.feedback.unshift(f);
    if (play.feedback.length > 4) play.feedback.length = 4;
    play.handReview.push(f);
  }

  /** Review what the human did against the coach's advice, then carry on. */
  function resolvePending(action) {
    const p = play.pending;
    if (!p) return;
    const adv = play.advice;
    if (p.kind === 'turn') {
      if (p.opts.canHu && action.type !== 'hu') pushFeedback({ kind: 'missedHu', fan: p.opts.huScore.fan, tile: play.game.players[0].lastDrawn });
      if (action.type === 'discard') {
        if (!p.opts.canHu && adv && adv.goodKongs.length) pushFeedback({ kind: 'missedKong', ...adv.goodKongs[0] });
        const r = MJ.Coach.review(adv, action.tile);
        if (r) {
          if (!r.ok && !r.defence) r.why = decidingReason(r.best, r.mine);
          pushFeedback(r);
        }
      }
    } else if (p.kind === 'claim' && adv) {
      const rec = adv.rec;
      const samePair = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
      const mineEv = adv.evals.find((e) => e.type === action.type && (action.type !== 'chi' || samePair(e.pair, action.pair)));
      const same = action.type === rec.type && (action.type !== 'chi' || samePair(rec.pair, action.pair));
      if (same && action.type !== 'pass') pushFeedback({ kind: 'claim', ok: true, type: action.type, tile: p.tile, ev: mineEv });
      else if (!same && action.type === 'pass') pushFeedback({ kind: 'claim', ok: false, missed: true, type: rec.type, tile: p.tile, ev: rec });
      else if (!same) pushFeedback({ kind: 'claim', ok: false, type: action.type, tile: p.tile, ev: mineEv, rec });
    }
    play.pending = null;
    play.selected = null;
    play.advice = null;
    play.hint = false;
    p.resolve(action);
  }

  const CALL = {
    peng: ['碰', 'pèng'], chi: ['吃', 'chī'], minggang: ['杠', 'gàng'], angang: ['杠', 'gàng'], jiagang: ['杠', 'gàng'], hu: ['胡', 'hú'],
  };

  function processEvents() {
    const g = play.game;
    while (play.evIdx < g.events.length) {
      const e = g.events[play.evIdx++];
      if (e.type === 'draw') continue;
      play.log.unshift(e);
      if (play.log.length > 30) play.log.length = 30;
      if (e.type === 'discard') {
        if (e.seat !== 0) speak(MJ.tileName(e.tile).zh, settings.callouts);
      } else if (CALL[e.type]) {
        const [zh, py] = e.type === 'hu' && e.selfDraw ? ['自摸', 'zìmō'] : CALL[e.type];
        const id = e.id;
        play.bubbles[e.seat] = { zh, py, id };
        speak(zh, settings.callouts);
        setTimeout(() => {
          if (play.bubbles[e.seat] && play.bubbles[e.seat].id === id) { delete play.bubbles[e.seat]; renderPlayIfVisible(); }
        }, 1500);
      }
    }
  }

  function eventText(e) {
    if (e.type === 'liuju') return term('liuju'); // the wall ran out: no player attached
    const who = seatTerm(e.seat);
    const tile = e.tile != null ? `<span class="tname">${tileHTML(e.tile, { size: 'xs', label: false })}${MJ.tileName(e.tile).zh}</span>` : '';
    switch (e.type) {
      case 'discard': return `${who} ${term('dapai')} ${tile}`;
      case 'peng': return `${who} ${term('peng')} ${tile}`;
      case 'chi': return `${who} ${term('chi')} ${tile}`;
      case 'minggang': return `${who} ${term('minggang')} ${tile}`;
      case 'angang': return `${who} ${term('angang')}${e.seat === 0 ? ' ' + tile : ''}`;
      case 'jiagang': return `${who} ${term('jiagang')} ${tile}`;
      case 'hu': return `${who} ${e.selfDraw ? term('zimo') : term('hu')} ${tile}`;
      case 'liuju': return term('liuju');
      default: return '';
    }
  }

  /** Redraw the table. A drawing error must never stop the game loop, so it is logged and the game goes on. */
  function renderPlayIfVisible() {
    if (view !== 'play') return;
    try { renderPlay(); } catch (e) { console.error('Could not draw the table', e); }
  }

  function meldsHTML(melds, size, mine) {
    if (!melds.length) return '';
    return `<div class="melds">${melds.map((m) => {
      const tiles = m.tiles.map((t, i) => {
        if (m.type === 'angang' && (!mine ? true : (i === 0 || i === 3)) && !(play.result)) return backHTML(size);
        return tileHTML(t, { size, cls: m.claimed === t && i === m.tiles.indexOf(t) && m.type !== 'angang' ? 'claimed' : '' });
      }).join('');
      return `<span class="meld" title="${m.type}">${tiles}</span>`;
    }).join('')}</div>`;
  }

  function riverHTML(seat) {
    const g = play.game;
    const p = g.players[seat];
    const last = g.lastDiscard;
    const visible = p.discards.filter((d) => !d.claimed);
    const lastIdx = last && last.seat === seat && !p.discards[p.discards.length - 1].claimed ? visible.length - 1 : -1;
    const fresh = lastIdx >= 0 && g.eventId > play.animated;
    return `<div class="river" aria-label="discards">${visible.map((d, i) => tileHTML(d.tile, { size: 'river', cls: i === lastIdx ? 'last' + (fresh ? ' fresh' : '') : '' })).join('')}</div>`;
  }

  function seatHead(seat) {
    const g = play.game;
    const p = g.players[seat];
    const turn = g.turn === seat && !play.result;
    return `<div class="seat-head">
      <span class="seat-name">${seatTerm(seat)}</span>
      <span class="wind-badge" title="门风 ménfēng · seat wind">${termHTML(WIND[p.seatWind], WIND_PY[p.seatWind], 'seat wind (门风)')}</span>
      ${seat === g.dealer ? `<span class="dealer-badge">${termHTML('庄', 'zhuāng', 'dealer (庄家)')}</span>` : ''}
      <span class="seat-score">${play.match.scores[seat]}</span>
      ${turn ? '<span class="turn-dot" aria-label="playing now"></span>' : ''}
    </div>`;
  }

  function oppHTML(seat, pos) {
    const g = play.game;
    const p = g.players[seat];
    const b = play.bubbles[seat];
    const turn = g.turn === seat && !play.result;
    const backs = play.result ? tilesRow(p.hand.slice().sort((a, b) => a - b), { size: 'xs' }) : Array(p.hand.length).fill(backHTML('xs')).join('');
    return `<section class="seat opp seat-${pos} ${turn ? 'turn' : ''}" data-seat="${seat}">
      ${seatHead(seat)}
      <div class="opp-hand">${backs}<span class="count">${p.hand.length}</span></div>
      ${meldsHTML(p.melds, 'xs', false)}
      ${riverHTML(seat)}
      ${b ? `<div class="bubble" aria-live="polite"><ruby>${b.zh}<rt>${b.py}</rt></ruby></div>` : ''}
    </section>`;
  }

  function myHandTiles() {
    const p = play.game.players[0];
    const tiles = p.hand.slice();
    let drawn = null;
    if (play.pending && play.pending.kind === 'turn' && p.lastDrawn != null && tiles.length % 3 === 2) {
      tiles.splice(tiles.indexOf(p.lastDrawn), 1);
      drawn = p.lastDrawn;
    }
    tiles.sort((a, b) => a - b);
    return { tiles, drawn };
  }

  /** Is the coach's suggestion visible right now? */
  const revealed = () => settings.coach && (settings.coachMode === 'show' || play.hint);

  function actionsHTML() {
    const pend = play.pending;
    const g = play.game;
    if (play.result) return '';
    if (!pend) {
      return `<div class="actions waiting"><span class="wait-text">${termHTML('等', 'děng', 'waiting')} … ${seatTerm(g.turn)}</span></div>`;
    }
    const rec = revealed() && play.advice && play.advice.kind === 'claim' ? play.advice.rec.type : null;
    const recCls = (type) => (rec === type ? ' rec' : '');
    if (pend.kind === 'turn') {
      const o = pend.opts;
      let html = '';
      if (o.canHu) html += `<button type="button" class="act hu" data-act="hu">${btnLabel('胡', 'hú', 'win!')}</button>`;
      for (const t of o.angang) html += `<button type="button" class="act" data-act="angang" data-v="${t}">${btnLabel('暗杠', 'àngàng', 'concealed kong')}${tileHTML(t, { size: 'xs', label: false })}</button>`;
      for (const t of o.jiagang) html += `<button type="button" class="act" data-act="jiagang" data-v="${t}">${btnLabel('加杠', 'jiāgàng', 'add to pung')}${tileHTML(t, { size: 'xs', label: false })}</button>`;
      const sel = play.selected;
      const { tiles, drawn } = myHandTiles();
      const all = drawn != null ? tiles.concat([drawn]) : tiles;
      const selTile = sel != null ? all[sel] : null;
      html += `<button type="button" class="act discard" data-act="discard" ${selTile == null ? 'disabled' : ''}>${btnLabel('打', 'dǎ', 'discard')}${selTile != null ? tileHTML(selTile, { size: 'xs', label: false }) : ''}</button>`;
      return `<div class="actions">${html}<span class="act-help">Tap a tile, then tap it again (or 打) to discard.</span></div>`;
    }
    // claim
    const o = pend.opts;
    let html = `<span class="claim-tile">${seatTerm(pend.from)} ${term('dapai')} ${tileHTML(pend.tile, { size: 'sm', label: false })}</span>`;
    if (o.hu) html += `<button type="button" class="act hu${recCls('hu')}" data-act="c-hu">${btnLabel(o.robKong ? '抢杠胡' : '胡', o.robKong ? 'qiǎng gàng hú' : 'hú', 'win!')}</button>`;
    if (o.gang) html += `<button type="button" class="act${recCls('gang')}" data-act="c-gang">${btnLabel('杠', 'gàng', 'kong')}</button>`;
    if (o.peng) html += `<button type="button" class="act${recCls('peng')}" data-act="c-peng">${btnLabel('碰', 'pèng', 'pung')}</button>`;
    o.chi.forEach((pair, i) => {
      const run = [pend.tile, ...pair].sort((a, b) => a - b);
      const isRec = rec === 'chi' && play.advice.rec.pair && play.advice.rec.pair[0] === pair[0] && play.advice.rec.pair[1] === pair[1];
      html += `<button type="button" class="act${isRec ? ' rec' : ''}" data-act="c-chi" data-v="${i}">${btnLabel('吃', 'chī', 'chow')}<span class="mini-run">${tilesRow(run, { size: 'xs', label: false })}</span></button>`;
    });
    html += `<button type="button" class="act pass${recCls('pass')}" data-act="c-pass">${btnLabel('过', 'guò', 'pass')}</button>`;
    return `<div class="actions claim">${html}</div>`;
  }

  // ---------------- coach panel ----------------
  const fanTxt = (n) => `${n} 番`;
  const minFan = () => (play.game.rules.minFan || 1);
  const needsValue = () => minFan() > 1;
  /** "清一色 + 箭刻 (8 番)" */
  function routeLabel(T) {
    // one-suit routes: say which suit (清一色 (条))
    const suit = T.filter ? [0, 1, 2].find((x) => T.filter[x * 9]) : null;
    const which = suit != null ? ` (${termHTML(MJ.SUITS[suit].zh, MJ.SUITS[suit].py, MJ.SUITS[suit].en)})` : '';
    return `${T.keys.map((k) => term(k)).join(' + ')}${which} <span class="muted">${fanTxt(T.fan)}+</span>`;
  }
  const awayTxt = (d) => (d <= 0 ? termHTML('听牌', 'tīngpái', 'ready for it') : `${d} away`);
  /** Small tiles with how many are left: 3筒×4 5筒×2 */
  function tilesWithCounts(list, max = 8) {
    if (!list || !list.length) return '<span class="muted">none</span>';
    const sorted = list.slice().sort((a, b) => b.count - a.count);
    const shown = sorted.slice(0, max).map((x) => `<span class="tc">${tileHTML(x.tile, { size: 'xs', label: false })}<span class="cnt">×${x.count}</span></span>`).join('');
    return shown + (sorted.length > max ? ` <span class="muted">+${sorted.length - max}</span>` : '');
  }
  /** Waits with the 番 each one is worth; ✗ marks waits that don't reach the minimum. */
  function waitsHTML(waits) {
    const low = waits.some((w) => !w.ok);
    const items = waits.map((w) => {
      const f = w.ron != null ? w.ron : w.tsumo;
      const zimoOnly = w.ok && (w.ron == null || w.ron < minFan());
      return `<span class="tc ${w.ok ? '' : 'low'}">${tileHTML(w.tile, { size: 'xs', label: false })}<span class="cnt">×${w.count}</span><small>${f != null ? fanTxt(f) : ''}${zimoOnly ? ' 自摸' : ''}${w.ok ? '' : ' ✗'}</small></span>`;
    }).join('');
    const note = low ? `<p class="small">✗ = not enough to win: ${play.game.rules.short.zh} needs ${fanTxt(minFan())}.</p>` : '';
    return `<div class="waits">${items}</div>${note}`;
  }
  /** Deal-in chance as a coloured badge: red ≥ 8%, amber ≥ 3%, green below. */
  const pctTxt = (d) => (d < 0.005 ? '<1%' : `${Math.round(d * 100)}%`);
  const riskClass = (d) => (d >= 0.08 ? 3 : d >= 0.03 ? 2 : 1);
  const dangerDot = (d) => `<span class="danger d${riskClass(d)}" title="chance this discard lets somebody win">${pctTxt(d)}</span>`;

  /** Who looks ready, how likely, and the visible signs. */
  function threatsHTML(ths) {
    const hot = ths.filter((th) => th.level >= 1).sort((a, b) => (b.pReady ?? b.level) - (a.pReady ?? a.level));
    if (!hot.length) return '';
    return hot.map((th) => {
      const why = [];
      if (th.melds) why.push(`${th.melds} open set${th.melds > 1 ? 's' : ''}`);
      if (th.flushSuit != null) why.push(`all in ${termHTML(MJ.SUITS[th.flushSuit].zh, MJ.SUITS[th.flushSuit].py, MJ.SUITS[th.flushSuit].en)} – probably 清一色/混一色, so that suit is dangerous`);
      if (th.reasons.includes('drawnDiscards')) why.push('keeps throwing away the tile just drawn');
      if (th.reasons.includes('late')) why.push('few tiles left');
      const how = th.pReady != null ? `about <b>${Math.round(th.pReady * 100)}%</b> likely ${term('tingpai')}` : `may be ${term('tingpai')}`;
      return `<p class="warn ${th.level >= 2 ? '' : 'soft'}">⚠ ${seatTerm(th.seat)}: ${how}${why.length ? ` (${why.join(', ')})` : ''}.</p>`;
    }).join('');
  }

  function optionsTable(opts, { danger = false, route = false } = {}) {
    return `<div class="table-wrap"><table class="opt-table"><thead><tr><th>${term('dapai')}</th><th class="num">${term('xiangting')}</th><th>${term('jinzhang')}</th>${route ? `<th>${termHTML('目标', 'mùbiāo', 'route: a pattern worth enough 番')}</th>` : ''}${danger ? `<th>${termHTML('危险', 'wēixiǎn', 'danger of dealing in')}</th>` : ''}</tr></thead><tbody>
      ${opts.map((o) => `<tr class="opt-main"><td>${tileHTML(o.tile, { size: 'xs', label: false })} ${MJ.tileName(o.tile).zh}</td><td class="num">${o.shanten}</td>
        <td class="num"><b>${o.ukeire}</b></td>
        ${route ? `<td class="nowrap">${o.valid > 0 ? `${term('ting')} ${o.valid} ✓` : o.route && o.routeDist < MJ.Plan.INF ? `${term(o.route.keys[0])}${o.route.keys.length > 1 ? '+' : ''} · ${o.routeDist <= 0 ? term('tingpai') : o.routeDist}` : '<span class="muted">–</span>'}</td>` : ''}
        ${danger ? `<td>${dangerDot(o.danger || 0)}</td>` : ''}</tr>
        ${o.tiles && o.tiles.length ? `<tr class="opt-uke"><td colspan="${3 + (route ? 1 : 0) + (danger ? 1 : 0)}">${o.tiles.length > 10 ? `<span class="muted">${o.tiles.length} kinds of tiles help – almost anything</span>` : `<span class="uke">${tilesWithCounts(o.tiles, 10)}</span>`}</td></tr>` : ''}`).join('')}
    </tbody></table></div>`;
  }

  function feedbackHTML(f) {
    const hinted = f.hinted ? ` <span class="muted">(${term('tishi')})</span>` : '';
    if (f.kind === 'missedHu') return `<li class="bad">You could have won (${term('hu')}, ${fanTxt(f.fan)}) with ${tileTerm(f.tile)}! Check for 胡 before discarding.</li>`;
    if (f.kind === 'missedKong') return `<li class="ok">You could have declared ${term(f.type)} ${tileTerm(f.tile)}: it doesn't hurt your hand and you draw an extra tile.</li>`;
    if (f.kind === 'claim') {
      const name = (t) => term({ hu: 'hu', gang: 'gang', peng: 'peng', chi: 'chi', pass: 'guo' }[t]);
      const step = (e) => (!e ? '' : e.routeBefore != null && e.routeAfter != null && e.type !== 'hu'
        ? ` (${termHTML('目标', 'mùbiāo', 'route')} ${awayTxt(e.routeBefore)} → ${awayTxt(e.routeAfter)})`
        : e.type !== 'hu' && e.after != null ? ` (${term('xiangting')} ${e.before} → ${e.after})` : '');
      if (f.ok) return `<li class="good">${name(f.type)} ${tileTerm(f.tile)}: ${termHTML('好', 'hǎo', 'good')} ✓${step(f.ev)}${hinted}</li>`;
      if (f.missed) return `<li class="${f.type === 'hu' ? 'bad' : 'ok'}">You passed on ${tileTerm(f.tile)}; ${name(f.type)} was better${step(f.ev)}.</li>`;
      return `<li class="ok">${name(f.type)} ${tileTerm(f.tile)}${step(f.ev)}: ${f.rec.type === 'pass' ? `passing was better – it didn't bring you closer${f.type !== 'hu' ? ' and opens your hand' : ''}` : `${name(f.rec.type)} was better${step(f.rec)}`}.</li>`;
    }
    // discard
    const m = f.mine, b = f.best;
    const val = b.routeDist != null;
    const describe = (o) => (val
      ? (o.valid > 0 ? `${term('ting')} ${o.valid} tiles worth enough 番` : o.route ? `${routeLabel(o.route)} ${awayTxt(o.routeDist)}${o.routeUke ? `, ${o.routeUke} tiles bring it closer` : ''}` : `${term('xiangting')} ${o.shanten}`)
      : `${o.shanten > 0 ? `${term('xiangting')} ${o.shanten}, ` : ''}${o.ukeire} ${term('jinzhang')} ${tilesWithCounts(o.tiles, 6)}`);
    if (f.ok) {
      if (f.defence) return `<li class="good">${term('dapai')} ${tileTerm(f.tile)}: safe play ✓ – you're far from ready and someone looks ${term('tingpai')}.${hinted}</li>`;
      return `<li class="good">${term('dapai')} ${tileTerm(f.tile)}: ${termHTML('好', 'hǎo', 'good')} ✓ ${describe(m)}${hinted}</li>`;
    }
    const risky = f.risky ? `<br>⚠ Risky too: ${tileTerm(f.tile)} had a ${pctTxt(f.mine.danger)} chance to let somebody win; ${tileTerm(f.safest.tile)} only ${pctTxt(f.safest.danger)}.` : '';
    return `<li class="${f.close ? 'ok' : 'bad'}">${term('dapai')} ${tileTerm(f.tile)}: ${describe(m)}.<br>Better: ${f.bestTiles.map(tileTerm).join(' / ')}: ${describe(b)}.${risky}${f.why ? `<br><span class="why-line">${termHTML('为什么', 'wèishénme', 'why')}: ${f.why}</span>` : ''}</li>`;
  }

  /** 可能的牌型: the hands within reach, how far along they are, which tiles help, and an example finished hand. */
  function possibleHandsHTML() {
    if (!needsValue()) return '';
    const g = play.game, p = g.players[0];
    const c = g.counts(0), unseen = g.unseenFor(0);
    const list = [], seen = new Set();
    for (const r of MJ.Plan.routes(g, 0)) {
      const k = r.T.keys.join();
      if (seen.has(k)) continue;
      seen.add(k); list.push(r);
      if (list.length >= 3) break;
    }
    const head = `<h3>${termHTML('可能的牌型', 'kěnéng de páixíng', 'possible hands: patterns within reach that score enough')}</h3>`;
    if (!list.length) return `${head}<p class="small">No hand worth ${fanTxt(minFan())} is within reach any more – think about playing safe.</p>`;
    const cards = list.map((r) => {
      const T = r.T;
      const prog = MJ.Plan.routeProgress(T, c, p.melds);
      const useful = MJ.Plan.usefulFor(T, c, p.melds, unseen);
      const ex = MJ.Plan.exampleHand(g, 0, T);
      let progress = '';
      if (T.sets.length) {
        progress += `<span class="rc-sets">${prog.sets.map((st) => `<span class="rc-set">${st.map((x) => tileHTML(x.t, { size: 'xs', label: false, cls: x.state === 'missing' ? 'missing' : x.state === 'meld' ? 'open' : '' })).join('')}</span>`).join('')}</span>`;
      }
      if (T.filter) {
        const suit = [0, 1, 2].find((s0) => T.filter[s0 * 9]);
        const honors = !!T.filter[27];
        progress += `<span class="small">Only ${termHTML(MJ.SUITS[suit].zh, MJ.SUITS[suit].py, MJ.SUITS[suit].en)}${honors ? ' + honors' : ''}: ${prog.offSuit ? `<b>${prog.offSuit}</b> tile${prog.offSuit > 1 ? 's' : ''} of other suits to get rid of` : 'no tiles of other suits left'}.</span>`;
      }
      if (T.shape === 'pungs') progress += `<span class="small">Only ${term('kezi')}: ${prog.trips} triplet${prog.trips === 1 ? '' : 's'} and ${prog.pairs} pair${prog.pairs === 1 ? '' : 's'} so far.</span>`;
      if (T.shape === 'pairs') { const n = c.reduce((a, x) => a + Math.floor(x / 2), 0); progress += `<span class="small">${n} of 7 pairs.</span>`; }
      if (T.shape === 'thirteen') { const n = MJ.YAOJIU.filter((t) => c[t]).length; progress += `<span class="small">${n} of the 13 kinds of 1, 9 and honors.</span>`; }
      if (T.shape === 'knit13') progress += `<span class="small">${prog.distinct} different tiles; you need 14 that never touch.</span>`;
      const exHTML = ex ? `<div class="rc-ex"><span class="small">e.g.</span> ${tilesRow(ex.concealed.slice().sort((a, b) => a - b), { size: 'xs', label: false })}${p.melds.length ? `<span class="meld-sep"></span>${p.melds.map((m) => tilesRow(m.tiles, { size: 'xs', label: false, cls: 'open' })).join(' ')}` : ''}
          <div class="rc-score">→ <b>${fanTxt(ex.score.fan)}</b>: ${ex.score.items.map((it) => `${term(it.key)} ${it.fan}`).join(' + ')}</div></div>` : '';
      return `<div class="route-card">
        <div class="rc-head"><span>${routeLabel(T)}</span><span class="rc-away">${awayTxt(r.d)}</span></div>
        ${progress ? `<div class="rc-prog">${progress}</div>` : ''}
        <div class="rc-need small">${useful.length ? `Helps now: ${tilesWithCounts(useful, 8)}` : 'No single tile helps right now.'}</div>
        ${exHTML}
      </div>`;
    }).join('');
    return `${head}<div class="routes">${cards}</div>`;
  }

  // ---------------- explanations (为什么 why) ----------------
  const myCounts = () => MJ.toCounts(play.game.players[0].hand);
  const INF = () => MJ.Plan.INF;

  /** What a tile does in the hand – why throwing it away is cheap or expensive. */
  function tileRole(c, t, route = null) {
    const g = play.game, p = g.players[0];
    const n = c[t];
    if (route && route.shape === 'pairs') {
      const left = g.unseenFor(0)[t];
      if (n >= 2) return n === 2 ? 'already a pair' : 'a pair with a spare copy';
      return left ? `a single – ${left} cop${left === 1 ? 'y is' : 'ies are'} still out there to pair it` : 'a single that can never become a pair – all other copies are gone';
    }
    if (t >= 27) {
      const value = t >= 31 || t - 27 === p.seatWind || t - 27 === g.roundWind;
      if (n >= 3) return `part of a ${term('kezi')}`;
      if (n === 2) return value ? `a pair of a value honor – one more copy makes a ${term('kezi')} that scores ${term('fan')}` : `a pair – it can be your ${term('jiang')}`;
      return value ? `a lone value honor (scores only as a ${term('kezi')} – needs two more copies)` : 'a lone honor that scores nothing';
    }
    const k = t % 9;
    const has = (d) => k + d >= 0 && k + d <= 8 && c[t + d] > 0;
    if (n >= 3) return `part of a ${term('kezi')}`;
    if (n === 2) return `part of a pair (a possible ${term('jiang')} or ${term('kezi')})`;
    if ((has(-1) && has(1)) || (has(-2) && has(-1)) || (has(1) && has(2))) return `part of a ${term('shunzi')}`;
    if (has(-1) || has(1)) {
      const edge = (k === 0 && has(1)) || (k === 8 && has(-1)) || (k === 1 && has(-1)) || (k === 7 && has(1));
      return edge ? 'part of an edge shape (only one tile completes 12 or 89)' : 'part of a two-sided shape (two tiles complete it)';
    }
    if (has(-2) || has(2)) return 'part of a gap shape (only the middle tile completes it)';
    return k === 0 || k === 8 ? 'a lone 1 or 9 – few tiles can join it' : 'isolated – no tile within two numbers';
  }

  /** Useful tiles of option x that option y doesn't have. */
  function lostUseful(x, y) {
    const keep = new Set((y.tiles || []).map((u) => u.tile));
    return (x.tiles || []).filter((u) => !keep.has(u.tile));
  }

  /** Why the coach prefers discard b over discard a – the first criterion (in the planner's order) where they differ. */
  function decidingReason(b, a, c = myCounts()) {
    const B = tileTerm(b.tile), A = tileTerm(a.tile);
    const inf = INF();
    const routeOf = (o) => (o.route && o.routeDist < inf ? routeLabel(o.route) : null);
    let why = '';
    if (needsValue()) {
      if (b.valid > 0 && !(a.valid > 0)) {
        why = a.shanten === 0
          ? `Discarding ${A} also leaves you ${term('tingpai')}, but none of its winning tiles scores enough ${term('fan')} – a dead wait. ${B} keeps ${b.valid} winning tiles that do.`
          : `Discarding ${B} keeps you ${term('tingpai')} on ${b.valid} winning tiles worth enough ${term('fan')}; discarding ${A} would take you out of 听牌.`;
      } else if (b.valid > 0 && a.valid > 0 && b.valid !== a.valid) {
        why = `Both keep you ready, but ${B} leaves more winning tiles that score enough: ${b.valid} instead of ${a.valid}.`;
      } else if (b.routeDist !== a.routeDist) {
        why = a.routeDist >= inf
          ? `Discarding ${A} would break every route to ${fanTxt(minFan())}; discarding ${B} keeps ${routeOf(b)} ${awayTxt(b.routeDist)}.`
          : `Discarding ${B} keeps ${routeOf(b)} ${awayTxt(b.routeDist)}; discarding ${A} would leave your best route ${awayTxt(a.routeDist)}${routeOf(a) && a.route !== b.route ? ` (${routeOf(a)})` : ''}.`;
      } else if (b.routeUke !== a.routeUke && b.route) {
        const rb = tileRole(c, b.tile, b.route), ra = tileRole(c, a.tile, b.route);
        why = `Both keep ${routeOf(b)} ${awayTxt(b.routeDist)}, but after discarding ${B} more tiles bring it closer: ${b.routeUke} instead of ${a.routeUke}.` +
          (rb !== ra ? ` ${B} is ${rb}; ${A} is ${ra}.` : '');
      }
    }
    if (!why && b.shanten !== a.shanten) {
      why = `${B} keeps you ${b.shanten} step${b.shanten === 1 ? '' : 's'} from ${term('tingpai')}; discarding ${A} would make it ${a.shanten}, because ${A} is ${tileRole(c, a.tile)}.`;
    }
    if (!why && b.ukeire !== a.ukeire) {
      const lost = lostUseful(b, a);
      why = `More useful tiles (${term('jinzhang')}): ${b.ukeire} after discarding ${B}, ${a.ukeire} after discarding ${A}` +
        (lost.length ? ` – you'd lose ${tilesWithCounts(lost, 6)} as useful tiles, because ${A} is ${tileRole(c, a.tile)}.` : '.');
    }
    if (!why) {
      const rb = tileRole(c, b.tile, b.route), ra = tileRole(c, a.tile, b.route);
      why = rb !== ra ? `Both are equally fast; ${B} is the weaker tile – it is ${rb}, while ${A} is ${ra}.` : `Both are equally fast and do the same job (${rb}); either is fine.`;
    }
    // danger, when somebody is getting close
    if (b.danger != null && a.danger != null && play.advice && play.advice.threats && play.advice.threats.some((th) => th.level >= 1)) {
      if (a.danger - b.danger >= 0.02) why += ` ${B} is also safer: ${pctTxt(b.danger)} chance to deal in vs ${pctTxt(a.danger)}.`;
      else if (b.danger - a.danger >= 0.02) why += ` (${B} is riskier – ${pctTxt(b.danger)} vs ${pctTxt(a.danger)} – but the hand is worth pushing.)`;
    }
    return why;
  }

  /** The coach's reasoning for a turn: situation, the deciding reason, and why not the next alternatives. */
  function whyTurnHTML(adv) {
    const best = adv.ranked[0];
    const c = myCounts();
    const items = [];
    // the situation
    if (best.shanten === 0 && (!needsValue() || best.valid > 0)) items.push(`After this discard you are ${term('tingpai')} – one tile from winning.`);
    else if (needsValue() && best.route && best.routeDist < INF()) items.push(`You're ${best.shanten} step${best.shanten === 1 ? '' : 's'} from ${term('tingpai')}. To reach ${fanTxt(minFan())} you're heading for ${routeLabel(best.route)}, ${awayTxt(best.routeDist)}.`);
    else items.push(`You're ${best.shanten} step${best.shanten === 1 ? '' : 's'} from ${term('tingpai')}, so the goal is to keep as many useful tiles (${term('jinzhang')}) as possible.`);
    if (adv.fold) {
      const th = adv.threats.filter((x) => x.level >= 2).sort((a, b) => (b.pReady || 0) - (a.pReady || 0))[0];
      items.push(`<b>Defence:</b> ${th ? `${seatTerm(th.seat)} looks ready${th.pReady != null ? ` (about ${Math.round(th.pReady * 100)}%)` : ''}` : 'someone looks ready'} and you're far from winning, so the chance of dealing in matters more than speed. The safest discard is ${tileTerm(adv.safest.tile)} (${pctTxt(adv.safest.danger)}).`);
    }
    // the deciding reason against the best different alternative
    const alts = adv.ranked.filter((o) => !adv.tiedTiles.includes(o.tile));
    if (alts.length) items.push(`<b>Why ${tileTerm(best.tile)}?</b> ${decidingReason(best, alts[0], c)}`);
    else items.push(`<b>Why ${tileTerm(best.tile)}?</b> It is ${tileRole(c, best.tile)}.`);
    if (adv.tiedTiles.length > 1) items.push(`${adv.tiedTiles.filter((t) => t !== best.tile).slice(0, 2).map(tileTerm).join(' / ')} would be just as good.`);
    const said = new Set([items[items.length - 1]]);
    for (const a of alts.slice(1, 3)) {
      const r = decidingReason(best, a, c);
      const shape = r.replace(/<[^>]*>/g, '').replace(/[^ ]*[一二三四五六七八九东南西北中发白][^ ]*/g, '').slice(0, 60);
      if (said.has(shape)) continue; // don't repeat the same kind of reason
      said.add(shape);
      items.push(`<b>Why not ${tileTerm(a.tile)}?</b> ${r}`);
    }
    return `<h3>${termHTML('为什么', 'wèishénme', 'why')}</h3><ul class="why">${items.map((x) => `<li>${x}</li>`).join('')}</ul>`;
  }

  /** Pros and cons of claiming, and why the coach recommends what it does. */
  function whyClaimHTML(adv) {
    const g = play.game;
    const r = adv.rec;
    const items = [];
    const opts = play.pending.opts;
    const menqingKey = g.rules.id === 'guobiao' ? 'gb_menqianqing' : g.rules.id === 'hongkong' ? 'hk_menqing' : 'menqing';
    const menqingFan = g.rules.id === 'guobiao' ? 2 : 1;
    const step = (e) => (e.routeBefore != null && e.type !== 'hu'
      ? `${termHTML('目标', 'mùbiāo', 'route')} ${awayTxt(e.routeBefore)} → ${awayTxt(e.routeAfter)}`
      : `${term('xiangting')} ${e.before} → ${e.after}`);
    const nameOf = (e) => (e.type === 'chi' ? `${term('chi')} (${tilesRow([adv.tile, ...e.pair].sort((x, y) => x - y), { size: 'xs', label: false })})` : term(e.type === 'gang' ? 'gang' : e.type));
    if (r.type === 'hu') {
      items.push(`This tile completes your hand${opts.huScore ? ` for ${fanTxt(opts.huScore.fan)}` : ''} – always take a win.`);
    } else {
      for (const e of adv.evals.filter((x) => x.type !== 'hu')) {
        const better = e.routeAfter != null ? e.routeAfter < e.routeBefore : e.after < e.before;
        const same = e.routeAfter != null ? e.routeAfter === e.routeBefore : e.after === e.before;
        items.push(`${nameOf(e)}: ${step(e)} – ${better ? 'brings you closer' : same ? 'no progress' : 'makes your hand slower'}${e.value ? `; a ${term('kezi')} of this tile also scores ${term('fan')}` : ''}.`);
      }
      if (adv.concealed) items.push(`Any claim opens your hand: ${term(menqingKey)} (${fanTxt(menqingFan)}) is lost${g.rules.sevenPairs ? `, and ${term(g.rules.id === 'guobiao' ? 'gb_qidui' : 'qidui')} becomes impossible` : ''}. Claimed sets also show the table what you're collecting.`);
      if (r.type === 'pass') items.push(`<b>So: ${term('guo')}.</b> Taking the tile isn't worth giving up a concealed hand and your flexibility.`);
      else items.push(`<b>So: ${nameOf(r)}.</b> The progress is worth more than staying concealed.`);
    }
    return `<h3>${termHTML('为什么', 'wèishénme', 'why')}</h3><ul class="why">${items.map((x) => `<li>${x}</li>`).join('')}</ul>`;
  }

  function coachHTML() {
    const g = play.game;
    const on = settings.coach;
    const show = revealed();
    const hintBtn = `<button type="button" class="btn small-btn" data-act="hint">${btnLabel('提示', 'tíshì', 'hint')}</button>`;
    let body = '';
    const wanted = rulesOf(settings.rules);
    if (wanted.id !== g.rules.id) {
      body += `<p class="rules-note">Rules for new games: ${termHTML(wanted.short.zh, wanted.short.py, wanted.en)}. <button type="button" class="btn small-btn" data-act="newrules">Start one now</button></p>`;
    }
    if (on && !play.result) {
      const adv = play.advice;
      if (adv && adv.kind === 'turn') {
        if (adv.canHu) {
          body += `<p class="coach-big good">${termHTML('可以胡', 'kěyǐ hú', 'you can win')}! ${fanTxt(adv.huScore.fan)}. Press ${term('hu')}.</p>`;
        } else {
          if (adv.huScore && !adv.huScore.ok) body += `<p class="warn">Your hand is complete, but only ${fanTxt(adv.huScore.fan)}. ${g.rules.short.zh} needs ${fanTxt(minFan())} to win (${termHTML('起和', 'qǐ hú', 'minimum to declare a win')}).</p>`;
          body += threatsHTML(adv.threats);
          const best = adv.ranked[0];
          if (!show) {
            body += `<p class="coach-big">${term('xiangting')}: <b>${adv.handShanten}</b></p><p class="small">Pick your discard, then see the review – or ask for a ${term('tishi')}.</p>${hintBtn}`;
          } else {
            const sugg = `${term('dapai')} ${adv.bestTiles.map(tileTerm).join(' / ')}`;
            body += `<p class="coach-big">${best.shanten === 0 && (!needsValue() || best.valid > 0) ? `${sugg} → ${term('tingpai')}!` : `${termHTML('建议', 'jiànyì', 'suggestion')}: ${sugg}`}</p>`;
            if (adv.fold) body += `<p class="small">Or defend: ${term('dapai')} ${tileTerm(adv.safest.tile)} ${dangerDot(adv.safest.danger)} – you're ${best.routeDist != null ? awayTxt(best.routeDist) : `${best.shanten} steps`} from ready, so dealing in costs more than you're likely to win.</p>`;
            const tops = adv.ranked.slice(0, 3);
            const hasThreat = adv.threats.some((th) => th.level >= 1);
            body += optionsTable(tops, { danger: hasThreat, route: needsValue() });
            if (best.shanten === 0 && best.waits) body += `<p class="small">Then you ${term('ting')}:</p>${waitsHTML(best.waits)}`;
            body += whyTurnHTML(adv);
            if (adv.goodKongs.length) body += `<p class="small">You can also declare a ${term('gang')}: it doesn't hurt your hand.</p>`;
          }
        }
      } else if (adv && adv.kind === 'claim') {
        if (!show) {
          body += `<p class="coach-big">${termHTML('要不要', 'yào bu yào', 'take it or not?')}</p><p class="small">Decide whether to claim ${tileTerm(adv.tile)} – or ask for a ${term('tishi')}.</p>${hintBtn}`;
        } else {
          const r = adv.rec;
          const name = { hu: '胡', gang: '杠', peng: '碰', chi: '吃', pass: '过' }[r.type];
          const key = { hu: 'hu', gang: 'gang', peng: 'peng', chi: 'chi', pass: 'guo' }[r.type];
          let why = '';
          if (r.type === 'hu') why = `This tile completes your hand${play.pending.opts.huScore ? ` (${fanTxt(play.pending.opts.huScore.fan)})` : ''}.`;
          else if (r.type === 'pass') {
            const e = adv.evals.filter((x) => x.type !== 'hu');
            if (e.length) {
              why = needsValue()
                ? `Claiming doesn't bring a scoring ${termHTML('目标', 'mùbiāo', 'route')} closer.`
                : `Claiming doesn't bring you closer: ${term('xiangting')} stays ${e[0].before}${e.some((x) => x.after > x.before) ? ' or gets worse' : ''}.`;
              if (adv.concealed) why += ` Staying concealed keeps ${needsValue() ? term(g.rules.id === 'guobiao' ? 'gb_menqianqing' : 'hk_menqing') : term('menqing')} possible.`;
            }
          } else if (r.routeBefore != null) {
            why = `${termHTML('目标', 'mùbiāo', 'route')}: ${awayTxt(r.routeBefore)} → ${awayTxt(r.routeAfter)}; ${term('xiangting')} ${r.before} → ${r.after}.`;
          } else {
            why = `${term('xiangting')} ${r.before} → ${r.after}${r.value ? `. A ${term('kezi')} of this tile also scores ${term('fan')}.` : '.'}`;
          }
          body += `<p class="coach-big">${termHTML('建议', 'jiànyì', 'suggestion')}: ${termHTML(name, MJ.TERMS[key].py, MJ.TERMS[key].en)}</p><p class="small">${why}</p>` + whyClaimHTML(adv);
        }
      } else {
        const p = g.players[0];
        if (p.hand.length % 3 === 1) {
          const st = MJ.Coach.status(g, 0);
          body += threatsHTML(st.threats);
          if (st.shanten === 0) body += `<p class="coach-big good">${term('tingpai')}! ${term('ting')}:</p>${waitsHTML(st.waits)}`;
          else body += `<p class="coach-big">${term('xiangting')}: <b>${st.shanten}</b></p><p class="small">${st.shanten} useful tile${st.shanten > 1 ? 's' : ''} away from ${term('tingpai')}.</p>`;

        }
      }
      if (!(adv && adv.kind === 'claim') && !(adv && adv.canHu)) body += possibleHandsHTML();
      if (play.feedback.length) {
        body += `<h3>${termHTML('回顾', 'huígù', 'review of your choices')}</h3><ul class="feedback">${play.feedback.map(feedbackHTML).join('')}</ul>`;
      }
    } else if (!on) {
      body += `<p class="small">The coach is off. Turn it on to see suggestions.</p>`;
    }
    const log = play.log.slice(0, 8).map((e) => `<li>${eventText(e)}</li>`).join('');
    return `<aside class="coach">
      <div class="coach-head">
        <h2>${term('jiaolian')}</h2>
        <label class="mini-switch" for="coach-toggle"><input type="checkbox" id="coach-toggle" data-pref="coach" ${on ? 'checked' : ''}><span class="switch" aria-hidden="true"></span><span class="sr">Coach on</span></label>
      </div>
      ${body}
      <h3>${termHTML('牌局记录', 'páijú jìlù', 'game log')}</h3>
      <ul class="log">${log || '<li class="small">…</li>'}</ul>
      <div class="coach-foot">
        <a class="btn ghost small-btn" href="#fans-${g.rules.id}">${btnLabel('番种表', 'fānzhǒng biǎo', 'scoring patterns')}</a>
        <button type="button" class="btn ghost small-btn" data-act="newmatch">${play.confirmNew ? 'Tap again to start over' : btnLabel('新对局', 'xīn duìjú', 'new game')}</button>
      </div>
    </aside>`;
  }

  /** How the payments were worked out, for the result screen. */
  function paymentNote(res) {
    const r = play.game.rules;
    if (res.type !== 'win') return 'The wall ran out. Nobody pays.';
    const f = res.score.fan;
    if (r.id === 'guobiao') return `${r.short.zh}: everyone pays the base of 8 (底分); ${res.selfDraw ? 'on 自摸 everyone' : 'the discarder'} also pays the ${fanTxt(f)}.`;
    if (r.id === 'hongkong') return `${r.short.zh}: ${fanTxt(Math.min(f, r.maxFan))} = ${MJ.HK_TABLE[Math.min(f, r.maxFan)]} points. ${res.selfDraw ? 'On 自摸 everyone pays in full.' : 'The discarder pays in full, the other two pay half.'}`;
    return res.selfDraw ? 'On 自摸 everyone pays the 番.' : 'The discarder pays the 番.';
  }

  function resultHTML() {
    const res = play.result;
    if (!res) return '';
    const m = play.match;
    let head, hand = '', fans = '';
    if (res.type === 'win') {
      const how = res.selfDraw ? term('zimo') : `${term('hu')} · ${seatTerm(res.from)} ${term('dianpao')}`;
      head = `<h2 class="res-title">${seatTerm(res.winner)} ${termHTML('胡了', 'hú le', 'won')}!</h2><p class="res-how">${how}</p>`;
      const groups = decompositionGroups(res.score, res.concealedTiles);
      hand = groupsHTML(groups, res.tile);
      fans = fanList(res.score);
    } else {
      head = `<h2 class="res-title">${term('liuju')}</h2>`;
    }
    const pay = [0, 1, 2, 3].map((s) => {
      const d = res.payments[s];
      return `<tr><td>${seatTerm(s)}</td><td class="num ${d > 0 ? 'pos' : d < 0 ? 'neg' : ''}">${d > 0 ? '+' : ''}${d}</td><td class="num">${m.scores[s]}</td></tr>`;
    }).join('');
    const others = [1, 2, 3].map((s) => {
      const p = play.game.players[s];
      return `<div class="other-hand"><span>${seatTerm(s)}</span><span class="hand-row">${tilesRow(p.hand.slice().sort((a, b) => a - b), { size: 'xs', label: false })}</span></div>`;
    }).join('');
    const rv = play.handReview;
    const good = rv.filter((f) => f.ok).length;
    const review = rv.length ? `<details class="hand-review"><summary>${termHTML('回顾', 'huígù', 'review')} – your choices this hand: ${good} good, ${rv.length - good} to improve</summary><ul class="feedback">${rv.map(feedbackHTML).join('')}</ul></details>` : '';
    const dealerNote = res.dealerKept ? `${term('lianzhuang')}: the dealer stays.` : `The dealer passes to ${seatTerm(m.dealer)}.`;
    return `<div class="overlay" role="dialog" aria-modal="true" aria-label="Result">
      <div class="result">
        ${head}
        ${hand}
        ${fans}
        <p class="small">${paymentNote(res)}</p>
        <div class="table-wrap"><table class="pay-table"><thead><tr><th></th><th class="num">${termHTML('本局', 'běn jú', 'this hand')}</th><th class="num">${term('fenshu')}</th></tr></thead><tbody>${pay}</tbody></table></div>
        <p class="small">${dealerNote}</p>
        ${review}
        <details><summary>Everyone's hands</summary>${others}</details>
        <div class="res-actions">
          <button type="button" class="btn ghost" data-act="closeresult">See table</button>
          <button type="button" class="btn primary" data-act="nexthand">${btnLabel('下一局', 'xià yì jú', 'next hand')}</button>
        </div>
      </div>
    </div>`;
  }

  function renderPlay() {
    const g = play.game;
    if (!g) return;
    const p = g.players[0];
    const { tiles, drawn } = myHandTiles();
    const myTurn = play.pending && play.pending.kind === 'turn';
    const hints = revealed() && myTurn && play.advice ? play.advice.bestTiles : [];
    // deal-in risk above each tile once the suggestion is shown and somebody is getting close
    const riskOf = new Map();
    if (revealed() && myTurn && play.advice && play.advice.kind === 'turn' && play.advice.threats.some((th) => th.level >= 1)) {
      for (const r of play.advice.ranked) riskOf.set(r.tile, r.danger || 0);
    }
    const riskAttrs = (t) => (riskOf.has(t) ? ` data-risk="${pctTxt(riskOf.get(t))}"` : '');
    const riskCls = (t) => (riskOf.has(t) ? ` risk r${riskClass(riskOf.get(t))}` : '');
    let handHTML = tiles.map((t, i) => tileHTML(t, { btn: true, size: 'hand', cls: `${play.selected === i ? 'sel' : ''} ${hints.includes(t) ? 'hint' : ''}${riskCls(t)}`, attrs: `data-act="pick" data-i="${i}" ${myTurn ? '' : 'aria-disabled="true"'}${riskAttrs(t)}` })).join('');
    if (drawn != null) {
      const i = tiles.length;
      handHTML += `<span class="drawn-gap"></span>` + tileHTML(drawn, { btn: true, size: 'hand', cls: `drawn ${play.selected === i ? 'sel' : ''} ${hints.includes(drawn) ? 'hint' : ''}${riskCls(drawn)}`, attrs: `data-act="pick" data-i="${i}"${riskAttrs(drawn)}` });
    }
    const myTurnNow = g.turn === 0 && !play.result;
    const bubble = play.bubbles[0];
    const r = g.rules;
    app.innerHTML = `
      <div class="play">
        <div class="table">
          ${oppHTML(2, 'top')}
          ${oppHTML(3, 'left')}
          ${oppHTML(1, 'right')}
          <div class="center">
            <div class="center-row">${term('quanfeng')} <b class="big-zh">${WIND[g.roundWind]}</b></div>
            <div class="center-row">${term('paiqiang')} <b>${g.wallCount}</b></div>
            <div class="center-row small">${termHTML('第' + play.match.handNo + '局', 'dì ' + play.match.handNo + ' jú', 'hand number ' + play.match.handNo)}</div>
            <div class="center-row small">${termHTML(r.short.zh, r.short.py, r.en)}${r.minFan > 1 ? ` · ${termHTML(r.minFan + '番起和', r.minFan + ' fān qǐ hú', 'you need at least ' + r.minFan + ' 番 to win')}` : ''}</div>
          </div>
          <section class="seat me ${myTurnNow ? 'turn' : ''}" data-seat="0">
            ${seatHead(0)}
            ${riverHTML(0)}
            ${bubble ? `<div class="bubble"><ruby>${bubble.zh}<rt>${bubble.py}</rt></ruby></div>` : ''}
          </section>
          <section class="my-hand">
            ${meldsHTML(p.melds, 'sm', true)}
            <div class="hand ${myTurn ? 'active' : ''}">${handHTML}</div>
            ${actionsHTML()}
          </section>
        </div>
        ${coachHTML()}
      </div>
      ${play.result && !play.hideResult ? resultHTML() : ''}
      ${play.result && play.hideResult ? `<div class="float-next"><button type="button" class="btn primary" data-act="showresult">Show result</button></div>` : ''}`;
    play.animated = g.eventId;
  }

  // ---------------- 番 reference: one page per scoring system, Chinese + English ----------------
  function renderFans(arg) {
    const id = MJ.RULESETS[arg] ? arg : settings.rules;
    const rows = MJ.FAN_TABLES[id] || [];
    const groups = [];
    for (const row of rows) {
      let g = groups[groups.length - 1];
      if (!g || g.fan !== row.fan) groups.push(g = { fan: row.fan, rows: [] });
      g.rows.push(row);
    }
    const intro = (MJ.FAN_INTRO || {})[id] || { zh: '', en: '' };
    const shortEn = (k) => esc((MJ.TERMS[k].en || '').split(' – ')[0]);
    const card = (row) => {
      const t = MJ.TERMS[row.key];
      const ex = (MJ.FAN_EXPLAIN || {})[row.key] || {};
      const excl = id === 'guobiao' ? (MJ.GB_EXCL || {})[row.key.slice(3)] || [] : [];
      const fanLabel = id === 'hongkong' && row.fan >= 10 ? term('baopeng') : `<b>${row.fan}</b> 番`;
      return `<article class="fan-card" id="fan-${row.key}">
        <header><span class="fc-name"><ruby>${t.zh}<rt>${t.py}</rt></ruby></span><span class="fc-fan">${fanLabel}</span>
          <button type="button" class="say" data-act="say" data-zh="${esc(t.zh)}" aria-label="Say ${esc(t.zh)}">${SPEAKER}</button></header>
        <p class="fc-zh" lang="zh-CN">${rich(ex.zh || '')}</p>
        <p class="fc-en">${esc(ex.en || t.en)}</p>
        ${excl.length ? `<p class="fc-excl">${term('buji')}：${excl.map((k) => MJ.TERMS['gb_' + k] ? term('gb_' + k) : k).join('、<wbr>')}<br><span class="muted">Not also counted: ${excl.map((k) => MJ.TERMS['gb_' + k] ? shortEn('gb_' + k) : k).join(', ')}</span></p>` : ''}
      </article>`;
    };
    app.innerHTML = `
      <h1 class="page-title">${termHTML('番种表', 'fānzhǒng biǎo', 'table of scoring patterns')} <span class="sub">Scoring patterns</span></h1>
      <nav class="tabs" aria-label="Rules">${Object.values(MJ.RULESETS).map((x) => `<a class="tab ${x.id === id ? 'on' : ''}" href="#fans-${x.id}">${btnLabel(x.short.zh, x.short.py, x.short.en)}</a>`).join('')}</nav>
      <section class="fan-intro">
        <div class="fi-zh" lang="zh-CN">${rich(intro.zh)}</div>
        <div class="fi-en">${intro.en}</div>
      </section>
      <nav class="fan-toc" aria-label="Jump to">${groups.map((g) => `<a href="#fans-${id}" data-act="fanjump" data-v="fg-${g.fan}">${id === 'hongkong' && g.fan >= 10 ? '爆棚' : g.fan + ' 番'}</a>`).join('')}</nav>
      ${groups.map((g) => `<h2 class="fan-group" id="fg-${g.fan}">${id === 'hongkong' && g.fan >= 10 ? `${term('baopeng')} <span class="sub">limit hands</span>` : `${g.fan} 番`} <span class="muted">· ${g.rows.length}</span></h2>
        <div class="fan-cards">${g.rows.map(card).join('')}</div>`).join('')}`;
  }


  // ---------------- global events ----------------
  document.addEventListener('click', (ev) => {
    const actEl = ev.target.closest('[data-act]');
    if (actEl && !actEl.disabled) {
      handleAct(actEl.dataset.act, actEl, ev);
      return;
    }
    const termEl = ev.target.closest('.term');
    if (termEl) { if (tipFor === termEl) hideTip(); else tipForTerm(termEl); return; }
    const tileEl = ev.target.closest('.tile[data-t]');
    if (tileEl) { if (tipFor === tileEl) hideTip(); else tipForTile(tileEl); return; }
    hideTip();
  });

  document.addEventListener('keydown', (ev) => {
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('.term, span.tile[data-t]')) {
      ev.preventDefault();
      ev.target.click();
    }
    if (ev.key === 'Escape') hideTip();
  });

  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.dataset.pref) {
      settings[el.dataset.pref] = el.type === 'checkbox' ? el.checked : el.value;
      saveSettings();
      if (view === 'play') renderPlay();
      if (view === 'prefs' && el.dataset.pref === 'rules') renderPrefs();
    }
  });

  document.addEventListener('submit', (ev) => {
    if (ev.target.dataset.form === 'account') { ev.preventDefault(); doLogin(false); }
  });

  document.addEventListener('input', (ev) => {
    if (ev.target.id === 'q') { wordsQuery = ev.target.value; renderWordList(); }
  });

  function handleAct(act, el, ev) {
    const v = el.dataset.v;
    hideTip();
    switch (act) {
      // lessons
      case 'step': lessonState.step = +el.dataset.i; renderLesson(); window.scrollTo(0, 0); break;
      case 'qans': answerQuiz(v); break;
      case 'qpick': {
        const qz = lessonState.quiz; const t = +v;
        if (qz.sel.has(t)) qz.sel.delete(t); else qz.sel.add(t);
        rerenderWidget(); break;
      }
      case 'qwait': answerQuiz('check'); break;
      case 'qnext': {
        const qz = lessonState.quiz;
        Object.assign(qz, { q: MJ.Questions[qz.fn || qz.gen](qz.level), answer: null, sel: new Set() });
        rerenderWidget(); break;
      }
      case 'mcq': {
        const st = lessonState.mcq; st.answer = +v;
        const ok = +v === MJ.MCQ[st.set || 'flow'][st.i].answer;
        if (ok) st.right++;
        recordStat(st.set || 'flow', ok);
        rerenderWidget(); break;
      }
      case 'mcqnext': { const st = lessonState.mcq; st.i++; st.answer = null; rerenderWidget(); break; }
      case 'mcqreset': lessonState.mcq = null; rerenderWidget(); break;
      case 'say': speak(el.dataset.zh, true); break;
      case 'login': doLogin(false); break;
      case 'register': doLogin(true); break;
      case 'syncnow': acct.msg = ''; Store.syncNow(); break;
      case 'logout':
        acct.busy = true; renderAccount();
        Store.logout().finally(() => { acct.busy = false; acct.msg = 'Signed out. Data stays saved in this browser.'; acct.avail = null; renderPrefs(); });
        break;
      case 'resetprogress': for (const k of Object.keys(progress)) delete progress[k]; saveProgress(); renderPrefs(); break;

      // play
      case 'pick': {
        if (!play.pending || play.pending.kind !== 'turn') {
          tipForTile(el); return;
        }
        const i = +el.dataset.i;
        if (play.selected === i) {
          const { tiles, drawn } = myHandTiles();
          const all = drawn != null ? tiles.concat([drawn]) : tiles;
          resolvePending({ type: 'discard', tile: all[i] });
        } else {
          play.selected = i;
          const t = +el.dataset.t;
          if (settings.speak) speak(MJ.tileName(t).zh);
          renderPlay();
        }
        break;
      }
      case 'discard': {
        const { tiles, drawn } = myHandTiles();
        const all = drawn != null ? tiles.concat([drawn]) : tiles;
        if (play.selected != null) resolvePending({ type: 'discard', tile: all[play.selected] });
        break;
      }
      case 'hu': resolvePending({ type: 'hu' }); break;
      case 'angang': resolvePending({ type: 'angang', tile: +v }); break;
      case 'jiagang': resolvePending({ type: 'jiagang', tile: +v }); break;
      case 'c-hu': resolvePending({ type: 'hu' }); break;
      case 'c-gang': resolvePending({ type: 'gang' }); break;
      case 'c-peng': resolvePending({ type: 'peng' }); break;
      case 'c-chi': resolvePending({ type: 'chi', pair: play.pending.opts.chi[+v] }); break;
      case 'c-pass': resolvePending({ type: 'pass' }); break;
      case 'nexthand': {
        play.hideResult = false;
        const r = play.nextHand; play.nextHand = null; if (r) r();
        break;
      }
      case 'hint': play.hint = true; renderPlay(); break;
      case 'fanjump': { ev.preventDefault(); const el = document.getElementById(v); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); break; }
      case 'userules': {
        settings.rules = v; saveSettings();
        if (play.match && play.match.rules.id !== v) { play.confirmNew = false; startMatch(null); }
        location.hash = '#play';
        break;
      }
      case 'newrules': play.confirmNew = false; startMatch(null); break;
      case 'closeresult': play.hideResult = true; renderPlay(); break;
      case 'showresult': play.hideResult = false; renderPlay(); break;
      case 'newmatch': {
        if (!play.confirmNew) {
          play.confirmNew = true; renderPlay();
          setTimeout(() => { if (play.confirmNew) { play.confirmNew = false; renderPlayIfVisible(); } }, 3000);
        } else {
          play.confirmNew = false; startMatch(null);
        }
        break;
      }
      default: break;
    }
  }

  updateChip();
  route();
  Store.start();
})();
