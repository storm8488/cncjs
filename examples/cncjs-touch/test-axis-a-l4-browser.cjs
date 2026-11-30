'use strict';
// Rendered L4 bench, isolated loopback fixture. Browser requests to every other origin are blocked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
global.WebSocket = require('ws');
const harness = require('./browser-run.cjs');
const OUT = path.resolve('output/axis-a-l4-browser');
const measure = String(function () {
  const rect = node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right }; };
  const ids = ['check-a-summary','check-a-preview','check-a-scope','check-a-unwind','check-rotary','check-frame-start','check-details-open','check-top','check-side'];
  const controls = ids.map(id => { const n = document.getElementById(id); return { id, shown: !!n && !!n.getClientRects().length && !n.closest('[hidden]'), text: n && n.textContent, box: n && rect(n) }; });
  const containers = ['#screen-check','#screen-check .ks-step-body','.check-layout','.check-top-card','.check-side-card','.check-result-card'].map(selector => { const n = document.querySelector(selector); return { selector, box: rect(n), overflowX: n.scrollWidth - n.clientWidth, overflowY: n.scrollHeight - n.clientHeight }; });
  return { lang: document.documentElement.lang, v2: document.body.classList.contains('perf-v2'), controls, containers };
});
let browser, fixture;
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); fixture = await harness.startV2Fixture(); fixture.real = true;
  let state = 'absent'; const original = fixture.controller;
  fixture.controller = () => {
    const c = original();
    c.programCheck = require('./check-page-fixture.cjs').check(); c.homed = true; c.canRapidOverride = true;
    if (state !== 'absent') {
      c.axisA = { state: 'available', mpos: -180, wpos: 0, wco: -180, scale: 'qualified', rested: true, holds: true };
      c.programCheck = Object.assign({}, c.programCheck, { rotaryProgram: { contract: state === 'indexing' ? 'indexing' : 'wrapped', aMin: -47.33, aMax: 90, machineMin: -227.33, machineMax: -90, travel: 36000, wcs: 'G55', yMin: 10, yMax: 10, firstTurns: 2.5, holds: true } });
      if (state === 'refused') {
        const reason = { code: 'ETOUCH_START_ROTARY', params: { line: 7, reason: 'yAfterA' }, line: 7, reason: 'yAfterA' };
        c.programCheck.rotaryRefusals = [reason]; c.canStart = false; c.refusals = Object.assign({}, c.refusals, { start: reason });
      }
    }
    return c;
  };
  browser = await harness.launchBrowser(1366, 911, harness.V2_FLAGS.concat('--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', process.env.CNC_L4_BROWSER_NO_SANDBOX === '1' ? '--no-sandbox' : '--disable-dev-shm-usage'));
  const cdp = browser.cdp, blocked = [];
  cdp.on('Fetch.requestPaused', event => {
    const url = new URL(event.request.url), allowed = url.protocol === 'data:' || url.origin === new URL(fixture.base).origin;
    if (!allowed) blocked.push(event.request.url);
    cdp.send(allowed ? 'Fetch.continueRequest' : 'Fetch.failRequest', allowed ? { requestId: event.requestId } : { requestId: event.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
  });
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: harness.V2_GPU_TRAP });
  await harness.setViewport(cdp, 1366, 911, 1); await harness.v2Storage(cdp, fixture.base, {});
  let checks = 0; const rows = [];
  for (const lang of ['fr', 'en', 'es']) {
    state = 'absent'; await harness.settingsStorage(cdp, { lang, size: 'standard', theme: 'dark' });
    await harness.v2Open(cdp, fixture.base + 'index.html?axis-a-l4=' + lang, true); await harness.goScreen(cdp, 'check');
    for (const current of ['absent','indexing','wrapped','refused']) {
      state = current;
      await cdp.waitFor('(function(){var m=window.cncState.get().machine,c=m&&m.programCheck;return !!c&&' + (state === 'absent' ? '!c.rotaryProgram' : state === 'refused' ? 'c.rotaryRefusals&&c.rotaryRefusals.length===1' : 'c.rotaryProgram&&c.rotaryProgram.contract===' + JSON.stringify(state)) + ';})()', 5000, 'L4 state ' + state);
      await harness.sleep(350);
      const reading = await cdp.evaluate('(' + measure + ')()'); rows.push({ lang, state, reading });
      const screenshot = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, lang + '-' + state + '.png'), Buffer.from(screenshot.data, 'base64'));
      assert.equal(reading.lang, lang); assert(reading.v2); checks += 2;
      for (const n of reading.containers) { assert(n.overflowX <= 1, lang + '/' + state + ' horizontal ' + JSON.stringify(n)); assert(n.overflowY <= 1, lang + '/' + state + ' vertical ' + JSON.stringify(n)); checks += 2; }
      if (state === 'absent') { assert(reading.controls.filter(n => n.id.startsWith('check-a-')).every(n => !n.shown)); checks++; }
      else {
        for (const n of reading.controls.filter(n => n.id.startsWith('check-a-'))) { assert(n.shown, n.id); assert(n.box.bottom <= 911 && n.box.y >= 0, n.id + ' fits'); checks += 2; }
        assert.equal(reading.controls.find(n => n.id === 'check-rotary').shown, state === 'refused'); checks++;
        for (const id of ['check-frame-start','check-details-open']) { const n = reading.controls.find(n => n.id === id); assert(n.shown && n.box.h >= 48 && n.box.bottom <= 911); checks++; }
        for (const [before, after] of [['check-a-preview','check-top'],['check-top','check-a-summary'],['check-side','check-a-scope'],['check-a-scope','check-a-unwind']]) {
          const a = reading.controls.find(n => n.id === before), b = reading.controls.find(n => n.id === after);
          assert(a.box.bottom <= b.box.y, lang + '/' + state + ' overlap: ' + before + '/' + after); checks++;
        }
      }
    }
  }
  fs.writeFileSync(path.join(OUT, 'measurements.json'), JSON.stringify({ viewport: [1366, 911], browser: browser.version, checks, blocked, rows, physicalMachineTested: false }, null, 2));
  console.log('PASS rendered axis A L4: ' + checks + ' checks, 12 FR/EN/ES states, 1366x911 perf-v2, no new scrolling.');
})().then(() => cleanup(0), error => {
  if (!browser && /timeout Page\.enable|DevToolsActivePort|No Chrome\/Edge|browser exited early|WebSocket error/.test(error.message)) {
    fs.writeFileSync(path.join(OUT, 'measurements.json'), JSON.stringify({ skipped: true, checks: 0, reason: error.message, physicalMachineTested: false }, null, 2));
    console.log('SKIP rendered axis A L4: 0 checks; ' + error.message); return cleanup(0);
  }
  console.error(error); return cleanup(1);
});
async function cleanup(code) {
  if (browser) { try { await browser.cdp.send('Browser.close', {}, 3000); } catch (_) { /* our child already closed */ } browser.cdp.close(); try { browser.child.kill(); } catch (_) { /* only our child */ } }
  if (fixture) fixture.close(); await harness.sleep(300);
  if (browser) { const profile = path.resolve(browser.profile), prefix = path.join(path.resolve(os.tmpdir()), 'cnc-browser-run-'); if (profile.startsWith(prefix)) try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) { /* profile still closing */ } }
  process.exitCode = code;
}
