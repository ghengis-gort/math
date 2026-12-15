/* rooms.js: small online rooms for browser games. No accounts, no server to run.

   Everyone with the same four-letter code meets on a Supabase Realtime channel. The channel keeps track of
   who's here and passes one-off messages ("the race starts now"). Each pair of browsers also tries to connect
   directly (WebRTC), and fast-changing data like truck positions goes straight between them. If somebody's
   network blocks that, their data goes through the channel instead, just less often, so everyone can play.

   const room = Rooms.join('KTXR', { me:{n:'Lucas', c:0, v:2}, host:true, on:{ status, members, state, event } });
     room.send(obj)          your latest state. Call it as often as you like.
     room.emit(name, data)   a one-off everyone should get. Add a third argument, somebody's id, to send it to only them.
     room.update({n, c})     change what the others see about you.
     room.leave()
   on.status(s)              'connecting' 'live' 'reconnecting' 'failed' 'full'
   on.members(list)          everyone here, you included: {id, n, c, v, x, me, host}
   on.state(id, obj)         someone's latest state
   on.event(id, name, data)  someone's one-off                                                              */
window.Rooms = (() => {
  'use strict';
  // The Supabase project the rooms run on. This key is meant to be public.
  const SERVER = 'lpkxszqlfahuoxakzktd.supabase.co';
  const KEY = 'sb_publishable_iGifmtRR4yrNAbOVbtfEYw_NwHt8m-g';
  const PREFIX = 'tanks-';        // change this in another game so the rooms don't mix
  const MAX = 8;                  // players in a room
  const BUDGET = 70;              // channel messages a second we allow ourselves (the free plan stops at 100)
  const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so a code never spells anything

  const bytes = n => [...crypto.getRandomValues(new Uint8Array(n))];
  const newCode = () => bytes(4).map(b => LETTERS[b % 20]).join('');
  const clean = s => {
    s = String(s || '').toUpperCase().replace(/[^A-Z]/g, '');
    return s.length === 4 && [...s].every(c => LETTERS.includes(c)) ? s : '';
  };
  const clock = () => performance.now();

  function join(code, { me = {}, host = false, on = {}, direct = true } = {}) {
    const id = bytes(8).map(b => (b % 36).toString(36)).join('');
    const topic = 'realtime:' + PREFIX + code.toLowerCase();
    const born = Date.now();
    const members = new Map();   // id -> {id, n, c, h, j}
    const links = new Map();     // id -> direct connection
    const doubts = new Map();    // id -> when the channel said they left
    const tally = { cast: 0, relayed: 0, direct: 0 };
    let ws = null, ref = 0, joinRef = '', pulse = '', heard = true;
    let live = false, ever = false, over = false, synced = false;
    let tries = 0, dialT = 0, beatT = 0, trackT = 0, lastCast = 0, slow = 1, seq = 0;
    const seen = new Set();      // one-offs already delivered, in case they arrive both ways

    const tell = (what, ...a) => { try { if (on[what]) on[what](...a); } catch (e) { console.error(e); } };
    const push = (event, payload, r = String(++ref)) => {
      if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic, event, payload, ref: r, join_ref: joinRef }));
    };
    const cast = (event, payload) => {
      tally.cast++;
      push('broadcast', { type: 'broadcast', event, payload: Object.assign({ f: id }, payload) });
    };

    /* ---- the channel ---- */
    function dial() {
      clearTimeout(dialT);
      if (over) return;
      hangUp();
      let s;
      try { s = ws = new WebSocket(`wss://${SERVER}/realtime/v1/websocket?apikey=${KEY}&vsn=1.0.0`); } catch (e) { return lost(); }
      s.onopen = () => {
        if (s !== ws) return;
        joinRef = String(++ref);
        push('phx_join', { config: { broadcast: { ack: false, self: false }, presence: { key: id, enabled: true }, postgres_changes: [], private: false } }, joinRef);
      };
      s.onmessage = e => {
        if (s !== ws) return;
        let m;
        try { m = JSON.parse(e.data); } catch (err) { return; }
        take(m);
      };
      s.onclose = () => { if (s === ws) { ws = null; lost(); } };
      dialT = setTimeout(() => { if (s === ws && !live) lost(); }, 10000);
    }
    function hangUp() {
      const o = ws;
      ws = null;
      if (o) { o.onclose = o.onmessage = null; try { o.close(); } catch (e) {} }
    }
    function lost() {
      hangUp();
      live = false;
      clearInterval(beatT);
      clearTimeout(dialT);
      if (over) return;
      tries++;
      tell('status', ever ? 'reconnecting' : tries > 2 ? 'failed' : 'connecting');
      dialT = setTimeout(dial, Math.min(8000, 450 * 2 ** Math.min(tries, 5)) * (0.7 + Math.random() * 0.6));
    }
    function take(m) {
      const p = m.payload || {};
      if (m.event === 'phx_reply') {
        if (m.ref === pulse) heard = true;
        if (m.ref !== joinRef || live) return;
        if (p.status !== 'ok') return lost();
        clearTimeout(dialT);
        live = ever = heard = true;
        tries = 0;
        track();
        clearInterval(beatT);
        beatT = setInterval(() => {
          if (!heard) return lost();
          heard = false;
          pulse = String(++ref);
          if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: pulse }));
        }, 20000);
        tell('status', 'live');
      } else if (m.event === 'presence_state') {
        const here = Object.keys(p).filter(k => k !== id);
        if (!synced && here.length >= MAX) { leave(); return tell('status', 'full'); }
        synced = true;
        here.forEach(k => meet(k, p[k].metas));
        for (const k of members.keys()) if (!here.includes(k)) doubt(k);
        changed();
      } else if (m.event === 'presence_diff') {
        const came = p.joins || {}, went = p.leaves || {};
        for (const k in came) if (k !== id) meet(k, came[k].metas);
        for (const k in went) if (k !== id && !came[k]) doubt(k);
        changed();
      } else if (m.event === 'broadcast') {
        const d = p.payload || {};
        if (typeof d.f !== 'string' || d.f === id || (d.to && d.to !== id)) return;
        if (p.event === 'rtc') signal(d);
        else if (!members.has(d.f)) return;
        else if (p.event === 's') {
          const L = links.get(d.f);
          if (L && L.open && clock() - L.last < 900) return; // already have fresher news directly
          tally.relayed++;
          tell('state', d.f, d.d || {});
        } else if (p.event === 'ev') deliver(d.f, d);
      } else if (m.event === 'system' && p.status === 'error') {
        slow = Math.min(4, slow * 1.5);
      } else if (m.event === 'phx_error' || m.event === 'phx_close') {
        if (m.topic === topic) lost();
      }
    }
    function deliver(from, d) {
      const q = String(d.q || '');
      if (q) {
        if (seen.has(q)) return;
        seen.add(q);
        if (seen.size > 400) seen.delete(seen.values().next().value);
      }
      tell('event', from, String(d.n), d.d || {});
    }
    function track() {
      clearTimeout(trackT);
      push('presence', { type: 'presence', event: 'track', payload: Object.assign({}, me, { h: host ? 1 : 0, j: born }) });
    }

    /* ---- who's here ---- */
    function meet(k, metas) {
      const d = (metas && metas[metas.length - 1]) || {}, fresh = !members.has(k);
      if (fresh && members.size >= MAX - 1) return;
      doubts.delete(k);
      members.set(k, { id: k, n: typeof d.n === 'string' ? d.n.slice(0, 12) : '', c: Number.isFinite(d.c) ? d.c : 0, v: Number.isFinite(d.v) ? d.v : 0, x: typeof d.x === 'string' ? d.x.slice(0, 24) : '', h: d.h ? 1 : 0, j: Number.isFinite(d.j) ? d.j : Infinity });
      if (fresh && direct && typeof RTCPeerConnection === 'function' && id < k) offer(k, 0);
    }
    function doubt(k) { if (members.has(k) && !doubts.has(k)) doubts.set(k, clock()); }
    // Someone whose channel blinked but whose direct connection still works hasn't really left.
    const sweep = setInterval(() => {
      let gone = false;
      for (const [k, since] of doubts) {
        const L = links.get(k);
        if (clock() - since < 1500 || (L && L.open && clock() - L.last < 2500)) continue;
        doubts.delete(k);
        members.delete(k);
        unlink(k);
        gone = true;
      }
      if (gone) changed();
    }, 600);
    const self = () => ({ id, n: me.n, c: me.c, v: me.v || 0, x: me.x || '', h: host ? 1 : 0, j: born });
    // The host is whoever made the room. If they leave, it's whoever has been here longest.
    const line = () => [self(), ...members.values()].sort((a, b) => b.h - a.h || a.j - b.j || (a.id < b.id ? -1 : 1));
    const list = () => line().map((m, i) => ({ id: m.id, n: m.n, c: m.c, v: m.v, x: m.x, me: m.id === id, host: i === 0 }));
    const changed = () => tell('members', list());

    /* ---- direct connections ---- */
    function unlink(k) {
      const L = links.get(k);
      if (!L) return;
      links.delete(k);
      clearTimeout(L.t);
      try { L.pc.close(); } catch (e) {}
    }
    function wire(k) {
      unlink(k);
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const dc = pc.createDataChannel('s', { negotiated: true, id: 7, ordered: false, maxRetransmits: 0 });
      const rc = pc.createDataChannel('e', { negotiated: true, id: 8 });
      const L = { pc, dc, rc, open: false, last: 0, t: 0 };
      dc.onopen = () => { L.open = true; L.last = clock(); };
      dc.onclose = () => { L.open = false; };
      dc.onmessage = e => {
        L.last = clock();
        if (typeof e.data !== 'string' || e.data.length > 1500 || !members.has(k)) return;
        let d;
        try { d = JSON.parse(e.data); } catch (err) { return; }
        if (d && typeof d === 'object') { tally.direct++; tell('state', k, d); }
      };
      rc.onmessage = e => {
        if (typeof e.data !== 'string' || e.data.length > 1500 || !members.has(k)) return;
        let d;
        try { d = JSON.parse(e.data); } catch (err) { return; }
        if (d && typeof d === 'object') deliver(k, d);
      };
      links.set(k, L);
      return L;
    }
    const gathered = pc => new Promise(done => {
      if (pc.iceGatheringState === 'complete') return done();
      const t = setTimeout(done, 2000);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); done(); } });
    });
    async function offer(k, n) {
      const L = wire(k), again = () => { if (links.get(k) === L && !L.open && n < 2 && members.has(k)) offer(k, n + 1); };
      L.pc.onconnectionstatechange = () => {
        if (L.pc.connectionState !== 'failed') return;
        L.open = false;
        clearTimeout(L.t);
        L.t = setTimeout(again, 2500);
      };
      try {
        await L.pc.setLocalDescription(await L.pc.createOffer());
        await gathered(L.pc);
      } catch (e) { return; }
      if (links.get(k) !== L) return;
      cast('rtc', { to: k, o: L.pc.localDescription.sdp });
      L.t = setTimeout(again, 9000 + n * 6000);
    }
    async function signal(d) {
      const k = d.f;
      try {
        if (typeof d.o === 'string' && direct && typeof RTCPeerConnection === 'function') {
          const L = wire(k);
          L.pc.onconnectionstatechange = () => { if (L.pc.connectionState === 'failed') L.open = false; };
          await L.pc.setRemoteDescription({ type: 'offer', sdp: d.o });
          await L.pc.setLocalDescription(await L.pc.createAnswer());
          await gathered(L.pc);
          if (links.get(k) === L) cast('rtc', { to: k, a: L.pc.localDescription.sdp });
        } else if (typeof d.a === 'string') {
          const L = links.get(k);
          if (L && L.pc.signalingState === 'have-local-offer') await L.pc.setRemoteDescription({ type: 'answer', sdp: d.a });
        }
      } catch (e) {}
    }

    /* ---- what the game uses ---- */
    function send(o) {
      const s = JSON.stringify(o), now = clock(), n = members.size + 1;
      let missed = 0;
      for (const k of members.keys()) {
        const L = links.get(k);
        if (L && L.open && L.dc.readyState === 'open') {
          if (L.dc.bufferedAmount < 8000) try { L.dc.send(s); } catch (e) { missed++; }
        } else missed++;
      }
      if (!missed || !live) return;
      const hz = Math.max(0.8, Math.min(8, BUDGET / (n * n) / slow));
      if (now - lastCast >= 1000 / hz) { lastCast = now; cast('s', { d: o }); }
    }
    function emit(name, data, to) {
      const msg = { n: name, d: data, q: id + '-' + ++seq }, s = JSON.stringify(msg);
      let missed = false;
      for (const k of to ? [to] : members.keys()) {
        const L = links.get(k);
        if (L && L.open && L.rc.readyState === 'open') { try { L.rc.send(s); continue; } catch (e) {} }
        missed = true;
      }
      if (missed && live) cast('ev', to ? Object.assign({ to }, msg) : msg);
      return live || !missed;
    }
    function update(patch) {
      Object.assign(me, patch);
      clearTimeout(trackT);
      trackT = setTimeout(() => { if (live) track(); }, 350);
      changed();
    }
    const wake = () => { if (!document.hidden && !over && !live && (!ws || ws.readyState > 1)) dial(); };
    function leave() {
      if (over) return;
      over = true;
      [dialT, trackT].forEach(clearTimeout);
      [beatT, sweep].forEach(clearInterval);
      for (const k of [...links.keys()]) unlink(k);
      push('phx_leave', {});
      hangUp();
      live = false;
      members.clear();
      document.removeEventListener('visibilitychange', wake);
      removeEventListener('online', wake);
      removeEventListener('pagehide', leave);
    }
    document.addEventListener('visibilitychange', wake);
    addEventListener('online', wake);
    addEventListener('pagehide', leave);
    me = Object.assign({}, me);
    setTimeout(() => tell('status', 'connecting'), 0);
    dial();

    return {
      id, code, send, emit, update, leave,
      get live() { return live; },
      get members() { return list(); },
      get host() { return line()[0].id; },
      get stats() { return Object.assign({ direct: [...links.values()].filter(L => L.open).length, others: members.size }, { sent: tally.cast, gotRelayed: tally.relayed, gotDirect: tally.direct }); },
      dropChannel() { if (ws) ws.close(); }, // for testing
    };
  }
  return { join, newCode, clean, MAX };
})();
