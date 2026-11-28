/* eslint-env jest */
// Astra 11: a board error between the contact and its retract must stop the sequence.
import { setup, disposeAll } from './support/c1-bench';

afterEach(disposeAll);

const PROFILE = { thickness: 5, faceX: -9.9, faceY: -9.9, fast: 100, slow: 25, search: 10, retract: 2, clearance: 5, corner: '--', directionX: 1, directionY: 1 };

const waitingForM5 = async () => {
  const ctx = await setup({ config: { 'touch.axisA.enabled': true }, a: -30, wcoA: 0, at: [-100, -100, -20] });
  ctx.rep('Idle', { extra: '|Pn:P' });
  ctx.rest();
  await ctx.launch('blockProbe', { axes: 'Z', wcs: 'G54', profile: PROFILE });
  ctx.say('[G54:-105,-105,-12,0]', '[G92:0,0,0,0]', '[TLO:0]', 'ok');
  ctx.gc();
  await ctx.quiet(200, 'Idle', { wco: ctx.wco });
  expect(ctx.lines()).toEqual(['$#', 'G38.3 Z-18 F100']);
  ctx.m[2] = -25;
  ctx.say('[PRB:-100,-100,-25:1]', 'ok');
  await ctx.quiet(200);
  // Contact acknowledged and rested; the retract is waiting only for a newer M5.
  expect(ctx.state().blockProbe.step.code).toBe('Z_RETRACT');
  expect(ctx.lines()).toEqual(['$#', 'G38.3 Z-18 F100']);
  return ctx;
};

test.each([15, 20].flatMap((error) => [false, true].map((returned) => [error, returned])))(
  'block interline error:%s, A returned=%s: no retract and the board reason survives', async (error, returned) => {
    const ctx = await waitingForM5();
    const before = ctx.c.written.slice();
    ctx.say('error:' + error);
    ctx.rep('Idle', { a: null });
    ctx.rep('Idle', { a: null });
    if (returned) {
      ctx.rep('Idle');
      ctx.rep('Idle');
    }
    ctx.gc();
    await ctx.tick(150);

    // G0 alone restores the motion mode; it contains no coordinates and does not move.
    expect(ctx.c.written).toEqual(before.concat('G0\n'));
    expect(ctx.result).not.toBeNull();
    expect(ctx.result.err).toMatchObject({ code: 'ETOUCH_PROBE_ERROR', params: { error } });
    expect(ctx.result.err.message).toContain('error:' + error);
    expect(ctx.state().blockProbe).toMatchObject({ state: 'failed', written: 'no', needsHoming: false });
  }
);

test('block: the interline error ends the wait even if no M5 proof follows', async () => {
  const ctx = await waitingForM5();
  const before = ctx.c.written.slice();
  ctx.say('error:15');
  ctx.rep('Idle', { a: null });
  await ctx.tick(150);
  expect(ctx.c.written).toEqual(before.concat('G0\n'));
  expect(ctx.result.err).toMatchObject({ code: 'ETOUCH_PROBE_ERROR', params: { error: 15 } });
});

test('block: an error after the proof wait resolves is refused before writing', async () => {
  const ctx = await waitingForM5();
  const before = ctx.c.written.slice();
  ctx.gc();
  // Resolve waitFor(), without letting its async continuation send the retract yet.
  ctx.now += 50;
  jest.advanceTimersByTime(50);
  ctx.say('error:20');
  ctx.rep('Idle', { a: null });
  ctx.rep('Idle');
  ctx.rep('Idle');
  await ctx.flush();
  await ctx.tick(150);
  expect(ctx.c.written).toEqual(before.concat('G0\n'));
  expect(ctx.result.err).toMatchObject({ code: 'ETOUCH_PROBE_ERROR', params: { error: 20 } });
});
