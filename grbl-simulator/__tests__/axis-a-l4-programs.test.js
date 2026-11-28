/* eslint-env jest */
/* eslint-disable no-await-in-loop */
// L4 end to end: the actual Touch service, GrblController, Sender and GrblRunner.
// Only SerialConnection is replaced, by an in-memory wire to grbl-simulator.
// No port, socket, machine, or synthetic controller lifecycle is used.
import { EventEmitter } from 'events';
import GrblController from '../../src/server/controllers/Grbl/GrblController';
import { createService } from '../../src/server/services/touch/job-service';
import { createControl } from '../../src/server/services/touch/control';
import { fingerprint } from '../../src/server/services/touch/program-identity';

const GrblSimulator = require('../grbl-simulator');
const OP = { kind: 'touch', id: 'l4-simulator', label: 'Banc L4', user: 'test' };
const INDEX = [
  'G21 G90 G94 G54', 'G0 X0 Y0 Z5', 'G1 A30 F600',
  'G1 X10 Z-1 F1000', 'G0 Z5', 'G1 A60 F600',
  'G1 X20 Z-1 F1000', 'G0 Z5', 'M30'
].join('\n');
const WRAPPED = [
  'G21 G90 G94 G54', 'G0 X0 Y0 Z5',
  'G1 X12.300 Z-1.250 A47.330 F1000.0',
  'X20.000 Z-1.000 A90.000', 'G0 Z5', 'M30'
].join('\n');

