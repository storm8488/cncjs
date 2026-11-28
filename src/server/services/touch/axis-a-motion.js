// L3 angular steps. A stays outside the XYZ axis list and never borrows XYZ homing.
// Enabled only by the installation setting; every decision uses the current controller record.
// eslint-disable-next-line import/extensions
import { axisAEnabled } from './report-proof.js';

export const AXIS_A_STEPS = [0.1, 1, 5, 15, 45, 90];
export const AXIS_A_MESSAGES = {
  ETOUCH_AXIS_A_UNKNOWN: 'Position A inconnue : attendez un rapport complet récent avec $13=0.',
  ETOUCH_AXIS_A_REST: 'Axe A non immobile : attendez deux rapports au repos concordants.',
  ETOUCH_AXIS_A_SCALE: 'Échelle A non qualifiée : $103 doit correspondre au réglage qualifié.',
  ETOUCH_AXIS_A_FEED: 'Vitesse A invalide : $113 doit être lu et positif, et la vitesse ne doit pas le dépasser.',
  ETOUCH_AXIS_A_LIMITS: 'Course A inconnue : $133 doit être lu et positif et $20 doit valoir 1.',
  ETOUCH_AXIS_A_STEP: 'Pas A invalide : choisissez 0,1 / 1 / 5 / 15 / 45 / 90 ° et un sens.',
  ETOUCH_AXIS_A_OUTSIDE: 'Pas A refusé : la position machine doit rester dans la course de −$133 à 0°.',
  ETOUCH_AXIS_A_SLOW: 'Pas A trop lent : sa durée dépasserait 60 secondes.',
  ETOUCH_AXIS_A_CONTINUOUS: 'Déplacement continu A prévu plus tard : utilisez les pas.'
};

const number = (value) => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

export const createAxisAMotion = ({ config, axisASettings, conflict, proof, axisAView }) => {
  const error = (code) => Object.assign(conflict(AXIS_A_MESSAGES[code]), { code, params: {} });
  const enabled = () => axisAEnabled(config);
  const position = (c, r) => {
    const a = axisAView(c, r);
    if (!enabled() || a.state !== 'available' || !Number.isFinite(a.mpos)) {
      throw error('ETOUCH_AXIS_A_UNKNOWN');
    }
    return a;
  };
  const limits = (c, r) => {
    const settings = axisASettings(c, r);
    const travel = number(settings.$133);
    if (number(settings.$20) !== 1 || travel === null || travel <= 0) {
      throw error('ETOUCH_AXIS_A_LIMITS');
    }
    return { low: -travel, high: 0 };
  };
  const feedLimit = (c, r) => {
    const max = number(axisASettings(c, r).$113);
    if (max === null || max <= 0) {
      throw error('ETOUCH_AXIS_A_FEED');
    }
    return max;
  };
  const ready = (c, r) => {
    const a = position(c, r);
    if (!a.rested) {
      throw error('ETOUCH_AXIS_A_REST');
    }
    const read = number(axisASettings(c, r).$103);
    const qualified = config.get('touch.axisA.qualified103');
    if (read === null || read <= 0 || typeof qualified !== 'number' || !Number.isFinite(qualified) || qualified <= 0 ||
        Math.abs(read - qualified) > 0.001 + 1e-9) {
      throw error('ETOUCH_AXIS_A_SCALE');
    }
    feedLimit(c, r);
    const bounds = limits(c, r);
    if (a.mpos < bounds.low || a.mpos > bounds.high) {
      throw error('ETOUCH_AXIS_A_OUTSIDE');
    }
    // Exactly the shared C1 proof, including both recent M5 and explicit FS speed.
    // Unlike XYZ touching off, no angular step receives an exemption for small distances.
    const spindle = proof.spindleRefusal(r);
    if (spindle) {
      throw spindle;
    }
    return a;
  };
  const params = (c, r, body) => {
    if (body.axis !== 'A' || ![-1, 1].includes(body.direction) || !AXIS_A_STEPS.includes(body.step)) {
      throw error('ETOUCH_AXIS_A_STEP');
    }
    const a = ready(c, r);
    const max = feedLimit(c, r);
    const input = body.feed === undefined ? Math.min(720, max) : body.feed;
    if (typeof input !== 'number' || !Number.isFinite(input) || input <= 0 || input > max) {
      throw error('ETOUCH_AXIS_A_FEED');
    }
    // The exact value the line will emit must remain positive and within the read maximum.
    const feed = Math.floor(input * 1000) / 1000;
    if (feed <= 0) {
      throw error('ETOUCH_AXIS_A_FEED');
    }
    const distance = body.direction * body.step;
    const target = Math.round((a.mpos + distance) * 1e6) / 1e6;
    const bounds = limits(c, r);
    if (target < bounds.low || target > bounds.high) {
      throw error('ETOUCH_AXIS_A_OUTSIDE');
    }
    const ms = 60000 * body.step / feed;
    if (ms > 60000) {
      throw error('ETOUCH_AXIS_A_SLOW');
    }
    return { axis: 'A', step: body.step, direction: body.direction, distance, feed, ms };
  };
  const view = (c, r, commonReady) => {
    let refusal = null;
    try {
      commonReady();
      ready(c, r);
    } catch (err) {
      refusal = err;
    }
    let jogAFeed = null;
    let jogALimits = null;
    try {
      jogAFeed = Math.floor(Math.min(720, feedLimit(c, r)) * 1000) / 1000;
      jogALimits = limits(c, r);
    } catch (_) { // Unknown settings stay unknown; no fallback and no query from a snapshot.
      // The refusal above supplies the reason.
    }
    return { canJogA: !refusal,
      jogAReason: refusal ? refusal.message : '',
      jogAFeed,
      jogALimits,
      refusal: refusal && refusal.code ? { code: refusal.code, params: refusal.params || {} } : null };
  };
  const continuous = () => {
    throw error('ETOUCH_AXIS_A_CONTINUOUS');
  };
  const lost = (c, r, mark) => {
    try {
      position(c, r);
      return (r.axisALoss || 0) !== mark;
    } catch (_) {
      return true;
    }
  };
  return { enabled, ready, params, view, continuous, lost };
};
