/* eslint-env jest */
/* eslint-disable no-await-in-loop */
import { board, BOARD, CONFIG } from './support/axis-a-l4-bench';
import { disposeAll } from './support/c1-bench';

afterEach(disposeAll);
const LOST = 'ETOUCH_START_ROTARY_LOST';
const ANALYSIS = 'ETOUCH_ROTARY_ANALYSIS';
const losses = [
  ['three-value report', (b, state) => b.rep(state, { a: null })],
  ['invalid fourth position', (b, state) => b.say('<' + state + '|MPos:-100,-100,-60,bad|FS:0,0>')],
  ['overflowed fourth position', (b, state) => b.say('<' + state + '|MPos:-100,-100,-60,' + '9'.repeat(310) + '|FS:0,0>')],
  ['startup banner', (b) => b.say('Grbl 1.1h [\'$\' for help]')],
  ['alarm line', (b) => b.say('ALARM:1')],
  ['alarm status', (b) => b.rep('Alarm')],
  ['changed $1', (b) => b.say('$1=25')],
  ['changed $103', (b) => b.say('$103=800')],
  ['changed $113', (b) => b.say('$113=1000')],
  ['changed $13', (b) => b.say('$13=1')],
  ['changed $20', (b) => b.say('$20=0')],
  ['changed $133', (b) => b.say('$133=400')],
  ['holds removed', (b) => b.configure('touch.axisA.holds', undefined)],
  ['qualification changed', (b) => b.configure('touch.axisA.qualified103', 800)],
  ['WCO A changed beyond 0.01', (b, state) => b.rep(state, { wco: b.wco, wcoA: -179.989 })],
  ['WCO present without A', (b, state) => b.rep(state, { wco: b.wco, wcoA: null })],
  ['invalid WCO A', (b, state) => b.say('<' + state + '|MPos:-100,-100,-60,-180|FS:0,0|WCO:-105,-105,-12,bad>')],
  ['overflowed WCO A', (b, state) => b.say('<' + state + '|MPos:-100,-100,-60,-180|FS:0,0|WCO:-105,-105,-12,' + '9'.repeat(310) + '>')],
  ['silence over 1 second', (b) => b.tick(1050)]
];

const running = async (paused = false) => {
  const b = await board();
  await b.start();
  if (paused) {
    await b.req('pause');
    b.rep('Hold:0', { wco: b.wco });
  }
  expect(b.state().axisA.aLost).toBe(false);
  return b;
};
const restore = (b) => {
  Object.keys(CONFIG).forEach((key) => b.configure(key, CONFIG[key]));
  Object.keys(BOARD).forEach((key) => b.say('$' + key + '=' + BOARD[key]));
  b.rest({ wco: b.wco });
};

describe.each([['running', false, 'Run'], ['paused', true, 'Hold:0']])('L4 latched watch while %s', (label, paused, status) => {
  test.each(losses)('%s sends ! before stop, latches aLost and cannot be restored into resume', async (reason, lose) => {
    const b = await running(paused);
    const mark = b.c.commands.length;
    const writes = b.c.written.length;
    await lose(b, status);
    expect(b.state().axisA.aLost).toBe(true);
    expect(b.c.written[writes]).toBe('!');
    expect(b.c.commands.slice(mark, mark + 2).map(([command]) => command)).toEqual(['feedhold', 'gcode:stop']);
    expect(b.c.workflow.state).toBe('idle');
    expect(b.history.filter((entry) => entry.event === 'rotary-lost')).toHaveLength(1);
    expect(await b.codeOf(b.req('prepare', { operation: 'resume', revision: b.state().revision }))).toBe(LOST);
    restore(b);
    await b.tick(50);
    expect(b.state().axisA.aLost).toBe(true);
    expect(await b.codeOf(b.req('prepare', { operation: 'resume', revision: b.state().revision }))).toBe(LOST);
    expect(b.c.written.slice(writes)).not.toContain('~');
    expect(b.history.filter((entry) => entry.event === 'rotary-lost')).toHaveLength(1);
  });

  test('missing WCO fields and matching WCO in Run/Hold preserve the captured proof', async () => {
    const b = await running(paused);
    const mark = b.c.written.length;
    await b.tick(1500, (t) => b.rep(status, t % 200 === 0 ? { wco: b.wco } : {}));
    expect(b.state().axisA.aLost).toBe(false);
    expect(b.c.written.slice(mark)).not.toContain('!');
    if (paused) {
      expect(b.state().axisA.rested).toBe(false);
      const ticket = await b.req('prepare', { operation: 'resume', revision: b.state().revision });
      await b.req('resume', { nonce: ticket.nonce });
      expect(b.c.written.at(-1)).toBe('~');
    }
  });

  test.each(['check', 'load', 'resumePlan'])('%s is suspended, including requests for a three-axis file', async (action) => {
    const b = await running(paused);
    const mark = b.c.written.length;
    expect(await b.codeOf(b.req(action, { file: 'box.nc', line: 5 }))).toBe(ANALYSIS);
    expect(b.c.written).toHaveLength(mark);
    expect(b.state().axisA.aLost).toBe(false);
  });

  test('removing enabled does not detach the existing watch', async () => {
    const b = await running(paused);
    b.configure('touch.axisA.enabled', false);
    const mark = b.c.written.length;
    b.rep(status, { a: null });
    expect(b.c.written[mark]).toBe('!');
    expect(b.c.workflow.state).toBe('idle');
    b.configure('touch.axisA.enabled', true);
    restore(b);
    expect(b.state().axisA.aLost).toBe(true);
    expect(await b.codeOf(b.req('prepare', { operation: 'resume', revision: b.state().revision }))).toBe(LOST);
  });
});

