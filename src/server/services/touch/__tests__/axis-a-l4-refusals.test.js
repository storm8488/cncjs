/* eslint-env jest */
import { disposeAll } from './support/c1-bench';
import { board, CONFIG } from './support/axis-a-l4-bench';
import { ROTARY_REFUSAL_CASES } from './support/axis-a-l4-cases';

afterEach(disposeAll);

describe.each([false, true])('L4 real parser/service, travel override=%s', (override) => {
  const extra = override ? { override: 'travel' } : {};
  test.each(ROTARY_REFUSAL_CASES)('preparation refuses %s', async (name, program, reason) => {
    const b = await board({ program });
    const before = b.c.written.slice();
    const refused = await b.refused(b.prepare(extra));
    expect(refused).toMatchObject({ code: 'ETOUCH_START_ROTARY', line: expect.any(Number) });
    expect(b.state().programCheck.rotaryRefusals.some((r) => r.reason === reason)).toBe(true);
    expect(b.c.written).toEqual(before);
    expect(b.c.commands.some(([name]) => name === 'gcode:start')).toBe(false);
  });

  test.each(ROTARY_REFUSAL_CASES)('last start decision refuses %s', async (name, program, reason) => {
    // L0 historically allowed these programs. Enabling A after ticket preparation must
    // re-run every L4 rule at the last decision; an override cannot suppress any of them.
    const b = await board({ program, zero: false, config: { ...CONFIG, 'touch.axisA.enabled': false } });
    let ticket;
    if (override && ['expression obscuring A', 'variable without A', 'system behind comment'].includes(name)) {
      // D1 already forbids an override ticket for expressions/system commands. Keep that
      // earlier protection, then exercise the real last-start guard using an ordinary ticket.
      expect(await b.codeOf(b.prepare(extra))).toBe('ETOUCH_START_OVERRIDE_UNSAFE');
      ticket = await b.prepare();
    } else {
      ticket = await b.prepare(extra);
    }
    b.configure('touch.axisA.enabled', true);
    const before = b.c.written.slice();
    const refused = await b.refused(b.req('start', { nonce: ticket.nonce }));
    expect(refused).toMatchObject({ code: 'ETOUCH_START_ROTARY', line: expect.any(Number) });
    expect(b.state().programCheck.rotaryRefusals.some((r) => r.reason === reason)).toBe(true);
    expect(b.c.written).toEqual(before);
    expect(b.c.commands.some(([name]) => name === 'gcode:start')).toBe(false);
  });
});

test.each([false, true])('CNCjs %%wait keeps its earlier library refusal, A enabled=%s', async (enabled) => {
  const b = await board({ zero: enabled, config: { ...CONFIG, 'touch.axisA.enabled': enabled } });
  b.programs['directive.nc'] = '%wait\nG21 G90 G94 G0 A90';
  const before = b.c.written.slice();
  await expect(b.load('directive.nc')).rejects.toThrow('Les directives CNCjs % ne sont pas acceptées par cette bibliothèque.');
  expect(b.c.written).toEqual(before);
  expect(b.c.commands.some(([name]) => name === 'gcode:start')).toBe(false);
});

describe.each([false, true])('L4 dynamic range rechecked at both decisions, override=%s', (override) => {
  const extra = override ? { override: 'travel' } : {};
  test.each([[179.98, 0.001], [-35819.98, -0.001]])('the admitted 0.02 boundary A%s becomes refused at 0.019', async (target, shift) => {
    const b = await board({ program: 'G21 G90 G94 G1 A' + target + ' F360' });
    const ticket = await b.prepare(extra);
    b.wcoA += shift;
    b.rest({ wco: b.wco });
    const refusal = await b.refused(b.prepare(extra));
    expect(refusal).toMatchObject({ code: 'ETOUCH_START_ROTARY', reason: 'range' });
    expect(refusal.message).toContain('toute l’étendue du programme et un peu plus de 0,02° de marge. Appuyez ensuite sur « Zéro A ici »');
    expect(await b.refused(b.req('start', { nonce: ticket.nonce }))).toMatchObject({ code: 'ETOUCH_START_ROTARY', reason: 'range' });
    expect(b.c.written).not.toContain('START\n');
  });

  test.each([0.001, -36000.001])('initial machine A%s is refused at both decisions', async (position) => {
    const b = await board();
    const ticket = await b.prepare(extra);
    b.a = position;
    b.rest();
    expect(await b.refused(b.prepare(extra))).toMatchObject({ code: 'ETOUCH_START_ROTARY', reason: 'initialRange' });
    expect(await b.refused(b.req('start', { nonce: ticket.nonce }))).toMatchObject({ code: 'ETOUCH_START_ROTARY', reason: 'initialRange' });
    expect(b.c.written).not.toContain('START\n');
  });

  test.each([
    ['WCO A lost', (b) => b.rest({ wco: b.wco, wcoA: null }), 'offset'],
    ['travel becomes zero', (b) => b.say('$133=0'), 'travel']
  ])('%s is refused at both decisions', async (name, change, reason) => {
    const b = await board();
    const ticket = await b.prepare(extra);
    change(b);
    expect(await b.refused(b.prepare(extra))).toMatchObject({ code: 'ETOUCH_START_ROTARY', reason });
    expect(await b.refused(b.req('start', { nonce: ticket.nonce }))).toMatchObject({ code: 'ETOUCH_START_ROTARY', reason });
    expect(b.c.written).not.toContain('START\n');
  });
});
