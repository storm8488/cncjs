/* eslint-env jest */
import { setup, disposeAll, SETTINGS } from './support/c1-bench';

const CONFIG = { 'touch.axisA.enabled': true, 'touch.axisA.qualified103': 53.333 };
const SETTINGS_A = { ...SETTINGS, 103: 53.333, 113: 2000, 133: 36000 };
const board = (extra = {}) => setup({ config: CONFIG, settings: SETTINGS_A, a: -180, wcoA: 0, delayedSettings: true, ...extra });
const jog = (b, extra = {}) => b.req('motion', { operation: 'jog', axis: 'A', step: 1, direction: -1, ...extra });

afterEach(disposeAll);

describe('Astra 10: settings replies precede the controller publication by 250 ms', () => {
  test.each([
    [103, 800, 'ETOUCH_AXIS_A_SCALE'],
    [113, 100, 'ETOUCH_AXIS_A_FEED'],
    [133, 100, 'ETOUCH_AXIS_A_OUTSIDE'],
    [20, 0, 'ETOUCH_AXIS_A_LIMITS'],
    [13, 1, 'ETOUCH_AXIS_A_UNKNOWN']
  ])('$%s immediately replaces the old guard and stays effective after publication', async (name, value, code) => {
    const b = await board();
    expect(b.state().motion.canJogA).toBe(true);
    b.say('$' + name + '=' + value);
    expect(b.c.runner.settings.settings['$' + name]).toBe(String(value));
    expect(b.c.settings.settings['$' + name]).toBe(String(SETTINGS_A[name]));
    expect(await b.codeOf(jog(b, { feed: 720 }))).toBe(code);
    expect(b.c.written).toEqual([]);
    await b.tick(250);
    expect(b.c.settings.settings['$' + name]).toBe(String(value));
    expect(await b.codeOf(jog(b, { feed: 720 }))).toBe(name === 13
      ? 'Rapports en pouces ($13=1) ou réglage $13 inconnu : le déplacement réel exige $13=0.' : code);
    expect(b.c.written).toEqual([]);
  });

  test('a lower $113 caps the default feed before publication', async () => {
    const b = await board();
    b.say('$113=100');
    await jog(b);
    expect(b.c.written).toEqual(['$J=G91 G21 A-1 F100\n']);
  });

  test('$13=0 allows only fresh metric reports while the controller still stores inches', async () => {
    const b = await board({ settings: { ...SETTINGS_A, 13: 1 } });
    expect(b.state().axisA.state).toBe('unknown');
    b.say('$13=0');
    expect(b.c.settings.settings.$13).toBe('1');
    expect(b.state().axisA.state).toBe('unknown');
    b.rest({ wco: b.wco });
    expect(b.state().axisA).toMatchObject({ state: 'available', scale: 'qualified' });
    // The common XYZ guard may conservatively wait for its historical settings copy.
    await b.tick(250);
    await jog(b);
    expect(b.c.written).toEqual(['$J=G91 G21 A-1 F720\n']);
  });

  test.each([103, 113, 133, 20, 13])('an invalid $%s response cannot retain its old permission', async (name) => {
    const b = await board();
    b.say('$' + name + '=invalid');
    expect(await b.codeOf(jog(b))).toMatch(/^ETOUCH_AXIS_A_/);
    expect(b.c.written).toEqual([]);
  });

  test('a $13 write is no reading and reports during a unit disagreement cannot return later', async () => {
    const b = await board();
    const writeUnits = (value) => {
      const runner = b.c.runner;
      // Same optimistic update as GrblController.writeFilter; no settings reply.
      runner.settings = { ...runner.settings, settings: { ...runner.settings.settings, $13: value } };
    };
    writeUnits('1');
    expect(b.state().axisA.state).toBe('unknown');
    b.rest({ wco: b.wco });
    writeUnits('0');
    expect(b.state().axisA.state).toBe('unknown');
    expect(b.c.written).toEqual([]);
    b.say('$13=0');
    b.rest({ wco: b.wco });
    expect(b.state().axisA.state).toBe('available');
  });
});

describe('Astra 10: provenance before lazy Touch registration', () => {
  test('settings then banner then record: old settings cannot release A', async () => {
    const b = await board({ settingsBeforeRecord: true, restartBeforeRecord: true });
    expect(b.c.settings.settings.$103).toBe('53.333'); // CNCjs retains its historical cache.
    expect(b.state().axisA).toEqual({ state: 'unknown', scale: 'unqualified' });
    expect(await b.codeOf(jog(b))).toBe('ETOUCH_AXIS_A_UNKNOWN');
    expect(b.c.written).toEqual([]);
    b.say('$13=0');
    b.rest({ wco: b.wco });
    expect(b.state().axisA).toMatchObject({ state: 'available', scale: 'unqualified' });
    expect(await b.codeOf(jog(b))).toBe('ETOUCH_AXIS_A_SCALE');
    b.say('$103=53.333', '$113=2000', '$133=36000', '$20=1');
    await jog(b);
    expect(b.c.written).toEqual(['$J=G91 G21 A-1 F720\n']);
  });

  test('banner then settings then record: current readings need no reread', async () => {
    const b = await board({ settingsBeforeRecord: true });
    expect(b.state().axisA).toMatchObject({ state: 'available', scale: 'qualified' });
    await jog(b);
    expect(b.c.written).toEqual(['$J=G91 G21 A-1 F720\n']);
  });
});
