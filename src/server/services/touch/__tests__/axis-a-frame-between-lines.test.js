/* eslint-env jest */
// Astra 11: a board error in the M5-proof wait is retained after the previous line settled.
import { setup, disposeAll } from './support/c1-bench';

afterEach(disposeAll);

const CASES = ['laser', 'cnc'].flatMap((kind) => [15, 20].flatMap((error) => ['absent', 'returned', 'stable'].map((axis) => [kind, error, axis])));

test.each(CASES)('%s: interline error:%s, A %s, refuses without another movement', async (kind, error, axis) => {
  const ctx = await setup({ config: { 'touch.axisA.enabled': true }, a: -30, wcoA: 0, at: [-100, -100, -20], laser: kind === 'laser' });
  const errorListeners = ctx.c.runner.listenerCount('error');
  await ctx.load();
  await ctx.frame();
  ctx.ok();
  ctx.gc();
  await ctx.quiet(150);
  expect(ctx.lines()).toHaveLength(2);
  expect(ctx.lines()[1]).toMatch(/^\$J=/);

  // Finish the first movement; only a fresh M5 proof is still missing for the next line.
  ctx.m = kind === 'laser' ? [-95, -85, -20] : [-100, -100, -5];
  ctx.ok();
  await ctx.quiet(150);
  expect(ctx.state().motion.frame).toBeTruthy();
  const before = ctx.lines();
  expect(before).toHaveLength(2);

  // All replies precede the next supervision step, including a possible return of A.
  ctx.say('error:' + error);
  ctx.rep('Idle', { a: axis === 'stable' ? -30 : null });
  ctx.rep('Idle', { a: axis === 'absent' ? null : -30 });
  ctx.gc();
  await ctx.tick(150);

  expect(ctx.lines()).toEqual(before);
  expect(ctx.state().motion.lastFrame).toMatchObject({ result: 'refused', reason: 'error:' + error });
  if (kind === 'cnc') {
    expect(ctx.state().motion.lastFrame).toMatchObject({ code: 'ETOUCH_FRAME_REFUSED', params: { n: error } });
    expect(ctx.invalidated.filter((cause) => cause === 'frame')).toHaveLength(error === 15 ? 1 : 0);
  }
  expect(ctx.c.runner.listenerCount('error')).toBe(errorListeners);
});
