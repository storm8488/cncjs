/* eslint-env jest */
/* eslint-disable no-await-in-loop */
// Independent L2 review: changes during actual XYZ lines, complete successes and disabled replays.
import { setup, disposeAll } from './support/c1-bench';

afterEach(disposeAll);

const ON = { 'touch.axisA.enabled': true };
const PROFILE = { thickness: 5, faceX: -9.9, faceY: -9.9, fast: 100, slow: 25, search: 10, retract: 2, clearance: 5, corner: '--', directionX: 1, directionY: 1 };
const make = (options = {}) => setup({ config: ON, a: -30, wcoA: 0, at: [-100, -100, -20], ...options });
const plate = (ctx) => ctx.launch('zeroZ', { thickness: 10, search: 10 });
const block = async (ctx) => {
  ctx.rep('Idle');
  ctx.rep('Idle', { extra: '|Pn:P' });
  ctx.rest();
  await ctx.launch('blockProbe', { axes: 'Z', wcs: 'G54', profile: PROFILE });
  ctx.say('[G54:-105,-105,-12,0]', '[G92:0,0,0,0]', '[TLO:0]', 'ok');
  ctx.gc();
  await ctx.quiet(200, 'Idle', { wco: ctx.wco });
  expect(ctx.lines().some((line) => /^G38/.test(line))).toBe(true);
};
const frame = async (ctx) => {
  await ctx.load();
  const ticket = await ctx.machine('frame-prepare');
  await ctx.machine('frame', { nonce: ticket.nonce });
  return ticket;
};
const finish = async (ctx, to, state = 'Run', o) => {
  await ctx.tick(100, () => ctx.rep(state));
  ctx.m = to.slice();
  ctx.ok();
  ctx.gc();
  await ctx.tick(150, () => ctx.rep('Idle', o));
};
const plateCycle = async (ctx) => {
  await finish(ctx, [-100, -100, -25]);
  await finish(ctx, [-100, -100, -24]);
  await finish(ctx, [-100, -100, -25]);
  ctx.wco = [-105, -105, -35];
  await finish(ctx, [-100, -100, -25], 'Run', { wco: ctx.wco });
  await finish(ctx, [-100, -100, -20]);
};
const frameCycle = async (ctx, lines) => {
  for (const line of lines) {
    expect(ctx.lines().at(-1)).toBe(line);
    const at = ctx.m.slice();
    ['X', 'Y', 'Z'].forEach((axis, i) => {
      const word = new RegExp(axis + '(-?[0-9.]+)').exec(line);
      if (word) {
        at[i] = /G91/.test(line) ? at[i] + Number(word[1]) : ctx.wco[i] + Number(word[1]);
      }
    });
    await finish(ctx, at, line === 'M5' ? 'Idle' : 'Jog');
  }
};

test.each(['plate', 'block', 'frame'])('%s: A rotates during a real line and stays at its new angle: no next line', async (kind) => {
  const ctx = await make();
  if (kind === 'plate') {
    await plate(ctx);
  } else if (kind === 'block') {
    await block(ctx);
  } else {
    await frame(ctx);
    await finish(ctx, ctx.m, 'Idle'); // M5 finished, a real XYZ jog has been written.
    expect(ctx.lines().at(-1)).toMatch(/^\$J=/);
  }
  const before = ctx.lines();
  ctx.a = -29;
  ctx.rep(kind === 'frame' ? 'Jog' : 'Run');
  ctx.ok();
  ctx.gc();
  ctx.rep('Idle');
  ctx.rep('Idle');
  await ctx.tick(100);
  expect(ctx.c.written).toContain(kind === 'frame' ? '\x85' : '!');
  expect(ctx.lines()).toEqual(before);
});

test('a stable A lets the complete plate cycle retain every historical XYZ line', async () => {
  const ctx = await make();
  await plate(ctx);
  await plateCycle(ctx);
  expect(ctx.result.ok.message).toMatch(/^Zéro Z réglé avec la plaque de 10 mm/);
  expect(ctx.c.written).toEqual(['G38.2 Z-18 F100', 'G0 Z-12', 'G38.2 Z-14 F25', 'G10 L20 P0 Z10', 'G0 Z15'].map((line) => line + '\n'));
  expect(ctx.state().axisA).toMatchObject({ state: 'available', mpos: -30, wpos: -30 });
});

test('a stable A lets the entire CNC frame finish with only the prepared XYZ lines', async () => {
  const ctx = await make();
  const ticket = await frame(ctx);
  await frameCycle(ctx, ticket.frame.lines);
  expect(ctx.c.written).toEqual(ticket.frame.lines.map((line) => line + '\n'));
  expect(ctx.state().motion.lastFrame).toMatchObject({ result: 'ended', code: null });
  expect(ctx.state().axisA).toMatchObject({ mpos: -30, wpos: -30 });
});

