/* eslint-env jest */
// Avis 17: use the real Grbl parser, service, D2 proof and L2 transaction.
import { EventEmitter } from 'events';
import GrblController from '../../../controllers/Grbl/GrblController';
import { createController } from '../../../controllers/__tests__/helpers/createController';
import controllerConfig from '../../configstore';
import { createService } from '../job-service';
import { disposeAll, gcLine } from './support/c1-bench';
import { board, BOARD, CONFIG } from './support/axis-a-l4-bench';

afterEach(disposeAll);

const prove = async (b) => {
  await b.req('verifyOffset');
  b.gc();
  await b.quiet(400, 'Idle', { wco: b.wco });
  expect(b.state().workOffset.state).toBe('proven');
};

const reread = async (b) => {
  const mark = b.c.written.length;
  await b.req('readSettings');
  expect(b.c.written.slice(mark)).toContain('$$\n');
  Object.keys(BOARD).forEach((key) => b.say('$' + key + '=' + BOARD[key]));
  b.ok();
  await b.quiet(100, 'Idle', { wco: b.wco });
};

const ambiguousWrites = [
  '/$103=10', '((note)$103=10;)', '/((note)$n0=g91;)',
  '(note $103=10)', '; $rst=*', '$j=g91 a1 f60', '$J=G91 A1 F60 ($1=25)',
  '(note) $ $ ; $1=25', '$\n=', '$\r=', '$\x18='
];

describe('L4 console settings writes require both a fresh $$ reading and a new A zero', () => {
  test.each([
    '$1 0 3=10', '(note)$1=25', '$ R S T = $', '$RST=#', '$RST=*',
    '$N0=G91', '(note)$ n 1 = G90', '$I=build', '$AUX/setting=1',
    '$$\r(note)$1=25', '; $103=10\n(note)$1=25', '$1=25',
    ...ambiguousWrites, '$RST', '/((note)$ r s t;)'
  ])('%s cannot recover through a new offset proof and zero alone', async (line) => {
    const b = await board();
    b.service.socketCommand('TEST', false, line);
    await prove(b);
    const zeroWithoutRead = await b.codeOf(b.zero());
    // Before the fix, the obfuscated writes allow this very preparation and start.
    expect(await b.codeOf(b.prepare())).not.toBe(null);
    expect(zeroWithoutRead).not.toBe(null);
    expect(b.state().motion.angularReferenceA).toBe(false);
    expect(b.c.written).not.toContain('START\n');

    await reread(b);
    await prove(b);
    expect(await b.codeOf(b.prepare())).toBe('ETOUCH_START_ROTARY_REFERENCE');
    expect(b.state().motion.angularReferenceA).toBe(false);
    await b.zero();
    await b.start();
    expect(b.c.written).toContain('START\n');
  });

  test.each(['$$', '$G', '$#', '$I', '$N', '(note)', '; note', '= before $'])('%s has no potential settings write', async (line) => {
    const b = await board();
    b.service.socketCommand('TEST', false, line);
    await prove(b);
    await b.zero();
    await b.start();
    expect(b.c.written).toContain('START\n');
  });

  // A plain jog (Touch's own XYZ jogs and A steps, CNCjs jogs) is not a settings write:
  // it must not erase the settings evidence or the A zero acquired just before.
  test.each(['$J=G91 G21 A-1 F720', '$J=G91G21X-10F500', '$J=G91 G21 X10 Y-5.5 F3000'])('%s after the A zero keeps the reference', async (line) => {
    const b = await board();
    await prove(b);
    await b.zero();
    expect(b.state().motion.angularReferenceA).toBe(true);
    b.service.socketCommand('TEST', false, line);
    expect(b.state().motion.angularReferenceA).toBe(true);
    // The console write still asks for a new offset proof (historical D2 rule), but
    // neither a $$ re-read nor a new A zero.
    await prove(b);
    expect(b.state().motion.angularReferenceA).toBe(true);
    await b.start();
    expect(b.c.written).toContain('START\n');
  });
});

