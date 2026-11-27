/* eslint-env jest */
/* eslint-disable no-await-in-loop */
// Axis A, lot L1 (examples/cncjs-touch/design/axe-a/AXE-A-CONCEPTION.md): the fourth value of the
// status reports is shown, nothing else. Three states: no setting (nothing exists), setting on
// and A unknown, setting on and A available. Every report is a line read by the real parser
// (bench of lot C1); the service is the real one.
import { readAxisA, readStatus, createAxisA, axisAEnabled, PROOF_MAX_AGE_MS } from '../report-proof';
import { setup, disposeAll, SETTINGS } from './support/c1-bench';
import { corpusDigests } from './support/axis-a-l0-digest';

const baseline = require('./support/axis-a-l0-baseline.json');

afterEach(disposeAll);

const ON = { 'touch.axisA.enabled': true };
const UNKNOWN = { state: 'unknown', scale: 'unqualified' };

describe('lot L1: the fourth number of a raw status line', () => {
  test.each([
    ['three values', '<Idle|MPos:1.000,2.000,3.000|FS:0,0>', { state: 'Idle', frame: 'm', a: null, wco: undefined }],
    ['four values', '<Idle|MPos:1.000,2.000,3.000,45.500|FS:0,0>', { state: 'Idle', frame: 'm', a: 45.5, wco: undefined }],
    ['five values', '<Run|MPos:1.000,2.000,3.000,-4.000,5.000|FS:10,0>', { state: 'Run', frame: 'm', a: -4, wco: undefined }],
    ['six values', '<Jog|WPos:1.000,2.000,3.000,4.000,5.000,6.000|FS:10,0>', { state: 'Jog', frame: 'w', a: 4, wco: undefined }],
    ['WCO with four values', '<Idle|MPos:1.000,2.000,3.000,4.000|FS:0,0|WCO:0.000,0.000,0.000,10.000>', { state: 'Idle', frame: 'm', a: 4, wco: 10 }],
    ['WCO with three values', '<Idle|MPos:1.000,2.000,3.000,4.000|FS:0,0|WCO:0.000,0.000,0.000>', { state: 'Idle', frame: 'm', a: 4, wco: null }],
    ['a broken WCO', '<Idle|MPos:1.000,2.000,3.000,4.000|FS:0,0|WCO:0.000,0.000,0.000,1x>', { state: 'Idle', frame: 'm', a: 4, wco: null }],
    ['a broken position', '<Idle|MPos:1.000,2.000,3.000,4.000foo|FS:0,0>', { state: 'Idle', frame: null, a: null, wco: undefined }],
    ['a broken fourth value', '<Idle|MPos:1.000,2.000,3.000,|FS:0,0>', { state: 'Idle', frame: null, a: null, wco: undefined }],
    ['two positions', '<Idle|MPos:1.000,2.000,3.000,4.000|WPos:1.000,2.000,3.000,9.000>', { state: 'Idle', frame: null, a: null, wco: undefined }],
    ['no position', '<Idle|FS:0,0>', { state: 'Idle', frame: null, a: null, wco: undefined }],
    ['the accessory field is not the axis', '<Idle|MPos:1.000,2.000,3.000|FS:0,0|A:S>', { state: 'Idle', frame: 'm', a: null, wco: undefined }],
    ['not a status line', 'ok', { state: '', frame: null, a: null, wco: undefined }]
  ])('%s', (name, raw, expected) => {
    expect(readAxisA(raw)).toEqual(expected);
  });

  test('a value that is not text reads as nothing', () => {
    expect(readAxisA(undefined)).toEqual({ state: '', frame: null, a: null, wco: undefined });
  });

  test('the reader of X, Y and Z gives what it gave: no key added, the fourth value ignored', () => {
    expect(readStatus('<Idle|MPos:1.000,2.000,3.000,45.500|FS:0,0|WCO:0.000,0.000,0.000,10.000>')).toEqual({
      state: 'Idle', frame: 'm', xyz: { x: 1, y: 2, z: 3 }, speed: 0, wco: { x: 0, y: 0, z: 0 }, wcoBroken: false, accessory: ''
    });
  });

  test('the setting is true or nothing', () => {
    expect(axisAEnabled({ get: () => true })).toBe(true);
    ['true', 1, {}, false, undefined, null].forEach((value) => expect(axisAEnabled({ get: () => value })).toBe(false));
    expect(axisAEnabled(null)).toBe(false);
    expect(axisAEnabled({ get: () => {
 throw new Error('unreadable');
} })).toBe(false);
  });

  test('4 → 3 → 4 values is one report at rest for A, not two', () => {
    let now = 1000;
    const tracker = createAxisA({ clock: () => now });
    const r = { reports: 0 };
    const say = (raw) => {
      r.reports += 1;
      now += 200;
      tracker.status(r, { raw });
      return tracker.view(r, { reportUnits: 'mm' });
    };
    const four = '<Idle|MPos:1.000,2.000,3.000,4.000|FS:0,0>';
    expect(say(four)).toMatchObject({ state: 'available', rested: false });
    expect(say(four)).toMatchObject({ state: 'available', rested: true });
    expect(say('<Idle|MPos:1.000,2.000,3.000|FS:0,0>')).toEqual(UNKNOWN);
    expect(say(four)).toMatchObject({ state: 'available', rested: false });
    expect(say(four)).toMatchObject({ state: 'available', rested: true });
    expect(say('<Idle|MPos:1.000,2.000,3.000,4.500|FS:0,0>')).toMatchObject({ mpos: 4.5, rested: false });
    expect(say('<Jog|MPos:1.000,2.000,3.000,4.500|FS:0,0>')).toMatchObject({ mpos: 4.5, rested: false });
    now += PROOF_MAX_AGE_MS + 1;
    expect(tracker.view(r, { reportUnits: 'mm' })).toEqual(UNKNOWN);
  });
});

