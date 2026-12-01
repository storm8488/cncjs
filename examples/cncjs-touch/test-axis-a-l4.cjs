'use strict';
// Real page modules, in-process transport: no server or machine is contacted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { check, machine } = require('./check-page-fixture.cjs');
const { page } = require('./session-dom-fixture.cjs');
const { load } = require('./job-controls-fixture.cjs');
let checks = 0;
const eq = (a, b, message) => { assert.equal(a, b, message); checks++; };
const ok = (value, message) => { assert(value, message); checks++; };
const rotary = contract => ({ contract, aMin: -47.33, aMax: 90, machineMin: -227.33, machineMax: -90, travel: 36000, wcs: 'G55', yMin: 10, yMax: 10, holds: true, firstTurns: 2.5 });
const program = contract => check('validated', { rotaryProgram: rotary(contract), rotaryRefusals: [] });
const texts = {
  fr: { indexing: 'Indexage', wrapped: 'Enroulé', preview: 'Aperçu sans la rotation A', scope: 'Volume balayé autour du mandrin non vérifié : pièce, mors, bridage, câbles.', speed: 'Touch ne calcule pas la vitesse sur la pièce.', held: 'Tenue A confirmée · repère G55', feed: 'Avance rapportée', line: 'Avancement compté en lignes', refused: 'Programme refusé, ligne 7' },
  en: { indexing: 'Indexing', wrapped: 'Wrapped', preview: 'Preview without A rotation', scope: 'Swept volume around the chuck not checked: workpiece, jaws, fixtures, cables.', speed: 'Touch does not calculate speed on the workpiece.', held: 'A holding confirmed · coordinate system G55', feed: 'Reported feed', line: 'Progress counted by lines', refused: 'Program refused, line 7' },
  es: { indexing: 'Indexado', wrapped: 'Envolvente', preview: 'Vista previa sin la rotación A', scope: 'Volumen barrido alrededor del mandril sin verificar: pieza, mordazas, sujeción, cables.', speed: 'Touch no calcula la velocidad sobre la pieza.', held: 'Sujeción A confirmada · coordenadas G55', feed: 'Avance informado', line: 'Avance contado por líneas', refused: 'Programa rechazado, línea 7' }
};
const reasons = ['expression','directive','axis','home','system','wordSpace','syntax','unsupported','duplicate','modal','motion','units','distance','feedMode','feed','yWithA','yAfterA','afterEnd','wcs','offset','travel','softLimits','initialRange','range'];
function fixture(language) {
  const q = page(language); q.window.cncJobControls.dispose();
  q.run('i18n-messages-machine.js'); q.run('i18n-messages-viz.js'); q.run('i18n.js'); q.run('refus.js');
  const dispatch = q.window.dispatchEvent;
  q.window.dispatchEvent = event => { if (event.type === 'cnc-job-status' && !event.detail.machine) return; return dispatch(event); };
  q.window.cncProfile.kind = () => 'cnc'; q.window.cncProfile.performance = () => 'eco';
  q.run('program-check-view.js'); q.run('job-dashboard.js'); q.run('touch-shell.js'); q.run('status-strip.js');
  q.window.cncJobControls.checkFile = () => Promise.resolve({}); q.run('check-screen.js');
  q.send = (patch = {}) => q.emit('cnc-job-status', { machine: machine(patch), simulation: false, transportConnected: true, pilot: { state: 'mine' }, busy: false });
  q.send(); q.window.cncShell.go('check'); return q;
}

