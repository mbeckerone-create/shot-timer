// App + laptop simulator in one page, each one's sound wired to the other's mic. Needs the app served on :8765 and sim/index.html built.
// usage: EXE=<chrome path> node test/e2e-simulator.js 2A2B-P5-X3 gun|clap 0.3 [screenshot-prefix]
const { chromium } = require('playwright');
// "air": everything each side plays reaches both mics (own output louder), attenuated like a laptop across a table
const AIR = (gain) => {
  const AC = window.AudioContext, real = AudioNode.prototype.connect;
  window.__out = []; window.__taps = [];
  AudioNode.prototype.connect = function (d, ...a) {
    if (d instanceof AudioDestinationNode) { const c = d.context; if (!c.__tap) { c.__tap = c.createMediaStreamDestination(); window.top.__streams = window.top.__streams || []; window.top.__streams.push({ s: c.__tap.stream, who: location.pathname.includes('sim') ? 'sim' : 'app' }); (window.top.__subs || []).forEach((f) => f()); } real.call(this, c.__tap); }
    return real.call(this, d, ...a);
  };
  navigator.mediaDevices.getUserMedia = async () => {
    const me = location.pathname.includes('sim') ? 'sim' : 'app', c = new AC(), out = c.createMediaStreamDestination(), seen = new Set(); await c.resume();
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), x = n.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * 0.0012;
    const ns = c.createBufferSource(); ns.buffer = n; ns.loop = true; real.call(ns, out); ns.start();
    const add = () => (window.top.__streams || []).forEach((o) => { if (seen.has(o)) return; seen.add(o); const g = c.createGain(); g.gain.value = o.who === 'sim' ? (me === 'app' ? gain : .3) : (me === 'app' ? .3 : .06); real.call(c.createMediaStreamSource(o.s), g); real.call(g, out); });
    window.top.__subs = window.top.__subs || []; window.top.__subs.push(add); add(); return out.stream;
  };
};
(async () => {
  const [code, snd, gain, out] = process.argv.slice(2);
  const b = await chromium.launch({ executablePath: process.env.EXE, args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 }, serviceWorkers: 'block' });
  const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept());
  await p.route('**/duo.html', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="margin:0;display:flex"><iframe name=app src="/index.html" style="width:390px;height:844px;border:0"></iframe><iframe name=sim src="/sim/index.html" style="width:780px;height:844px;border:0"></iframe>' }));
  await ctx.addInitScript(AIR, +gain);
  await ctx.addInitScript(() => { if (!localStorage.getItem('st.settings')) { localStorage.setItem('st.settings', JSON.stringify({ dmin: 1, dmax: 1.5, skin: 'softdark', rangeReset: 2 })); if (!window.name.includes('x')) localStorage.setItem('st.testMode', false ? 'false' : 'true'); } });
  await p.goto('http://localhost:8765/duo.html'); await p.waitForTimeout(1500);
  const A = p.frame('app'), Q = p.frame('sim');
  await Q.fill('#drill', code); await Q.click('#set'); await Q.selectOption('#snd', snd); await Q.click('#listen'); await p.waitForTimeout(500);
  await A.evaluate((code) => { const m = code.match(/^((?:\d+[A-H]|R)+)-P([\d.]+)-X(\d+)/); if (!m) { UI.shoot ? 0 : 0; enterDrill('range', null, null); return; }
    const steps = m[1].match(/\d+[A-H]|R/g).map((s) => s === 'R' ? { reload: true } : { n: parseInt(s), t: String(s.charCodeAt(s.length - 1) - 64) });
    enterDrill('range', null, { id: 'x1', name: 'Test drill', steps, par: +m[2], reps: +m[3], reset: 3, shots: steps.reduce((a, s) => a + (s.n || 0), 0), start: 'holster', targets: {} }); }, code);
  await p.waitForTimeout(300); if (out) await p.screenshot({ path: out + '-0.png' });
  await A.click('#btn-main'); let live = 0, rest = 0; const T0 = Date.now(), lim = code === 'FREE' ? 45e3 : 80e3;
  while (Date.now() - T0 < lim) { await p.waitForTimeout(150); const st = await A.evaluate(() => [T.state, liveShots().length]);
    if (out && !live && st[0] === 'live' && st[1] >= 2) { live = 1; await p.screenshot({ path: out + '-live.png' }); }
    if (out && !rest && st[0] === 'reholster') { rest = 1; await p.waitForTimeout(400); await p.screenshot({ path: out + '-rest.png' }); }
    if (st[0] === 'done' && Date.now() - T0 > 4000) break; }
  await p.waitForTimeout(1200); if (out) await p.screenshot({ path: out + '-end.png' });
  const app = await A.evaluate(() => history.slice().sort((a, b) => (a.date > b.date ? 1 : -1)).map((r) => ({ kept: r.shots.filter((s) => !s.removed).map((s) => +s.t.toFixed(3)), cut: r.shots.filter((s) => s.removed).map((s) => [+s.t.toFixed(2), Math.round(s.db)]), db: r.shots.map((s) => Math.round(s.db)) })));
  const sim = await Q.evaluate(() => [...SIM.log].reverse().map((l) => ({ ok: l.ok, ts: l.ts.map((t) => +t.toFixed(3)) })));
  for (let i = 0; i < Math.max(app.length, sim.length); i++) console.log(i + 1, 'SIM', JSON.stringify(sim[i]), '\n  APP', JSON.stringify(app[i]));
  console.log('state', await A.evaluate(() => [T.state, $('status').textContent, Object.keys(localStorage).join()]), 'corr', await Q.evaluate(() => SIM.corr), 'errors', errs.join('|') || 'none'); await b.close();
})();
