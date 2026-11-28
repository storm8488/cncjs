/* eslint-env jest */
// Astra 11: board errors between the contact and retract keep their reason and forbid a new move.
import { setup, disposeAll } from './support/c1-bench';

afterEach(disposeAll);

test.each([15, 20].flatMap((error) => [false, true].map((returned) => [error, returned])))(
  'plate: interline error:%s, A returned=%s: no retract and the board reason survives', async (error, returned) => {
    const ctx = await setup({ config: { 'touch.axisA.enabled': true }, a: -30, wcoA: 0, at: [-100, -100, -20] });
    await ctx.launch('zeroZ', { thickness: 10, search: 10 });
    expect(ctx.lines()).toEqual(['G38.2 Z-18 F100']);
    ctx.m[2] = -25;
    ctx.say('[PRB:-100,-100,-25:1]', 'ok');
    await ctx.tick(200, () => ctx.rep('Idle'));
    // The contact is complete; only the next M5 proof is missing before the retract.
    expect(ctx.lines()).toEqual(['G38.2 Z-18 F100']);
    expect(ctx.result).toBeNull();
    ctx.say('error:' + error);
    ctx.rep('Idle', { a: null });
    if (returned) {
      ctx.rep('Idle');
      ctx.rep('Idle');
    }
    ctx.gc();
    await ctx.tick(200);
    // G0 alone is the historical modal cleanup, without an axis word or movement.
    expect(ctx.c.written).toEqual(['G38.2 Z-18 F100\n', 'G0\n']);
    expect(ctx.result).not.toBeNull();
    expect(ctx.result.err.message).toContain('error:' + error);
    expect(ctx.invalidated).toContain('zero');
  }
);