describe('L4 programs through the real controller and simulator', () => {
  let sim;
  let c;
  let service;
  let written;
  let received;
  let history;
  let closed;

  const tick = async (ms = 50) => {
    for (let t = 0; t < ms; t += 10) {
      jest.advanceTimersByTime(10);
      for (let i = 0; i < 8; i += 1) await Promise.resolve();
    }
  };
  const until = async (fn, ms = 10000) => {
    for (let t = 0; t < ms; t += 50) {
      if (fn()) return true;
      await tick(50);
    }
    return !!fn();
  };
  const state = () => service.list()[0];
  const req = (action, extra = {}) => service.action({
    port: 'L4-SIM', generation: state().generation, transportId: 'l4', action, ...extra
  }, OP);
  const complete = async (promise, ms = 10000) => {
    let result;
    promise.then((value) => { result = { value }; }, (error) => { result = { error }; });
    expect(await until(() => result, ms)).toBe(true);
    if (result.error) throw result.error;
    return result.value;
  };
  const confirmed = async (operation) => {
    const ticket = await req('prepare', { operation, revision: state().revision });
    return complete(req(operation, { nonce: ticket.nonce }));
  };

  const ready = async (program, wcs = 'G54') => {
    jest.useFakeTimers();
    jest.setSystemTime(10000);
    sim = new GrblSimulator({ profile: 'lunyee', axisA: true, homingMs: 1200 });
    sim.settings[1] = 255;
    sim.machinePosition.a = -180;
    sim.workCoordinateOffsets.G54 = { x: 100, y: 100, z: -20, a: -180 };
    if (wcs === 'G55') {
      sim.workCoordinateOffsets.G55 = { x: 100, y: 100, z: -20, a: -180 };
      sim.workCoordinateOffsets.G54.a = -100;
    }
    c = new GrblController({ io: null }, { port: 'L4-SIM', baudrate: 115200, rtscts: false });
    written = [];
    received = [];
    history = [];
    closed = false;
    const parse = (text) => {
      if (!text || closed) return;
      String(text).split(/\r?\n/).filter(Boolean).forEach((line) => {
        received.push(line);
        c.runner.parse(line);
      });
    };
    // A response arrives after the write has returned, as on a serial transport.
    const reply = (text) => setTimeout(() => parse(text), 1);
    sim.on('data', reply);
    c.connection = {
      isOpen: true,
      write: (data) => {
        written.push(data);
        if (['?', '!', '~', '\x18', '\x85'].includes(data)) {
          reply(sim.processRealtimeCommand(data));
        } else {
          String(data).split(/\r?\n/).filter(Boolean).forEach((line) => sim.processLineAsync(line, reply));
        }
      }
    };
    const config = Object.assign(new EventEmitter(), { get: (key) => ({
      'touch.motion.enabled': true, 'touch.axisA.enabled': true,
      'touch.axisA.qualified103': 53.333, 'touch.axisA.holds': true,
      events: [], macros: []
    }[key]) });
    const file = { text: program, fingerprint: fingerprint(Buffer.from(program)), size: program.length, mtimeMs: 1 };
    service = createService({ get: () => ({ 'L4-SIM': c }) }, config, () => Date.now(), {
      control: createControl({ now: () => Date.now(), elapsed: () => Date.now() }),
      history: { record: (e) => history.push(e) },
      files: { readProgram: () => Promise.resolve(file), fingerprintOf: () => Promise.resolve(file) }
    });
    service.list();
    service.openTransport('l4', OP);
    parse(sim.getStartupMessage());
    await tick(1000);
    await confirmed('home');
    expect(await until(() => state().homed && state().workOffset.state === 'proven')).toBe(true);
    // Homing leaves XYZ at machine zero; move inside the safe workspace before zeroing A.
    c.command('gcode', 'G0 X0 Y0 Z5');
    expect(await until(() => sim.machineState === 'Run')).toBe(true);
    expect(await until(() => sim.machineState === 'Idle')).toBe(true);
    if (wcs !== 'G54') c.command('gcode', wcs);
    await tick(600);
    expect(await until(() => state().motion.canSetOriginA)).toBe(true);
    await confirmed('set-origin-a');
    expect(state().motion.angularReferenceA).toBe(true);
    await req('load', { file: 'l4.nc' });
    expect(state().programCheck.rotaryRefusals || []).toEqual([]);
    expect(state().canStart).toBe(true);
  };

  afterEach(() => {
    closed = true;
    if (service) service.dispose();
    if (c) c.destroy();
    if (sim) sim.stopPlannerExecutor();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test.each(['write', 'writeln'].flatMap((route) => ['/$103=10', '((note)$103=10;)'].map((line) => [route, line])))('%s: %s requires $$ and a new A zero before a program can start', async (route, line) => {
    await ready(INDEX);
    const mark = written.length;
    const bytes = line + (route === 'writeln' ? '\n' : '');
    let atWrite;
    const write = c.connection.write;
    c.connection.write = (data) => {
      if (data === bytes) {
        const snapshot = state();
        atWrite = { scale: snapshot.axisA.scale, reference: snapshot.motion.angularReferenceA };
      }
      write(data);
    };
    c[route](line);
    await tick(600);
    await complete(req('verifyOffset'));
    expect(await until(() => state().workOffset.state === 'proven')).toBe(true);
    // Exercise the bypass reported in avis 19: a fresh D2 proof, then zero and start,
    // with no settings read. The simulator's interpretation of these bytes is irrelevant.
    const zeroError = await confirmed('set-origin-a').then(() => null, (err) => err);
    const startError = await confirmed('start').then(() => null, (err) => err);
    expect({ zeroAccepted: zeroError === null, startAccepted: startError === null })
      .toEqual({ zeroAccepted: false, startAccepted: false });
    expect(atWrite).toEqual({ scale: 'unqualified', reference: false });
    expect(state().axisA.scale).toBe('unqualified');
    expect(state().motion.angularReferenceA).toBe(false);
    expect(c.workflow.state).toBe('idle');
    expect(written.slice(mark)).toContain(bytes);
    expect(written.slice(mark)).not.toContain('$$\n');
    expect(written.slice(mark).some((data) => INDEX.split('\n').includes(data.trim()))).toBe(false);

    await req('readSettings');
    expect(await until(() => state().axisA.scale === 'qualified')).toBe(true);
    expect(written.slice(mark)).toContain('$$\n');
    await complete(req('verifyOffset'));
    expect(await until(() => state().workOffset.state === 'proven')).toBe(true);
    await expect(confirmed('start')).rejects.toMatchObject({ code: 'ETOUCH_START_ROTARY_REFERENCE' });
    expect(state().motion.angularReferenceA).toBe(false);
    await confirmed('set-origin-a');
    expect(state().motion.angularReferenceA).toBe(true);
    await confirmed('start');
    expect(c.workflow.state).toBe('running');
    expect(written.slice(mark)).toContain(INDEX.split('\n')[0] + '\n');
  });

  test.each([
    ['indexing', INDEX, { x: 120, y: 100, z: -15, a: -120 }, 'G54'],
    ['wrapped Aspire shape', WRAPPED, { x: 120, y: 100, z: -15, a: -90 }, 'G54'],
    ['G55 wrapped then M30 returning to G54', WRAPPED.replace('G54', 'G55'), { x: 120, y: 100, z: -15, a: -90 }, 'G55']
  ])('%s: start, pause, resume, normal M30 and exact program bytes', async (name, program, expected, wcs) => {
    await ready(program, wcs);
    const mark = written.length;
    await confirmed('start');
    expect(await until(() => sim.machineState === 'Run' && sim.motionState.endPosition.a !== sim.motionState.startPosition.a)).toBe(true);
    await req('pause');
    expect(await until(() => sim.machineState === 'Hold')).toBe(true);
    const held = sim.getCurrentPosition();
    await tick(600);
    expect(sim.getCurrentPosition()).toEqual(held);
    expect(state().canResume).toBe(true);
    await confirmed('resume');
    expect(await until(() => c.workflow.state === 'idle', 20000)).toBe(true);
    expect(sim.machineState).toBe('Idle');
    Object.keys(expected).forEach((axis) => expect(sim.machinePosition[axis]).toBeCloseTo(expected[axis], 3));
    const sentProgram = written.slice(mark).filter((line) => program.split('\n').some((source) => line === source + '\n'));
    expect(sentProgram).toEqual(program.split('\n').map((line) => line + '\n'));
    expect(written.slice(mark)).toContain('!');
    expect(written.slice(mark)).toContain('~');
    expect(received.some((line) => /^(error:|ALARM:)/.test(line))).toBe(false);
    expect(state().axisA.aLost).toBe(false);
    if (wcs === 'G55') {
      expect(sim.activeWCS).toBe('G54');
      expect(received.some((line) => /WCO:100.000,100.000,-20.000,-100.000/.test(line))).toBe(true);
    }
  });

  test.each([['indexing', INDEX], ['wrapped', WRAPPED]])('%s: Stop interrupts the real planner after pause and resume', async (name, program) => {
    await ready(program);
    await confirmed('start');
    expect(await until(() => sim.machineState === 'Run' && sim.motionState.endPosition.a !== sim.motionState.startPosition.a)).toBe(true);
    await req('pause');
    await tick(300);
    await confirmed('resume');
    expect(await until(() => sim.machineState === 'Run' && c.runner.state.status.activeState === 'Run')).toBe(true);
    const beforeStop = written.length;
    await req('stop');
    expect(written.slice(beforeStop)[0]).toBe('!');
    expect(await until(() => written.slice(beforeStop).includes('\x18'))).toBe(true);
    await tick(1000);
    expect(c.workflow.state).toBe('idle');
    expect(['Idle', 'Alarm']).toContain(sim.machineState);
    const stopped = { ...sim.machinePosition };
    await tick(2000);
    expect(sim.machinePosition).toEqual(stopped);
    expect(history.some((entry) => entry.event === 'stop')).toBe(true);
  });

  test('expired Hold confirmation stops the real controller synchronously without a report or a supervisor tick', async () => {
    await ready(INDEX);
    await confirmed('start');
    expect(await until(() => sim.machineState === 'Run' && sim.motionState.endPosition.a !== sim.motionState.startPosition.a)).toBe(true);
    await req('pause');
    expect(await until(() => c.runner.state.status.activeState === 'Hold')).toBe(true);
    c.runner.parse(sim.generateStatusReport().trim());
    const ticket = await req('prepare', { operation: 'resume', revision: state().revision });
    const generation = state().generation;
    const mark = written.length;
    const commands = jest.spyOn(c, 'command');
    const stopEvents = [];
    c.workflow.on('stop', () => stopEvents.push(written.length));
    // Only wall-clock time changes. No timer, status reply or fake workflow transition runs.
    jest.setSystemTime(Date.now() + 1001);
    await expect(service.action({ port: 'L4-SIM', generation, transportId: 'l4', action: 'resume', nonce: ticket.nonce }, OP))
      .rejects.toMatchObject({ code: 'ETOUCH_START_ROTARY_LOST' });
    expect(written.slice(mark)[0]).toBe('!');
    expect(written.slice(mark)).not.toContain('~');
    expect(commands.mock.calls.slice(0, 2).map(([command]) => command)).toEqual(['feedhold', 'gcode:stop']);
    expect(stopEvents).toEqual([mark + 1]);
    expect(c.workflow.state).toBe('idle');
    expect(state().axisA.aLost).toBe(true);
    c.runner.parse(sim.generateStatusReport().trim());
    expect(state().axisA.aLost).toBe(true);
    await expect(req('prepare', { operation: 'resume', revision: state().revision })).rejects.toMatchObject({ code: 'ETOUCH_START_ROTARY_LOST' });
    commands.mockRestore();
  });

  test.each(['sender after ok', 'feeder command', 'direct realtime write', 'gcode:resume', 'gcode:start', 'feeder:start'])('%s checks freshness at the real serial write boundary', async (path) => {
    const program = ['G21 G90 G94 G54', 'G0 X0 Y0 Z5']
      .concat(Array.from({ length: 40 }, (_, i) => 'G1 A' + (i + 1) + ' F360'), ['M30']).join('\n');
    await ready(program);
    await confirmed('start');
    if (path === 'gcode:resume' || path === 'feeder:start') {
      await req('pause');
      expect(await until(() => c.runner.state.status.activeState === 'Hold')).toBe(true);
    }
    c.runner.parse(sim.generateStatusReport().trim());
    expect(c.sender.state.sent).toBeLessThan(c.sender.state.total);
    const mark = written.length;
    jest.setSystemTime(Date.now() + 1001);
    if (path === 'sender after ok') {
      // The real parser's ok handler requests the next Sender line, without any timer.
      c.runner.parse('ok');
    } else if (path === 'feeder command') {
      c.command('gcode', 'G1 A80 F360');
    } else if (path === 'direct realtime write') {
      c.write('~');
    } else {
      c.command(path);
    }
    expect(written.slice(mark)[0]).toBe('!');
    expect(written.slice(mark)).not.toContain('~');
    expect(written.slice(mark).some((line) => /^G1/.test(line))).toBe(false);
    expect(c.workflow.state).toBe('idle');
    const senderState = () => ({
      sent: c.sender.state.sent,
      received: c.sender.state.received,
      queue: [...c.sender.sp.queue],
      dataLength: c.sender.sp.dataLength,
      line: c.sender.sp.line
    });
    const afterRefusal = senderState();
    const snapshot = c.sender.toJSON();
    const afterWrites = written.slice(mark);
    // No list(), status report or timer may clean up the Sender before the late ok.
    c.runner.parse('ok');
    const stopped = { sent: 0, received: 0, queue: [], dataLength: 0, line: '' };
    expect([afterRefusal, senderState()]).toEqual([stopped, stopped]);
    expect(c.sender.toJSON()).toEqual(snapshot);
    expect(c.workflow.state).toBe('idle');
    expect(written.slice(mark)).toEqual(afterWrites);
    if (path === 'sender after ok') expect(afterWrites).toEqual(['!']);
    expect(state().axisA.aLost).toBe(true);
  });

  test('disposing the service detaches its serial guard from the real controller', async () => {
    await ready(INDEX);
    await confirmed('start');
    service.dispose();
    const mark = written.length;
    jest.setSystemTime(Date.now() + 1001);
    c.write('~');
    expect(written.slice(mark)).toEqual(['~']);
  });

  test('expiry clears queued feeder commands before a late ok can release the second line', async () => {
    await ready(INDEX);
    await confirmed('start');
    c.runner.parse(sim.generateStatusReport().trim());
    const mark = written.length;
    jest.setSystemTime(Date.now() + 1001);
    c.command('gcode', ['G1 A80 F360', 'G1 A90 F360']);
    // Do not call list()/state() or run any timer before the subsequent parser callback.
    c.runner.parse('ok');
    expect(written.slice(mark)[0]).toBe('!');
    expect(written.slice(mark)).not.toContain('G1 A80 F360\n');
    expect(written.slice(mark)).not.toContain('G1 A90 F360\n');
    expect(c.feeder.toJSON().queue).toBe(0);
    expect(c.workflow.state).toBe('idle');
    expect(state().axisA.aLost).toBe(true);
  });

  test('a start event callback cannot age out the proof and then start the real workflow', async () => {
    await ready(INDEX);
    c.runner.parse(sim.generateStatusReport().trim());
    const trigger = c.event.trigger.bind(c.event);
    const event = jest.spyOn(c.event, 'trigger').mockImplementation((name, ...args) => {
      trigger(name, ...args);
      if (name === 'gcode:start') jest.setSystemTime(Date.now() + 1001);
    });
    const mark = written.length;
    c.command('gcode:start');
    expect(c.workflow.state).toBe('idle');
    expect(written.slice(mark)).toEqual([]);
    event.mockRestore();
  });
});
