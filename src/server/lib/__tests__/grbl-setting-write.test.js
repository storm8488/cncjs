/* eslint-env jest */
import { hasGrblSettingWrite, createGrblSettingWriteObserver } from '../grbl-setting-write';

describe('grbl-setting-write: plain jogs are not setting writes', () => {
  const jogs = [
    '$J=G91 G21 A-1 F720',
    '$J=G91 G21 A0.1 F720\n',
    '$J=G91G21X-10F500',
    '$J=G91 G21 X10 Y-5.5 F3000\r\n',
    '$J=G90 G21 Z-1 F300\n$J=G91 G21 A+5 F720\n'
  ];
  test.each(jogs)('%j is not a setting write', (line) => {
    expect(hasGrblSettingWrite(line)).toBe(false);
  });

  test('a jog fed in fragments to the serial observer is not a setting write', () => {
    const observe = createGrblSettingWriteObserver();
    expect(observe('$J=G91 G2')).toBe(false);
    expect(observe('1 A-1 F720\n')).toBe(false);
    expect(observe('?')).toBe(false);
  });

  const writes = [
    '$103=10',
    '/$103=10',
    '((note)$103=10;)',
    '$1 0 3=10',
    '(note)$1=25',
    '$J=G91 A1 F720 ($103=10)',
    '$J=G91 A1 F720\n$103=10',
    '$J=G91 A1 F720;$103=10',
    '$rst=*',
    '$ R S T = $'
  ];
  test.each(writes)('%j is a setting write', (line) => {
    expect(hasGrblSettingWrite(line)).toBe(true);
  });

  test('a setting write after a jog in the same serial stream is still seen', () => {
    const observe = createGrblSettingWriteObserver();
    expect(observe('$J=G91 G21 A-1 F720\n')).toBe(false);
    expect(observe('$10')).toBe(false);
    expect(observe('3=10\n')).toBe(true);
  });
});
