/* eslint-env jest */
// The known A position must disappear before the existing reset write, without changing that write
// or its timing. Every case uses the real service/parser, with and without the A setting.
import { setup, disposeAll, B } from './support/c1-bench';

const ON = { 'touch.axisA.enabled': true };
const UNKNOWN = { state: 'unknown', scale: 'unqualified' };
const RESET = '\x18';
const AT = [-100, -100, -20];
const PLATE = { thickness: 10, search: 10 };
const BLOCK = {
  axes: 'Z',
  wcs: 'G54',
  diameter: 6,
  profile: { thickness: 5, fast: 100, slow: 25, search: 10, retract: 2, clearance: 5 }
};

// Closed list of L1/L2/L3 additions. Existing XYZ reasons/refusals are never removed.
const AXIS_A_ADDED_SNAPSHOT_PATHS = [
  'axisA',
  'motion.angularReferenceA',
  'motion.canJogA',
  'motion.jogAReason',
  'motion.jogAFeed',
  'motion.jogALimits',
  'motion.canSetOriginA',
  'motion.setOriginAReason',
  'motion.refusals.jogA',
  'motion.refusals.setOriginA'
];
const removeAxisAFields = (state) => {
  AXIS_A_ADDED_SNAPSHOT_PATHS.forEach((path) => {
    const keys = path.split('.');
    const parent = keys.slice(0, -1).reduce((value, key) => value && value[key], state);
    if (parent) {
      delete parent[keys[keys.length - 1]];
    }
  });
  // L2/L3 introduce this container; preserve it if any unlisted refusal remains.
  if (state.motion && state.motion.refusals && Object.keys(state.motion.refusals).length === 0) {
    delete state.motion.refusals;
  }
};

afterEach(disposeAll);

const run = async (enabled, act) => {
  const ctx = await setup({ config: enabled ? ON : {}, a: 30, wcoA: 10, at: AT });
  jest.setSystemTime(new Date('2026-11-28T12:00:00Z'));
  expect(ctx.state().axisA).toEqual(enabled
    ? { state: 'available', mpos: 30, wpos: 20, wco: 10, rested: true, scale: 'unqualified' }
    : undefined);
  const command = ctx.c.command;
  const commands = [];
  const snapshots = [];
  const note = () => {
    const state = ctx.state();
    removeAxisAFields(state);
    delete state.generation;
    if (state.blockProbe) {
      delete state.blockProbe.id; // crypto.randomBytes, unlike the other probe facts.
    }
    snapshots.push(state);
  };
  note();
  let resets = 0;
  ctx.c.command = (name, ...args) => {
    commands.push({ name, at: ctx.now });
    if (name === 'reset') {
      // Observe before the fake serial write, not after awaiting the action or a timer.
      expect(ctx.state().axisA).toEqual(enabled ? UNKNOWN : undefined);
      note();
      resets += 1;
    }
    return command(name, ...args);
  };
  const expected = await act(ctx);
  expect(resets).toBe(1);
  expect(ctx.c.written).toEqual(expected);
  expect(ctx.state().axisA).toEqual(enabled ? UNKNOWN : undefined);
  note();
  const result = { commands, written: ctx.c.written.slice(), snapshots };
  disposeAll();
  return result;
};

describe('lot L1: reset notification is synchronous and adds no board write or delay', () => {
  test('setting removed after Hold:0 and restored after reset, without a report or publication: old A never returns', async () => {
    const config = { ...ON };
    const ctx = await setup({ config, a: 30, wcoA: 10 });
    expect(ctx.state().axisA).toMatchObject({ state: 'available', mpos: 30, wpos: 20 });
    ctx.rep('Hold:0');
    // No config event either: reset must discard A even before a change is observed.
    delete config['touch.axisA.enabled'];
    const before = ctx.now;
    await ctx.req('stop');
    expect(ctx.now).toBe(before);
    expect(ctx.c.written).toEqual([RESET]);
    config['touch.axisA.enabled'] = true;
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    // Even a late $13 reply cannot release the reset lock before the banner.
    ctx.say('$13=0');
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Idle', { wco: ctx.wco });
    expect(ctx.state().axisA).toEqual(UNKNOWN);
  });

  test.each([
    ['homing interruption', 'Home', 'idle'],
    ['door open, idle workflow', 'Door:0', 'idle'],
    ['door open, running workflow', 'Door:1', 'running'],
    ['completed hold (halt immediate)', 'Hold:0', 'idle']
  ])('%s', async (name, state, workflow) => {
    const act = async (ctx) => {
      ctx.c.workflow.state = workflow;
      ctx.rep(state);
      const before = ctx.now;
      await ctx.req('stop');
      expect(ctx.now).toBe(before);
      return [RESET];
    };
    expect(await run(true, act)).toStrictEqual(await run(false, act));
  });

  test.each([
    ['running', 'Run', ['!', RESET]],
    ['decelerating hold', 'Hold:1', [RESET]]
  ])('%s: reset at the first existing 50 ms check after a newer completed hold', async (name, state, expected) => {
    const act = async (ctx) => {
      ctx.rep(state);
      await ctx.req('stop');
      expect(ctx.c.written).toEqual(expected.slice(0, -1));
      await ctx.tick(100);
      expect(ctx.c.written).not.toContain(RESET);
      ctx.rep('Hold:0');
      await ctx.tick(50);
      return expected;
    };
    const enabled = await run(true, act);
    expect(enabled.commands.filter((entry) => entry.name === 'reset')).toEqual([{ name: 'reset', at: 10150 }]);
    expect(enabled).toStrictEqual(await run(false, act));
  });

  test('plate cancelled between lines: spindle stop requests exactly one immediate reset', async () => {
    const act = async (ctx) => {
      await ctx.launch('zeroZ', PLATE);
      await ctx.tick(100, () => ctx.rep('Run'));
      ctx.m[2] = -25;
      ctx.ok();
      // No new $G: keep the plate waiting between the two lines.
      await ctx.tick(100, () => ctx.rep('Idle'));
      await ctx.req('pause', {}, B);
      expect(ctx.c.written).toEqual(['G38.2 Z-18 F100\n']);
      await ctx.req('spindleStop', {}, B);
      await ctx.req('spindleStop', {}, B);
      return ['G38.2 Z-18 F100\n', RESET];
    };
    const enabled = await run(true, act);
    expect(enabled.commands.filter((entry) => entry.name === 'reset')).toEqual([{ name: 'reset', at: 10200 }]);
    expect(enabled).toStrictEqual(await run(false, act));
  });

  test('block cancelled between lines: spindle stop requests exactly one immediate reset', async () => {
    const act = async (ctx) => {
      ctx.rep('Idle', { extra: '|Pn:P' });
      ctx.rest();
      await ctx.launch('blockProbe', BLOCK);
      expect(ctx.c.written).toEqual(['$#\n']);
      ctx.say('[G54:-105.000,-105.000,-12.000]', '[G92:0.000,0.000,0.000]', '[TLO:0.000]', 'ok');
      // No new WCO or $G: the sequence stays between its parameter read and its first move.
      await ctx.tick(100, () => ctx.rep('Idle'));
      await ctx.req('pause', {}, B);
      expect(ctx.c.written).toEqual(['$#\n']);
      await ctx.req('spindleStop', {}, B);
      await ctx.req('spindleStop', {}, B);
      return ['$#\n', RESET];
    };
    const enabled = await run(true, act);
    expect(enabled.commands.filter((entry) => entry.name === 'reset')).toEqual([{ name: 'reset', at: 10100 }]);
    expect(enabled).toStrictEqual(await run(false, act));
  });
});
