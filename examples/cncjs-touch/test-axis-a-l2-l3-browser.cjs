'use strict';
// Optional rendered bench. Only the local fixture is reachable; no machine API exists behind it.
// An unavailable browser/debug protocol before navigation is SKIP (zero rendered checks), never PASS.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
// The repository's WebSocket client, also used by the harness on older Node versions.
global.WebSocket = require('ws');
const harness = require('./browser-run.cjs');
const OUT = path.resolve('output/axis-a-l2-l3-browser');
const MEASURE = String(function () {
  const rect = node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right }; };
  const visible = node => !!node && node.getClientRects().length > 0 && !node.closest('[hidden]');
  const ids = ['jog-axis-a', 'jog-zero-a', 'jog-a-minus', 'jog-a-plus', 'jog-a-step', 'jog-a-warning', 'jog-origin-a-reason'];
  const controls = ids.map(id => { const node = document.getElementById(id); if (!visible(node)) return { id, shown: false }; const r = rect(node), hit = document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2); return { id, shown: true, text: node.textContent, disabled: node.disabled, box: r, hit: hit === node || node.contains(hit), hitBy: hit ? (hit.tagName + "#" + hit.id + "." + String(hit.className).slice(0, 60)) : null }; });
  const containers = ['#screen-jog', '#screen-jog .ks-step-body', '#screen-jog .ks-motion-coordinates', '#screen-jog .ks-motion-arrows'].map(selector => { const node = document.querySelector(selector); return { selector, box: rect(node), overflowX: node.scrollWidth - node.clientWidth, overflowY: node.scrollHeight - node.clientHeight, scrollTop: node.scrollTop }; });
  const arrows = Array.from(document.querySelectorAll('#screen-jog .jog')).map(node => ({ label: node.textContent, box: rect(node) }));
  return { lang: document.documentElement.lang, v2: document.body.classList.contains('perf-v2'), controls, containers, arrows };
});
let browser, fixture;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  console.log('Starting isolated loopback fixture and browser.');
  fixture = await harness.startV2Fixture();
  // Enable page motion controls only in this isolated fixture; its API rejects commands.
  fixture.real = true;
  let state = 'absent'; const original = fixture.controller;
  fixture.controller = () => {
    const c = original();
    if (state !== 'absent') {
      const ready = ['available', 'upper', 'lower'].includes(state);
      c.axisA = ready ? { state: 'available', mpos: state === 'upper' ? 0 : state === 'lower' ? -36000 : -180, wpos: 20.25, wco: -200.25, rested: true, scale: 'qualified' } : { state, scale: 'unqualified' };
      c.motion = Object.assign({}, c.motion, { canSetOriginA: ready, setOriginAReason: ready ? '' : 'Position A non confirmée : attendez un rapport complet récent.', canJogA: ready, jogAReason: ready ? '' : 'Position A inconnue : attendez un rapport complet récent avec $13=0.', jogAFeed: ready ? 720 : null, jogALimits: { low: -36000, high: 0 }, refusals: ready ? {} : { setOriginA: { code: 'ETOUCH_ORIGIN_A_POSITION', params: {} }, jogA: { code: 'ETOUCH_AXIS_A_UNKNOWN', params: {} } } });
    }
    return c;
  };
  browser = await harness.launchBrowser(1366, 911, harness.V2_FLAGS.concat('--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'));
  const cdp = browser.cdp, blocked = [];
  console.log('Browser connected: ' + browser.version);
  cdp.on('Fetch.requestPaused', event => {
    const url = new URL(event.request.url), allowed = url.protocol === 'data:' || url.origin === new URL(fixture.base).origin;
    if (!allowed) blocked.push(event.request.url);
    cdp.send(allowed ? 'Fetch.continueRequest' : 'Fetch.failRequest', allowed ? { requestId: event.requestId } : { requestId: event.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
  });
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: harness.V2_GPU_TRAP });
  await harness.setViewport(cdp, 1366, 911, 1);
  await harness.v2Storage(cdp, fixture.base, {});
  const rows = []; let checks = 0;
  for (const lang of ['fr', 'en', 'es']) {
    state = 'absent';
    await harness.settingsStorage(cdp, { lang, size: 'standard', theme: 'dark' });
    await harness.v2Open(cdp, fixture.base + 'index.html?axis-a=' + lang, true);
    await harness.goScreen(cdp, 'jog');
    for (const current of ['absent', 'unknown', 'available', 'upper', 'lower']) {
      state = current;
      const boundary = state === 'upper' || state === 'lower', position = state === 'upper' ? 0 : -36000;
      await cdp.waitFor('(function(){var m=window.cncState.get().machine;return !!m&&' + (state === 'absent' ? '!m.axisA' : 'm.axisA&&m.axisA.state===' + JSON.stringify(boundary ? 'available' : state) + (boundary ? '&&m.axisA.mpos===' + position : '')) + ';})()', 5000, 'A state ' + state);
      await harness.sleep(350);
      const reading = await cdp.evaluate('(' + MEASURE + ')()');
      const screenshot = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, lang + '-' + state + '.png'), Buffer.from(screenshot.data, 'base64'));
      rows.push({ lang, state, reading });
      assert.equal(reading.v2, true); assert.equal(reading.lang, lang); checks += 2;
      for (const container of reading.containers) { assert(container.overflowX <= 1, lang + '/' + state + ' horizontal ' + JSON.stringify(container)); assert(container.overflowY <= 1, lang + '/' + state + ' vertical ' + JSON.stringify(container)); checks += 2; }
      for (const arrow of reading.arrows) { assert.equal(arrow.box.w, 96); assert.equal(arrow.box.h, 96); checks += 2; }
      if (state === 'absent') { assert(reading.controls.every(c => !c.shown)); checks++; }
      else {
        for (const control of reading.controls.filter(c => c.id !== 'jog-origin-a-reason')) { assert(control.shown, control.id); /* disabled buttons take no pointer events (ui-2027.css: button:disabled) */ assert(control.disabled === true || control.hit,lang + '/' + state + ' covered ' + control.id + ' by ' + control.hitBy + ' ' + JSON.stringify(control.box)); checks += 2; }
        for (const id of ['jog-a-plus', 'jog-a-minus', 'jog-a-step']) { const c = reading.controls.find(v => v.id === id); assert(c.box.h >= 48 && c.box.w >= 48); checks++; }
        for (const id of ['jog-zero-a', 'jog-a-minus', 'jog-a-plus']) {
          const c = reading.controls.find(v => v.id === id);
          assert.equal(c.disabled, state === 'unknown' || state === 'upper' && id === 'jog-a-plus' || state === 'lower' && id === 'jog-a-minus', id); checks++;
        }
        if (boundary) {
          const reason = reading.controls.find(c => c.id === 'jog-origin-a-reason');
          assert(reason.shown, lang + '/' + state + ': travel refusal is visible'); checks++;
          const text = {
            fr: 'Pas A refusé : la position machine doit rester dans la course de −$133 à 0°.',
            en: 'A step refused: machine position must stay within travel from −$133 to 0°.',
            es: 'Paso A rechazado: la posición máquina debe permanecer entre −$133 y 0°.'
          };
          assert.equal(reason.text, (state === 'upper' ? 'A+ : ' : 'A− : ') + text[lang]); checks++;
          assert(reason.box.bottom <= 911 && reason.box.y >= 0, 'travel reason fits the viewport'); checks++;
        }
        { const xyz = reading.arrows.length; assert(xyz > 0); checks++; }
      }
    }
  }
  fs.writeFileSync(path.join(OUT, 'measurements.json'), JSON.stringify({ viewport: [1366, 911], browser: browser.version, checks, blocked, rows }, null, 2));
  console.log('PASS rendered axis A L2/L3: ' + checks + ' checks, 15 FR/EN/ES states, visible travel refusals, no scroll, 96px XYZ, 48px A, loopback fixture only.');
})().then(() => cleanup(0), error => {
  if (!browser && /timeout Page\.enable|DevToolsActivePort|No Chrome\/Edge|browser exited early|WebSocket error/.test(error.message)) {
    fs.writeFileSync(path.join(OUT, 'measurements.json'), JSON.stringify({ viewport: [1366, 911], skipped: true, checks: 0, reason: error.message, physicalMachineTested: false }, null, 2));
    console.log('SKIP rendered axis A L2/L3: 0 checks; browser/debug protocol unavailable before navigation: ' + error.message);
    return cleanup(0);
  }
  console.error(error); return cleanup(1);
});
async function cleanup(code) {
  if (browser) {
    try { await browser.cdp.send('Browser.close', {}, 3000); } catch (_) { /* already closed */ }
    browser.cdp.close(); try { browser.child.kill(); } catch (_) { /* only our child */ }
  }
  if (fixture) fixture.close();
  await harness.sleep(300);
  if (browser) {
    const profile = path.resolve(browser.profile), prefix = path.join(path.resolve(os.tmpdir()), 'cnc-browser-run-');
    if (profile.startsWith(prefix)) try { fs.rmSync(profile, { recursive: true, force: true }); } catch (_) { /* profile still closing */ }
  }
  process.exit(code);
}
