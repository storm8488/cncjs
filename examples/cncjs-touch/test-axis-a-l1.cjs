'use strict';
// Axis A, lot L1: the fourth axis is shown under X, Y and Z in the work position card, in degrees,
// with « échelle non vérifiée », in FR, EN and ES; « A — » when the server does not know it;
// nothing at all when the server does not say the axis is configured. No button, no request.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./job-controls-fixture.cjs');

const NOTE = { fr: 'échelle non vérifiée', en: 'scale not checked', es: 'escala sin comprobar' };
const MACHINE = { fr: 'Machine', en: 'Machine', es: 'Máquina' };
// Native help describes the number without adding a fourth item to the row.
const HELP = { fr: 'Position rapportée par la carte ; orientation réelle du mandrin non vérifiée.', en: 'Position reported by the board; actual chuck orientation not checked.', es: 'Posición informada por la placa; orientación real del mandril sin comprobar.' };
const coordinates = { wpos: { x: '1.000', y: '2.000', z: '3.000' }, mpos: { x: '-10.000', y: '-20.000', z: '-30.000' } };
const added = (f, card) => f.el(card).children.filter((n) => n.className === 't-axis-a');
const textOf = (node) => node.children.map((c) => c.textContent).filter(Boolean).join(' | ');

function checkLayout() {
  // The existing offline cascade bench resolves importance, specificity and media queries.
  // It does not measure glyphs or browser rectangles: long messages may need column scrolling.
  const { value } = require('./test-vert-layout.cjs');
  const { fixture } = require('./check-page-fixture.cjs');
  const q = fixture();
  q.run('job-resume.js');
  q.document.body.classList.add('perf-wide'); q.document.body.classList.add('perf-v2');
  q.window.cncLayout.wide = () => true;
  q.emit('cnc-v2-change'); q.frames.splice(0).forEach((fn) => fn());
  q.window.cncShell.go('home');
  q.node('home-coords').classList.add('home-coords--a');
  q.node('home-work-card').insertAdjacentHTML('beforeend', '<p class="t-axis-a"><b class="t-axis-a-work">A 20.250 °</b><span class="t-axis-a-machine">Machine A 30.250 °</span><small class="t-axis-a-note">échelle non vérifiée</small></p>');
  const style = (node, property) => value(node, property, 1366, 911);
  const tokens = fs.readFileSync(path.join(__dirname, 'touch/design-tokens.css'), 'utf8');
  const px = (v) => {
    const token = /^var\((--[\w-]+)(?:,[^)]+)?\)$/.exec(v);
    return parseFloat(token ? new RegExp(token[1] + ':([\\d.]+)px').exec(tokens)[1] : v);
  };
  const screen = q.node('screen-home'), metrics = q.document.querySelector('.job-metrics');
  const card = q.node('home-work-card'), coords = q.node('home-coords'), row = card.querySelector('.t-axis-a');
  const progress = q.document.querySelector('.home-progress'), overrides = q.node('home-overrides');
  assert.equal(style(screen, 'height'), 'calc(var(--view-height) - 32px)');
  // viewport-fit.js subtracts the 72 px strip and 16 px; the screen removes another
  // 32 px, then its 52 px header and 76 px footer. Content: 663 px at 1366 x 911.
  const available = 911 - px('var(--statusbar-h)') - 16 - 32 - px(style(screen, 'padding-top')) - px(style(screen, 'padding-bottom'));
  assert.equal(available, 663);
  const rowExtra = px(style(row, 'font-size')) * Number(style(row, 'line-height')) + px(style(card, 'row-gap'));
  const coordinateBudget = px(style(coords, 'min-height')) + rowExtra;
  const overrideRows = overrides.querySelectorAll('.t-override');
  const overrideBase = overrideRows.reduce((sum, n) => sum + px(style(n, 'min-height')), 0) +
    (overrideRows.length - 1) * px(style(overrides, 'gap')) + px(style(overrides, 'padding-top')) + px(style(overrides, 'padding-bottom'));
  for (const [state, workflow] of [['Run', 'running'], ['Hold', 'paused'], ['Alarm', 'running']]) {
    q.send({ activeState: state, workflow, canOverride: state !== 'Alarm', canRapidOverride: state !== 'Alarm',
      overrideReason: state === 'Alarm' ? 'Alarme active.' : '', rapidOverrideReason: state === 'Alarm' ? 'Alarme active.' : '' });
    assert.equal(style(metrics, 'overflow'), 'auto', state + ': shared #screen-home rule beats the legacy v2 overflow:hidden; surplus remains reachable');
    assert.equal(style(coords, 'height'), 'auto', state + ': A expands its host');
    assert.equal(style(coords, 'flex'), '0 0 auto', state + ': the extra line cannot be shrunk away');
    assert.equal(style(card, 'height'), 'auto'); assert.equal(style(card, 'overflow'), 'visible', state + ': v2 62 px card must not clip A');
    assert.equal(style(q.node('home-notice'), 'overflow'), 'visible');
    const reasons = state === 'Alarm' ? 2 * (16 * 1.4 + px(style(overrides, 'gap'))) : 0;
    const budget = px(style(progress, 'height')) + coordinateBudget + overrideBase + reasons +
      px(style(q.node('home-notice'), 'min-height')) + 3 * px(style(metrics, 'gap'));
    assert(budget <= available, state + ': fixed cards, A row and minimum notice fit: ' + budget + ' / ' + available);
  }
  q.emit('pagehide');
}

