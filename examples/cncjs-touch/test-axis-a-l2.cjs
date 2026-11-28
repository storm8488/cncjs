'use strict';
// Real page controllers, fake transport: no request can leave this process.
const assert = require('node:assert/strict');
const { fixture, machine } = require('./test-real-motion.cjs');
const available = { state: 'available', mpos: -30.25, wpos: 20.25, wco: -50.5, rested: true, scale: 'unqualified' };
const snapshot = (axisA, patch = {}) => machine(Object.assign({ axisA, motion: Object.assign(machine().motion, { canSetOriginA: true, setOriginAReason: '' }) }, patch));
const labels = { fr: 'Zéro A ici', en: 'Zero A here', es: 'Cero A aquí' };
const reasons = { fr: 'Zéro A refusé : le décalage temporaire A doit être lu et nul.', en: 'A zero refused: the temporary A offset must be read and zero.', es: 'Cero A rechazado: el desplazamiento temporal A debe leerse y ser cero.' };
let checks = 0;
const eq = (a, b, message) => { assert.equal(a, b, message); checks++; };
(async () => {
  for (const locale of ['fr', 'en', 'es']) {
    const f = fixture({ locale }); await f.connect(machine());
    eq(f.nodes['jog-axis-a'], undefined, locale + ': absent setting creates no row');
    const before = f.requests.length;
    f.push([snapshot(available)]); await f.flush();
    assert(f.nodes['jog-axis-a'], locale + ': configured A creates a row in Zero piece'); checks++;
    eq(f.el('jog-axis-a').hidden, false); eq(f.el('jog-zero-a').textContent, labels[locale]);
    eq(f.el('ja').textContent, (20.25).toLocaleString({ fr: 'fr-FR', en: 'en-GB', es: 'es-ES' }[locale], { minimumFractionDigits: 3, maximumFractionDigits: 3 }));
    eq(f.el('jog-zero-a').disabled, false); eq(f.requests.length, before, 'display requests nothing');
    f.el('jog-zero-a').click(); await f.flush();
    const prepare = f.posts().at(-1); eq(prepare.body.action, 'prepare'); eq(prepare.body.operation, 'set-origin-a');
    eq(prepare.body.axes, undefined); eq(prepare.body.at, undefined);
    f.answer(prepare, { nonce: 'zero-a', name: 'A', expiresIn: 15, generation: 'gen-1' }); await f.flush();
    assert(f.el('real-motion-ticket-plan').textContent.includes('°')); checks++;
    f.el('real-motion-origin-confirm').click(); await f.flush();
    const confirm = f.posts().at(-1); eq(confirm.body.action, 'set-origin-a'); eq(confirm.body.nonce, 'zero-a');
    eq(confirm.body.axes, undefined); eq(confirm.body.at, undefined);
    f.answer(confirm, { message: 'Zéro A réglé' }); await f.flush();
    eq(f.el('motion-feedback').textContent, { fr: 'Zéro A réglé', en: 'A zero set', es: 'Cero A fijado' }[locale]);
    f.push([snapshot({ state: 'unknown' }, { motion: Object.assign(machine().motion, { canSetOriginA: false, setOriginAReason: reasons.fr }), refusals: { setOriginA: { code: 'ETOUCH_ORIGIN_A_G92' } } })]); await f.flush();
    eq(f.el('ja').textContent, '—'); eq(f.el('jog-zero-a').disabled, true); eq(f.el('jog-origin-a-reason').textContent, reasons[locale]);
    f.push([snapshot(available, { fresh: false })]); await f.flush(); eq(f.el('ja').textContent, '—'); eq(f.el('jog-zero-a').disabled, true);
    f.push([machine()]); await f.flush(); eq(f.el('jog-axis-a').hidden, true);
    // Existing button retains its exact XYZ request.
    f.el('jog-zero-xyz').click(); await f.flush();
    const xyz = f.posts().at(-1); eq(xyz.body.operation, 'set-origin'); eq(JSON.stringify(xyz.body.axes), '["X","Y","Z"]');
    f.controls().dispose();
    const changed = fixture({ locale }); await changed.connect(snapshot(available));
    changed.el('jog-zero-a').click(); await changed.flush(); changed.answer(changed.posts().at(-1), { nonce: 'changed', name: 'A', expiresIn: 15, generation: 'gen-1' }); await changed.flush();
    changed.push([snapshot({ state: 'unknown' }, { motion: Object.assign(machine().motion, { canSetOriginA: false }) })]); await changed.flush();
    const count = changed.posts().length; changed.el('real-motion-origin-confirm').click(); await changed.flush(); eq(changed.posts().length, count, 'lost A prevents confirmation'); changed.controls().dispose();
    const uncertain = fixture({ locale }); await uncertain.connect(snapshot(available));
    uncertain.el('jog-zero-a').click(); await uncertain.flush(); uncertain.answer(uncertain.posts().at(-1), { nonce: 'uncertain', name: 'A', expiresIn: 15, generation: 'gen-1' }); await uncertain.flush();
    uncertain.el('real-motion-origin-confirm').click(); await uncertain.flush(); uncertain.answer(uncertain.posts().at(-1), { code: 'ETOUCH_ORIGIN_A_UNCONFIRMED', message: 'Zéro A non confirmé : le décalage a peut-être été écrit. Vérifiez la position A avant de continuer.' }, 409); await uncertain.flush();
    assert(uncertain.el('motion-feedback').textContent.includes({ fr: 'Zéro A non confirmé', en: 'A zero not confirmed', es: 'Cero A sin confirmar' }[locale])); checks++; uncertain.controls().dispose();
  }
  console.log('PASS axis A L2 page: ' + checks + ' checks (FR/EN/ES, absent/unknown/available, ticket, degree value, XYZ unchanged).');
})().catch(e => { console.error(e); process.exitCode = 1; });
