/* Shot Timer — the shooting screen (design boards 14–17) and Test mode.
 * 14 live string: only the time, the shots and STOP.  15 between reps: one row per thing, the reps as a list.
 * 16 beep timing in a sheet.  17 the empty list says what will show up. app.js owns the timer; this only draws and asks. */
'use strict';
(() => {
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const f2 = (v) => (v == null || !isFinite(v) ? '—' : v.toFixed(2)), n1 = (v) => String(+v.toFixed(1));
  const VT = $('view-timer'), busy = () => ['standby', 'live', 'reholster'].includes(T.state);

  // ---------- what shows when ----------
  function sync() {
    const dry = isDry(), live = !dry && T.state === 'live', drill = !!T.preset, wait = T.state === 'reholster' && !dry;
    document.body.classList.toggle('live-focus', live && screen === 'timer'); $('lv').hidden = !live;
    VT.classList.toggle('dry', dry); VT.classList.toggle('drill', drill);
    $('seg-rep').hidden = !dry; $('btn-beep').hidden = dry || drill; $('btn-opt').hidden = !drill; $('btn-snd').hidden = dry;
    $('lbl-beep').textContent = `${n1(Math.min(S.dmin, S.dmax))}–${n1(Math.max(S.dmin, S.dmax))} s`; $('ic-rep').style.display = S.rangeRepeat ? '' : 'none';
    $('btn-beep').setAttribute('aria-label', `Beep timing: ${$('lbl-beep').textContent}, ${S.rangeRepeat ? 'repeat' : 'single'}`);
    $('btn-redo').hidden = !drill || live || T.state === 'standby' || !T.drillRes.length;
    $('btn-pause').hidden = !wait;
    $('rl-empty').hidden = dry || drill || live || history.some((r) => r.ev && r.ev === T.ev);
    if (live) renderLive();
  }
  // between reps START begins the next one now (onMain); Pause holds the countdown
  $('btn-pause').onclick = () => { if (T.state === 'reholster') { stopSeries(); toast('Paused. Tap START to carry on'); } };
  function countdown(left) { if (T.state === 'reholster' && !isDry()) { $('btn-main').textContent = `START · ${left}`; $('btn-main').className = 'p-btn'; } }

  // ---------- 14 · live ----------
  function targets() { const out = []; if (T.preset) for (const x of T.preset.steps) if (!x.reload) for (let k = 0; k < x.n; k++) out.push(x.t); return out; }
  const col = (t) => TG_COL[(Math.max(1, +t || 1) - 1) % TG_COL.length];
  function renderLive() {
    const p = T.preset, ts = liveShots(), tg = targets();
    $('lv-title').textContent = p ? p.name : 'Free shooting';
    $('lv-sub').textContent = p ? `Rep ${Math.min(T.drillRes.length + 1, p.reps)} of ${p.reps} · par ${f2(p.par)}` : `${UI.initials(S.shooter || '?')} · string ${history.filter((r) => r.ev === T.ev && r.shooter === S.shooter).length + 1}`;
    const box = $('lv-tgs'); box.innerHTML = ''; box.hidden = !p;
    if (p) {
      let k = 0;
      for (const x of p.steps) {
        if (x.reload) { box.append(el('span', 'mi mi-reload')); continue; }
        const g = el('span', 'lv-tg' + (ts.length >= k && ts.length < k + x.n ? ' now' : '')), b = el('b', null, 'T' + x.t); b.style.background = col(x.t); g.append(b);
        for (let j = 0; j < x.n; j++, k++) { const d = el('i'); if (k < ts.length) d.style.background = d.style.borderColor = col(x.t); g.append(d); }
        box.append(g);
      }
    }
    const L = $('lv-shots'); L.innerHTML = '';
    ts.forEach((t, i) => {
      const li = el('li'), d = i ? t - ts[i - 1] : 0;
      li.append(el('span', null, String(i + 1)), el('span', null, !i ? (p ? `Draw · T${tg[0]}` : 'First shot') : tg[i] && tg[i] !== tg[i - 1] ? `T${tg[i - 1]} → T${tg[i]} · ${f2(d)}` : `Split ${f2(d)}`), el('b', null, f2(t))); L.append(li);
    });
    L.scrollTop = 1e6; liveTick(0);
  }
  function liveTick(now) {
    const n = liveShots().length, p = T.preset, par = presetPar(); let left = '';
    if (par > 0 && now) left = par - now > 0 ? `${f2(par - now)} left to par` : 'past par';
    $('lv-cap').textContent = [p ? `${Math.min(n, p.shots)} of ${p.shots} shots` : `${n} shot${n === 1 ? '' : 's'}`, left].filter(Boolean).join(' · ');
  }
  function drillStats(lab) {              // 15 · three plain columns for the drill so far
    const rr = T.drillRes.filter((x) => x.v != null && !x.inc), recs = history.filter((r) => r.ev === T.ev && recComplete(r)), tg = targets(), sp = [];
    for (const r of recs) { const t = recShots(r); for (let i = 1; i < t.length; i++) if (tg[i] === tg[i - 1]) sp.push(t[i] - t[i - 1]); }
    lab(['Last rep', 'Best split', 'Under par', '']);
    $('s-count').textContent = rr.length ? f2(rr[rr.length - 1].v) : '—'; $('s-first').textContent = sp.length ? f2(Math.min(...sp)) : '—';
    $('s-split').textContent = T.drillRes.length ? `${T.drillRes.filter((x) => x.ok).length} of ${T.drillRes.length}` : '—';
  }

  // ---------- 15 · options, redo, who ----------
  $('btn-redo').onclick = async () => {
    const last = T.drillRes[T.drillRes.length - 1], rec = last && history.find((r) => r.id === last.rec);
    if (T.state === 'reholster') { clearTimeout(T.nextTimer); T.state = 'done'; T.seriesOn = false; setMain('START'); $('beepinfo').textContent = ''; }
    if (last && T.drillRes.length <= T.preset.reps) {
      if (!(await askSheet(`Shoot rep ${T.drillRes.length} again?`, rec ? `The run you just shot (${f2(last.v)} s) is deleted.` : '', 'Redo it', 'Keep it'))) return;
      if (rec) RUNS.deleteRun(rec); else T.drillRes.pop();
    }
    RUNS.hideRunDone(); onMain();
  };
  $('btn-opt').onclick = () => {
    if (T.state === 'reholster') stopSeries(); else if (busy()) return;
    $('opt-t').textContent = T.preset.name; const c = $('opt-code'); c.hidden = !TEST; c.innerHTML = `Simulator code <b>${codeOf(T.preset)}</b>`; $('opt-sheet').showModal();
  };
  $('opt-close').onclick = () => $('opt-sheet').close();
  $('opt-edit').onclick = () => { $('opt-sheet').close(); UI.openEditor(T.preset, true); };
  $('opt-beep').onclick = () => { $('opt-sheet').close(); openBeep(); };
  $('chip-who').onclick = () => {
    const box = $('who-list');
    const draw = () => { box.innerHTML = ''; for (const [t, list, k] of [['Shooter', S.shooters, 'shooter'], ['Gun', S.guns, 'gun']]) {
      box.append(el('p', 'hint', t)); const g = el('div', 'ts-grp');
      for (const o of list) { const b = el('button', 'ts-row' + (S[k] === o ? ' on' : '')); b.append(el('span', null, o)); if (S[k] === o) b.insertAdjacentHTML('beforeend', '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'); b.onclick = () => { S[k] = o; saveSettings(); renderChips(); draw(); }; g.append(b); }
      box.append(g); } };
    draw(); $('who-sheet').showModal();
  };
  $('who-ok').onclick = () => $('who-sheet').close();

  // ---------- 16 · beep timing ----------
  const GAPS = [[1, 2], [1, 3], [2, 4], [2, 5], [3, 6], [4, 8]]; let before = null;
  const KEYS = ['dmin', 'dmax', 'rangeRepeat', 'auto', 'rangeReset', 'par'];
  function openBeep() { before = Object.fromEntries(KEYS.map((k) => [k, S[k]])); drawBeep(); $('beep-sheet').showModal(); }
  function changed() {
    saveSettings(); for (const [id, k] of Object.entries(NUMS)) if (KEYS.includes(k)) $(id).value = S[k];
    $('set-auto').dispatchEvent(new Event('input')); if (!busy()) setMode(S.mode); $('p-res').textContent = presetPar() > 0 && !T.preset ? `Par ${f2(presetPar())} s` : ''; sync();
  }
  function drawBeep() {
    const box = $('bs-rows'), drill = !!T.preset; box.innerHTML = '';
    const row = (t, sub, ctl) => { const r = el('div', 'ts-row'), s = el('span'); s.append(el('span', null, t)); if (sub) s.append(el('small', null, sub)); r.append(s, ctl); box.append(r); };
    const step = (val, on, name) => { const w = el('div', 'ts-step'); [['−', -1, 'Less'], [null], ['+', 1, 'More']].forEach(([c, d, l]) => { if (!c) return w.append(el('b', null, val)); const b = el('button', null, c); b.setAttribute('aria-label', `${l}: ${name}`); b.onclick = () => { on(d); changed(); drawBeep(); }; w.append(b); }); return w; };
    row('Beep comes after', "random, so you can't anticipate it", step(`${n1(S.dmin)}–${n1(S.dmax)} s`, (d) => {
      const sum = S.dmin + S.dmax, at = GAPS.findIndex((g) => g[0] === S.dmin && g[1] === S.dmax);
      const i = at >= 0 ? at + d : d > 0 ? GAPS.findIndex((g) => g[0] + g[1] > sum) : GAPS.map((g) => g[0] + g[1] < sum).lastIndexOf(true);
      const g = GAPS[Math.max(0, Math.min(GAPS.length - 1, i < 0 ? (d > 0 ? GAPS.length - 1 : 0) : i))]; [S.dmin, S.dmax] = g; }, 'random delay'));
    if (!drill) {
      const sw = el('input', 'sw'); sw.type = 'checkbox'; sw.checked = S.rangeRepeat; sw.setAttribute('aria-label', 'Repeat strings'); sw.onchange = () => { S.rangeRepeat = sw.checked; changed(); drawBeep(); }; row('Repeat strings', '', sw);
      const q = S.auto > 0 ? S.auto : 4; row('String ends after', 'this much quiet', step(`${n1(q)} s`, (d) => { S.auto = Math.max(1, Math.min(60, q + d * .5)); }, 'quiet before the string ends'));
      row('Reset countdown', 'before the next beep', step(`${S.rangeReset} s`, (d) => { S.rangeReset = Math.max(1, Math.min(60, S.rangeReset + d)); }, 'reset countdown'));
      const par = el('input', 'ts-num'); par.type = 'number'; par.inputMode = 'decimal'; par.placeholder = 'Off'; par.step = '0.05'; par.min = 0; par.value = S.par || ''; par.setAttribute('aria-label', 'Par time in seconds'); par.oninput = () => { const v = parseFloat(par.value); S.par = isFinite(v) && v > 0 ? Math.min(60, v) : 0; changed(); }; row('Par', 'seconds, blank for off', par);
    }
    const q = S.auto > 0 ? S.auto : 4, g = q + S.rangeReset; $('bs-gap').innerHTML = drill ? 'Par and reset belong to the drill: change them in Edit drill.' : S.rangeRepeat ? `About <b>${n1(g + S.dmin)}–${n1(g + S.dmax)} s</b> from your last shot to the next beep.` : 'One string at a time: you tap START for each.';
  }
  $('btn-beep').onclick = () => { if (T.state === 'reholster') stopSeries(); else if (busy()) return; openBeep(); };
  $('bs-ok').onclick = () => $('beep-sheet').close();
  $('bs-x').onclick = () => { Object.assign(S, before); changed(); $('beep-sheet').close(); };

  // ---------- 18 · quick sounds ----------
  // Each row drives the matching picker in Settings › Sounds (which saves and plays it), so the two can't disagree.
  const SND = [['standby', 'Get ready'], ['beep', 'Start beep'], ['par', 'Par time is up'], ['set', 'String or rep done'], ['drill', 'Drill done']];
  const IC_PLAY = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5z"/></svg>', IC_CHEV = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  function drawSnd() {
    const box = $('snd-rows'); box.innerHTML = '';
    for (const [kind, name] of SND) {
      const src = $('set-cue-' + kind), on = src.value !== 'off', r = el('div', 'ts-row snd' + (on ? '' : ' off')), play = el('button', 'snd-play');
      const set = (v) => { src.value = v; src.dispatchEvent(new Event('change')); drawSnd(); };
      play.innerHTML = IC_PLAY; play.setAttribute('aria-label', `Play: ${name}`); play.disabled = !on; play.onclick = () => src.dispatchEvent(new Event('change'));
      const mid = el('span', 'snd-name'), sub = el('small', null, CUES[kind][src.value][0]); if (on) sub.insertAdjacentHTML('beforeend', IC_CHEV); mid.append(el('span', null, name), sub);
      if (on) { const pick = el('select'); pick.setAttribute('aria-label', `${name} sound`); for (const [k, v] of Object.entries(CUES[kind])) if (k !== 'off') pick.append(new Option(v[0], k)); pick.value = src.value; pick.onchange = () => set(pick.value); mid.append(pick); }
      r.append(play, mid);
      if (kind === 'beep') r.append(el('small', 'snd-always', 'always on'));
      else {
        const sw = el('input', 'sw'); sw.type = 'checkbox'; sw.checked = on; sw.setAttribute('aria-label', name);
        // switched back on, it is the sound you had before
        sw.onchange = () => { S.cueLast = S.cueLast || {}; if (!sw.checked) S.cueLast[kind] = src.value; set(sw.checked ? S.cueLast[kind] || Object.keys(CUES[kind])[0] : 'off'); };
        r.append(sw);
      }
      box.append(r);
    }
    $('snd-vol').value = $('set-vol').value;
  }
  $('btn-snd').onclick = () => { if (T.state === 'reholster') stopSeries(); else if (busy()) return; drawSnd(); $('snd-sheet').showModal(); };
  $('snd-ok').onclick = () => $('snd-sheet').close();
  for (const ev of ['input', 'change']) $('snd-vol').addEventListener(ev, () => { $('set-vol').value = $('snd-vol').value; $('set-vol').dispatchEvent(new Event(ev)); });
  document.querySelectorAll('.tsheet').forEach((D) => {        // swipe down or tap outside closes
    let y0 = null; D.addEventListener('touchstart', (e) => { y0 = D.scrollTop <= 0 && e.target.type !== 'range' ? e.touches[0].clientY : null; }, { passive: true });
    D.addEventListener('touchmove', (e) => { if (y0 != null) D.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - y0)}px)`; }, { passive: true });
    D.addEventListener('touchend', (e) => { const d = y0 == null ? 0 : e.changedTouches[0].clientY - y0; D.style.transform = ''; if (d > 90) D.close(); });
    D.addEventListener('click', (e) => { if (e.target === D && e.clientY < D.getBoundingClientRect().top) D.close(); });
  });

  // ---------- Test mode ----------
  // the drill as a code to type into the laptop simulator: 2 on T1, 2 on T2, par 5, 3 reps = 2A2B-P5-X3; R = reload
  function codeOf(p) { return p.steps.map((x) => (x.reload ? 'R' : x.n + 'ABCDEFGH'[(+x.t || 1) - 1])).join('') + `-P${+p.par.toFixed(2)}-X${p.reps}`; }
  function setTest(on) { if (busy()) { $('set-test').checked = TEST; toast('Stop the timer first'); return; } store.set('st.testMode', on); location.reload(); }
  $('set-test').checked = TEST; $('set-test').onchange = (e) => setTest(e.target.checked);
  $('h-test').hidden = !TEST; $('h-test').onclick = () => setTest(false);
  $('btn-test-clear').hidden = !TEST; $('btn-test-clear').onclick = () => { if (confirm('Delete every test run? Your real history is not touched.')) { ['history', 'sessions', 'activeSession', 'sesShooters'].forEach((k) => localStorage.removeItem('st.t.' + k)); location.reload(); } };

  window.TIMER = { sync, liveTick, drillStats, countdown, codeOf };
  sync();
})();
