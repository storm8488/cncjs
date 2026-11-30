/* eslint-env jest */
/* eslint-disable no-await-in-loop */
import { disposeAll } from './support/c1-bench';
import { board, INDEX, WRAPPED, BOARD, CONFIG } from './support/axis-a-l4-bench';

afterEach(disposeAll);

describe('L4 start conditions through the actual service, L2 zero and Grbl parser', () => {
  test.each([INDEX, WRAPPED, 'G21 G90 G94 G1 A90 F360'])('valid contract starts and has no duration: %s', async (program) => {
    const b = await board({ program });
    await b.start();
    expect(b.c.workflow.state).toBe('running');
    expect(b.state().axisA.aLost).toBe(false);
    expect(b.state().jobProgress.durationSeconds).toBe(null);
    expect(b.state().jobProgress.remainingSeconds).toBe(null);
  });

  const cases = [
    ['A missing', (b) => b.rep('Idle', { a: null }), 'ETOUCH_START_ROTARY'],
    ['only one still report', (b) => {
 b.rep('Run'); b.rep('Idle', { a: -179 });
}, 'ETOUCH_AXIS_A_REST'],
    ['scale changed', (b) => b.say('$103=50'), 'ETOUCH_AXIS_A_SCALE'],
    ['$13 inches', (b) => b.say('$13=1'), 'ETOUCH_START_ROTARY'],
    ['$1 not held', (b) => b.say('$1=25'), 'ETOUCH_START_ROTARY_HOLD'],
    ['holds removed', (b) => b.configure('touch.axisA.holds', false), 'ETOUCH_START_ROTARY_HOLD'],
    ['qualified103 changed', (b) => b.configure('touch.axisA.qualified103', 52), 'ETOUCH_AXIS_A_SCALE'],
    ['$113 invalid', (b) => b.say('$113=0'), 'ETOUCH_START_ROTARY_REFERENCE'],
    ['$133 changed', (b) => b.say('$133=35999'), 'ETOUCH_START_ROTARY_REFERENCE'],
    ['$20 off', (b) => b.say('$20=0'), 'ETOUCH_START_ROTARY'],
    ['modal inches', (b) => b.say('[GC:G0 G54 G17 G20 G90 G94 M5 M9 T0 F0 S0]', 'ok'), 'ETOUCH_START_ROTARY_MODAL'],
    ['modal inverse time', (b) => b.say('[GC:G0 G54 G17 G21 G90 G93 M5 M9 T0 F0 S0]', 'ok'), 'ETOUCH_START_ROTARY_MODAL'],
    ['modal read in Run', (b) => {
 b.rep('Run'); b.gc(); b.rep('Idle'); b.rep('Idle');
}, 'ETOUCH_START_ROTARY_MODAL'],
    ['console setting write', (b) => b.service.socketCommand('TEST', false, '$1=25'), 'ETOUCH_START_ROTARY'],
    ['A loss then restoration', (b) => {
 b.rep('Idle', { a: null }); b.rest({ wco: b.wco });
}, 'ETOUCH_START_ROTARY_REFERENCE']
  ];
  test.each(cases)('%s refuses prepare and confirmed start without board start', async (name, change, code) => {
    for (const override of [false, true]) {
      const b = await board();
      const ticket = await b.prepare(override ? { override: 'travel' } : {});
      change(b);
      expect(await b.codeOf(b.prepare(override ? { override: 'travel' } : {}))).toBe(code);
      // A refused preparation does not replace the previous ticket.
      expect(await b.codeOf(b.req('start', { nonce: ticket.nonce }))).toBe(code);
      expect(b.c.written).not.toContain('START\n');
    }
  });

  test('a zero before the first $1=255 reading is not a held session reference', async () => {
    const b = await board({ settings: { ...BOARD, 1: 25 } });
    expect(b.state().motion.angularReferenceA).toBe(true);
    b.say('$1=255');
    expect(await b.codeOf(b.prepare())).toBe('ETOUCH_START_ROTARY_REFERENCE');
    await b.zero();
    await b.start();
  });

  test('the actual tablet configuration without holds refuses A but still allows the L2 zero', async () => {
    const b = await board({ config: { ...CONFIG, 'touch.axisA.holds': undefined } });
    expect(b.state().motion.angularReferenceA).toBe(true);
    expect(await b.codeOf(b.prepare())).toBe('ETOUCH_START_ROTARY_HOLD');
    b.configure('touch.axisA.holds', true);
    expect(await b.codeOf(b.prepare())).toBe('ETOUCH_START_ROTARY_REFERENCE');
    await b.zero();
    await b.start();
  });

  test('an identical $$ reread preserves reference and permits start', async () => {
    const b = await board();
    Object.keys(BOARD).forEach((n) => b.say('$' + n + '=' + BOARD[n]));
    expect(b.state().motion.angularReferenceA).toBe(true);
    await b.start();
  });

  test('a report arriving after an unserviced 1 second gap loses the reference at rest', async () => {
    const b = await board();
    b.now += 1001;
    b.rest({ wco: b.wco });
    expect(await b.codeOf(b.prepare())).toBe('ETOUCH_START_ROTARY_REFERENCE');
  });

  test.each([
    [179.98, true], [179.981, false], [-35819.98, true], [-35819.981, false]
  ])('raw angular boundary A%s with WCO -180: allowed=%s', async (target, allowed) => {
    const b = await board({ program: 'G21 G90 G94 G1 A' + target + ' F360' });
    if (allowed) {
      await b.start();
      expect(b.c.written).toContain('START\n');
    } else {
      expect(await b.codeOf(b.prepare())).toBe('ETOUCH_START_ROTARY');
    }
  });

  test('initial A outside its assumed machine course is refused', async () => {
    const b = await board();
    const ticket = await b.prepare();
    b.a = 0.001;
    b.rest();
    expect(await b.codeOf(b.prepare())).toBe('ETOUCH_START_ROTARY');
    expect(await b.codeOf(b.req('start', { nonce: ticket.nonce }))).toBe('ETOUCH_START_ROTARY');
  });

  test.each([[179.98, -179.999], [-35819.98, -180.001]])('a confirmed boundary A%s is rechecked against the raw WCO at start', async (target, wcoA) => {
    for (const override of [false, true]) {
      const b = await board({ program: 'G21 G90 G94 G1 A' + target + ' F360' });
      const extra = override ? { override: 'travel' } : {};
      const ticket = await b.prepare(extra);
      b.wcoA = wcoA;
      b.rest({ wco: b.wco });
      expect(b.state().programCheck.rotaryRefusals.some((r) => r.reason === 'range')).toBe(true);
      expect(await b.codeOf(b.prepare(extra))).toBe('ETOUCH_START_ROTARY');
      expect(await b.codeOf(b.req('start', { nonce: ticket.nonce }))).toBe('ETOUCH_START_ROTARY');
      expect(b.c.written).not.toContain('START\n');
    }
  });

  test('losing the L2 offset proof refuses both decisions', async () => {
    const b = await board();
    const ticket = await b.prepare();
    b.service.socketCommand('TEST', false);
    expect(await b.codeOf(b.prepare())).toBe('ETOUCH_START_ROTARY');
    expect(await b.codeOf(b.req('start', { nonce: ticket.nonce }))).toBe('ETOUCH_START_ROTARY');
  });

  test.each(['check', 'resumePlan', 'load'])('%s is refused during running and paused A', async (action) => {
    const b = await board();
    await b.start();
    for (const state of ['running', 'paused']) {
      b.c.workflow.state = state;
      b.rep(state === 'running' ? 'Run' : 'Hold:0');
      expect(await b.codeOf(b.req(action, { file: 'box.nc', line: 6 }))).toBe('ETOUCH_ROTARY_ANALYSIS');
    }
  });

  test.each(['check', 'resumePlan', 'load'])('%s rechecks after reading if an A program started during the read', async (action) => {
    const b = await board();
    const program = b.programs['box.nc'];
    Object.defineProperty(b.programs, 'race.nc', { get: () => {
      if (b.c.workflow.state === 'idle') {
        b.c.workflow.state = 'running';
        b.c.workflow.emit('start');
        b.rep('Run');
      }
      return program;
    } });
    expect(await b.codeOf(b.req(action, { file: 'race.nc', line: 6 }))).toBe('ETOUCH_ROTARY_ANALYSIS');
    expect(b.c.commands.filter((cmd) => cmd[0] === 'gcode:load')).toHaveLength(1);
  });

  test('modal information must be recent even if all positions remain fresh', async () => {
    const b = await board();
    const ticket = await b.prepare();
    await b.tick(2600, () => b.rep('Idle', { wco: b.wco }));
    expect(await b.codeOf(b.prepare())).toBe('ETOUCH_START_ROTARY_MODAL');
    expect(await b.codeOf(b.req('start', { nonce: ticket.nonce }))).toBe('ETOUCH_START_ROTARY_MODAL');
  });
});
