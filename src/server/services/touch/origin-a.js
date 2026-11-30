// L2: a separate, read/confirm/write/prove transaction. No XYZ origin path enters this module.
// eslint-disable-next-line import/extensions
import { axisAEnabled, readAxisA, readStatus } from './report-proof.js';
// eslint-disable-next-line import/extensions
import { controllerStatus } from './motion-preflight.js';

const AXES = ['x', 'y', 'z'];
const TOLERANCE = 0.01;
const WAIT_MS = 5000;
const keyOf = (who) => (who ? who.kind + ':' + who.id : '');
export const ORIGIN_A_MESSAGES = {
  ETOUCH_ORIGIN_A_DISABLED: 'Axe A non configuré : zéro A refusé.',
  ETOUCH_ORIGIN_A_PARAMS: 'Zéro A : seule la position actuelle de A est autorisée.',
  ETOUCH_ORIGIN_A_POSITION: 'Position A non confirmée : attendez un rapport complet récent.',
  ETOUCH_ORIGIN_A_REST: 'Axe A au repos non confirmé : attendez deux rapports au repos.',
  ETOUCH_ORIGIN_A_G92: 'Zéro A refusé : G92 A doit être lu et nul.',
  ETOUCH_ORIGIN_A_OFFSET: 'Décalage A non confirmé : relisez et vérifiez l’origine de la pièce.',
  ETOUCH_ORIGIN_A_WCS: 'Le repère actif est inconnu ou a changé : confirmez à nouveau le zéro A.',
  ETOUCH_ORIGIN_A_MOVED: 'La machine a bougé depuis la confirmation : confirmez à nouveau le zéro A.',
  ETOUCH_ORIGIN_A_UNCONFIRMED: 'Zéro A non confirmé : le décalage a peut-être été écrit. Vérifiez la position A avant de continuer.'
};
const num = (v) => ((typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v)) ? Number(v) : null);
// Like report-proof's derived coordinates, round decimal report arithmetic before comparing.
const near = (a, b) => num(a) !== null && num(b) !== null && Math.round(Math.abs(Number(a) - Number(b)) * 1e6) <= TOLERANCE * 1e6;
const xyzNear = (a, b) => !!a && !!b && AXES.every((axis) => near(a[axis], b[axis]));
const four = (p) => (p && AXES.concat('a').every((axis) => num(p[axis]) !== null)
  ? Object.fromEntries(AXES.concat('a').map((axis) => [axis, num(p[axis])])) : null);

