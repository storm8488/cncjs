/* eslint-env jest */
/* eslint-disable no-await-in-loop */
// Axis A, lot L1 (examples/cncjs-touch/design/axe-a/AXE-A-CONCEPTION.md): the fourth value of the
// status reports is shown. Three states: no setting (nothing exists), setting on
// and A unknown, setting on and A available. Every report is a line read by the real parser
// (bench of lot C1); the service is the real one.
import { readAxisA, readStatus, createAxisA, axisAEnabled, PROOF_MAX_AGE_MS } from '../report-proof';
import { setup, disposeAll, SETTINGS } from './support/c1-bench';
import { corpusDigests } from './support/axis-a-l0-digest';

const baseline = require('./support/axis-a-l0-baseline.json');

afterEach(disposeAll);

const ON = { 'touch.axisA.enabled': true };
const UNKNOWN = { state: 'unknown', scale: 'unqualified' };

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
  return state;
};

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
      tracker.status(r, { raw }, { units: 'mm' });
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
    // Without a unit said to be millimetres, nothing is kept; a held tracker shows nothing either.
    expect(say(four)).toMatchObject({ state: 'available' });
    r.reports += 1;
    tracker.status(r, { raw: four });
    expect(tracker.view(r, { reportUnits: 'mm' })).toEqual(UNKNOWN);
    r.reports += 1;
    tracker.status(r, { raw: four }, { units: 'mm', held: true });
    expect(tracker.view(r, { reportUnits: 'mm' })).toEqual(UNKNOWN);
    tracker.drop(r);
    expect(r.axisA).toBe(null);
  });

  test('a tracker that missed a report must discard its offset and rest count', () => {
    const tracker = createAxisA({ clock: () => 1000 });
    const r = { reports: 1 };
    const raw = '<Idle|MPos:1,2,3,30|FS:0,0>';
    tracker.status(r, { raw: raw.replace('>', '|WCO:0,0,0,10>') }, { units: 'mm' });
    r.reports += 1;
    tracker.status(r, { raw }, { units: 'mm' });
    expect(tracker.view(r, { reportUnits: 'mm' })).toMatchObject({ wpos: 20, rested: true });
    r.reports += 2; // Display disabled for one report, then enabled again.
    tracker.status(r, { raw }, { units: 'mm' });
    expect(tracker.view(r, { reportUnits: 'mm' })).toMatchObject({ mpos: 30, wpos: null, wco: null, rested: false });
  });

  test('publication checks the reset lock even without a report since the lock was set', () => {
    const tracker = createAxisA({ clock: () => 1000 });
    const r = { reports: 1 };
    tracker.status(r, { raw: '<Idle|MPos:1,2,3,30|FS:0,0|WCO:0,0,0,10>' }, { units: 'mm' });
    expect(tracker.view(r, { reportUnits: 'mm' })).toMatchObject({ state: 'available', mpos: 30, wpos: 20 });
    expect(tracker.view(r, { reportUnits: 'mm', held: true })).toEqual(UNKNOWN);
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
    // GrblRunner keeps its settings across a banner; that old $13 proves nothing here.
    ctx.rep('Idle', { wco: ctx.wco });
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    Object.keys(SETTINGS).forEach((k) => ctx.say('$' + k + '=' + SETTINGS[k]));
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Idle');
    // The offset said before the restart is not kept: no work value until a new WCO:.
    expect(ctx.state().axisA).toMatchObject({ state: 'available', mpos: 30, wpos: null, wco: null, rested: false });
    ctx.rep('Idle', { wco: ctx.wco });
    expect(ctx.state().axisA).toMatchObject({ mpos: 30, wpos: 20, wco: 10, rested: true });
  });

  // After the code reviews: a value read under one unit is never shown under another.
  test('$13 from 1 to 0: nothing kept; a new report for A, then a new WCO for the work value', async () => {
    const ctx = await setup({ config: ON, a: 1, wcoA: 0.5, settings: { ...SETTINGS, 13: 1 } });
    ctx.rest();
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.say('$13=0');
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Idle', { a: 25.4 });
    expect(ctx.state().axisA).toEqual({ state: 'available', mpos: 25.4, wpos: null, wco: null, rested: false, scale: 'unqualified' });
    ctx.rep('Idle', { a: 25.4, wco: ctx.wco, wcoA: 12.7 });
    expect(ctx.state().axisA).toMatchObject({ mpos: 25.4, wpos: 12.7, wco: 12.7, rested: true });
  });

  test('$13 from unknown to 0: nothing kept either', async () => {
    const { 13: dropped, ...unread } = SETTINGS;
    expect(dropped).toBe(0);
    const ctx = await setup({ config: ON, a: 30, wcoA: 10, settings: unread });
    ctx.rest();
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.say('$13=0');
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Idle');
    expect(ctx.state().axisA).toMatchObject({ state: 'available', mpos: 30, wpos: null, wco: null, rested: false });
    ctx.rep('Idle', { wco: ctx.wco });
    expect(ctx.state().axisA).toMatchObject({ mpos: 30, wpos: 20, wco: 10, rested: true });
  });

  test('after $13=0, a WCO received before the first A cannot supply its other frame', async () => {
    const ctx = await setup({ config: ON, a: 30, wcoA: 10, settings: { ...SETTINGS, 13: 1 } });
    ctx.say('$13=0');
    ctx.rep('Idle', { a: null, wco: ctx.wco });
    ctx.rep('Idle');
    expect(ctx.state().axisA).toMatchObject({ mpos: 30, wpos: null, wco: null, rested: false });
    ctx.rep('Idle', { wco: ctx.wco });
    expect(ctx.state().axisA).toMatchObject({ mpos: 30, wpos: 20, wco: 10, rested: true });
  });

  test('$13 from 0 to 1: unknown at once, and nothing of before comes back with $13=0', async () => {
    const ctx = await setup({ config: ON, a: 30, wcoA: 10 });
    ctx.rest();
    expect(ctx.state().axisA).toMatchObject({ state: 'available', wpos: 20 });
    ctx.say('$13=1');
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Idle');
    ctx.say('$13=0');
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Idle');
    expect(ctx.state().axisA).toMatchObject({ state: 'available', mpos: 30, wpos: null, wco: null, rested: false });
  });

  test.each(['1', 'unknown'])('$13 from 0 to %s and back, without a status or snapshot between: the old A and WCO stay invalid', async (unit) => {
    const ctx = await setup({ config: ON, a: 30, wcoA: 10 });
    ctx.rest();
    expect(ctx.state().axisA).toMatchObject({ wpos: 20, rested: true });
    ctx.say('$13=' + unit, '$13=0');
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Idle');
    expect(ctx.state().axisA).toMatchObject({ mpos: 30, wpos: null, wco: null, rested: false });
  });

  test.each([
    ['a stop with the door open', 'Door:0'],
    ['a stop in a completed hold', 'Hold:0']
  ])('a reset asked by the service (%s): A unknown at once, until the banner and a new report', async (name, state) => {
    const ctx = await setup({ config: ON, a: 30, wcoA: 10 });
    ctx.rest();
    ctx.rep(state);
    expect(ctx.state().axisA).toMatchObject({ state: 'available', mpos: 30 });
    await ctx.req('stop');
    expect(ctx.c.written).toContain('\x18');
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    // The board still answers before it restarts: those reports show nothing.
    ctx.rep(state);
    ctx.rep('Idle', { wco: ctx.wco });
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.say('Grbl 1.1h [\'$\' for help]');
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Alarm');
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.say('$13=0');
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Alarm');
    expect(ctx.state().axisA).toMatchObject({ state: 'available', mpos: 30, wpos: null, wco: null, rested: false });
  });

  test('the setting removed then put back while running: the offset of before is not used', async () => {
    const config = { ...ON };
    const ctx = await setup({ config, a: 30, wcoA: 10 });
    ctx.rest();
    expect(ctx.state().axisA).toMatchObject({ wpos: 20, wco: 10 });
    delete config['touch.axisA.enabled'];
    expect('axisA' in ctx.state()).toBe(false);
    ctx.rep('Idle', { wco: ctx.wco, wcoA: 99 });
    ctx.rep('Idle');
    config['touch.axisA.enabled'] = true;
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Idle');
    expect(ctx.state().axisA).toEqual({ state: 'available', mpos: 30, wpos: null, wco: null, rested: false, scale: 'unqualified' });
    ctx.rep('Idle', { wco: ctx.wco, wcoA: 99 });
    expect(ctx.state().axisA).toMatchObject({ mpos: 30, wpos: -69, wco: 99, rested: true });
  });

  test('the setting removed and observed, then enabled without another report: A starts anew', async () => {
    const config = { ...ON };
    const ctx = await setup({ config, a: 30, wcoA: 10 });
    expect(ctx.state().axisA).toMatchObject({ wpos: 20, rested: true });
    delete config['touch.axisA.enabled'];
    expect(ctx.state()).not.toHaveProperty('axisA');
    config['touch.axisA.enabled'] = true;
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Idle');
    expect(ctx.state().axisA).toMatchObject({ mpos: 30, wpos: null, wco: null, rested: false });
  });

  test('enabling A hot uses $13 observed in this session without querying the board', async () => {
    const config = {};
    const ctx = await setup({ config, a: 30, wcoA: 10 });
    const written = ctx.c.written.slice();
    config['touch.axisA.enabled'] = true;
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.rep('Idle');
    expect(ctx.state().axisA).toMatchObject({ mpos: 30, wpos: null, wco: null, rested: false });
    ctx.rep('Idle', { wco: ctx.wco });
    expect(ctx.state().axisA).toMatchObject({ wpos: 20, wco: 10 });
    expect(ctx.c.written).toEqual(written);
  });

  test('reset while disabled, then enabled before the banner: no unit from the old session', async () => {
    const config = { ...ON };
    const ctx = await setup({ config, a: 30, wcoA: 10 });
    delete config['touch.axisA.enabled'];
    expect(ctx.state()).not.toHaveProperty('axisA');
    ctx.rep('Hold:0');
    const before = ctx.c.written.length;
    await ctx.req('stop');
    expect(ctx.c.written.slice(before)).toEqual(['\x18']);
    expect(ctx.state()).not.toHaveProperty('axisA');
    config['touch.axisA.enabled'] = true;
    ctx.say('$13=0'); // Still an answer from the session being reset.
    ctx.rep('Idle', { wco: ctx.wco });
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.say('Grbl 1.1h [\'$\' for help]');
    ctx.rep('Idle', { wco: ctx.wco });
    expect(ctx.state().axisA).toEqual(UNKNOWN);
    ctx.say('$13=0');
    ctx.rep('Idle');
    expect(ctx.state().axisA).toMatchObject({ mpos: 30, wpos: null, wco: null, rested: false });
  });

  test('the port closes: nothing is left to show', async () => {
    const ctx = await setup({ config: ON, a: 30, wcoA: 10 });
    ctx.rest();
    ctx.controllers = {};
    expect(ctx.service.list()).toEqual([]);
  });
});

