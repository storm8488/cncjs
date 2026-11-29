/* eslint-env jest */
import fs from 'fs';
import path from 'path';
import * as gcodeParser from 'gcode-parser';
import { analyzeProgram, checkProgram, programCheck, programLines } from '../program-check';
import { parseGrblSentLine, interpretedGrblLine } from '../../../lib/grbl-sent-line';
import { analyzeRotaryProgram } from '../rotary-program';
import { CORPUS, EXTRA, corpusFiles } from './support/axis-a-l0-digest';
import { INDEXING, WRAPPED, ROTARY_REFUSAL_CASES } from './support/axis-a-l4-cases';

const machine = (axisA = {}, settings = {}) => ({
  settings: { $20: '1', $133: '36000', $130: '400', $131: '400', $132: '80', $22: '1', $23: '0', ...settings },
  mpos: { x: -100, y: -100, z: -60 },
wpos: { x: 5, y: 5, z: -48 },
  homed: true,
reportUnits: 'mm',
modal: { units: 'G21', distance: 'G90', wcs: 'G54' },
  axisA: { enabled: true, offsetProven: true, mpos: -180, wco: -180, wcs: 'G54', ...axisA }
});

describe('L4 complete program contract, separate from XYZ travel', () => {
  test.each(ROTARY_REFUSAL_CASES)('%s is refused with its reason', (label, text, reason) => {
    const check = programCheck(text, machine());
    expect(check.rotaryRefusals).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'ETOUCH_START_ROTARY', reason, line: expect.any(Number) })]));
    const old = programCheck(text, { ...machine(), axisA: { enabled: false } });
    expect(check.verdict).toBe(old.verdict);
    expect(check.axes).toEqual(old.axes);
    expect(check.blocking).toEqual(old.blocking);
  });

  // Vectric rotary post: no G94, an A word on every pass.
  const vectric = (head) => {
    const lines = [...head, 'G0Z6.350', 'G0X0.000A0.000', 'S5000M3', 'G0Z3.175', 'G1Z-0.171F333.3'];
    for (let i = 1; i <= 60; i++) {
      lines.push(`G1A${(i * 0.459).toFixed(3)}Z-0.139`, 'G1X50.000Z-0.200F1000.0');
    }
    return lines.concat('G0Z6.350', 'M5', 'M2').join('\n');
  };

  test('a Vectric rotary file without G94 is accepted (the start proves G94 on the board)', () => {
    const check = programCheck(vectric(['T1', 'G17', 'G21', 'G90']), machine());
    expect(check.rotaryRefusals).toEqual([]);
    expect(check.rotaryProgram.contract).toBe('wrapped');
  });

  test('a file refused on many lines keeps the state snapshot small', () => {
    const check = programCheck(vectric(['G17', 'G90']), machine());
    expect(check.rotaryRefusals.length).toBe(20);
    expect(check.rotaryRefusalCount).toBeGreaterThan(20);
    expect(check.rotaryRefusals[0]).toEqual(expect.objectContaining({ code: 'ETOUCH_START_ROTARY', reason: 'units' }));
  });

  test.each([[INDEXING, 'indexing'], [WRAPPED, 'wrapped'], ['G21 G90 G94 G1 A90 F360', 'indexing']])('valid %s', (text, contract) => {
    const check = programCheck(text, machine());
    expect(check.rotaryRefusals).toEqual([]);
    expect(check.rotaryProgram.contract).toBe(contract);
    expect(check.info.filter((x) => x.code === 'ETOUCH_ROTARY_UNCHECKED')).toEqual([]);
  });

  test('wrapped range and first unwinding distance are raw values', () => {
    const check = programCheck('G21 G90 G94 G0 A0\nG1 X12.300 Z-1.250 A47.330 F1000.0', machine({ wco: -2000 }));
    expect(check.rotaryProgram).toMatchObject({ contract: 'wrapped', aMin: 0, aMax: 47.33, machineMin: -2000, machineMax: -1952.67, travel: 36000, wcs: 'G54', firstTurns: 1820 / 360 });
  });

  test.each([
    [-0.02, true], [-0.019, false], [-35999.98, true], [-35999.981, false]
  ])('target %s is admitted=%s at the raw 0.02 degree margin', (target, admitted) => {
    const check = programCheck('G21 G90 G94 G0 A' + target, machine({ wco: 0 }));
    expect(check.rotaryRefusals.some((r) => r.reason === 'range')).toBe(!admitted);
  });

  test.each([
    [{ offsetProven: false }, {}, 'offset'], [{ wco: null }, {}, 'offset'], [{ wcs: null }, {}, 'offset'],
    [{ mpos: 0.001 }, {}, 'initialRange'], [{ mpos: -36000.001 }, {}, 'initialRange'], [{ mpos: null }, {}, 'initialRange'],
    [{}, { $133: undefined }, 'travel'], [{}, { $133: 0 }, 'travel'], [{}, { $133: 'NaN' }, 'travel'], [{}, { $20: 0 }, 'softLimits']
  ])('missing proof or range %j / %j refuses %s', (axisA, settings, reason) => {
    const check = programCheck('G21 G90 G94 G0 A90', machine(axisA, settings));
    expect(check.rotaryRefusals.some((r) => r.reason === reason)).toBe(true);
  });

  test('the proven active G55 is accepted, another selection refused even before A', () => {
    expect(programCheck('G55\nG21 G90 G94 G0 A90', machine({ wcs: 'G55' })).rotaryRefusals).toEqual([]);
    expect(programCheck('G54\nG21 G90 G94 G0 A90', machine({ wcs: 'G55' })).rotaryRefusals).toEqual(expect.arrayContaining([expect.objectContaining({ line: 1, reason: 'wcs' })]));
  });

  test('A alone then XZA is wrapped; indexage keeps XYZ on its other lines', () => {
    expect(programCheck('G21 G90 G94 G0 A0\nG1 X12 Z-1 A47 F1000', machine()).rotaryProgram.contract).toBe('wrapped');
    expect(programCheck(INDEXING, machine()).rotaryProgram).toMatchObject({ yMin: 0, yMax: 10 });
  });

  test('the source is retained invisibly and L4 can be enabled after load', () => {
    const a = analyzeProgram(WRAPPED);
    expect(Object.keys(a)).not.toContain('rotaryAnalysis');
    expect(checkProgram(a, machine({ enabled: false }))).not.toHaveProperty('rotaryProgram');
    expect(checkProgram(a, machine()).rotaryProgram.contract).toBe('wrapped');
    expect(a.rotaryAnalysis).toBe(a.rotaryAnalysis);
  });

  test('small and large A files never get a supported timing model with A enabled', () => {
    const context = { axisA: { enabled: true }, settings: { $110: 1000, $111: 1000, $112: 500 }, overrides: { feed: 100, rapid: 100 } };
    [WRAPPED, WRAPPED.replace('M5', Array.from({ length: 2500 }, () => 'G1 X12.3 A47.33 F1000').join('\n') + '\nM5')].forEach((text) => {
      expect(analyzeProgram(text, context).timing.supported).toBe(false);
    });
  });

  test('no interpretation silently drops an invalid tail', () => {
    ['G0A1?', 'G0A1E2', 'G0A1.2.3', 'G0A--1'].forEach((line) => {
      expect(analyzeRotaryProgram('G21G90G94\n' + line).refusals.some((r) => ['syntax', 'unsupported'].includes(r.reason))).toBe(true);
    });
  });
});

describe('L4 shared stripping and disabled-setting corpus replay', () => {
  const files = corpusFiles().map((name) => [name, fs.readFileSync(path.join(CORPUS, name), 'utf8')])
    .concat(Object.keys(EXTRA).map((name) => [name, EXTRA[name].join('\n')]))
    .concat(ROTARY_REFUSAL_CASES.map(([name, text]) => [name, text]));
  test.each(files)('%s keeps the parser bytes and disabled results', (name, source) => {
    programLines(source).forEach((raw) => {
      const historical = gcodeParser.parseLine(raw, { flatten: true, lineMode: 'stripped' });
      const shared = parseGrblSentLine(raw);
      expect(shared).toEqual(historical);
      expect(interpretedGrblLine(shared.line)).toBe(historical.line.replace(/\s+/g, '').toUpperCase());
    });
    const absent = machine();
    delete absent.axisA;
    expect(programCheck(source, machine({ enabled: false }))).toEqual(programCheck(source, absent));
  });
});
