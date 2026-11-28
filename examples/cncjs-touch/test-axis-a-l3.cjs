'use strict';
const assert = require('node:assert/strict');
const { fixture, machine } = require('./test-real-motion.cjs');
const available = { state: 'available', mpos: -180, wpos: 20, wco: -200, rested: true, scale: 'unqualified' };
const snapshot = (axisA = available, patch = {}) => machine(Object.assign({ axisA, motion: Object.assign(machine().motion, { canSetOriginA: true, setOriginAReason: '', canJogA: true, jogAReason: '', jogAFeed: 720 }) }, patch));
const warning = {
  fr: 'Touch contrôle seulement les courses X, Y, Z ; le volume balayé par la pièce, le mandrin et le bridage n’est pas vérifié.',
  en: 'Touch only checks X, Y, Z travel; the swept volume of the workpiece, chuck and fixtures is not checked.',
  es: 'Touch solo controla los recorridos X, Y, Z; no se comprueba el volumen barrido por la pieza, el mandril y la sujeción.'
};
const outside = {
  fr: 'Pas A refusé : la position machine doit rester dans la course de −$133 à 0°.',
  en: 'A step refused: machine position must stay within travel from −$133 to 0°.',
  es: 'Paso A rechazado: la posición máquina debe permanecer entre −$133 y 0°.'
};
let checks = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
function checkLayout() {
  // Actual HTML and CSS cascade. This budget is not a rendered-glyph measurement.
  const { fixture: page } = require('./check-page-fixture.cjs');
  const { value } = require('./test-vert-layout.cjs');
  for (const language of ['fr', 'en', 'es']) {
    const q = page(language); q.document.body.classList.add('perf-wide'); q.document.body.classList.add('perf-v2');
    q.run('real-motion.js'); q.window.cncShell.go('jog'); q.send(snapshot());
    const css = (node, property) => value(node, property, 1366, 911);
    eq(css(q.node('jog-axis-a').parentNode, 'display'), 'grid');
    eq(css(q.node('jog-axis-a'), 'min-height'), '64px');
    eq(css(q.node('jog-a-minus'), 'min-height'), '48px'); eq(css(q.node('jog-a-plus'), 'min-height'), '48px');
    eq(css(q.node('jog-a-step'), 'min-height'), '48px'); eq(css(q.node('jog-a-controls'), 'top'), '102px');
    eq(css(q.node('zero-more-open'), 'grid-column'), 'auto'); eq(css(q.node('zero-machine-open'), 'grid-column'), 'auto');
    eq(css(q.node('jog-axis-a').parentNode, 'gap'), '8px');
    const betweenZ = 102 + 48 + 12 + 48; assert(betweenZ <= 216 && 102 >= 96, 'A buttons fit the existing 120px gap between Z arrows'); checks++;
    const availableHeight = 911 - 72 - 16 - 32 - 52 - 76;
    const budget = 4 * 64 + 64 + 64 + 48 + 2 * 3 * 16 * 1.3 + 8 * 8 + 24 + 2;
    assert(budget <= availableHeight, 'A, three-line warning and reason fit the 663px body: ' + budget); checks++;
    q.send(machine()); eq(q.node('screen-jog').classList.contains('ks-axis-a-enabled'), false);
    eq(css(q.node('jog-axis-a'), 'display'), 'none'); q.emit('pagehide');
  }
}
(async () => {
  for (const locale of ['fr', 'en', 'es']) {
    const f = fixture({ locale }); await f.connect(machine());
    eq(f.nodes['jog-a-controls'], undefined, 'no A panel without setting');
    const before = f.requests.length;
    f.push([snapshot()]); await f.flush();
    assert(f.nodes['jog-a-controls'], locale + ': A controls created'); checks++;
    eq(f.el('jog-a-controls').hidden, false); eq(f.el('jog-a-minus').textContent, 'A−'); eq(f.el('jog-a-plus').textContent, 'A+');
    eq(f.el('jog-a-warning').textContent, warning[locale], locale + ': warning describes the scope without asserting a completed check'); eq(f.requests.length, before);
    eq(f.el('jog-a-step').children.map(n => n.value).join(','), '0.1,1,5,15,45,90');
    // A remains a step while XYZ is in Continuous; no A pointerdown action.
    f.el('step-hold').click(); f.el('jog-a-step').value = '15'; f.el('jog-a-step').fire('change');
    f.el('jog-a-minus').fire('pointerdown', { pointerId: 7, button: 0 }); await f.flush(); eq(f.motion().length, 0);
    f.el('jog-a-minus').click(); await f.flush();
    const request = f.motion('jog').at(-1); assert(request); checks++;
    eq(request.body.axis, 'A'); eq(request.body.direction, -1); eq(request.body.step, 15); eq(request.body.feed, 720);
    eq(f.motion('jog-start').length, 0); assert(f.el('motion-feedback').textContent.includes('°/min')); checks++;
    f.el('jog-a-plus').click(); await f.flush(); eq(f.motion('jog').length, 1, 'no second step while pending');
    f.answer(request, {}); await f.flush();
    f.push([snapshot({ state: 'unknown' }, { motion: Object.assign(machine().motion, { canJog: false, canSetOriginA: false, canJogA: false, jogAReason: 'Axe A inconnu.', jogAFeed: null }) })]); await f.flush();
    eq(f.motion('jog-stop').length, 1, 'lost A cancels by existing stop path'); eq(f.el('jog-a-minus').disabled, true); eq(f.el('jog-a-warning').hidden, false);
    f.push([machine()]); await f.flush(); eq(f.el('jog-a-controls').hidden, true); eq(f.el('jog-a-options').hidden, true); eq(f.el('jog-a-warning').hidden, true);
    f.controls().dispose();
    // A configured but unavailable initially must not depend on a prior available frame.
    const unknown = fixture({ locale }); await unknown.connect(snapshot({ state: 'unknown' }, { motion: Object.assign(machine().motion, { canJogA: false, jogAReason: 'Axe A inconnu.', canSetOriginA: false }) }));
    eq(unknown.el('jog-a-plus').disabled, true); unknown.el('jog-a-plus').fire('click'); await unknown.flush(); eq(unknown.motion().length, 0); unknown.controls().dispose();
    // Speed is supplied by the server, including a cap below 720.
    const capped = fixture({ locale }); await capped.connect(snapshot(available, { motion: Object.assign(machine().motion, { canJogA: true, jogAFeed: 180, canSetOriginA: true }) }));
    capped.el('jog-a-plus').click(); await capped.flush(); eq(capped.motion('jog').at(-1).body.feed, 180); capped.controls().dispose();
    const edge = fixture({ locale });
    await edge.connect(snapshot(Object.assign({}, available, { mpos: 0 }), { motion: Object.assign(machine().motion, { canJogA: true, canSetOriginA: true, jogAFeed: 720, jogALimits: { low: -36000, high: 0 } }) }));
    eq(edge.el('jog-a-plus').disabled, true); eq(edge.el('jog-a-minus').disabled, false);
    eq(edge.el('jog-origin-a-reason').hidden, false, locale + ': upper travel refusal is visible without hover');
    eq(edge.el('jog-origin-a-reason').textContent, 'A+ : ' + outside[locale]);
    eq(edge.el('jog-zero-a').disabled, false, 'travel refusal does not disable the zero');
    edge.push([snapshot(Object.assign({}, available, { mpos: -36000 }), { motion: Object.assign(machine().motion, { canJogA: true, canSetOriginA: true, jogAFeed: 720, jogALimits: { low: -36000, high: 0 } }) })]); await edge.flush();
    eq(edge.el('jog-a-minus').disabled, true); eq(edge.el('jog-a-plus').disabled, false);
    eq(edge.el('jog-origin-a-reason').hidden, false, locale + ': lower travel refusal is visible without hover');
    eq(edge.el('jog-origin-a-reason').textContent, 'A− : ' + outside[locale]);
    edge.push([snapshot(available)]); await edge.flush();
    eq(edge.el('jog-origin-a-reason').hidden, true, 'travel refusal disappears away from the edge');
    edge.push([snapshot(available, { control: { owner: { kind: 'touch', id: 'other', label: 'Other', present: true } } })]); await edge.flush();
    eq(edge.el('jog-a-plus').disabled, true); edge.el('jog-a-plus').fire('click'); await edge.flush(); eq(edge.motion().length, 0, 'ownership blocks A'); edge.controls().dispose();
  }
  checkLayout();
  console.log('PASS axis A L3 page: ' + checks + ' checks (FR/EN/ES, absent/unknown/available, A steps while XYZ continuous, visible travel refusals, cap, cancellation, CSS budget).');
})().catch(e => { console.error(e); process.exitCode = 1; });
