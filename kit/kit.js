/* kit.js: the small things every Gort Arcade game needs.
   Kit.load / Kit.save       read and write saved progress (never throws)
   Kit.arcade(a)             shows a "back to the arcade" link, but only on the real site
   Kit.tone({...}), Kit.noise({...})   quick sound effects made on the fly, no sound files
   Kit.muted, Kit.setMuted(b), Kit.unlock()   sound on/off (shared by every game), start audio after a click
   Kit.output(), Kit.noiseBuffer()     where a game plugs in sounds it keeps running itself
   Kit.keys                  a Set of the keys held right now (KeyboardEvent.code)
   Kit.loop(step, update, draw)        fixed-step game loop that pauses while the tab is hidden
   Kit.sharp(canvas)         sizes a canvas to its box at the screen's pixel density, returns {w, h, d}     */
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
  return K;
})();