(async () => {
  for (const language of ['fr', 'en', 'es']) {
    const q = fixture(language), expected = texts[language], cause = () => q.node('step-check-cause').textContent;
    const baseline = cause();
    for (const contract of ['indexing', 'wrapped']) {
      q.send({ axisA: { state: 'available', holds: true }, programCheck: program(contract) });
      ok(q.node('check-a-summary').textContent.startsWith(expected[contract]));
      ok(q.node('check-a-summary').textContent.includes('-227'));
      ok(q.node('check-a-summary').textContent.includes('-36000'));
      ok(q.node('check-a-summary').textContent.includes('Y'));
      eq(q.node('check-a-preview').textContent, expected.preview);
      eq(q.node('check-a-scope').textContent, expected.scope + '\n' + expected.speed);
      eq(q.node('check-rotary').hidden, true, 'legacy L0 warning replaced by the checked A contract');
      eq(q.node('ks-check-details').hidden !== false, true, 'main text is visible with details closed');
      eq(q.node('step-check-main').disabled, false);
      ok(q.node('check-a-unwind').textContent.includes(language === 'en' ? '2.5' : '2,5'));
    }
    for (const reason of reasons) {
      const refusal = { code: 'ETOUCH_START_ROTARY', line: 7, reason, params: { line: 7, reason }, message: 'Motif serveur' };
      q.send({ axisA: { state: 'available' }, canStart: false, programCheck: check('validated', { rotaryProgram: rotary('wrapped'), rotaryRefusals: [refusal] }), refusals: { start: refusal } });
      ok(q.node('check-rotary').textContent.startsWith(expected.refused), language + ' ' + reason);
      ok(cause().startsWith(expected.refused));
      eq(q.node('step-check-main').disabled, true);
      const phr = q.window.cncRefus.lire(refusal).phrase;
      eq(phr, q.node('check-rotary').textContent, 'same translation in HTTP and snapshot');
      ok(!phr.includes('Motif serveur'), 'stable reason translated');
      if (reason === 'range') {
        ok(phr.includes(q.window.cncI18n.t('Zéro A ici')), 'range refusal names the work zero button');
      }
    }
    q.send({});
    eq(q.node('check-a-summary').hidden, true); eq(q.node('check-a-scope').hidden, true);
    eq(q.node('screen-check').classList.contains('check-with-a'), false); eq(cause(), baseline, 'ordinary screen restored');
    q.window.cncShell.go('home');
    q.send({ axisA: { state: 'available' }, programCheck: program('wrapped'), total: 12, received: 3, workflow: 'running', canStart: false, feedrate: 1000, spindleSpeed: 12000, jobProgress: { durationSeconds: null, remainingSeconds: null, percent: null, elapsedSeconds: 2 } });
    eq(q.node('home-job-percent').textContent, '25 %', 'small A file counts acknowledged lines');
    ok(q.node('home-job-eta').textContent.includes(q.window.cncI18n.t('Avancement compté en lignes')));
    eq(q.node('home-job-motion').hidden, true); eq(q.node('home-a-preview').textContent, expected.preview);
    ok(q.node('home-live').textContent.startsWith(expected.feed)); ok(!q.node('home-live-feed').textContent.includes('mm/min'));
    ok(!q.node('t-feed').textContent.includes('mm/min')); eq(q.node('t-feed').previousSibling.textContent, expected.feed);
    eq(q.node('home-live-feed').parentNode.querySelector('small').textContent, expected.feed);
    const img = q.node('home-job-image');
    img.hidden = false; img.cncPreview = { file: machine().name, projection: { rotary: 'A' } };
    q.send({ axisA: { state: 'available' }, programCheck: program('wrapped'), total: 12, received: 6, workflow: 'paused', canStart: false, jobProgress: { durationSeconds: null } });
    eq(q.node('home-job-percent').textContent, '50 %');
    eq(q.node('home-a-preview').textContent, q.window.cncI18n.t('Vue déroulée (axe A) · X et Z en millimètres, A en degrés'));
    for (const workflow of ['running','paused','idle']) {
      q.send({ axisA: { state: 'unknown', aLost: true }, programCheck: program('wrapped'), total: 12, received: 6, workflow, canStart: false });
      eq(q.node('home-job-ready').textContent, q.window.cncI18n.format('ETOUCH_START_ROTARY_LOST', {}), 'A loss stays visible after the stop');
      eq(q.node('home-job-ready').getAttribute('data-tone'), 'danger');
    }
    q.send({ canStart: false, workflow: 'paused', refusals: { resume: { code: 'ETOUCH_START_ROTARY_LOST' } } });
    eq(q.node('home-job-ready').textContent, q.window.cncI18n.format('ETOUCH_START_ROTARY_LOST', {}), 'loss stays visible after A configuration is disabled');
    eq(q.node('home-job-ready').getAttribute('data-tone'), 'danger');
    q.send({ total: 12, received: 3, workflow: 'running', canStart: false, feedrate: 1000, jobProgress: { durationSeconds: null } });
    eq(q.node('home-job-percent').textContent, '—', 'ordinary small files keep the previous policy');
    ok(q.node('home-live-feed').textContent.includes('mm/min')); eq(q.node('home-a-preview').hidden, true);
    ok(q.node('t-feed').textContent.includes('mm/min')); eq(q.node('t-feed').previousSibling.textContent, q.window.cncI18n.t('Vitesse'));
    q.emit('pagehide');

    const f = load({ language, catalogs: ['i18n-messages-machine.js', 'i18n-messages-refus.js'] });
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'touch/refus.js'), 'utf8'), { window: f.window, document: f.document });
    await f.connect(f.machine({ axisA: { state: 'available', holds: true }, programCheck: program('wrapped') }));
    f.controls().start();
    f.answer(f.posts().at(-1), { nonce: 'l4', expiresIn: 15, programCheck: program('wrapped') }); await f.flush();
    eq(f.el('job-dialog').hidden, false);
    const confirmation = f.el('job-start-rotary').textContent;
    ok(confirmation.startsWith(expected.wrapped)); ok(confirmation.includes(expected.held)); ok(confirmation.includes('-36000'));
    f.advance(600); f.el('job-check').checked = true; f.el('job-check').fire('change'); eq(f.el('job-confirm').disabled, false);
    f.controls().dispose();
  }
  console.log('PASS axis A L4 page: ' + checks + ' checks (FR/EN/ES, both contracts, 24 refusals, confirmation, small-file line progress, no duration, reported feed, absent-setting identity).');
})().catch(error => { console.error(error); process.exitCode = 1; });