test.each(['plate', 'block', 'frame'])('%s: enabling A during a sequence cannot silently create a missing initial reference', async (kind) => {
  const config = {};
  const ctx = await make({ config });
  if (kind === 'plate') {
    await plate(ctx);
  } else if (kind === 'block') {
    await block(ctx);
  } else {
    await frame(ctx);
  }
  const before = ctx.lines();
  config['touch.axisA.enabled'] = true;
  ctx.config.emit('change');
  ctx.rep(kind === 'frame' ? 'Jog' : 'Run');
  await ctx.tick(100);
  expect(ctx.c.written).toContain(kind === 'frame' ? '\x85' : '!');
  expect(ctx.lines()).toEqual(before);
});

// Random generation/revision values only; timestamps stay exact because replay wall time is fixed.
const snapshot = (ctx) => {
  const out = JSON.parse(JSON.stringify(ctx.state()));
  out.generation = 'generation';
  if (out.revision) {
    out.revision = 'revision';
  }
  if (out.motion.lastFrame && out.motion.lastFrame.revision) {
    out.motion.lastFrame.revision = 'revision';
  }
  return out;
};
const replay = async (config, mode) => {
  let angle = -100;
  let a;
  if (mode === 'still') {
    a = 0;
  } else if (mode === 'turning') {
    a = () => {
      angle += 0.75;
      return angle;
    };
  }
  const ctx = await make({ config, a, wcoA: mode === 'three' ? undefined : 0 });
  jest.setSystemTime(new Date('2026-11-28T12:00:00Z'));
  const seen = [snapshot(ctx)];
  const chronology = [];
  const refusals = [];
  const original = ctx.c.command;
  ctx.c.command = (name, ...args) => {
    chronology.push({ at: ctx.now, name, args: name === 'gcode:load' ? [args[0]] : args });
    return original(name, ...args);
  };
  await ctx.jog(1, 'X', 1);
  await finish(ctx, [-99, -100, -20], 'Jog');
  seen.push(snapshot(ctx));
  refusals.push(await ctx.codeOf(ctx.jog(1, 'A', -1)));
  // Reposition explicitly in the bench, with two agreeing reports before the plate.
  ctx.m = [-100, -100, -20];
  ctx.rest();
  await plate(ctx);
  await plateCycle(ctx);
  seen.push(snapshot(ctx));
  ctx.rest();
  const ticket = await frame(ctx);
  await frameCycle(ctx, ticket.frame.lines);
  seen.push(snapshot(ctx));
  await ctx.tick(3000);
  refusals.push(await ctx.codeOf(ctx.jog(1, 'X', 1)));
  seen.push(snapshot(ctx));
  const out = { written: ctx.c.written.slice(), seen, chronology, refusals, at: ctx.now };
  disposeAll();
  return out;
};

test('absent or false setting: variable A preserves bytes, chronology, snapshots and refusals through XYZ, plate and framing', async () => {
  const baseline = await replay({}, 'three');
  for (const config of [{}, { 'touch.axisA.enabled': false }]) {
    for (const mode of ['three', 'still', 'turning']) {
      expect(await replay(config, mode)).toEqual(baseline);
    }
  }
});

const xyzReasons = (state) => ({
  frameReason: state.frameReason,
  zeroZReason: state.zeroZReason,
  blockProbeReason: state.blockProbeReason,
  jogReason: state.motion.jogReason,
  setOriginReason: state.motion.setOriginReason,
  refusals: ['frame', 'zeroZ', 'blockProbe', 'jog', 'setOrigin'].map((key) => state.refusals[key])
});

test.each(['Hold', 'probing', 'spindle proof', 'reference', 'offset'])('%s: existing XYZ reasons precede an unconfirmed A', async (condition) => {
  const runs = [];
  for (const config of [{}, ON]) {
    const ctx = await make({ config, homed: condition !== 'reference', realD2: condition === 'offset' });
    await ctx.load();
    if (condition === 'probing') {
      await plate(ctx);
      ctx.rep('Run', { a: null });
    } else if (condition === 'Hold') {
      ctx.rep('Hold:0', { a: null });
    } else {
      ctx.rest({ a: null });
      if (condition === 'spindle proof') {
        ctx.rep('Idle', { a: null, fs: null });
      }
    }
    const before = ctx.c.written.slice();
    const state = ctx.state();
    const refused = await ctx.refused(ctx.machine('frame-prepare'));
    expect(refused).not.toBeNull();
    expect(refused.message).toBe(state.frameReason);
    expect(ctx.c.written).toEqual(before);
    if (condition === 'Hold') {
      expect(state.frameReason).toBe('La machine doit être au repos (Idle) : état Hold.');
    } else if (condition === 'probing') {
      expect(state.frameReason).toBe('Palpage en cours.');
    }
    runs.push(xyzReasons(state));
    disposeAll();
  }
  expect(runs[1]).toEqual(runs[0]);
});

test('no program: the existing framing refusal precedes an unconfirmed A', async () => {
  const reasons = [];
  for (const config of [{}, ON]) {
    const ctx = await make({ config, a: undefined, wcoA: undefined });
    const state = ctx.state();
    expect(state.canFrame).toBe(false);
    reasons.push({ message: state.frameReason, refusal: state.refusals.frame });
    disposeAll();
  }
  expect(reasons[1]).toEqual(reasons[0]);
  expect(reasons[1].refusal.code).toBe('ETOUCH_LASER_FRAME_NO_PROGRAM');
});