// Only fields whose source is randomBytes or Date.now() in this session are neutralised.
// Paths matter: a fingerprint, a filename containing a date, or a bench-clock `since` is data.
const normaliseSessionState = (state) => {
  const out = JSON.parse(JSON.stringify(state));
  const fields = [
    ['generation'], ['revision'], ['motion', 'lastFrame', 'revision'],
    ['motion', 'jog', 'since'], ['motion', 'frame', 'since'],
    ['motion', 'lastJog', 'at'], ['motion', 'lastFrame', 'at']
  ];
  fields.forEach((path) => {
    const parent = path.slice(0, -1).reduce((value, key) => value && value[key], out);
    const key = path[path.length - 1];
    if (parent && parent[key] !== undefined && parent[key] !== null) {
      parent[key] = key === 'at' || key === 'since' ? 0 : 'random';
    }
  });
  return JSON.stringify(out);
};

// The same session played with and without the setting, for each report shape. What the service
// writes to the board and what it tells
// the page must not depend on the fourth value without the setting. With it, A must be
// confirmed for sequences; only the closed list of added A fields is removed for comparison.
const session = async (options) => {
  const ctx = await setup(options);
  const chronology = [];
  const command = ctx.c.command;
  ctx.c.command = (name, ...args) => {
    chronology.push({ name, at: ctx.now });
    return command(name, ...args);
  };
  const seen = [];
  const note = () => seen.push(normaliseSessionState(ctx.state()));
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
  // A is supported by L3; B remains unsupported with either setting.
  const refusedAxis = await ctx.codeOf(ctx.jog(1, 'B', 1));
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
  // A start with the right revision, right after 3 s without a report: refused by a start guard.
  const beforeRefusedStart = ctx.c.written.slice();
  const refusedStart = await ctx.codeOf(ctx.confirmed('start', { revision: ctx.state().revision }));
  expect(refusedStart).toBe('État machine trop ancien : attendre un rapport récent.');
  expect(ctx.c.written).toEqual(beforeRefusedStart);
  expect(ctx.state().workflow).toBe('idle');
  note();
  // The same start once the machine reports at rest again: accepted, the program is started.
  // The board answers the cancelled jog line of the framing, then stands at rest.
  ctx.ok();
  await ctx.quiet(1000);
  ctx.rest();
  await ctx.flush();
  expect(ctx.state().canStart).toBe(true);
  note();
  const beforeStart = ctx.c.written.slice();
  const start = await ctx.codeOf(ctx.confirmed('start', { revision: ctx.state().revision }));
  expect(start).toBe(null);
  expect(ctx.c.written).toEqual(beforeStart.concat('START\n'));
  expect(ctx.state().workflow).toBe('running');
  note();
  return { written: ctx.c.written.slice(), chronology, at: ctx.now, seen, refusedAxis, refusedStart, start };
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
  removeAxisAFields(state);
  return JSON.stringify(state);
});