describe('L4 synchronous expiry before an outgoing command', () => {
  test.each(['no timer serviced', 'timers serviced through 1000 ms'])('%s: confirmation at 1001 ms cannot resume without a new report', async (timing) => {
    const b = await running(true);
    const ticket = await b.req('prepare', { operation: 'resume', revision: b.state().revision });
    const mark = b.c.commands.length;
    const writes = b.c.written.length;
    if (timing === 'timers serviced through 1000 ms') {
      await b.tick(1000);
      b.now += 1;
    } else {
      b.now += 1001;
    }
    // No injected report: the confirmation itself must close the delayed-supervisor window.
    expect(await b.codeOf(b.req('resume', { nonce: ticket.nonce }))).toBe(LOST);
    expect(b.state().axisA.aLost).toBe(true);
    expect(b.c.written[writes]).toBe('!');
    expect(b.c.written.slice(writes)).not.toContain('~');
    expect(b.c.commands.slice(mark, mark + 2).map(([command]) => command)).toEqual(['feedhold', 'gcode:stop']);
  });

  test.each([1000, 1001])('preparation also refuses a %s ms old Hold report without running a timer', async (age) => {
    const b = await running(true);
    const revision = b.state().revision;
    b.now += age;
    expect(await b.codeOf(b.req('prepare', { operation: 'resume', revision }))).toBe(LOST);
    expect(b.state().axisA.aLost).toBe(true);
    expect(b.c.written).not.toContain('~');
  });

  test.each(['prepare', 'confirmation', 'after file reread'])('start %s refuses a 1100 ms old report before gcode:start', async (stage) => {
    const b = await board();
    const revision = b.state().revision;
    const ticket = stage === 'prepare' ? null : await b.prepare();
    if (stage === 'after file reread') {
      const program = b.programs['l4.nc'];
      Object.defineProperty(b.programs, 'l4.nc', { get: () => {
        b.now += 1100;
        return program;
      } });
    } else {
      b.now += 1100;
    }
    const result = await b.codeOf(stage === 'prepare' ? b.req('prepare', { operation: 'start', revision }) : b.req('start', { nonce: ticket.nonce }));
    expect(result).not.toBe(null);
    expect(b.c.commands.some(([command]) => command === 'gcode:start')).toBe(false);
    expect(b.c.written).not.toContain('START\n');
    expect(b.state().axisA.aLost).not.toBe(true);
  });

  test.each(['feed', 'spindle', 'rapid'])('%s override cannot bypass the expired active watch', async (kind) => {
    const b = await running();
    const mark = b.c.commands.length;
    b.now += 1001;
    expect(await b.codeOf(b.req('override', { kind, value: kind === 'rapid' ? 25 : 10 }))).toBe(LOST);
    expect(b.state().axisA.aLost).toBe(true);
    expect(b.c.commands.slice(mark).some(([command]) => command === kind + 'Override')).toBe(false);
    expect(b.c.commands.slice(mark, mark + 2).map(([command]) => command)).toEqual(['feedhold', 'gcode:stop']);
  });

  test('a still fresh report at 999 ms permits the confirmed Hold resume', async () => {
    const b = await running(true);
    const ticket = await b.req('prepare', { operation: 'resume', revision: b.state().revision });
    b.now += 999;
    await b.req('resume', { nonce: ticket.nonce });
    expect(b.state().axisA.aLost).toBe(false);
    expect(b.c.written.at(-1)).toBe('~');
  });

  test.each([false, true])('a late report still latches the loss before restoring freshness, paused=%s', async (paused) => {
    const b = await running(paused);
    const mark = b.c.commands.length;
    b.now += 1001;
    b.rep(paused ? 'Hold:0' : 'Run');
    expect(b.state().axisA.aLost).toBe(true);
    expect(b.c.commands.slice(mark, mark + 2).map(([command]) => command)).toEqual(['feedhold', 'gcode:stop']);
  });
});