test('Idle with every XYZ framing guard satisfied: only then is unconfirmed A the refusal', async () => {
  for (const config of [{}, ON]) {
    const ctx = await make({ config, a: undefined, wcoA: undefined });
    await ctx.load();
    const before = ctx.c.written.slice();
    const state = ctx.state();
    if (config === ON) {
      expect(state.canFrame).toBe(false);
      expect(state.frameReason).toBe('Position A non confirmée : attendez deux rapports au repos avec A avant le palpage ou le cadrage.');
      expect(state.refusals.frame).toEqual({ code: 'ETOUCH_AXIS_A_SEQUENCE', params: {} });
      expect(await ctx.codeOf(ctx.machine('frame-prepare'))).toBe('ETOUCH_AXIS_A_SEQUENCE');
    } else {
      expect(state.canFrame).toBe(true);
      expect(state.frameReason).toBe('');
      expect(await ctx.codeOf(ctx.machine('frame-prepare'))).toBeNull();
    }
    expect(ctx.c.written).toEqual(before);
    disposeAll();
  }
});

test.each(['plate', 'block', 'frame'])('%s: the existing spindle stop reason precedes a simultaneous loss of A', async (kind) => {
  const ctx = await make();
  if (kind === 'plate') {
    await plate(ctx);
  } else if (kind === 'block') {
    await block(ctx);
  } else {
    await frame(ctx);
  }
  const before = ctx.lines();
  await ctx.tick(100, () => ctx.rep(kind === 'frame' ? 'Jog' : 'Run', { a: null, fs: '0,100' }));
  expect(ctx.lines()).toEqual(before);
  if (kind === 'frame') {
    expect(ctx.state().motion.lastFrame).toMatchObject({ code: 'ETOUCH_FRAME_STATE', params: { state: 'spindle' } });
    expect(ctx.c.written).toContain('\x85');
  } else {
    expect(ctx.c.written).toContain('!');
    await ctx.tick(200, () => ctx.rep('Hold:0'));
    ctx.say('Grbl 1.1h [\'$\' for help]');
    await ctx.tick(100);
    expect(ctx.result.err.code).toBe(kind === 'plate' ? 'ETOUCH_PLATE_SPINDLE' : 'ETOUCH_PROBE_SPINDLE');
  }
});

test.each(['arrival', 'error:15', 'timeout'])('frame %s: an applicable XYZ refusal and its D2 invalidation precede loss of A', async (condition) => {
  const runs = [];
  for (const config of [{}, ON]) {
    const ctx = await make({ config });
    const commands = [];
    const command = ctx.c.command;
    ctx.c.command = (name, ...args) => {
      commands.push({ name, at: ctx.now });
      return command(name, ...args);
    };
    await frame(ctx);
    if (condition === 'arrival') {
      ctx.ok();
      ctx.m[0] = -99;
    } else if (condition === 'error:15') {
      ctx.say('error:15');
    } else {
      ctx.now += 10001;
    }
    ctx.rest({ a: null });
    await ctx.tick(150);
    const last = ctx.state().motion.lastFrame;
    expect(last).toMatchObject(condition === 'arrival'
      ? { result: 'cancelled', code: 'ETOUCH_FRAME_POSITION', params: { axis: 'X', expected: '-100', reported: '-99' } }
      : { result: condition === 'error:15' ? 'refused' : 'cancelled', code: condition === 'error:15' ? 'ETOUCH_FRAME_REFUSED' : 'ETOUCH_FRAME_TIMEOUT' });
    expect(ctx.invalidated.includes('frame')).toBe(condition !== 'timeout');
    expect(ctx.c.written).toEqual(['M5\n', '\x85']);
    runs.push({ code: last.code, result: last.result, params: last.params, invalidated: ctx.invalidated, written: ctx.c.written, commands });
    disposeAll();
  }
  expect(runs[1]).toStrictEqual(runs[0]);
});

test.each(['pending', 'ready'])('frame %s: loss of A alone still cancels at the first 50 ms check, without a next line', async (stage) => {
  const ctx = await make();
  await frame(ctx);
  const cancelled = [];
  const command = ctx.c.command;
  ctx.c.command = (name, ...args) => {
    if (name === 'jogCancel') {
      cancelled.push(ctx.now);
    }
    return command(name, ...args);
  };
  if (stage === 'ready') {
    ctx.ok();
    ctx.rest({ a: null });
  } else {
    ctx.rep('Idle', { a: null });
  }
  await ctx.tick(50);
  expect(ctx.state().motion.lastFrame).toMatchObject({ result: 'cancelled', code: 'ETOUCH_FRAME_POSITION', params: { axis: 'A' } });
  expect(cancelled).toEqual([10050]);
  expect(ctx.c.written).toEqual(['M5\n', '\x85']);
  expect(ctx.invalidated).not.toContain('frame');
});
