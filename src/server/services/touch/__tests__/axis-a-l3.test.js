/* eslint-env jest */
/* eslint-disable no-await-in-loop */
// L3: actual raw Grbl lines through C1's real parser and service; never a machine connection.
import { setup, disposeAll, SETTINGS, B } from './support/c1-bench';

afterEach(disposeAll);

const ON = { 'touch.axisA.enabled': true, 'touch.axisA.qualified103': 53.333 };
const BOARD = { ...SETTINGS, 103: 53.333, 113: 2000, 133: 36000 };
const ready = (options = {}) => setup({ a: -180, wcoA: 0, settings: BOARD, config: ON, ...options });
const jog = (ctx, body = {}, actor) => ctx.req('motion', { operation: 'jog', axis: 'A', direction: -1, step: 1, ...body }, actor);
const noWrite = async (ctx, body, code) => {
  expect(await ctx.codeOf(jog(ctx, body))).toBe(code);
  expect(ctx.c.written).toEqual([]);
};

describe('L3: one bounded angular step, with the existing owner and spindle proof', () => {
  test.each([0.1, 1, 5, 15, 45, 90])('the allowed step %s emits exactly one A word at 720 degrees/minute', async (step) => {
    const ctx = await ready();
    expect(ctx.state().axisA.scale).toBe('qualified');
    const result = await jog(ctx, { step });
    expect(result.command).toBe('$J=G91 G21 A-' + step + ' F720');
    expect(ctx.c.written).toEqual([result.command + '\n']);
    expect(ctx.state().motion.jogAFeed).toBe(720);
  });

  test('positive step and a lower $113 clamp the default feed', async () => {
    const ctx = await ready({ settings: { ...BOARD, 113: 240 } });
    const result = await jog(ctx, { direction: 1, step: 15 });
    expect(result.command).toBe('$J=G91 G21 A15 F240');
    expect(ctx.c.written).toEqual([result.command + '\n']);
  });

  test('a supplied feed within the read limit is kept', async () => {
    const ctx = await ready();
    expect((await jog(ctx, { step: 5, feed: 180 })).command).toBe('$J=G91 G21 A-5 F180');
  });

  test.each([0, -1, 2000.001, Infinity, NaN, '720', null])('invalid or excessive feed %s never writes', async (feed) => {
    await noWrite(await ready(), { feed }, 'ETOUCH_AXIS_A_FEED');
  });

  test.each([0.01, 0.2, 10, 25, 50, 100, 360, -1, '1'])('step %s outside the angular list never writes', async (step) => {
    await noWrite(await ready(), { step }, 'ETOUCH_AXIS_A_STEP');
  });

  test.each([0, 2, '-1'])('direction %s is refused', async (direction) => {
    await noWrite(await ready(), { direction }, 'ETOUCH_AXIS_A_STEP');
  });

  test.each([undefined, 0, -1, 'bad'])('$113=%s has no fallback', async (value) => {
    const settings = { ...BOARD, 113: value };
    if (value === undefined) {
      delete settings[113];
    }
    await noWrite(await ready({ settings }), {}, 'ETOUCH_AXIS_A_FEED');
  });

  test.each([undefined, 0, 800, 53.335])('unqualified or different $103=%s never writes', async (value) => {
    const settings = { ...BOARD, 103: value };
    if (value === undefined) {
      delete settings[103];
    }
    await noWrite(await ready({ settings }), {}, 'ETOUCH_AXIS_A_SCALE');
  });

  test('the configured qualification must be a positive finite number', async () => {
    await noWrite(await ready({ config: { 'touch.axisA.enabled': true } }), {}, 'ETOUCH_AXIS_A_SCALE');
  });

  test.each([53.332, 53.334])('scale tolerance includes the endpoint %s', async (value) => {
    const ctx = await ready({ settings: { ...BOARD, 103: value } });
    expect((await jog(ctx)).command).toBe('$J=G91 G21 A-1 F720');
  });

  test('the step needs no XYZ homing inference', async () => {
    const ctx = await ready({ homed: false });
    expect((await jog(ctx, { step: 90 })).command).toBe('$J=G91 G21 A-90 F720');
  });

  test.each([
    [0, 1, 0.1], [-36000, -1, 0.1], [-35999, -1, 5], [1, -1, 1], [-36001, 1, 1]
  ])('machine A %s with direction %s and step %s is outside', async (a, direction, step) => {
    await noWrite(await ready({ a }), { direction, step }, 'ETOUCH_AXIS_A_OUTSIDE');
  });

  test.each([[-1, 1, 1], [-35999, -1, 1]])('both exact bounds are allowed from %s', async (a, direction, step) => {
    const ctx = await ready({ a });
    expect((await jog(ctx, { direction, step })).command).toBe('$J=G91 G21 A' + (direction * step) + ' F720');
  });

  test.each([['133', undefined], ['133', 0], ['133', -1], ['20', undefined], ['20', 0], ['20', 2]])('unread or unusable $%s=%s refuses', async (key, value) => {
    const settings = { ...BOARD, [key]: value };
    if (value === undefined) {
      delete settings[key];
    }
    await noWrite(await ready({ settings }), {}, 'ETOUCH_AXIS_A_LIMITS');
  });

  test('no fourth value is unknown even if CNCjs retains an earlier A', async () => {
    const ctx = await ready();
    ctx.rep('Idle', { a: null });
    await noWrite(ctx, {}, 'ETOUCH_AXIS_A_UNKNOWN');
  });

  test('4 to 3 to 4 requires two new agreeing Idle values', async () => {
    const ctx = await ready();
    ctx.rep('Idle', { a: null });
    ctx.rep('Idle');
    await noWrite(ctx, {}, 'ETOUCH_AXIS_A_REST');
    ctx.rep('Idle');
    expect((await jog(ctx)).command).toBe('$J=G91 G21 A-1 F720');
  });

  test('A changing while XYZ stand still is not rested', async () => {
    const ctx = await ready();
    ctx.rep('Idle', { a: -181 });
    await noWrite(ctx, {}, 'ETOUCH_AXIS_A_REST');
  });

  test.each([undefined, 1])('the step refuses $13=%s without a write', async (value) => {
    const settings = { ...BOARD, 13: value };
    if (value === undefined) {
      delete settings[13];
    }
    const ctx = await ready({ settings });
    expect(await ctx.codeOf(jog(ctx))).not.toBe(null);
    expect(ctx.c.written).toEqual([]);
  });

  test.each(['M3', 'M4'])('even 0.1 degree refuses %s S0', async (spindle) => {
    const ctx = await ready();
    ctx.gc(spindle);
    await noWrite(ctx, { step: 0.1 }, 'ETOUCH_MOTION_SPINDLE_COMMANDED');
  });

  test('even 0.1 degree requires actual FS spindle information', async () => {
    const ctx = await ready({ fs: null });
    await noWrite(ctx, { step: 0.1 }, 'ETOUCH_MOTION_SPINDLE_UNKNOWN');
  });

  test('even 0.1 degree requires recent M5 information', async () => {
    const ctx = await ready();
    await ctx.tick(3000, () => ctx.rep('Idle'));
    await noWrite(ctx, { step: 0.1 }, 'ETOUCH_MOTION_SPINDLE_UNKNOWN');
  });

  test('a long slow angular step is bounded by the existing maximum duration', async () => {
    await noWrite(await ready(), { step: 90, feed: 1 }, 'ETOUCH_AXIS_A_SLOW');
  });

  test('continuous A is explicitly postponed, with no write', async () => {
    const ctx = await ready();
    const err = await ctx.refused(ctx.hold('A', -1));
    expect(err.code).toBe('ETOUCH_AXIS_A_CONTINUOUS');
    expect(err.message).toMatch(/plus tard/);
    expect(ctx.c.written).toEqual([]);
  });

  test('the same control lease prevents another tablet from moving A', async () => {
    const ctx = await ready();
    await ctx.req('control', { operation: 'claim' });
    expect(await ctx.codeOf(jog(ctx, {}, B))).not.toBe(null);
    expect(ctx.c.written).toEqual([]);
  });

  test('losing the fourth value during the step sends the existing cancel byte', async () => {
    const ctx = await ready();
    await jog(ctx, { step: 90 });
    ctx.ok();
    ctx.rep('Jog', { a: null });
    await ctx.tick(50);
    expect(ctx.c.written).toEqual(['$J=G91 G21 A-90 F720\n', '\x85']);
  });

  test('a transient 4 to 3 to 4 cannot disappear between two supervisor ticks', async () => {
    const ctx = await ready();
    await jog(ctx, { step: 90 });
    ctx.ok();
    ctx.rep('Jog', { a: null });
    ctx.rep('Jog', { a: -181 });
    await ctx.tick(50);
    expect(ctx.c.written).toEqual(['$J=G91 G21 A-90 F720\n', '\x85']);
  });

  test('a synchronous reply cannot hide a lost A while the line is written', async () => {
    const ctx = await ready();
    ctx.onLine = () => {
      ctx.rep('Jog', { a: null });
      ctx.rep('Jog');
    };
    await jog(ctx);
    await ctx.tick(50);
    expect(ctx.c.written).toEqual(['$J=G91 G21 A-1 F720\n', '\x85']);
  });

  test('the angular pending line is identified before even synchronous ok and publication', async () => {
    const ctx = await ready();
    ctx.onLine = () => {
      ctx.ok();
      ctx.rep('Idle', { a: null });
      ctx.rep('Idle');
      ctx.state();
    };
    await jog(ctx);
    await ctx.tick(50);
    expect(ctx.c.written).toEqual(['$J=G91 G21 A-1 F720\n', '\x85']);
  });

  test('spindle proof loss during an angular step follows the existing cancellation path', async () => {
    const ctx = await ready();
    await jog(ctx, { step: 0.1 });
    ctx.rep('Jog', { fs: null });
    await ctx.tick(50);
    // Same supervisor as XYZ: an omitted FS is allowed until its last explicit value expires.
    expect(ctx.c.written).toEqual(['$J=G91 G21 A-0.1 F720\n']);
    await ctx.tick(2500, () => ctx.rep('Jog', { fs: null }));
    expect(ctx.c.written).toEqual(['$J=G91 G21 A-0.1 F720\n', '\x85']);
  });

  test('publication after two Idle reports cannot settle a step whose A was lost', async () => {
    const ctx = await ready();
    await jog(ctx);
    ctx.ok();
    ctx.rep('Idle', { a: null });
    ctx.rep('Idle');
    ctx.state();
    await ctx.tick(50);
    expect(ctx.c.written).toEqual(['$J=G91 G21 A-1 F720\n', '\x85']);
  });

  test('a banner invalidates the cached scale, feed and bounds until each is reread', async () => {
    const ctx = await ready();
    ctx.say('Grbl 1.1h [\'$\' for help]', '$13=0');
    ctx.rest({ wco: ctx.wco });
    await noWrite(ctx, {}, 'ETOUCH_AXIS_A_SCALE');
    ctx.say('$103=53.333');
    await noWrite(ctx, {}, 'ETOUCH_AXIS_A_FEED');
    ctx.say('$113=2000');
    await noWrite(ctx, {}, 'ETOUCH_AXIS_A_LIMITS');
    ctx.say('$133=36000');
    await noWrite(ctx, {}, 'ETOUCH_AXIS_A_LIMITS');
    ctx.say('$20=1');
    expect((await jog(ctx)).command).toBe('$J=G91 G21 A-1 F720');
  });

  test('a decimal step whose target is exactly zero remains inside the bound', async () => {
    const ctx = await ready({ a: -0.1 });
    expect((await jog(ctx, { direction: 1, step: 0.1 })).command).toBe('$J=G91 G21 A0.1 F720');
  });

  test('a decimal feed is rounded down to stay below a non-integral $113', async () => {
    const ctx = await ready({ settings: { ...BOARD, 113: 179.9996 } });
    expect((await jog(ctx)).command).toBe('$J=G91 G21 A-1 F179.999');
  });

  test('without A enabled the historical invalid-axis refusal and snapshot remain', async () => {
    const ctx = await ready({ config: {} });
    const err = await ctx.refused(jog(ctx, { feed: 720 }));
    expect(err.message).toBe('Axe, sens ou pas invalide (pas : 0,01 / 0,1 / 1 / 10 / 25 / 50 / 100 mm).');
    expect(ctx.c.written).toEqual([]);
    expect(ctx.state().motion).not.toHaveProperty('canJogA');
  });
});
