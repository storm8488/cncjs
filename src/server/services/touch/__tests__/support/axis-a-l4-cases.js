// Shared by the real service's two-decision tests and the analyzer tests.
export const INDEXING = 'G21 G90 G94 G54\nG0 X0 Y0 Z5\nG1 A90 F360\nG1 X12.3 Z-1.25 F1000\nG0 Z5\nG0 A-90\nG1 Y10 F1000\nM5\nM30';
export const WRAPPED = 'G21 G90 G94 G54\nG0 Y0\nG0 X0 Z5 A0\nG1 X12.300 Z-1.250 A47.330 F1000.0\nG1 A90\nG0 Z5\nM5\nM30';
const withA = (line) => 'G21 G90 G94\nG0 X0 Y0 Z5\n' + line + '\nG0 A90';
export const ROTARY_REFUSAL_CASES = [
  ['expression obscuring A', 'G0 X[\'(\'.length] A90', 'expression'],
  ['variable without A', 'G0 X#1', 'expression'],
  ['raw expression in comment', '(note [1+1])\nG0 X1', 'expression'],
  ['directive without A', '%', 'directive'],
  ['B behind comment', 'B(note)90', 'axis'],
  ['C without A', 'G0 C90', 'axis'],
  ['G28 behind comment', 'G2(note)8', 'home'],
  ['G28 spaced', 'G 2 8', 'wordSpace'],
  ['G28.1', 'G28.1', 'home'],
  ['G30', 'G30', 'home'],
  ['G30.1', 'G30.1', 'home'],
  ['system behind comment', '(note)$H', 'system'],
  ['word digits separated', 'G0 X-1 00', 'wordSpace'],
  ['word number separated', 'G0 X -100', 'wordSpace'],
  ['bad grammar', withA('G0 X1?'), 'syntax'],
  ['nonfinite number', withA('G0 A' + '9'.repeat(310)), 'syntax'],
  ['duplicate parameter', withA('G0 X1 X2'), 'duplicate'],
  ['duplicate G group', withA('G0 G1 X1 F100'), 'modal'],
  ['duplicate M group', withA('M3 M5'), 'modal'],
  ['first G1 missing F', 'G21 G90 G94\nG1 A90', 'feed'],
  ['first modal G1 missing F', 'G21 G90 G94 G1\nF100\nA90', 'feed'],
  ['later nonpositive F', withA('G1 X1 F0'), 'feed'],
  ['negative F', withA('F-1'), 'feed'],
  ['motion not set before Z', 'G21 G90 G94\nZ-5\nG0 A90', 'motion'],
  ['motion not set before A', 'G21 G90 G94\nA90', 'motion'],
  ['units not set', 'G90 G94 G0 A90', 'units'],
  ['distance not set', 'G21 G94 G0 A90', 'distance'],
  ['Y and A', withA('G0 Y0 A90'), 'yWithA'],
  ['wrapped Y after first A', 'G21 G90 G94\nG0 A0\nG0 Y0\nG1 X12.3 Z-1.25 A47.33 F1000', 'yAfterA'],
  ['other coordinate system', withA('G55'), 'wcs'],
  ['command after M30', withA('M30'), 'afterEnd'],
  ['command after M2 same line', withA('M2 G0 X1'), 'afterEnd'],
  ...['G2 I200 J0', 'G2 X10 I5 J0', 'G3 X10 I5 J0', 'G18', 'G19', 'G20', 'G38.2 Z-1 F100', 'G38.3 Z-1 F100', 'G38.4 Z-1 F100', 'G38.5 Z-1 F100', 'G53 G0 X0', 'G80', 'G91', 'G93', 'G10 L20 P1 X0', 'G92 X0', 'G92.1', 'G92.2', 'G92.3', 'G4 P1', 'G40', 'G49', 'M0', 'M1', 'M6', 'M7', 'M99', 'Q1'].map((line) => [line, withA(line), 'unsupported'])
];