describe('L4 terminal state and reset of the latch', () => {
  test.each(['M2', 'M30', 'M2.0', 'M30.0', 'M+2', 'M+30.000', 'M02.', 'm030.000'])('G55 program ending with %s accepts the normal return of WCO G54', async (end) => {
    const b = await board();
    b.active = 'G55';
    b.gc('M5', { wcs: 'G55' });
    b.gc('M5', { wcs: 'G55' });
    await b.tick(300, () => b.rep('Idle', { wco: b.wco }));
    const zero = await b.req('prepare', { operation: 'set-origin-a' });
    const applied = b.req('set-origin-a', { nonce: zero.nonce });
    await b.tick(400, () => b.rep('Idle', { wco: b.wco }));
    await applied;
    b.programs['l4.nc'] = 'G21 G90 G94 G55\nG1 A90 F360\n' + end;
    await b.load('l4.nc');
    await b.start();
    const mark = b.c.written.length;
    b.c.sender.emit('data', end);
    b.gc('M5', { wcs: 'G54' });
    b.rep('Idle', { wco: b.wco, wcoA: -100 });
    b.c.sender.emit('end');
    b.c.command('gcode:stop');
    expect(b.state().axisA.aLost).toBe(false);
    expect(b.c.written.slice(mark)).not.toContain('!');
  });

  test('M30 only retires WCO comparison; a three-value report still stops before workflow stop', async () => {
    const b = await running();
    b.c.sender.emit('data', 'M30');
    b.rep('Run', { wco: b.wco, wcoA: -100 });
    expect(b.state().axisA.aLost).toBe(false);
    b.rep('Run', { a: null });
    expect(b.state().axisA.aLost).toBe(true);
    expect(b.c.commands.slice(-2).map(([command]) => command)).toEqual(['feedhold', 'gcode:stop']);
  });

  test.each(['three values', 'silence'])('sender.end before workflow.stop retains the %s watch', async (loss) => {
    const b = await running();
    b.c.sender.emit('data', 'M30');
    b.c.sender.emit('end');
    expect(b.c.workflow.state).toBe('running');
    expect(b.state().axisA.aLost).toBe(false);
    expect(b.history.some((entry) => entry.event === 'finish')).toBe(false);
    if (loss === 'silence') {
      await b.tick(1050);
    } else {
      b.rep('Idle', { a: null });
    }
    expect(b.state().axisA.aLost).toBe(true);
    expect(b.c.written).toContain('!');
    expect(b.history.some((entry) => entry.event === 'finish')).toBe(false);
  });

  test('normal M30 and workflow stop disarm before offset invalidation; subsequent missing A is not program loss', async () => {
    const b = await running();
    const mark = b.c.written.length;
    b.c.sender.emit('data', 'M30');
    b.rep('Idle', { wco: b.wco, wcoA: -100 });
    b.c.sender.emit('end');
    b.c.command('gcode:stop');
    b.rep('Idle', { a: null });
    await b.tick(1050);
    expect(b.state().axisA.aLost).toBe(false);
    expect(b.c.written.slice(mark)).not.toContain('!');
    expect(b.history.some((entry) => entry.event === 'rotary-lost')).toBe(false);
  });

  test.each(['l4.nc', 'box.nc'])('fresh reports and a new successful zero keep aLost until the next valid start (%s)', async (file) => {
    const b = await running();
    b.rep('Run', { a: null });
    b.rep('Hold:0');
    await b.tick(50);
    // Simulated reset acknowledgement starts a new settings generation.
    b.say('Grbl 1.1h [\'$\' for help]');
    restore(b);
    b.rep('Home'); b.rep('Idle', { wco: b.wco }); b.rest({ wco: b.wco });
    await b.quiet(400, 'Idle', { wco: b.wco });
    await b.zero();
    expect(b.state().axisA.aLost).toBe(true);
    await b.load(file);
    await b.start();
    expect(b.state().axisA.aLost).toBe(false);
  });
});
