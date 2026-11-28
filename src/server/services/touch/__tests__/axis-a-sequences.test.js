/* eslint-env jest */
import { setup, disposeAll } from './support/c1-bench';

afterEach(disposeAll);
const ON = { 'touch.axisA.enabled': true };
const PROFILE = { thickness: 5, faceX: -9.9, faceY: -9.9, fast: 100, slow: 25, search: 10, retract: 2, clearance: 5, corner: '--', directionX: 1, directionY: 1 };
const launch = async (kind, options = {}) => {
  const ctx = await setup({ config: ON, a: -30, wcoA: 0, at: [-100, -100, -20], ...options });
  if (kind === 'frame') {
    await ctx.load();
    await ctx.frame();
  } else if (kind === 'plate') {
    await ctx.launch('zeroZ', { thickness: 10, search: 10 });
  } else {
    ctx.rep('Idle');
    ctx.rep('Idle', { extra: '|Pn:P' });
    ctx.rest();
    await ctx.launch('blockProbe', { axes: 'Z', wcs: 'G54', profile: PROFILE });
    ctx.say('[G54:-105,-105,-12,0]', '[G92:0,0,0,0]', '[TLO:0]', 'ok');
    ctx.gc();
    await ctx.quiet(200, 'Idle', { wco: ctx.wco });
    expect(ctx.lines().some((line) => /^G38/.test(line))).toBe(true);
  }
  return ctx;
};

test.each(['plate', 'block', 'frame'])('L2 %s: a rotation during a line remains a stop after A returns before the supervisor', async (kind) => {
  const ctx = await launch(kind);
  const before = ctx.lines();
  ctx.rep(kind === 'frame' ? 'Jog' : 'Run', { a: -29 });
  ctx.rep(kind === 'frame' ? 'Jog' : 'Run', { a: -30 });
  await ctx.tick(100);
  expect(ctx.c.written).toContain(kind === 'frame' ? '\x85' : '!');
  expect(ctx.lines()).toEqual(before);
});

test.each(['plate', 'block', 'frame'])('L2 %s: a missing A cannot be replaced by a later fourth value', async (kind) => {
  const ctx = await launch(kind);
  const before = ctx.lines();
  ctx.rep(kind === 'frame' ? 'Jog' : 'Run', { a: null });
  ctx.rep(kind === 'frame' ? 'Jog' : 'Run');
  await ctx.tick(100);
  expect(ctx.c.written).toContain(kind === 'frame' ? '\x85' : '!');
  expect(ctx.lines()).toEqual(before);
});

test.each(['plate', 'block', 'frame'])('L2 %s: unknown A refuses before the first command', async (kind) => {
  const ctx = await setup({ config: ON, at: [-100, -100, -20] });
  if (kind === 'frame') {
    await ctx.load();
    expect(await ctx.codeOf(ctx.frame())).toBe('ETOUCH_AXIS_A_SEQUENCE');
  } else if (kind === 'plate') {
    expect(await ctx.codeOf(ctx.launch('zeroZ', { thickness: 10, search: 10 }))).toBe('ETOUCH_AXIS_A_SEQUENCE');
  } else {
    ctx.rep('Idle', { extra: '|Pn:P' });
    ctx.rest();
    expect(await ctx.codeOf(ctx.launch('blockProbe', { axes: 'Z', wcs: 'G54', profile: PROFILE }))).toBe('ETOUCH_AXIS_A_SEQUENCE');
  }
  expect(ctx.c.written).toEqual([]);
});
