/* eslint-env jest */
import fs from 'fs';
import path from 'path';
import Sender, {
  SP_TYPE_SEND_RESPONSE,
  SP_TYPE_CHAR_COUNTING
} from '../Sender';

describe('Sender', () => {
  describe.each([
    ['send-response', SP_TYPE_SEND_RESPONSE],
    ['character-counting', SP_TYPE_CHAR_COUNTING]
  ])('aborted %s emission', (name, type) => {
    beforeEach(() => {
      jest.useFakeTimers('modern');
      jest.setSystemTime(new Date('2026-11-28T10:00:00Z'));
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    test('rewinds a refused line and exits the active next without changing its stopped state', () => {
      const sender = new Sender(type, { bufferSize: 8 });
      const written = [];
      const end = jest.fn();
      sender.load('abort.nc', 'G1 X1\nG1 X2\nG1 X3');
      sender.on('data', (line) => written.push(line));
      sender.on('end', end);
      expect(sender.next()).toBe(true);
      expect(written).toEqual(['G1 X1\n']);

      jest.setSystemTime(Date.now() + 1001);
      expect(sender.ack()).toBe(true);
      let stopped;
      sender.once('data', () => {
        // The write guard stops the workflow synchronously, before returning false.
        sender.rewind();
        sender.abort();
        stopped = sender.toJSON();
      });

      expect(sender.next()).toBe(false);
      expect(written).toEqual(['G1 X1\n', 'G1 X2\n']);
      expect(sender.toJSON()).toEqual(stopped);
      expect(sender.state).toMatchObject({ sent: 0, received: 0, hold: false });
      if (type === SP_TYPE_CHAR_COUNTING) {
        expect(sender.sp.queue).toEqual([]);
        expect(sender.sp.dataLength).toBe(0);
        expect(sender.sp.line).toBe('');
      }
      expect(end).not.toHaveBeenCalled();
      expect(sender.ack()).toBe(false);
      expect(sender.toJSON()).toEqual(stopped);

      // Cancellation belongs to the interrupted passage, not a later explicit start.
      expect(sender.next()).toBe(true);
      expect(written).toEqual(['G1 X1\n', 'G1 X2\n', 'G1 X1\n']);
      expect(sender.state).toMatchObject({ sent: 1, received: 0 });
    });

    test('a reentrant next cannot revive the aborted outer passage or consume its new queue', () => {
      const sender = new Sender(type, { bufferSize: 8 });
      const written = [];
      const end = jest.fn();
      sender.load('restart.nc', 'G1 X1\nG1 X2\nG1 X3');
      sender.on('data', (line) => written.push(line));
      sender.on('end', end);
      let restarted;
      sender.once('start', () => {
        sender.abort();
        jest.setSystemTime(Date.now() + 1);
        expect(sender.next()).toBe(true);
        restarted = sender.toJSON();
      });

      expect(sender.next()).toBe(false);
      expect(written).toEqual(['G1 X1\n']);
      expect(sender.toJSON()).toEqual(restarted);
      expect(sender.state).toMatchObject({ sent: 1, received: 0 });
      if (type === SP_TYPE_CHAR_COUNTING) {
        expect(sender.sp.queue).toEqual([6]);
        expect(sender.sp.dataLength).toBe(6);
        expect(sender.sp.line).toBe('G1 X2');
      }
      expect(end).not.toHaveBeenCalled();
    });
  });

  describe('null streaming protocol', () => {
    test('should create sender with null protocol', () => {
      const sender = new Sender(null);
      expect(sender.sp).toEqual(null);
    });
  });

  describe('send-response streaming protocol', () => {
    test('should process G-code file', () => {
      return new Promise((resolve) => {
        const sender = new Sender(SP_TYPE_SEND_RESPONSE);
        expect(sender.sp.type).toEqual(SP_TYPE_SEND_RESPONSE);

        const file = path.resolve(__dirname, '__fixtures__/jsdc.gcode');
        const content = fs.readFileSync(file, 'utf8');
        const context = {
          xmin: 0,
          xmax: 100,
          ymin: 0,
          ymax: 100,
          zmin: -2,
          zmax: 50
        };
        const ok = sender.load(path.basename(file), content, context);
        expect(ok).toEqual(true);

        expect(sender.toJSON()).toEqual({
          sp: SP_TYPE_SEND_RESPONSE,
          hold: false,
          holdReason: null,
          name: path.basename(file),
          context: context,
          size: sender.state.gcode.length,
          total: sender.state.total,
          sent: 0,
          received: 0,
          startTime: sender.state.startTime,
          finishTime: sender.state.finishTime,
          elapsedTime: sender.state.elapsedTime,
          remainingTime: sender.state.remainingTime
        });

        sender.on('data', () => {
          sender.ack();
        });

        sender.on('end', () => {
          expect(sender.toJSON()).toEqual({
            sp: SP_TYPE_SEND_RESPONSE,
            hold: false,
            holdReason: null,
            name: path.basename(file),
            context: context,
            size: sender.state.gcode.length,
            total: sender.state.total,
            sent: sender.state.sent,
            received: sender.state.received,
            startTime: sender.state.startTime,
            finishTime: sender.state.finishTime,
            elapsedTime: sender.state.elapsedTime,
            remainingTime: sender.state.remainingTime
          });

          sender.unload();

          expect(sender.sp.type).toEqual(SP_TYPE_SEND_RESPONSE);
          expect(sender.state).toEqual({
            name: '',
            hold: false,
            holdReason: null,
            context: {},
            gcode: '',
            lines: [],
            total: 0,
            sent: 0,
            received: 0,
            startTime: 0,
            finishTime: 0,
            elapsedTime: 0,
            remainingTime: 0
          });
          expect(sender.toJSON()).toEqual({
            sp: SP_TYPE_SEND_RESPONSE,
            hold: false,
            holdReason: null,
            name: '',
            context: {},
            size: 0,
            total: 0,
            sent: 0,
            received: 0,
            startTime: 0,
            finishTime: 0,
            elapsedTime: 0,
            remainingTime: 0
          });

          resolve();
        });

        while (sender.state.sent < sender.state.total) {
          sender.next();
        }
      });
    });
  });

  describe('character-counting streaming protocol', () => {
    test('should process G-code file with buffer management', () => {
      return new Promise((resolve) => {
        const sender = new Sender(SP_TYPE_CHAR_COUNTING, {
        bufferSize: 256
      });
      expect(sender.sp.type).toEqual(SP_TYPE_CHAR_COUNTING);

      // Validation
      sender.sp.bufferSize = 0;
      expect(sender.sp.bufferSize).toEqual(256);
      sender.sp.bufferSize = 128;
      expect(sender.sp.bufferSize).toEqual(128);
      sender.sp.dataLength = 120;
      sender.sp.bufferSize = 100;
      expect(sender.sp.bufferSize).toEqual(120); // Cannot reduce below data length
      sender.sp.clear();
      sender.sp.bufferSize = 256;
      expect(sender.sp.bufferSize).toEqual(256);
      expect(sender.sp.dataLength).toEqual(0);
      expect(sender.sp.queue.length).toEqual(0);
      expect(sender.sp.line).toEqual('');

      const file = path.resolve(__dirname, '__fixtures__/jsdc.gcode');
      const content = fs.readFileSync(file, 'utf8');
      const context = {
        xmin: 0,
        xmax: 100,
        ymin: 0,
        ymax: 100,
        zmin: -2,
        zmax: 50
      };
      const ok = sender.load(path.basename(file), content, context);
      expect(ok).toEqual(true);

      expect(sender.toJSON()).toEqual({
        sp: SP_TYPE_CHAR_COUNTING,
        hold: false,
        holdReason: null,
        name: path.basename(file),
        context: context,
        size: sender.state.gcode.length,
        total: sender.state.total,
        sent: 0,
        received: 0,
        startTime: sender.state.startTime,
        finishTime: sender.state.finishTime,
        elapsedTime: sender.state.elapsedTime,
        remainingTime: sender.state.remainingTime
      });

      sender.on('data', () => {
        sender.ack();
      });

      sender.on('end', () => {
        expect(sender.toJSON()).toEqual({
          sp: SP_TYPE_CHAR_COUNTING,
          hold: false,
          holdReason: null,
          name: path.basename(file),
          context: context,
          size: sender.state.gcode.length,
          total: sender.state.total,
          sent: sender.state.sent,
          received: sender.state.received,
          startTime: sender.state.startTime,
          finishTime: sender.state.finishTime,
          elapsedTime: sender.state.elapsedTime,
          remainingTime: sender.state.remainingTime
        });

        sender.unload();

        expect(sender.sp.type).toEqual(SP_TYPE_CHAR_COUNTING);
        expect(sender.state).toEqual({
          hold: false,
          holdReason: null,
          name: '',
          gcode: '',
          context: {},
          lines: [],
          total: 0,
          sent: 0,
          received: 0,
          startTime: 0,
          finishTime: 0,
          elapsedTime: 0,
          remainingTime: 0
        });
        expect(sender.toJSON()).toEqual({
          sp: SP_TYPE_CHAR_COUNTING,
          hold: false,
          holdReason: null,
          name: '',
          context: {},
          size: 0,
          total: 0,
          sent: 0,
          received: 0,
          startTime: 0,
          finishTime: 0,
          elapsedTime: 0,
          remainingTime: 0
        });

        resolve();
      });

      while (sender.state.sent < sender.state.total) {
        sender.next();
      }
      });
    });
  });
});
