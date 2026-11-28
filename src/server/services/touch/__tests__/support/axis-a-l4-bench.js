/* eslint-env jest */
import { setup, SETTINGS } from './c1-bench';

export const INDEX = 'G21 G90 G94\nG0 X5 Y5 Z-1\nG1 A90 F360\nG1 X10 F1000\nM30';
export const WRAPPED = 'G21 G90 G94\nG0 Y5\nG1 X12.300 Z-1.250 A47.330 F1000.0\nG1 X20 A90\nM30';
export const CONFIG = { 'touch.axisA.enabled': true, 'touch.axisA.qualified103': 53.333, 'touch.axisA.holds': true };
export const BOARD = { ...SETTINGS, 1: 255, 103: 53.333, 113: 2000, 133: 36000 };

// Every proof is acquired through the real Grbl parser, D2 transaction and L2 zero service.
export const board = async ({ program = INDEX, zero = true, ...options } = {}) => {
  const b = await setup({ realD2: true, a: -180, wcoA: -10, config: CONFIG, settings: BOARD, ...options });
  b.values = { ...CONFIG, ...(options.config || {}) };
  const get = b.config.get;
  b.config.get = (key) => (Object.prototype.hasOwnProperty.call(b.values, key) ? b.values[key] : get(key));
  b.configure = (key, value) => {
    b.values[key] = value;
    b.config.emit('change');
  };
  b.storedA = -10;
  b.active = 'G54';
  b.onLine = (line) => {
    if (line === '$#') {
      b.say('[' + b.active + ':' + b.stored.concat(b.storedA).join(',') + ']', '[G92:0,0,0,0]', '[TLO:0]', 'ok');
    } else if (/^G10 L20 P[1-6] A0$/.test(line)) {
      b.storedA = b.a;
      b.wcoA = b.a;
      b.ok();
    }
  };
  const command = b.c.command;
  b.c.command = (name, ...args) => {
    command(name, ...args);
    if (name === 'gcode:stop') {
      b.c.workflow.state = 'idle';
      b.c.workflow.emit('stop');
    } else if (name === 'gcode:pause') {
      b.c.written.push('!');
      b.c.workflow.state = 'paused';
      b.c.workflow.emit('pause');
    } else if (name === 'gcode:resume') {
      b.c.written.push('~');
      b.c.workflow.state = 'running';
      b.c.workflow.emit('resume');
    }
  };
  await b.quiet(300, 'Idle', { wco: b.wco });
  b.zero = async () => {
    const ticket = await b.req('prepare', { operation: 'set-origin-a' });
    const result = b.req('set-origin-a', { nonce: ticket.nonce });
    await b.quiet(400, 'Idle', { wco: b.wco });
    await result;
  };
  if (zero) {
 await b.zero();
}
  b.programs['l4.nc'] = program;
  await b.load('l4.nc');
  b.prepare = (extra = {}) => b.req('prepare', { operation: 'start', revision: b.state().revision, ...extra });
  b.start = async () => {
    const ticket = await b.prepare();
    await b.req('start', { nonce: ticket.nonce });
    b.rep('Run');
  };
  return b;
};
