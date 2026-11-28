/* eslint-env jest */
import * as gcodeParser from 'gcode-parser';
import GrblController from '../../../controllers/Grbl/GrblController';
import { createController } from '../../../controllers/__tests__/helpers/createController';
import { analyzeRotaryProgram } from '../rotary-program';
import { programLines } from '../program-check';
import { disposeAll } from './support/c1-bench';
import { board, CONFIG, INDEX } from './support/axis-a-l4-bench';

const SEPARATORS = [
  ['CR', '\r'], ['FF', '\f'], ['VT', '\v'], ['NUL', '\x00'], ['TAB', '\t'],
  ['BEL', '\x07'], ['BS', '\x08'], ['ESC', '\x1b'], ['DEL', '\x7f'],
  ['C1', '\x80'], ['NEL', '\x85'], ['C1 end', '\x9f'],
  ['line separator', '\u2028'], ['paragraph separator', '\u2029']
];

afterEach(disposeAll);

describe.each(['prepare', 'start'])('L4 refuses hidden block boundaries at %s', (decision) => {
  test.each(SEPARATORS)('%s cannot smuggle modal setup after an A move', async (name, separator) => {
    const program = 'G0A90' + separator + 'G21G90G94';
    const b = await board({ program, zero: decision === 'prepare', config: { ...CONFIG, 'touch.axisA.enabled': decision === 'prepare' } });
    let ticket;
    if (decision === 'start') {
      ticket = await b.prepare();
      b.configure('touch.axisA.enabled', true);
    }
    const before = b.c.written.slice();
    const refusal = await b.refused(decision === 'prepare' ? b.prepare() : b.req('start', { nonce: ticket.nonce }));
    expect(refusal).toMatchObject({ code: 'ETOUCH_START_ROTARY', reason: 'syntax' });
    expect(b.c.written).toEqual(before);
    expect(b.c.commands.some(([command]) => command === 'gcode:start')).toBe(false);
  });
});

test.each(SEPARATORS)('%s is refused even in a comment or an otherwise blank line', (name, separator) => {
  const sources = ['(note' + separator + ')\n' + INDEX, separator + '\n' + INDEX];
  // A lone CR is the allowed terminator of a Windows blank line.
  if (separator === '\r') {
    sources[1] = '\r\r\n' + INDEX;
  }
  sources.forEach((source) => {
    expect(analyzeRotaryProgram(source).refusals).toEqual(expect.arrayContaining([expect.objectContaining({ reason: 'syntax' })]));
  });
});

test.each([['LF', '\n'], ['Windows CRLF', '\r\n']])('%s program stays admissible and keeps historical serial bytes', async (name, newline) => {
  const program = INDEX.split('\n').join(newline) + newline;
  const b = await board({ program });
  await b.start();
  expect(b.c.commands.some(([command]) => command === 'gcode:start')).toBe(true);
  expect(analyzeRotaryProgram(program).refusals).toEqual([]);

  const { controller, writes } = createController(GrblController);
  clearInterval(controller.queryTimer);
  try {
    // Historical controller behavior trims each sender line, then uses this exact parser.
    const expected = programLines(program).map((raw) => gcodeParser.parseLine(raw.trim(), { flatten: true, lineMode: 'stripped' }).line + '\n');
    controller.sender.load('separators.nc', program);
    controller.command('gcode:start');
    for (let i = 0; i < 100 && controller.sender.state.received < controller.sender.state.total; i++) {
      controller.runner.parse('ok');
    }
    expect(controller.sender.state.received).toBe(controller.sender.state.total);
    expect(writes.map((write) => write.data)).toEqual(expected);
  } finally {
    controller.destroy();
  }
});