export const createOriginA = (deps) => {
  const { config, clock, conflict, record, later, answers, changed, gate, atRest, modalWcs, axisAView,
    proof, connected, control, transports, transportActors, log, controllerInfo } = deps;
  const error = (code) => Object.assign(conflict(ORIGIN_A_MESSAGES[code]), { code, params: {} });
  const fail = (code) => {
    throw error(code);
  };
  const position = (c, r) => {
    const view = axisAView(c, r);
    if (view.state !== 'available' || num(view.mpos) === null || num(view.wco) === null) {
      fail('ETOUCH_ORIGIN_A_POSITION');
    }
    if (!view.rested) {
      fail('ETOUCH_ORIGIN_A_REST');
    }
    return view;
  };
  const evidence = (r) => {
    const e = r.offset.axisAEvidence ? r.offset.axisAEvidence() : null;
    if (!e || num(e.g92.a) !== 0) {
      fail('ETOUCH_ORIGIN_A_G92');
    }
    if (!e.proven || !four(e.stored)) {
      fail('ETOUCH_ORIGIN_A_OFFSET');
    }
    return e;
  };
  const guard = (c) => {
    if (!axisAEnabled(config)) {
      fail('ETOUCH_ORIGIN_A_DISABLED');
    }
    const r = record(c);
    gate(c, r, 'setOrigin');
    atRest(c, r);
    position(c, r);
    if (!/^G5[4-9]$/.test(modalWcs(r) || '')) {
      fail('ETOUCH_ORIGIN_A_WCS');
    }
    evidence(r);
    const why = proof.positionRefusal(r);
    if (why) {
      throw why;
    }
  };
  const params = (body) => {
    if ((body.at !== undefined && body.at !== 'here') ||
        (body.axes !== undefined && (!Array.isArray(body.axes) || body.axes.length !== 1 || body.axes[0] !== 'A'))) {
      fail('ETOUCH_ORIGIN_A_PARAMS');
    }
    return {};
  };
  const bind = (c) => {
    const r = record(c);
    const a = position(c, r);
    const e = evidence(r);
    return {
      wcs: modalWcs(r),
      machine: { ...r.pos.m, a: a.mpos },
      stored: { ...e.stored },
      g92: { ...e.g92 },
      tlo: e.tlo,
      wco: { ...r.wcoKept, a: a.wco },
      startups: r.startups
    };
  };
  const run = async (c, ticket, actor) => {
    const r = record(c);
    const referenceEpoch = r.axisAReferenceEpoch || 0;
    const p = ticket.params;
    if (modalWcs(r) !== p.wcs) {
      fail('ETOUCH_ORIGIN_A_WCS');
    }
    guard(c);
    const a = position(c, r);
    if (!near(a.mpos, p.machine.a) || !xyzNear(r.pos && r.pos.m, p.machine)) {
      fail('ETOUCH_ORIGIN_A_MOVED');
    }
    const owner = keyOf(control.inspect(c.options.port).owner);
    const line = 'G10 L20 P' + (Number(p.wcs.slice(1)) - 53) + ' A0';
    const runner = c.runner;
    let wrote = false;
    let lost = false;
    let after = null;
    let writeTracker = null;
    let reportAfterOk = false;
    let lastReport = null;
    r.originChecking = true;
    const cancel = () => {
      lost = true;
    };
    r.originACancel = cancel;
    const observe = (payload) => {
      const rep = readAxisA(payload && payload.raw);
      const xyz = readStatus(payload && payload.raw);
      let m = rep.frame === 'm' ? rep.a : null;
      if (rep.frame === 'w' && rep.a !== null && rep.wco !== null && rep.wco !== undefined) {
        m = rep.a + rep.wco;
      }
      // A missing report, or an excursion that returns before the next timer, still loses proof.
      const current = axisAView(c, r);
      if (rep.state !== 'Idle' || rep.a === null || current.state !== 'available' || !near(current.mpos, p.machine.a) ||
          !xyzNear(r.pos && r.pos.m, p.machine)) {
        lost = true;
      }
      // An ok followed immediately by a status still counts, before any promise or timer resumes.
      const floor = writeTracker && writeTracker.oks >= 1 ? writeTracker.reportsAtOk : after;
      if (rep.wco !== undefined) {
        reportAfterOk = false;
      }
      if (floor !== null && r.reports > floor && rep.state === 'Idle' && rep.wco !== null && rep.wco !== undefined &&
          near(m, p.machine.a) && near(m - rep.wco, 0) && xyz.wco) {
        const machine = xyz.frame === 'm' ? xyz.xyz : (xyz.xyz && Object.fromEntries(AXES.map((axis) => [axis, xyz.xyz[axis] + xyz.wco[axis]])));
        if (xyzNear(machine, p.machine) && xyzNear(xyz.wco, p.wco)) {
          reportAfterOk = true;
          lastReport = r.reports;
        }
      }
    };
    runner.on('status', observe);
    runner.on('alarm', cancel);
    const alive = () => connected(c) && r.startups === p.startups && axisAEnabled(config) &&
      controllerStatus(c).activeState === 'Idle' && modalWcs(r) === p.wcs && !lost &&
      transports.has(ticket.transportId) && keyOf(transportActors.get(ticket.transportId)) === keyOf(actor) &&
      keyOf(control.inspect(c.options.port).owner) === owner;
    const wait = (test) => new Promise((resolve, reject) => {
      const deadline = clock() + WAIT_MS;
      const check = () => {
        if (!alive()) {
          reject(error(wrote ? 'ETOUCH_ORIGIN_A_UNCONFIRMED' : 'ETOUCH_ORIGIN_A_MOVED'));
        } else if (test()) {
          resolve();
        } else if (clock() > deadline) {
          reject(error(wrote ? 'ETOUCH_ORIGIN_A_UNCONFIRMED' : 'ETOUCH_ORIGIN_A_OFFSET'));
        } else {
          later(c, r, check, 50, () => reject(error('ETOUCH_ORIGIN_A_UNCONFIRMED')));
        }
      };
      check();
    });
    const read = async () => {
      if (!alive()) {
        fail(wrote ? 'ETOUCH_ORIGIN_A_UNCONFIRMED' : 'ETOUCH_ORIGIN_A_MOVED');
      }
      const values = {};
      const collect = (payload) => {
        values[payload.name] = payload.value;
      };
      const t = answers(c, r);
      runner.on('parameters', collect);
      try {
        c.command('gcode', '$#');
        await wait(() => t.oks >= 1 || !!t.error);
        if (t.error) {
          fail('ETOUCH_ORIGIN_A_OFFSET');
        }
      } finally {
        t.done();
        runner.removeListener('parameters', collect);
      }
      return values;
    };
    const validate = (values, zero) => {
      if (num(values.G92 && values.G92.a) !== 0) {
        fail('ETOUCH_ORIGIN_A_G92');
      }
      const stored = four(values[p.wcs]);
      if (!stored || !xyzNear(stored, p.stored) || !xyzNear(values.G92, p.g92) || !near(values.TLO, p.tlo) ||
          !near(stored.a, zero ? p.machine.a : p.stored.a)) {
        fail('ETOUCH_ORIGIN_A_OFFSET');
      }
    };
    try {
      changed();
      validate(await read(), false);
      // Revalidate after the read, in the same synchronous turn as the only write.
      // The reservation remains held across every asynchronous boundary; release it only for
      // this synchronous invocation of the ordinary guards, which otherwise refuse our own read.
      r.originChecking = false;
      try {
        guard(c);
      } finally {
        r.originChecking = true;
      }
      const current = position(c, r);
      if (!alive() || (r.axisAReferenceEpoch || 0) !== referenceEpoch || !near(current.mpos, p.machine.a) || !xyzNear(r.pos && r.pos.m, p.machine) ||
          !near(current.wco, p.wco.a) || !xyzNear(r.wcoKept, p.wco)) {
        fail('ETOUCH_ORIGIN_A_MOVED');
      }
      const t = answers(c, r);
      writeTracker = t;
      try {
        wrote = true;
        r.angularReferenceA = false;
        c.command('gcode', line);
        await wait(() => t.oks >= 1 || !!t.error);
        if (t.error) {
          fail('ETOUCH_ORIGIN_A_UNCONFIRMED');
        }
        after = t.reportsAtOk;
      } finally {
        t.done();
        writeTracker = null;
      }
      const post = await read();
      validate(post, true);
      await wait(() => reportAfterOk && lastReport <= r.reports);
      const final = position(c, r);
      if ((r.axisAReferenceEpoch || 0) !== referenceEpoch || !near(final.mpos, p.machine.a) || !near(final.wpos, 0) || !xyzNear(r.pos && r.pos.m, p.machine) ||
          !xyzNear(r.wcoKept, p.wco)) {
        fail('ETOUCH_ORIGIN_A_UNCONFIRMED');
      }
      r.angularReferenceA = true;
      r.angularReferenceAHeld = !!deps.axisASettings && deps.axisASettings(c, r).$1 === 255 && config.get('touch.axisA.holds') === true;
      r.offset.confirmAxisA({ wcs: p.wcs, stored: four(post[p.wcs]), g92: four(post.G92), tlo: num(post.TLO), after });
      log({ event: 'origin', controller: controllerInfo(c, r), wcs: p.wcs, axes: ['A'], machine: p.machine, command: line, actor: actor || null, result: 'set' });
      return { message: 'Zéro A réglé', command: line };
    } catch (err) {
      if (wrote) {
        r.angularReferenceA = false;
        r.offset.invalidate('zero');
        log({ event: 'origin', controller: controllerInfo(c, r), wcs: p.wcs, axes: ['A'], command: line, actor: actor || null, result: 'failed', reason: ORIGIN_A_MESSAGES.ETOUCH_ORIGIN_A_UNCONFIRMED });
        throw error('ETOUCH_ORIGIN_A_UNCONFIRMED');
      }
      throw err;
    } finally {
      runner.removeListener('status', observe);
      runner.removeListener('alarm', cancel);
      r.originACancel = null;
      r.originChecking = false;
      changed();
    }
  };
  return { guard, params, bind, name: (c, p) => 'Zéro A ici (' + p.wcs + ')', run };
};