(async () => {
  for (const language of ['fr', 'en', 'es']) {
    const f = load({ app: true, language, catalogs: ['i18n-messages-machine.js'] });
    await f.connect(f.machine({ coordinates }));
    const posts = f.posts().length, requests = f.requests.length, M = MACHINE[language];

    // Absent: no key, nothing created.
    assert.equal(added(f, 'home-work-card').length, 0, language + ': nothing in the work card without the setting');
    assert.equal(added(f, 'home-machine-card').length, 0);

    // Available.
    f.push([f.machine({ coordinates, axisA: { state: 'available', mpos: 30.25, wpos: 20.25, wco: 10, rested: true, scale: 'unqualified' } })]); await f.flush();
    const rows = added(f, 'home-work-card');
    assert.equal(rows.length, 1); assert.equal(rows[0].id, 'home-axis-a');
    assert.equal(added(f, 'home-machine-card').length, 0, 'one row only, in the work card');
    assert.equal(textOf(rows[0]), 'A 20.250 ° | ' + M + ' A 30.250 ° | ' + NOTE[language], language + ': work and machine values, degrees, scale note');
    assert.equal(rows[0].getAttribute('title'), HELP[language], language + ': board position is not verified chuck orientation');
    assert.equal(rows[0].children.length, 3, 'help does not add another line');
    assert.equal(rows[0].hidden, false);

    // The work value unknown alone (no WCO for A): never shown as 0.
    f.push([f.machine({ coordinates, axisA: { state: 'available', mpos: 30.25, wpos: null, wco: null, rested: false, scale: 'unqualified' } })]); await f.flush();
    assert.equal(textOf(rows[0]), 'A — | ' + M + ' A 30.250 ° | ' + NOTE[language]);

    // Configured, A unknown.
    f.push([f.machine({ coordinates, axisA: { state: 'unknown', scale: 'unqualified' } })]); await f.flush();
    assert.equal(textOf(rows[0]), 'A — | ' + M + ' A — | ' + NOTE[language], language + ': « A — » when unknown');
    assert.equal(rows[0].getAttribute('title'), HELP[language], 'help remains when position is unknown');

    // A stale machine report: the last value is not kept on screen.
    f.push([f.machine({ coordinates, fresh: false, axisA: { state: 'available', mpos: 1, wpos: 1, wco: 0, rested: true, scale: 'unqualified' } })]); await f.flush();
    assert.equal(textOf(rows[0]), 'A — | ' + M + ' A — | ' + NOTE[language], language + ': no value from a stale report');
    assert.equal(rows[0].getAttribute('title'), HELP[language]);

    // Reporting rest changes no words or help: it is not a mechanical holding proof.
    let restText;
    for (const rested of [false, true]) {
      f.push([f.machine({ coordinates, axisA: { state: 'available', mpos: 30.25, wpos: 20.25, wco: 10, rested, scale: 'unqualified' } })]); await f.flush();
      const shown = textOf(rows[0]) + ' | ' + rows[0].getAttribute('title');
      if (restText) assert.equal(shown, restText, language + ': rest has no holding label');
      restText = shown;
    }

    // The key goes away: hidden, the card is as before; it comes back: the same row.
    f.push([f.machine({ coordinates })]); await f.flush();
    assert.equal(rows[0].hidden, true);
    f.push([f.machine({ coordinates, axisA: { state: 'unknown', scale: 'unqualified' } })]); await f.flush();
    assert.equal(rows[0].hidden, false);
    assert.equal(added(f, 'home-work-card').length, 1, 'never created twice');

    assert.equal(f.posts().length, posts, language + ': showing A sends nothing');
    assert.equal(f.requests.length, requests, language + ': absence, activation and removal of A add no request, including reads');
    f.controls().dispose();
  }
  // No control is added: the display code builds text only.
  const app = fs.readFileSync(path.join(__dirname, 'touch/app.js'), 'utf8');
  const block = app.slice(app.indexOf('function paintAxisA'), app.indexOf('if (store) disposers.push(store.subscribe'));
  assert(block.length > 200 && !/button|addEventListener|XMLHttpRequest|fetch[(]/.test(block), 'display only');
  const css = fs.readFileSync(path.join(__dirname, 'touch/ui-2027.css'), 'utf8');
  assert(css.includes('.t-axis-a{') && css.includes('white-space:nowrap'), 'a value does not wrap');
  assert(css.includes('.home-coords.home-coords--a'), 'the strip grows only with the row');
  assert(!/maintenu|tenu|held|sujet/i.test(Object.values(HELP).join(' ') + Object.values(NOTE).join(' ')), 'rest is never said to be a held chuck');
  checkLayout();
  console.log('PASS axis A, lot L1: A shown under X, Y, Z in the work position card (FR/EN/ES), « A — » when unknown or stale, nothing without the setting, no request.');
})().catch((e) => {
  console.error(e); process.exitCode = 1;
});