describe('lot L1 through L3: unchanged XYZ replay apart from the explicit A additions', () => {
  test('session normalisation preserves fingerprints, date-shaped names and bench times', () => {
    const state = {
      generation: '1234567890abcdef',
      revision: 'abcdef1234567890',
      fingerprint: '0123456789abcdef'.repeat(4),
      name: '2026-11-28T12:34:56.000Z.nc',
      statusObservedAt: 14500,
      control: { owner: { since: 10000 } },
      at: 1795869296000,
      since: 1795869296000,
      motion: {
        lastFrame: { revision: 'abcdef1234567890', at: 1795869296000, code: 'ETOUCH_FRAME_STALE' },
        lastJog: { at: 1795869296000 },
        frame: { since: 1795869296000 },
        jog: null
      }
    };
    expect(JSON.parse(normaliseSessionState(state))).toEqual({
      ...state,
      generation: 'random',
      revision: 'random',
      motion: {
        lastFrame: { revision: 'random', at: 0, code: 'ETOUCH_FRAME_STALE' },
        lastJog: { at: 0 },
        frame: { since: 0 },
        jog: null
      }
    });
    const changed = { ...state, fingerprint: 'fedcba9876543210'.repeat(4) };
    expect(normaliseSessionState(changed)).not.toBe(normaliseSessionState(state));
  });

  test('three values, four values at 0, four values that vary: the same bytes written, the same state told', async () => {
    const three = await session({});
    disposeAll();
    const zero = await session({ a: 0, wcoA: 0 });
    disposeAll();
    const turning = await session({ a: turningA(), wcoA: 3 });
    expect(three.written.length).toBeGreaterThan(4);
    expect(three.refusedAxis).toBe('Axe, sens ou pas invalide (pas : 0,01 / 0,1 / 1 / 10 / 25 / 50 / 100 mm).');
    // The start guards were really crossed: one refusal that is theirs, then a start accepted.
    expect(three.refusedStart).toBe('État machine trop ancien : attendre un rapport récent.');
    expect(three.start).toBe(null);
    expect(three.written[three.written.length - 1]).toBe('START\n');
    expect(zero).toEqual(three);
    expect(turning).toEqual(three);
    three.seen.forEach((text) => expect(text).not.toContain('axisA'));
  });

  test('with confirmed A: the same bytes, chronology and decisions, apart from the closed list of A fields', async () => {
    const three = await session({});
    disposeAll();
    const shown = await session({ config: ON, a: 30, wcoA: 3 });
    disposeAll();
    const zero = await session({ config: ON, a: 0, wcoA: 0 });
    [shown, zero].forEach((replay) => {
      expect({ ...replay, seen: withoutA(replay.seen) }).toStrictEqual(three);
    });
    // Available while reports come; unknown once they stop (the framing left without reports).
    expect(shown.seen.map((text) => JSON.parse(text).axisA.state)).toEqual(expect.arrayContaining(['available', 'unknown']));
    expect(JSON.parse(shown.seen[0]).axisA.state).toBe('available');
  });

  test.each(['unknown', 'turning'])('with %s A: only the explicit sequence refusals change, without a write or delay', async (mode) => {
    const baselineCtx = await setup({});
    await baselineCtx.load();
    const expected = removeAxisAFields(JSON.parse(normaliseSessionState(baselineCtx.state())));
    expect(expected.canFrame).toBe(true);
    expect(expected.canZeroZ).toBe(true);
    expect(expected.canBlockProbe).toBe(false);
    disposeAll();
    const ctx = await setup({ config: ON, ...(mode === 'turning' ? { a: turningA(), wcoA: 3 } : {}) });
    await ctx.load();
    const refusal = { code: 'ETOUCH_AXIS_A_SEQUENCE', params: {} };
    const message = 'Position A non confirmée : attendez deux rapports au repos avec A avant le palpage ou le cadrage.';
    expect(removeAxisAFields(JSON.parse(normaliseSessionState(ctx.state())))).toStrictEqual({
      ...expected,
      canFrame: false,
      frameReason: message,
      canZeroZ: false,
      zeroZReason: message,
      refusals: { ...expected.refusals, frame: refusal, zeroZ: refusal }
    });
    const before = { written: ctx.c.written.slice(), at: ctx.now };
    expect(await ctx.codeOf(ctx.frame())).toBe(refusal.code);
    expect(await ctx.codeOf(ctx.req('prepare', { operation: 'zeroZ', thickness: 10, search: 10 }))).toBe(refusal.code);
    expect(await ctx.codeOf(ctx.jog(1, 'A', 1))).toBe(mode === 'unknown' ? 'ETOUCH_AXIS_A_UNKNOWN' : 'ETOUCH_AXIS_A_REST');
    expect({ written: ctx.c.written.slice(), at: ctx.now }).toStrictEqual(before);
  });

  test('the program analysers give what they gave before lot L0', () => {
    expect(corpusDigests()).toEqual(baseline);
  });
});
