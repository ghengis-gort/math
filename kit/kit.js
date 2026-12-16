/* kit.js: the small things every Gort Arcade game needs.
   Kit.load / Kit.save       read and write saved progress (never throws)
   Kit.arcade(a)             shows a "back to the arcade" link, but only on the real site
   Kit.tone({...}), Kit.noise({...})   quick sound effects made on the fly, no sound files
   Kit.muted, Kit.setMuted(b), Kit.unlock()   sound on/off (shared by every game), start audio after a click
   Kit.output(), Kit.noiseBuffer()     where a game plugs in sounds it keeps running itself
   Kit.keys                  a Set of the keys held right now (KeyboardEvent.code)
   Kit.loop(step, update, draw)        fixed-step game loop that pauses while the tab is hidden
   Kit.sharp(canvas)         sizes a canvas to its box at the screen's pixel density, returns {w, h, d}
   Kit.rng(seed)             a random number maker that gives the same numbers for the same seed
   Kit.ach                   achievements: setup(game, list), earn(id, quiet), has(id), count(), total()
   Kit.daily(game)           today's daily challenge: {date, label, seed, rng, best, save(result), share(text)}     */
window.Kit = (() => {
  'use strict';
  const K = {};

  K.load = (key, fallback) => {
    try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; }
  };
  K.save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage off */ } };

  K.arcade = a => {
    if (a && /(^|\.)github\.io$/.test(location.hostname)) { a.href = location.origin + '/math/'; a.hidden = false; }
  };

  /* ---- sound ---- */
  let ac = null, out = null, hiss = null;
  K.muted = !!K.load('gortArcade.muted', false);
  K.unlock = () => {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      out = ac.createGain(); out.gain.value = K.muted ? 0 : 0.45; out.connect(ac.destination);
      const n = ac.sampleRate, buf = ac.createBuffer(1, n, n), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      hiss = buf;
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  };
  // for sounds a game keeps running itself (an engine, tyres): connect them here so the sound switch works on them too
  K.output = () => (K.unlock(), out);
  K.noiseBuffer = () => (K.unlock(), hiss);
  K.setMuted = m => {
    K.muted = !!m; K.save('gortArcade.muted', K.muted);
    if (out) out.gain.setTargetAtTime(K.muted ? 0 : 0.45, ac.currentTime, 0.02);
  };
  // a beep: f = start pitch, f2 = end pitch, t = length in seconds, v = volume, type = wave
  K.tone = ({ f = 440, f2 = 0, t = 0.12, v = 0.2, type = 'square', delay = 0, attack = 0.004 } = {}) => {
    if (K.muted || !ac || ac.state !== 'running') return;
    const t0 = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + t);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
    o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + t + 0.02);
  };
  // a burst of noise through a filter: booms, hits, whooshes
  K.noise = ({ t = 0.25, v = 0.3, f = 1200, f2 = 0, q = 0.8, type = 'lowpass', delay = 0 } = {}) => {
    if (K.muted || !ac || ac.state !== 'running') return;
    const t0 = ac.currentTime + delay, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = hiss; s.loop = true; fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t0); if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t0 + t);
    g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
    s.connect(fl); fl.connect(g); g.connect(out);
    s.start(t0, Math.random() * 0.5); s.stop(t0 + t + 0.02);
  };
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, () => K.unlock(), { passive: true }));

  /* ---- keys ---- */
  K.keys = new Set();
  addEventListener('keydown', e => K.keys.add(e.code));
  addEventListener('keyup', e => K.keys.delete(e.code));
  addEventListener('blur', () => K.keys.clear());

  /* ---- loop ---- */
  K.loop = (step, update, draw) => {
    let last = performance.now(), acc = 0;
    function frame(now) {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (!document.hidden) {
        acc += dt;
        let n = 0;
        while (acc >= step && n++ < 8) { update(step); acc -= step; }
        if (n >= 8) acc = 0;
        draw(acc / step, dt);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };

  K.sharp = cv => {
    const r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return { w: r.width, h: r.height, d };
  };
  /* ---- the same random numbers for the same seed (mulberry32), and a seed from any text ---- */
  K.hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  K.rng = seed => {
    let a = (typeof seed === 'string' ? K.hash(seed) : seed) >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };

  /* ---- a small banner at the top of the screen (achievements, daily results) ---- */
  let toastBox = null; const toasts = [];
  function showToast() {
    if (!toastBox) {
      const st = document.createElement('style');
      st.textContent = `.kit-toast{position:fixed;left:50%;top:max(12px,env(safe-area-inset-top));z-index:2147483000;display:flex;align-items:center;gap:12px;max-width:min(440px,calc(100vw - 24px));padding:10px 18px 10px 12px;border-radius:16px;background:rgba(20,15,30,.95);color:#fff;font:500 14px/1.3 Saira,system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 12px 34px rgba(0,0,0,.5),inset 0 0 0 1px rgba(255,255,255,.14);pointer-events:none;transform:translate(-50%,-160%);transition:transform .4s cubic-bezier(.2,.9,.3,1.15)}
.kit-toast.show{transform:translate(-50%,0)}
.kit-toast svg{flex:none;width:34px;height:34px}
.kit-toast small{display:block;color:#f5d14a;font-size:12px;font-weight:700}
.kit-toast b{display:block;font-size:16px;font-weight:800}
.kit-toast span{display:block;color:#c9c2d4;font-size:13px}
@media (prefers-reduced-motion:reduce){.kit-toast{transition:none}}`;
      document.head.append(st);
      toastBox = document.createElement('div'); toastBox.className = 'kit-toast'; toastBox.setAttribute('role', 'status'); toastBox.setAttribute('aria-live', 'polite');
      document.body.append(toastBox);
    }
    if (toastBox.classList.contains('show') || !toasts.length) return;
    const t = toasts.shift();
    toastBox.innerHTML = `<svg viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="17" fill="#f5d14a" opacity=".16"/><path d="M11 8h12v5a6 6 0 0 1-12 0zM11 10H7.5a3.5 3.5 0 0 0 4 4M23 10h3.5a3.5 3.5 0 0 1-4 4M17 19v4M12.5 26h9M14 23h6v3h-6z" fill="none" stroke="#f5d14a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg><div><small></small><b></b><span></span></div>`;
    toastBox.querySelector('small').textContent = t.kind; toastBox.querySelector('b').textContent = t.name; toastBox.querySelector('span').textContent = t.desc || '';
    requestAnimationFrame(() => toastBox.classList.add('show'));
    [784, 988, 1319].forEach((f, i) => K.tone({ f, t: 0.16, v: 0.12, type: 'triangle', delay: i * 0.07 }));
    setTimeout(() => { toastBox.classList.remove('show'); setTimeout(showToast, 450); }, 3600);
  }
  K.toast = (kind, name, desc) => { toasts.push({ kind, name, desc }); if (document.body) showToast(); else addEventListener('DOMContentLoaded', showToast, { once: true }); };

  /* ---- achievements ----
     gortArcade.ach     = { game: { id: time earned } }
     gortArcade.achList = { game: [{ id, name, desc }] }   so the arcade can list them */
  const ACH = 'gortArcade.ach', ACHLIST = 'gortArcade.achList';
  let achGame = null, achList = [];
  K.ach = {
    setup(game, list) {
      achGame = game; achList = list;
      const all = K.load(ACHLIST, {}) || {};
      all[game] = list.map(({ id, name, desc }) => ({ id, name, desc })); K.save(ACHLIST, all);
    },
    has: id => !!((K.load(ACH, {}) || {})[achGame] || {})[id],
    count: () => Object.keys((K.load(ACH, {}) || {})[achGame] || {}).filter(id => achList.some(a => a.id === id)).length,
    total: () => achList.length,
    // quiet: save it without the banner (for a game that announces it itself)
    earn(id, quiet) {
      if (!achGame) return false;
      const a = achList.find(a => a.id === id); if (!a) return false;
      const all = K.load(ACH, {}) || {}, mine = all[achGame] || (all[achGame] = {});
      if (mine[id]) return false;
      mine[id] = Date.now(); K.save(ACH, all);
      if (!quiet) K.toast('Achievement', a.name, a.desc);
      return true;
    }
  };

  /* ---- daily challenges: the same challenge for everyone on the same day ----
     gortArcade.daily = { days: { 'YYYY-MM-DD': { game: { score, text, lower } } } }   (last 40 days) */
  const DAILY = 'gortArcade.daily';
  const pad = n => String(n).padStart(2, '0');
  K.today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  K.daily = game => {
    const now = new Date(), date = K.today(now), seed = K.hash(game + ':' + date);
    const label = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const read = () => { const d = K.load(DAILY, {}) || {}; d.days = d.days || {}; return d; };
    const best = () => (read().days[date] || {})[game] || null;
    return {
      date, label, seed, rng: () => K.rng(seed), best,
      // result = { score, text, lower: true when a smaller score is better }; keeps the better one; true if it's a new best
      save(result) {
        const d = read(), day = d.days[date] || (d.days[date] = {}), old = day[game];
        const better = !old || (result.lower ? result.score < old.score : result.score > old.score);
        if (better) day[game] = { score: result.score, text: result.text, lower: !!result.lower };
        const keep = Object.keys(d.days).sort().slice(-40); for (const k of Object.keys(d.days)) if (!keep.includes(k)) delete d.days[k];
        K.save(DAILY, d);
        return better;
      },
      // copies (or shares, on phones) a short line about today's result
      async share(text) {
        const line = `Gort Arcade daily challenge, ${label}. ${text} ${location.origin}/math/`;
        try { if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ text: line }); return 'shared'; } } catch (e) { return false; }
        try { await navigator.clipboard.writeText(line); return 'copied'; } catch (e) { return false; }
      }
    };
  };
  // how many days in a row (ending today or yesterday) at least one daily challenge was done
  K.dailyStreak = () => {
    const days = (K.load(DAILY, {}) || {}).days || {};
    const d = new Date(); if (!days[K.today(d)] || !Object.keys(days[K.today(d)]).length) d.setDate(d.getDate() - 1);
    let n = 0; while (days[K.today(d)] && Object.keys(days[K.today(d)]).length) { n++; d.setDate(d.getDate() - 1); }
    return n;
  };
  return K;
})();
