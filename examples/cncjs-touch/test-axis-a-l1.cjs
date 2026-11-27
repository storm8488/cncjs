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
const coordinates = { wpos: { x: '1.000', y: '2.000', z: '3.000' }, mpos: { x: '-10.000', y: '-20.000', z: '-30.000' } };
const added = (f, card) => f.el(card).children.filter((n) => n.className === 't-axis-a');
const textOf = (node) => node.children.map((c) => c.textContent).filter(Boolean).join(' | ');

(async () => {
  for (const language of ['fr', 'en', 'es']) {
    const f = load({ app: true, language, catalogs: ['i18n-messages-machine.js'] });
    await f.connect(f.machine({ coordinates }));
    const posts = f.posts().length, M = MACHINE[language];

    // Absent: no key, nothing created.
    assert.equal(added(f, 'home-work-card').length, 0, language + ': nothing in the work card without the setting');
    assert.equal(added(f, 'home-machine-card').length, 0);

    // Available.
    f.push([f.machine({ coordinates, axisA: { state: 'available', mpos: 30.25, wpos: 20.25, wco: 10, rested: true, scale: 'unqualified' } })]); await f.flush();
    const rows = added(f, 'home-work-card');
    assert.equal(rows.length, 1); assert.equal(rows[0].id, 'home-axis-a');
    assert.equal(added(f, 'home-machine-card').length, 0, 'one row only, in the work card');
    assert.equal(textOf(rows[0]), 'A 20.250 ° | ' + M + ' A 30.250 ° | ' + NOTE[language], language + ': work and machine values, degrees, scale note');
    assert.equal(rows[0].hidden, false);

    // The work value unknown alone (no WCO for A): never shown as 0.
    f.push([f.machine({ coordinates, axisA: { state: 'available', mpos: 30.25, wpos: null, wco: null, rested: false, scale: 'unqualified' } })]); await f.flush();
    assert.equal(textOf(rows[0]), 'A — | ' + M + ' A 30.250 ° | ' + NOTE[language]);

    // Configured, A unknown.
    f.push([f.machine({ coordinates, axisA: { state: 'unknown', scale: 'unqualified' } })]); await f.flush();
    assert.equal(textOf(rows[0]), 'A — | ' + M + ' A — | ' + NOTE[language], language + ': « A — » when unknown');

    // A stale machine report: the last value is not kept on screen.
    f.push([f.machine({ coordinates, fresh: false, axisA: { state: 'available', mpos: 1, wpos: 1, wco: 0, rested: true, scale: 'unqualified' } })]); await f.flush();
    assert.equal(textOf(rows[0]), 'A — | ' + M + ' A — | ' + NOTE[language], language + ': no value from a stale report');

    // The key goes away: hidden, the card is as before; it comes back: the same row.
    f.push([f.machine({ coordinates })]); await f.flush();
    assert.equal(rows[0].hidden, true);
    f.push([f.machine({ coordinates, axisA: { state: 'unknown', scale: 'unqualified' } })]); await f.flush();
    assert.equal(rows[0].hidden, false);
    assert.equal(added(f, 'home-work-card').length, 1, 'never created twice');

    assert.equal(f.posts().length, posts, language + ': showing A sends nothing');
    f.controls().dispose();
  }
  // No control is added: the display code builds text only.
  const app = fs.readFileSync(path.join(__dirname, 'touch/app.js'), 'utf8');
  const block = app.slice(app.indexOf('function paintAxisA'), app.indexOf('if (store) disposers.push(store.subscribe'));
  assert(block.length > 200 && !/button|addEventListener|XMLHttpRequest|fetch[(]/.test(block), 'display only');
  const css = fs.readFileSync(path.join(__dirname, 'touch/ui-2027.css'), 'utf8');
  assert(css.includes('.t-axis-a{') && css.includes('white-space:nowrap'), 'a value does not wrap');
  assert(css.includes('.home-coords.home-coords--a'), 'the strip grows only with the row');
  console.log('PASS axis A, lot L1: A shown under X, Y, Z in the work position card (FR/EN/ES), « A — » when unknown or stale, nothing without the setting, no request.');
})().catch((e) => {
  console.error(e); process.exitCode = 1;
});
