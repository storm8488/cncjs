/* eslint-env jest */
/* eslint-disable no-await-in-loop */
// Astra 10: an error received before A disappears keeps the historical refusal and effects.
import { setup, disposeAll } from './support/c1-bench';

afterEach(disposeAll);

const ON = { 'touch.axisA.enabled': true };
const PROFILE = { thickness: 5, faceX: -9.9, faceY: -9.9, fast: 100, slow: 25, search: 10, retract: 2, clearance: 5, corner: '--', directionX: 1, directionY: 1 };

const start = async (kind, config) => {
  const ctx = await setup({ config, a: -30, wcoA: 0, at: [-100, -100, -20], laser: kind === 'laser' });
  if (kind === 'plate') {
    await ctx.launch('zeroZ', { thickness: 10, search: 10 });
  } else if (kind === 'block') {
    ctx.rep('Idle', { extra: '|Pn:P' });
    ctx.rest();
    await ctx.launch('blockProbe', { axes: 'Z', wcs: 'G54', profile: PROFILE });
    ctx.say('[G54:-105,-105,-12,0]', '[G92:0,0,0,0]', '[TLO:0]', 'ok');
    ctx.gc();
    await ctx.quiet(200, 'Idle', { wco: ctx.wco });
    expect(ctx.lines().at(-1)).toMatch(/^G38/);
  } else {
    await ctx.load();
    await ctx.frame();
    ctx.ok();
    ctx.gc();
    await ctx.quiet(150);
    expect(ctx.lines().at(-1)).toMatch(/^\$J=/);
  }
  return ctx;
};

test.each(['plate', 'block', 'laser'].flatMap((kind) => [15, 20].map((error) => [kind, error])))(
  '%s: error:%s before missing A retains the historical refusal, bytes and invalidations', async (kind, error) => {
    const runs = [];
    for (const config of [{}, ON]) {
      const ctx = await start(kind, config);
      const before = ctx.lines();
      const commands = [];
      const command = ctx.c.command;
      ctx.c.command = (name, ...args) => {
        commands.push({ name, args, at: ctx.now });
        return command(name, ...args);
      };
      // Both events precede the next supervisor tick; the rejected line never starts.
      ctx.say('error:' + error);
      ctx.rep('Idle', { a: null });
      ctx.rep('Idle', { a: null });
      await ctx.tick(150);
      if (kind !== 'laser' && !ctx.result) {
        // A wrong supervisor abort may be waiting for a reset: release that wait to expose its code.
        ctx.say('Grbl 1.1h [\'$\' for help]');
        await ctx.tick(100);
      }
      const state = ctx.state();
      if (kind === 'laser') {
        expect(state.motion.lastFrame).toMatchObject({ result: 'refused', reason: 'error:' + error });
        expect(ctx.lines()).toEqual(before);
      } else {
        expect(ctx.result).not.toBeNull();
        expect(ctx.result.err.message).toContain('error:' + error);
        if (kind === 'block') {
          expect(ctx.result.err).toMatchObject({ code: 'ETOUCH_PROBE_ERROR', params: { error } });
          expect(state.blockProbe).toMatchObject({ state: 'failed', written: 'no', needsHoming: false });
        }
        // Keep the historical, non-moving G0 modal cleanup after the refusal.
        expect(ctx.lines()).toEqual(before.concat('G0'));
      }
      runs.push({
        error: ctx.result && { code: ctx.result.err.code || null, message: ctx.result.err.message, params: ctx.result.err.params },
        frame: state.motion.lastFrame && { result: state.motion.lastFrame.result, reason: state.motion.lastFrame.reason },
        written: ctx.c.written.slice(),
        invalidated: ctx.invalidated.slice(),
        commands
      });
      disposeAll();
    }
    expect(runs[1]).toStrictEqual(runs[0]);
  }
);
