// L4: session reference, start guards and a latched watch owned by the running program.
// No configured A means no new decision, timer, snapshot field or board command.
// eslint-disable-next-line import/extensions
import { axisAEnabled, readAxisA } from './report-proof.js';
// eslint-disable-next-line import/extensions
import { AXIS_A_MESSAGES } from './axis-a-motion.js';

export const ROTARY_MESSAGES = {
  ETOUCH_START_ROTARY_HOLD: 'Tenue A non confirmée : $1=255 doit être lu et holds déclaré après T5.',
  ETOUCH_START_ROTARY_REFERENCE: 'Repérage A perdu : refaites « Zéro A ici » après confirmation de la tenue.',
  ETOUCH_START_ROTARY_MODAL: 'État modal récent au repos requis : G21, G94 et repère A prouvé.',
  ETOUCH_START_ROTARY_LOST: 'Axe A perdu pendant le programme : arrêt demandé.',
  ETOUCH_ROTARY_ANALYSIS: 'Analyse impossible pendant un programme avec A.'
};
export const AXIS_A_SETTINGS = ['$1', '$13', '$20', '$103', '$113', '$133'];
const MAX_AGE = 1000;

export const createAxisAProgram = ({ config, clock, conflict, axisAView, axisASettings, later, changed, stop, check, modalFresh }) => {
  const error = (code) => Object.assign(conflict(ROTARY_MESSAGES[code] || AXIS_A_MESSAGES[code]), { code, params: {} });
  const invalidate = (r) => {
    r.angularReferenceA = false;
    r.angularReferenceAHeld = false;
    r.axisAReferenceEpoch = (r.axisAReferenceEpoch || 0) + 1;
  };
  const active = (r) => !!r.rotaryWatch;
  const lose = (c, r) => {
    if (!active(r) || r.aLost) {
      return;
    }
    r.aLost = true;
    invalidate(r);
    // Latch before any synchronous callback from the controller. In Hold too, ! is required.
    c.command('feedhold');
    stop(c, r);
    changed();
  };
  const configValues = () => ({ holds: config.get('touch.axisA.holds'), qualified103: config.get('touch.axisA.qualified103') });
  const held = (c, r) => axisASettings(c, r).$1 === 255 && config.get('touch.axisA.holds') === true;
  const guard = (c, r, resume = false) => {
    emissionReady(c, r);
    if (resume && r.aLost) {
      throw error('ETOUCH_START_ROTARY_LOST');
    }
    const at = r.axisA && r.axisA.pos && r.axisA.pos.at;
    if (!Number.isFinite(at) || clock() < at || clock() - at >= MAX_AGE) {
      throw error('ETOUCH_AXIS_A_UNKNOWN');
    }
    const a = axisAView(c, r);
    if (a.state !== 'available' || !Number.isFinite(a.mpos) || !Number.isFinite(a.wco)) {
      throw error('ETOUCH_AXIS_A_UNKNOWN');
    }
    if (!resume && !a.rested) {
      throw error('ETOUCH_AXIS_A_REST');
    }
    if (a.scale !== 'qualified') {
      throw error('ETOUCH_AXIS_A_SCALE');
    }
    if (!held(c, r)) {
      throw error('ETOUCH_START_ROTARY_HOLD');
    }
    if (!r.angularReferenceA || !r.angularReferenceAHeld) {
      throw error('ETOUCH_START_ROTARY_REFERENCE');
    }
    const settings = axisASettings(c, r);
    if (!Number.isFinite(settings.$113) || settings.$113 <= 0) {
      throw error('ETOUCH_AXIS_A_FEED');
    }
    if (settings.$20 !== 1 || !Number.isFinite(settings.$133) || settings.$133 <= 0) {
      throw error('ETOUCH_AXIS_A_LIMITS');
    }
    if (!resume) {
      const evidence = r.offset.axisAEvidence && r.offset.axisAEvidence();
      const modal = ((c.runner.state || {}).parserstate || {}).modal || {};
      if (!modalFresh(r) || !r.axisAModalIdle || modal.units !== 'G21' || modal.feedrate !== 'G94' ||
          !evidence || !evidence.proven || modal.wcs !== evidence.wcs) {
        throw error('ETOUCH_START_ROTARY_MODAL');
      }
    }
  };
  const ready = (c, r, resume = false) => {
    if (resume) {
      if (r.aLost || active(r)) {
        guard(c, r, true);
      }
      return;
    }
    if (!axisAEnabled(config)) {
      return;
    }
    const result = check(c, r);
    const refusal = result && result.rotaryRefusals && result.rotaryRefusals[0];
    if (refusal) {
      throw Object.assign(conflict(refusal.message), refusal);
    }
    if (result && result.rotaryProgram) {
      guard(c, r);
    }
  };
  const disarm = (r) => {
    r.rotaryWatch = null;
  };
  const supervise = (c, r, emitting = false) => {
    const watch = r.rotaryWatch;
    if (!watch || r.aLost) {
      return;
    }
    const cfg = configValues();
    const settings = axisASettings(c, r);
    const age = clock() - watch.last;
    if (!Number.isFinite(watch.last) || age > MAX_AGE || (emitting && age >= MAX_AGE) || age < 0 ||
        cfg.holds !== true || cfg.qualified103 !== watch.qualified103 ||
        AXIS_A_SETTINGS.some((key) => settings[key] !== watch.settings[key])) {
      lose(c, r);
    }
  };
  // Timers and status reports may both be delayed. Every authorized emission checks
  // the captured report synchronously; a run's latch survives the stop/disarm callback.
  const emissionReady = (c, r) => {
    if (!active(r)) {
      return;
    }
    supervise(c, r, true);
    if (r.aLost) {
      throw error('ETOUCH_START_ROTARY_LOST');
    }
  };
  const arm = (c, r) => {
    // The latch belongs to the previous run. Loading or restoring data cannot clear it;
    // an actual next start does, including a return to a three-axis program.
    if (r.aLost !== undefined) {
      r.aLost = false;
    }
    if (!axisAEnabled(config)) {
      return;
    }
    const result = check(c, r);
    if (!result || !result.rotaryProgram) {
      return;
    }
    r.aLost = false;
    const watch = {
      ...configValues(),
settings: { ...axisASettings(c, r) },
wco: axisAView(c, r).wco,
      wcs: result.rotaryProgram.wcs,
last: r.axisA && r.axisA.pos ? r.axisA.pos.at : clock(),
terminal: false
    };
    r.rotaryWatch = watch;
    const tick = () => {
      if (r.rotaryWatch !== watch) {
        return;
      }
      supervise(c, r);
      if (r.rotaryWatch === watch && !r.aLost) {
        later(c, r, tick, 50);
      }
    };
    later(c, r, tick, 50);
  };
  const status = (c, r, payload) => {
    if (!axisAEnabled(config) && !active(r)) {
      return;
    }
    const rep = readAxisA(payload && payload.raw);
    const old = r.axisA && r.axisA.pos;
    if (rep.a === null || (old && clock() - old.at > MAX_AGE)) {
      invalidate(r);
    }
    const watch = r.rotaryWatch;
    if (!watch) {
      return;
    }
    // Check the previous age before accepting the next report: a delayed timer cannot heal a gap.
    supervise(c, r);
    if (rep.a === null || /^Alarm/.test(rep.state) ||
        (!watch.terminal && rep.wco !== undefined && (rep.wco === null || Math.abs(rep.wco - watch.wco) > 0.01))) {
      lose(c, r);
    }
    if (rep.a !== null) {
      watch.last = clock();
    }
  };
  const setting = (c, r, key, value) => {
    if ((axisAEnabled(config) || active(r)) && AXIS_A_SETTINGS.includes(key) && axisASettings(c, r)[key] !== value) {
      invalidate(r);
      lose(c, r);
    }
  };
  const configChanged = (c, r, previous) => {
    const next = configValues();
    if (axisAEnabled(config) && (previous.holds !== next.holds || previous.qualified103 !== next.qualified103)) {
      invalidate(r);
    }
    supervise(c, r);
  };
  const sent = (r, line) => {
    if (!r.rotaryWatch) {
      return;
    }
    // Sender data has already passed its historical stripper. No parsing or rewriting of bytes.
    const words = String(line).replace(/\s/g, '').toUpperCase().match(/M[+-]?(?:\d+(?:\.\d*)?|\.\d+)/g) || [];
    // The admitted grammar permits numeric equivalents such as M2.0 and M+30.
    if (words.some((word) => [2, 30].includes(Number(word.slice(1))))) {
      r.rotaryWatch.terminal = true;
    }
  };
  const analysisReady = (c, r) => {
    if (active(r)) {
      throw error('ETOUCH_ROTARY_ANALYSIS');
    }
  };
  return { ready, emissionReady, arm, disarm, active, lose, status, setting, invalidate, held, configValues, configChanged, sent, analysisReady, error };
};
