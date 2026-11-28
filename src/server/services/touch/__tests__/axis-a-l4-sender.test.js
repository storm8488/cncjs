/* eslint-env jest */
import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import * as gcodeParser from 'gcode-parser';
import GrblController from '../../../controllers/Grbl/GrblController';
import { createController } from '../../../controllers/__tests__/helpers/createController';
import { TOOL_CHANGE_POLICY_SEND_M6_COMMANDS } from '../../../controllers/constants';
import config from '../../configstore';
import translateExpression from '../../../lib/translate-expression';
import { parseGrblSentLine } from '../../../lib/grbl-sent-line';
import { programLines } from '../program-check';
import { createService } from '../job-service';
import { CORPUS, corpusFiles, EXTRA } from './support/axis-a-l0-digest';
import { INDEXING, WRAPPED } from './support/axis-a-l4-cases';

const controllers = [];
const setup = () => {
  jest.spyOn(config, 'get').mockImplementation((key, fallback) => (key === 'tool.toolChangePolicy' ? TOOL_CHANGE_POLICY_SEND_M6_COMMANDS : fallback));
  const result = createController(GrblController);
  clearInterval(result.controller.queryTimer);
  controllers.push(result.controller);
  return result;
};
afterEach(() => {
  controllers.splice(0).forEach((controller) => controller.destroy());
  jest.restoreAllMocks();
});

describe('L4 controller replay: shared stripper preserves every historical byte', () => {
  test.each([undefined, false])('A enabled=%s registers no serial guard and preserves ordinary streaming', (enabled) => {
    const { controller, writes } = setup();
    const values = { 'touch.axisA.enabled': enabled };
    const settings = Object.assign(new EventEmitter(), { get: (key) => values[key] });
    const service = createService({ get: () => ({ '/dev/null': controller }) }, settings);
    try {
      service.list();
      expect(controller.writeGuards.size).toBe(0);
      const mark = writes.length;
      controller.sender.load('xyz.nc', 'G0 X0\nG0 Y0\nM30');
      controller.command('gcode:start');
      for (let i = 0; i < 3; i++) {
        controller.runner.parse('ok');
      }
      expect(writes.slice(mark).map(write => write.data)).toEqual(['G0 X0\n', 'G0 Y0\n', 'M30\n']);
      expect(controller.sender.state.sent).toBe(3);
      expect(controller.sender.state.received).toBe(3);
      expect(controller.sender.sp.queue).toEqual([]);
      expect(controller.sender.sp.dataLength).toBe(0);
      expect(controller.writeGuards.size).toBe(0);

      // Enabling A on an already observed controller must still install its guard.
      values['touch.axisA.enabled'] = true;
      settings.emit('change');
      expect(controller.writeGuards.size).toBe(1);
      values['touch.axisA.enabled'] = enabled;
      settings.emit('change');
      expect(controller.writeGuards.size).toBe(0);
      values['touch.axisA.enabled'] = true;
      settings.emit('change');
      expect(controller.writeGuards.size).toBe(1);
    } finally {
      service.dispose();
    }
    expect(controller.writeGuards.size).toBe(0);
  });

  const files = corpusFiles().map((name) => [name, fs.readFileSync(path.join(CORPUS, name), 'utf8')])
    .concat(Object.keys(EXTRA).map((name) => [name, EXTRA[name].join('\n')]))
    .concat([
      ['indexing', INDEXING], ['wrapped', WRAPPED],
      ['comment/spacing counterexamples', 'G0 X[\'(\'.length] A90\nG2(note)8\nG 2 8\nB(note)90\n(note)$H\nG0 X-1 00\nG2 I200 J0']
    ]);
  test.each(files)('%s through the real controller sender filter', (name, source) => {
    const { controller } = setup();
    const context = controller.populateContext({});
    programLines(source).forEach((raw) => {
      // Directives take a separate pre-existing controller branch before the stripper.
      // The unchanged GrblController suite covers their effects; library loading refuses them.
      if (/^\s*%/.test(raw)) {
 return;
}
      const translated = translateExpression(raw.trim(), context);
      const historical = gcodeParser.parseLine(translated, { flatten: true, lineMode: 'stripped' }).line;
      expect(parseGrblSentLine(translated).line).toBe(historical);
      expect(controller.sender.dataFilter(raw, {})).toBe(historical);
    });
  });

  test.each([INDEXING, WRAPPED])('accepted program reaches the serial sink byte-for-byte', (program) => {
    const { controller, writes } = setup();
    const expected = programLines(program).map((line) => parseGrblSentLine(line).line).filter(Boolean).map((line) => line + '\n');
    controller.sender.load('l4.nc', program);
    controller.command('gcode:start');
    for (let i = 0; i < 100 && controller.sender.state.received < controller.sender.state.total; i++) {
      controller.runner.parse('ok');
    }
    expect(controller.sender.state.received).toBe(controller.sender.state.total);
    expect(writes.map((w) => w.data)).toEqual(expected);
  });
});