describe('lot L1: the three states, through the real parser and the real service', () => {
  test('no setting: the key does not exist, whatever the board reports', async () => {
    for (const options of [{}, { a: 0, wcoA: 0 }, { a: 12.5, wcoA: 2 }]) {
      const ctx = await setup(options);
      ctx.rest();
      expect('axisA' in ctx.state()).toBe(false);
      disposeAll();
    }
  });

  test('setting on, three values: A unknown', async () => {
    const ctx = await setup({ config: ON });
    ctx.rest();
    expect(ctx.state().axisA).toEqual(UNKNOWN);
  });

  test('setting on, four values: A available, machine and work, from the raw fields', async () => {
    const ctx = await setup({ config: ON, a: 30.25, wcoA: 10 });
    ctx.rest();
    expect(ctx.state().axisA).toEqual({ state: 'available', mpos: 30.25, wpos: 20.25, wco: 10, rested: true, scale: 'unqualified' });
    // The coordinates the page already had are the same three.
    expect(Object.keys(ctx.state().coordinates.mpos)).toEqual(['x', 'y', 'z']);
    expect(Object.keys(ctx.state().coordinates.wpos)).toEqual(['x', 'y', 'z']);
  });

  test('4 → 3 → 4 values: unknown in between, then one report at rest only', async () => {
    const ctx = await setup({ config: ON, a: 5, wcoA: 0 });
    ctx.rest();
    expect(ctx.state().axisA).toMatchObject({ state: 'available', rested: true });
    ctx.rep('Idle', { a: null });
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Idle');
    expect(ctx.state().axisA).toMatchObject({ state: 'available', mpos: 5, rested: false });
    ctx.rep('Idle');
    expect(ctx.state().axisA).toMatchObject({ state: 'available', rested: true });
  });

  test('WCO from four to three values: the work value of A becomes unknown, not 0', async () => {
    const ctx = await setup({ config: ON, a: 30, wcoA: 10 });
    ctx.rest();
    expect(ctx.state().axisA).toMatchObject({ wpos: 20, wco: 10 });
    ctx.rep('Idle', { wco: ctx.wco, wcoA: null });
    expect(ctx.state().axisA).toMatchObject({ state: 'available', mpos: 30, wpos: null, wco: null });
    ctx.rep('Idle', { wco: ctx.wco });
    expect(ctx.state().axisA).toMatchObject({ mpos: 30, wpos: 20, wco: 10 });
  });

  test('a broken position field: A unknown, and available again at the next whole report', async () => {
    const ctx = await setup({ config: ON, a: 30, wcoA: 10 });
    ctx.rest();
    ctx.say('<Idle|MPos:-100.000,-100.000,-60.000,30.000foo|FS:0,0>');
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Idle');
    expect(ctx.state().axisA).toMatchObject({ state: 'available', mpos: 30, rested: false });
  });

  test('no report for too long: A unknown', async () => {
    const ctx = await setup({ config: ON, a: 30, wcoA: 10 });
    ctx.rest();
    ctx.now += PROOF_MAX_AGE_MS + 1;
    expect(ctx.state().axisA).toEqual(UNKNOWN);
  });

  test('while A turns: the value follows, never said at rest', async () => {
    let a = 0;
    const ctx = await setup({ config: ON, a: () => a, wcoA: 0 });
    ctx.rest();
    for (const state of ['Jog', 'Jog', 'Idle']) {
      a += 1.5;
      ctx.rep(state);
      expect(ctx.state().axisA).toMatchObject({ state: 'available', mpos: a, rested: false });
    }
    ctx.rep('Idle');
    expect(ctx.state().axisA).toMatchObject({ mpos: 4.5, rested: true });
  });

  test('a board that reports work positions: A work from the field, A machine from WCO', async () => {
    const ctx = await setup({ config: ON, wpos: true, a: 20, wcoA: 10 });
    ctx.rest();
    expect(ctx.state().axisA).toMatchObject({ state: 'available', wpos: 20, mpos: 30, wco: 10 });
  });

  test('reports in inches ($13=1), or $13 not read: A unknown', async () => {
    const inches = await setup({ config: ON, a: 30, wcoA: 10, settings: { ...SETTINGS, 13: 1 } });
    inches.rest();
    expect(inches.state().axisA).toEqual(UNKNOWN);
    disposeAll();
    const { 13: dropped, ...unread } = SETTINGS;
    expect(dropped).toBe(0);
    const ctx = await setup({ config: ON, a: 30, wcoA: 10, settings: unread });
    ctx.rest();
    expect(ctx.state().axisA).toEqual(UNKNOWN);
  });

  test('the board restarts (banner): what was known of A is dropped', async () => {
    const ctx = await setup({ config: ON, a: 30, wcoA: 10 });
    ctx.rest();
    expect(ctx.state().axisA).toMatchObject({ state: 'available', wpos: 20 });
    ctx.say('Grbl 1.1h [\'$\' for help]');
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    Object.keys(SETTINGS).forEach((k) => ctx.say('$' + k + '=' + SETTINGS[k]));
    ctx.rep('Idle');
    // The offset said before the restart is not kept: no work value until a new WCO:.
    expect(ctx.state().axisA).toMatchObject({ state: 'available', mpos: 30, wpos: null, wco: null, rested: false });
    ctx.rep('Idle', { wco: ctx.wco });
    expect(ctx.state().axisA).toMatchObject({ mpos: 30, wpos: 20, wco: 10, rested: true });
  });

  test('the port closes: nothing is left to show', async () => {
    const ctx = await setup({ config: ON, a: 30, wcoA: 10 });
    ctx.rest();
    ctx.controllers = {};
    expect(ctx.service.list()).toEqual([]);
  });
});