describe('L4 settings invalidation before the real controller emission', () => {
  let c;
  let service;
  let atWrite;
  const state = () => service.list()[0];
  const ready = () => {
    jest.useFakeTimers();
    ({ controller: c } = createController(GrblController));
    clearInterval(c.queryTimer);
    c.ready = true;
    c.initialized = true;
    Object.defineProperty(c, 'state', { get: () => c.runner.state });
    Object.defineProperty(c, 'settings', { get: () => c.runner.settings });
    Object.keys(BOARD).forEach((key) => c.runner.parse('$' + key + '=' + BOARD[key]));
    const config = Object.assign(new EventEmitter(), { get: (key) => ({ ...CONFIG, events: [], macros: [] }[key]) });
    service = createService({ get: () => ({ '/dev/null': c }) }, config, () => 10000);
    service.list();
    c.runner.parse(gcLine());
    c.runner.parse('ok');
    c.runner.parse('<Idle|MPos:-100,-100,-60,-180|WCO:-105,-105,-12,-180|FS:0,0>');
    c.runner.parse('<Idle|MPos:-100,-100,-60,-180|WCO:-105,-105,-12,-180|FS:0,0>');
    expect(state().axisA.scale).toBe('qualified');
    atWrite = [];
    c.connection.write = (data) => atWrite.push({ data, scale: state().axisA.scale });
  };
  afterEach(() => {
    if (service) {
      service.dispose();
    }
    if (c) {
      c.destroy();
    }
    service = null;
    c = null;
    jest.restoreAllMocks();
  });

  const routes = ['write', 'writeln', 'gcode', 'gcode-array', 'macro'];
  const writes = ['$1 0 3=10', '(note)$1=25', '$ r s t = *', '$n0=G91', '$I=build'];
  test.each(routes.flatMap((route) => writes.map((line) => [route, line])))('%s: %s is invalidated at the serial sink', (route, line) => {
    ready();
    if (route === 'write' || route === 'writeln') {
      c[route](line);
    } else if (route === 'macro') {
      jest.spyOn(controllerConfig, 'get').mockImplementation((key, fallback) => (key === 'macros' ? [{ id: 'settings-write', content: line }] : fallback));
      c.command('macro:run', 'settings-write');
    } else {
      c.command('gcode', route === 'gcode-array' ? [line] : line);
    }
    expect(atWrite).toHaveLength(1);
    expect(atWrite[0].scale).toBe('unqualified');
    expect(state().axisA.scale).toBe('unqualified');
  });

  test.each(routes.flatMap((route) => ambiguousWrites.map((line) => [route, line])))('%s: ambiguous raw input %s invalidates even if later stripped', (route, line) => {
    ready();
    if (route === 'write' || route === 'writeln') {
      c[route](line);
      expect(atWrite).toEqual([{ data: line + (route === 'writeln' ? '\n' : ''), scale: 'unqualified' }]);
    } else if (route === 'macro') {
      jest.spyOn(controllerConfig, 'get').mockImplementation((key, fallback) => (key === 'macros' ? [{ id: 'ambiguous-write', content: line }] : fallback));
      c.command('macro:run', 'ambiguous-write');
    } else {
      c.command('gcode', route === 'gcode-array' ? [line] : line);
    }
    // The Feeder may strip the whole line, but no emitted byte precedes invalidation.
    expect(atWrite.every((entry) => entry.scale === 'unqualified')).toBe(true);
    expect(state().axisA.scale).toBe('unqualified');
    expect(state().motion.angularReferenceA).toBe(false);
  });

  test.each(['$$', '$I', '$N', '(note)', '; note', '= before $'])('%s keeps settings through the raw controller path', (line) => {
    ready();
    c.writeln(line);
    expect(atWrite).toEqual([{ data: line + '\n', scale: 'qualified' }]);
    expect(state().axisA.scale).toBe('qualified');
  });

  test.each([
    [['$1 ', '0 3=10\n']],
    [['(note)$N', '0=G91\n']],
    [['$ R', ' S T = *\n']],
    [['(note)$', 'I=build\n']],
    [['$1', '?', '!', '~', '\x91', '\x85', '0\0 3=10\n']],
    [['; note\r$1 ', '0 3=10\n']],
    [['/$1', '03=10\n']], [['((note)$103', '=10;)\n']],
    [['$J', '=G91 A1 F60 ($1=25)\n']], [['; note $103', '=10\n']]
  ])('fragmented raw writes %j invalidate before the final fragment is sent', (parts) => {
    ready();
    parts.slice(0, -1).forEach((part) => c.write(part));
    expect(state().axisA.scale).toBe('qualified');
    c.write(parts[parts.length - 1]);
    expect(atWrite.map((entry) => entry.data)).toEqual(parts);
    expect(atWrite[atWrite.length - 1].scale).toBe('unqualified');
    expect(state().axisA.scale).toBe('unqualified');
  });

  test.each([
    [['$', '$\n']], [['(note)$', 'G\n']], [['$1 ', '\x18', '0 3=10\n']],
    [['$1\n', '0 3=10\n']], [['$1\r', '0 3=10\n']]
  ])('fragmented queries and reset boundaries %j preserve settings', (parts) => {
    ready();
    parts.forEach((part) => c.write(part));
    expect(atWrite.map((entry) => entry.data)).toEqual(parts);
    expect(atWrite.every((entry) => entry.scale === 'qualified')).toBe(true);
    expect(state().axisA.scale).toBe('qualified');
  });

  test('an oversized unterminated raw block invalidates conservatively with bounded buffering', () => {
    ready();
    const fragment = '(' + 'x'.repeat(1024);
    c.write(fragment);
    expect(atWrite).toEqual([{ data: fragment, scale: 'unqualified' }]);
  });

  test.each(['(note', ';note'])('a startup banner discards an unterminated raw comment %s before requalification', (partial) => {
    ready();
    c.write(partial);
    c.runner.parse('Grbl 1.1h [\'$\' for help]');
    Object.keys(BOARD).forEach((key) => c.runner.parse('$' + key + '=' + BOARD[key]));
    c.initialized = true;
    // No fresh $G yet: do not let D2 emit a newline and incidentally empty the old buffer.
    c.runner.parse('<Idle|MPos:-100,-100,-60,-180|WCO:-105,-105,-12,-180|FS:0,0>');
    c.runner.parse('<Idle|MPos:-100,-100,-60,-180|WCO:-105,-105,-12,-180|FS:0,0>');
    expect(state().axisA.scale).toBe('qualified');
    atWrite = [];
    c.write('$103=10\n');
    expect(atWrite).toEqual([{ data: '$103=10\n', scale: 'unqualified' }]);
    expect(state().axisA.scale).toBe('unqualified');
  });
});
