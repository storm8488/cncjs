// L2: capture once per probe/framing, never once per line. No configured A means no guard.
// eslint-disable-next-line import/extensions
import { axisAEnabled } from './report-proof.js';

export const createAxisASequence = ({ config, axisAView, conflict }) => {
  const ready = (c, r) => {
    if (!axisAEnabled(config)) {
      return;
    }
    const a = axisAView(c, r);
    if (a.state !== 'available' || !a.rested || !Number.isFinite(a.mpos) || !Number.isFinite(a.wpos)) {
      throw Object.assign(conflict('Position A non confirmée : attendez deux rapports au repos avec A avant le palpage ou le cadrage.'), {
        code: 'ETOUCH_AXIS_A_SEQUENCE', params: {}
      });
    }
  };
  const capture = (c, r) => {
    if (!axisAEnabled(config)) {
      return null;
    }
    ready(c, r);
    const a = axisAView(c, r);
    return { m: a.mpos, w: a.wpos, loss: r.axisALoss || 0, turns: r.axisATurns || 0 };
  };
  const changed = (c, r, ref) => {
    if (!ref) {
      // Enabling A in the middle cannot manufacture a reference at the sequence's start.
      return axisAEnabled(config);
    }
    const a = axisAView(c, r);
    return !axisAEnabled(config) || a.state !== 'available' || !Number.isFinite(a.mpos) || !Number.isFinite(a.wpos) ||
      ref.loss !== (r.axisALoss || 0) || ref.turns !== (r.axisATurns || 0) || Math.abs(a.mpos - ref.m) > 0.01 || Math.abs(a.wpos - ref.w) > 0.01;
  };
  return { ready, capture, changed };
};