// The same session played four times. What the service writes to the board and what it tells
// the page must not depend on the fourth value, nor (the `axisA` key apart) on the setting.
const session = async (options) => {
  const ctx = await setup(options);
  const seen = [];
  // Identifiers drawn at random for each session (generation, tickets) and wall-clock dates are
  // not what is compared; the bench clock (ctx.now) is, and stays.
  const note = () => seen.push(JSON.stringify(ctx.state()).replace(/[0-9a-f]{16,}/g, 'id').replace(/:1[0-9]{12}([,}])/g, ':0$1'));
  const moved = async (to) => {
    ctx.ok();
    ctx.gc();
    ctx.rep('Jog');
    ctx.m = to.slice();
    await ctx.tick(150, () => ctx.rep('Idle'));
    ctx.rest();
    note();
  };
  note();
  await ctx.jog(10, 'X', 1);
  await moved([-90, -100, -60]);
  await ctx.jog(1, 'Z', -1);
  await moved([-90, -100, -61]);
  const refusedAxis = await ctx.codeOf(ctx.jog(1, 'A', 1));
  const hold = await ctx.hold('Y', 1);
  ctx.ok();
  ctx.rep('Jog');
  await ctx.req('motion', { operation: 'jog-stop', jogId: hold.jogId }).catch(() => null);
  await moved([-90, -95, -61]);
  await ctx.load();
  note();
  await ctx.frame();
  await moved(ctx.m);
  await ctx.tick(3000);
  note();
  const start = await ctx.codeOf(ctx.confirmed('start'));
  note();
  return { written: ctx.c.written.slice(), seen, refusedAxis, start };
};
// A fourth value that changes at every report.
const turningA = () => {
  let a = 0;
  return () => {
    a += 0.75;
    return a;
  };
};
const withoutA = (seen) => seen.map((text) => {
  const state = JSON.parse(text);
  delete state.axisA;
  return JSON.stringify(state);
});

describe('lot L1: nothing changes without the setting, and nothing but the display with it', () => {
  test('three values, four values at 0, four values that vary: the same bytes written, the same state told', async () => {
    const three = await session({});
    disposeAll();
    const zero = await session({ a: 0, wcoA: 0 });
    disposeAll();
    const turning = await session({ a: turningA(), wcoA: 3 });
    expect(three.written.length).toBeGreaterThan(4);
    expect(three.refusedAxis).toBeTruthy();
    expect(zero).toEqual(three);
    expect(turning).toEqual(three);
    three.seen.forEach((text) => expect(text).not.toContain('axisA'));
  });

  test('with the setting: the same bytes written, the same decisions, the state differs by the axisA key only', async () => {
    const three = await session({});
    disposeAll();
    const shown = await session({ config: ON, a: turningA(), wcoA: 3 });
    disposeAll();
    const unknown = await session({ config: ON });
    expect(shown.written).toEqual(three.written);
    expect(unknown.written).toEqual(three.written);
    expect([shown.refusedAxis, shown.start]).toEqual([three.refusedAxis, three.start]);
    expect(withoutA(shown.seen)).toEqual(three.seen);
    expect(withoutA(unknown.seen)).toEqual(three.seen);
    // Available while reports come; unknown once they stop (the framing left without reports).
    expect(shown.seen.map((text) => JSON.parse(text).axisA.state)).toEqual(expect.arrayContaining(['available', 'unknown']));
    expect(JSON.parse(shown.seen[0]).axisA.state).toBe('available');
    unknown.seen.forEach((text) => expect(JSON.parse(text).axisA).toEqual(UNKNOWN));
  });

  test('the program analysers give what they gave before lot L0', () => {
    expect(corpusDigests()).toEqual(baseline);
  });
});
