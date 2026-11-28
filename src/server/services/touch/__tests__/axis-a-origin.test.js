/* eslint-env jest */
/* eslint-disable no-await-in-loop */
import { setup, disposeAll, SETTINGS, B } from './support/c1-bench';

afterEach(disposeAll);
const ON = { 'touch.axisA.enabled': true, 'touch.axisA.qualified103': 53.333 };
const UNCONFIRMED = 'Zéro A non confirmé : le décalage a peut-être été écrit. Vérifiez la position A avant de continuer.';

const board = async (options = {}) => {
  const b = await setup({ realD2: true, a: -90, wcoA: -10, config: ON, settings: { ...SETTINGS, 103: 53.333, 113: 2000, 133: 36000 }, ...options });
  b.storedA = -10;
  b.g92A = 0;
  b.active = 'G54';
  b.queries = 0;
  b.onLine = (line) => {
    if (line === '$#') {
      b.queries += 1;
      const four = (xyz, a) => xyz.concat(a === null ? [] : [a]).join(',');
      b.say('[' + b.active + ':' + four(b.stored, b.storedA) + ']', '[G92:' + four([0, 0, 0], b.g92A) + ']', '[TLO:0]', 'ok');
    } else if (/^G10 L20 P[1-6] A0$/.test(line)) {
      if (b.write) {
        b.write(line);
      } else {
        b.storedA = b.a;
        b.wcoA = b.a;
        b.ok();
      }
    }
  };
  await b.quiet(300, 'Idle', { wco: b.wco });
  return b;
};

const launch = async (b) => {
  const ticket = await b.req('prepare', { operation: 'set-origin-a' });
  b.result = null;
  b.req('set-origin-a', { nonce: ticket.nonce }).then((ok) => {
    b.result = { ok };
  }, (err) => {
    b.result = { err };
  });
  await b.flush();
  return ticket;
};

describe('L2: zero A through the real Grbl parser and service', () => {
  test('a confirmed zero writes A alone, reads $# again on both sides of the G10 and acquires the session reference', async () => {
    const b = await board();
    expect(b.state().motion.canSetOriginA).toBe(true);
    const before = b.queries;
    await launch(b);
    await b.quiet(500, 'Idle', { wco: b.wco });
    expect(b.result).toMatchObject({ ok: { message: 'Zéro A réglé' } });
    expect(b.lines().filter((l) => /^G10/.test(l))).toEqual(['G10 L20 P1 A0']);
    expect(b.queries - before).toBe(2);
    expect(b.state().motion.angularReferenceA).toBe(true);
    const i = b.lines().indexOf('G10 L20 P1 A0');
    expect(b.lines().slice(i - 1, i + 2)).toEqual(['$#', 'G10 L20 P1 A0', '$#']);
  });

  test('without the setting the new operation refuses and writes nothing', async () => {
    const b = await setup();
    const before = b.c.written.slice();
    expect(await b.codeOf(b.req('prepare', { operation: 'set-origin-a' }))).toBe('ETOUCH_ORIGIN_A_DISABLED');
    expect(b.c.written).toEqual(before);
    expect(b.state().motion).not.toHaveProperty('canSetOriginA');
  });

  test.each([null, 5])('G92 A %s is refused by a stable code', async (a) => {
    const b = await board();
    b.g92A = a;
    await b.req('verifyOffset');
    b.gc();
    await b.quiet(300, 'Idle', { wco: b.wco });
    expect(await b.codeOf(b.req('prepare', { operation: 'set-origin-a' }))).toBe('ETOUCH_ORIGIN_A_G92');
    expect(b.lines().some((l) => /^G10/.test(l))).toBe(false);
  });

  test.each([
    ['A disappears', (b) => b.rep('Idle', { a: null }), 'ETOUCH_ORIGIN_A_POSITION'],
    ['one report after a loss', (b) => {
      b.rep('Idle', { a: null }); b.rep();
    }, 'ETOUCH_ORIGIN_A_REST'],
    ['A moved', (b) => {
      b.a -= 1; b.rest();
    }, 'ETOUCH_ORIGIN_A_MOVED'],
    ['WCS changed', (b) => b.gc('M5', { wcs: 'G55' }), 'ETOUCH_ORIGIN_A_WCS']
  ])('ticket is rechecked: %s', async (name, mutate, code) => {
    const b = await board();
    const ticket = await b.req('prepare', { operation: 'set-origin-a' });
    mutate(b);
    expect(await b.codeOf(b.req('set-origin-a', { nonce: ticket.nonce }))).toBe(code);
    expect(b.lines().some((l) => /^G10/.test(l))).toBe(false);
  });

  test.each([
    ['machine origin', { at: 'machine' }], ['XYZ axes', { axes: ['X', 'Y', 'Z'] }]
  ])('rejects %s', async (name, extra) => {
    const b = await board();
    expect(await b.codeOf(b.req('prepare', { operation: 'set-origin-a', ...extra }))).toBe('ETOUCH_ORIGIN_A_PARAMS');
    expect(b.lines().some((l) => /^G10/.test(l))).toBe(false);
  });

  test.each([
    ['no WCO after ok', (b) => {
      b.write = () => {
        b.storedA = b.a; b.wcoA = b.a; b.ok();
      };
    }, () => ({})],
    ['three-value WCO', () => {}, (b) => ({ wco: b.wco, wcoA: null })],
    ['stored A differs', (b) => {
      b.write = () => {
        b.storedA = -12; b.wcoA = b.a; b.ok();
      };
    }, (b) => ({ wco: b.wco })],
    ['machine A moves', (b) => {
      b.write = () => {
        b.a -= 1; b.storedA = b.a; b.wcoA = b.a; b.ok();
      };
    }, (b) => ({ wco: b.wco })],
    ['stored X changes', (b) => {
      b.write = () => {
        b.stored[0] += 1; b.storedA = b.a; b.wcoA = b.a; b.ok();
      };
    }, (b) => ({ wco: b.wco })],
    ['offset not applied', (b) => {
      b.write = () => {
        b.storedA = b.a; b.ok();
      };
    }, (b) => ({ wco: b.wco })],
    ['banner during wait', (b) => {
      b.write = () => {
        b.ok(); b.say('Grbl 1.1h [\'$\' for help]');
      };
    }, (b) => ({ wco: b.wco })]
  ])('does not claim a zero: %s', async (name, configure, report) => {
    const b = await board();
    configure(b);
    await launch(b);
    await b.quiet(6000, 'Idle', report(b));
    expect(b.result).toMatchObject({ err: { message: UNCONFIRMED, code: 'ETOUCH_ORIGIN_A_UNCONFIRMED' } });
    expect(b.state().motion.angularReferenceA).toBe(false);
    expect(b.lines().filter((l) => /^G10/.test(l))).toHaveLength(1);
  });

  test('ownership applies to the new operation', async () => {
    const b = await board();
    await b.req('prepare', { operation: 'set-origin-a' });
    expect(await b.codeOf(b.req('prepare', { operation: 'set-origin-a' }, B))).toMatch(/CONTROL/);
  });

  test.each(['G55', 'G56', 'G57', 'G58', 'G59'])('uses the active system %s and its explicit P number', async (wcs) => {
    const b = await board();
    b.active = wcs;
    b.gc('M5', { wcs });
    b.gc('M5', { wcs }); // D2 starts from a modal report after the change invalidated its proof.
    await b.tick(300, () => b.rep('Idle', { wco: b.wco }));
    await launch(b);
    await b.tick(300, () => b.rep('Idle', { wco: b.wco }));
    expect(b.result).toMatchObject({ ok: { command: 'G10 L20 P' + (Number(wcs.slice(1)) - 53) + ' A0' } });
  });

  test('the status immediately following ok proves the zero without another WCO later', async () => {
    const b = await board();
    b.write = () => {
      b.storedA = b.a;
      b.wcoA = b.a;
      b.ok();
      b.rep('Idle', { wco: b.wco });
    };
    await launch(b);
    await b.tick(100);
    expect(b.result).toMatchObject({ ok: { message: 'Zéro A réglé' } });
  });

  test('a pre-ok WCO is never the post-ok proof', async () => {
    const b = await board();
    b.write = () => {
      b.storedA = b.a;
      b.wcoA = b.a;
      b.rep('Idle', { wco: b.wco });
      b.ok();
    };
    await launch(b);
    await b.quiet(6000);
    expect(b.result).toMatchObject({ err: { code: 'ETOUCH_ORIGIN_A_UNCONFIRMED' } });
  });

  test('the ok of an intervening $G is not the G10 acknowledgement', async () => {
    const b = await board();
    b.write = () => {
      b.storedA = b.a;
      b.wcoA = b.a;
      b.gc();
      b.rep('Idle', { wco: b.wco });
    };
    await launch(b);
    await b.quiet(4900, 'Idle', { wco: b.wco });
    expect(b.lines().slice(b.lines().indexOf('G10 L20 P1 A0') + 1)).not.toContain('$#');
    await b.quiet(1100, 'Idle', { wco: b.wco });
    expect(b.result).toMatchObject({ err: { code: 'ETOUCH_ORIGIN_A_UNCONFIRMED' } });
  });

  test.each([
    ['G92 changed', (b) => {
      b.g92A = 5;
    }, 'ETOUCH_ORIGIN_A_G92'],
    ['stored A changed', (b) => {
      b.storedA = 2;
    }, 'ETOUCH_ORIGIN_A_OFFSET'],
    ['stored X changed', (b) => {
      b.stored[0] += 1;
    }, 'ETOUCH_ORIGIN_A_OFFSET'],
    ['queued command', (b) => {
      b.c.feeder.toJSON = () => ({ queue: 1, pending: true });
    }, 'Des commandes sont en attente.'],
    ['units changed', (b) => b.say('$13=1'), 'ETOUCH_ORIGIN_A_POSITION'],
    ['stream lost', (b) => b.service.closeTransport('tA'), 'ETOUCH_ORIGIN_A_MOVED']
  ])('the pre-write read catches %s', async (name, mutate, code) => {
    const b = await board();
    const answer = b.onLine;
    let once = true;
    b.onLine = (line) => {
      if (once && line === '$#') {
        once = false;
        mutate(b);
      }
      answer(line);
    };
    await launch(b);
    await b.tick(100);
    expect(b.result).toMatchObject({ err: { [code.startsWith('ETOUCH_') ? 'code' : 'message']: code } });
    expect(b.lines().filter((line) => /^G10/.test(line))).toEqual([]);
  });

  test('an A excursion followed by return during the write cannot be hidden by the timer', async () => {
    const b = await board();
    b.write = () => {
      b.storedA = b.a;
      b.wcoA = b.a;
      b.ok();
      b.rep('Idle', { a: b.a - 5, wco: b.wco });
      b.rep('Idle', { wco: b.wco });
    };
    await launch(b);
    await b.tick(100);
    expect(b.result).toMatchObject({ err: { code: 'ETOUCH_ORIGIN_A_UNCONFIRMED' } });
  });

  test('a good WCO immediately superseded by an inconsistent one cannot prove the zero', async () => {
    const b = await board();
    b.write = () => {
      b.storedA = b.a;
      b.wcoA = b.a;
      b.ok();
      b.rep('Idle', { wco: b.wco });
      b.rep('Idle', { wco: b.wco, wcoA: -1 });
    };
    await launch(b);
    await b.quiet(6000);
    expect(b.result).toMatchObject({ err: { code: 'ETOUCH_ORIGIN_A_UNCONFIRMED' } });
  });

  test.each([
    ['banner', (b) => b.say('Grbl 1.1h [\'$\' for help]')],
    ['alarm report', (b) => b.rep('Alarm')],
    ['alarm line', (b) => b.say('ALARM:1')]
  ])('loses the acquired session reference on %s', async (name, mutate) => {
    const b = await board();
    await launch(b);
    await b.quiet(300, 'Idle', { wco: b.wco });
    expect(b.state().motion.angularReferenceA).toBe(true);
    mutate(b);
    expect(b.state().motion.angularReferenceA).toBe(false);
  });

  test('Stop while the last read is pending prevents the zero from leaving afterwards', async () => {
    const b = await board();
    const answer = b.onLine;
    b.onLine = () => {};
    await launch(b);
    await b.req('stop');
    answer('$#');
    await b.tick(100);
    expect(b.lines().filter((line) => /^G10/.test(line))).toEqual([]);
    expect(b.result).toHaveProperty('err');
  });

  test.each([
    ['Idle', []],
    ['Jog', ['\x85']],
    ['Run', ['!', '\x18']],
    ['Hold:0', ['\x18']],
    ['Home', ['\x18']],
    ['Door:0', ['\x18']]
  ])('Astra 10: Stop during the pending zero also stops the current %s state', async (state, expected) => {
    const b = await board();
    const answer = b.onLine;
    b.onLine = () => {};
    await launch(b);
    const before = b.c.written.length;
    // External movement arrives before the next 50 ms transaction supervisor.
    b.rep(state);
    await b.req('stop');
    expect(b.c.written.slice(before)).toEqual(state === 'Run' ? ['!'] : expected);
    if (state === 'Run') {
      b.rep('Hold:0');
      await b.tick(50);
    }
    expect(b.c.written.slice(before)).toEqual(expected);
    answer('$#');
    await b.tick(100);
    expect(b.lines().filter((line) => /^G10/.test(line))).toEqual([]);
    expect(b.result).toHaveProperty('err');
  });

  test.each(['sender', 'feeder'])('Astra 10: Idle with pending %s work still uses halt after cancelling the zero', async (pending) => {
    const b = await board();
    b.onLine = () => {};
    await launch(b);
    if (pending === 'sender') {
      b.c.sender.state.sent = 1;
      b.c.sender.state.received = 0;
    } else {
      b.c.feeder.toJSON = () => ({ queue: 1, pending: true });
    }
    const before = b.c.written.length;
    await b.req('stop');
    expect(b.c.written.slice(before)).toEqual(['!']);
    b.rep('Hold:0');
    await b.tick(50);
    expect(b.c.written.slice(before)).toEqual(['!', '\x18']);
    expect(b.lines().filter((line) => /^G10/.test(line))).toEqual([]);
    expect(b.result).toHaveProperty('err');
  });

  test('a transient alarm during the write cannot be cleared into a successful proof', async () => {
    const b = await board();
    b.write = () => {
      b.storedA = b.a;
      b.wcoA = b.a;
      b.ok();
      b.say('ALARM:1');
      b.rep('Idle', { wco: b.wco });
    };
    await launch(b);
    await b.tick(100);
    expect(b.result).toMatchObject({ err: { code: 'ETOUCH_ORIGIN_A_UNCONFIRMED' } });
    expect(b.state().motion.angularReferenceA).toBe(false);
  });

  test('removing and recreating the controller record loses the session reference', async () => {
    const b = await board();
    await launch(b);
    await b.quiet(300, 'Idle', { wco: b.wco });
    expect(b.state().motion.angularReferenceA).toBe(true);
    delete b.controllers.TEST;
    expect(b.service.list()).toEqual([]);
    b.controllers.TEST = b.c;
    expect(b.state().motion.angularReferenceA).toBe(false);
  });

  test('a new server instance starts without an angular reference', async () => {
    const b = await board();
    await launch(b);
    await b.quiet(300, 'Idle', { wco: b.wco });
    expect(b.state().motion.angularReferenceA).toBe(true);
    b.service.dispose();
    const next = await board();
    expect(next.state().motion.angularReferenceA).toBe(false);
  });

  test.each(['pause', 'spindleStop', 'socketStop'])('%s during the read prevents a later G10 and preserves stop behavior', async (action) => {
    const b = await board();
    const answer = b.onLine;
    b.onLine = () => {};
    await launch(b);
    const before = b.c.written.length;
    if (action === 'socketStop') {
      b.service.socketStop('TEST');
    } else {
      await b.req(action);
    }
    if (action === 'spindleStop') {
      expect(b.lines()).toContain('M5');
    } else {
      expect(b.c.written).toHaveLength(before);
    }
    answer('$#');
    await b.tick(100);
    expect(b.lines().filter((line) => /^G10/.test(line))).toEqual([]);
    expect(b.result).toHaveProperty('err');
  });

  test('reservation of the zero read publishes the disabled controls immediately', async () => {
    const b = await board();
    const ticket = await b.req('prepare', { operation: 'set-origin-a' });
    b.onLine = () => {};
    const notify = jest.fn();
    const unsubscribe = b.service.subscribe(notify);
    const run = b.refused(b.req('set-origin-a', { nonce: ticket.nonce }));
    expect(notify).toHaveBeenCalled();
    expect(b.state().motion.canSetOriginA).toBe(false);
    unsubscribe();
    b.service.socketStop('TEST');
    await b.tick(100);
    await run;
  });

  test('the success changes the stream fingerprint even if no further board object changes', async () => {
    const b = await board();
    const answer = b.onLine;
    let awaiting = null;
    b.onLine = (line) => {
      answer(line);
      if (/^G10/.test(line)) {
        b.rep('Idle', { wco: b.wco });
      }
      if (line === '$#' && b.lines().some((l) => /^G10/.test(l))) {
        awaiting = b.service.fingerprint();
        expect(b.state().motion.angularReferenceA).toBe(false);
      }
    };
    await launch(b);
    await b.tick(100);
    expect(b.result).toHaveProperty('ok');
    expect(awaiting).not.toBe(null);
    expect(b.service.fingerprint()).not.toBe(awaiting);
  });

  test.each(['success', 'error', 'timeout', 'cancel'])('%s removes exactly its own temporary listeners', async (outcome) => {
    const b = await board();
    const events = ['status', 'alarm', 'parameters', 'parserstate', 'ok', 'error'];
    const external = jest.fn();
    events.forEach((event) => b.c.runner.on(event, external));
    const before = Object.fromEntries(events.map((event) => [event, b.c.runner.listeners(event)]));
    if (outcome === 'error') {
      b.write = () => b.say('error:20');
    } else if (outcome === 'timeout') {
      b.write = () => {};
    } else if (outcome === 'cancel') {
      b.onLine = () => {};
    }
    await launch(b);
    if (outcome === 'cancel') {
      b.service.socketStop('TEST');
    }
    if (outcome === 'success') {
      await b.quiet(300, 'Idle', { wco: b.wco });
    } else {
      await b.tick(outcome === 'timeout' ? 6000 : 100);
    }
    expect(b.result).not.toBe(null);
    events.forEach((event) => expect(b.c.runner.listeners(event)).toEqual(before[event]));
  });

  test('disposing a service during its read removes its temporary listeners and preserves external ones', async () => {
    const b = await board();
    const events = ['status', 'alarm', 'parameters', 'parserstate', 'ok', 'error'];
    const external = jest.fn();
    events.forEach((event) => b.c.runner.on(event, external));
    b.onLine = () => {};
    await launch(b);
    b.service.dispose();
    await b.flush();
    expect(b.result).toHaveProperty('err');
    events.forEach((event) => expect(b.c.runner.listeners(event)).toEqual([external]));
    expect(b.lines().filter((line) => /^G10/.test(line))).toEqual([]);
  });

  test.each([0.01, -0.01, 0.011])('post-write offset tolerance is exactly inclusive at 0.01 degrees (%s)', async (delta) => {
    const b = await board();
    b.write = () => {
      b.storedA = b.a + delta;
      b.wcoA = b.a + delta;
      b.ok();
    };
    await launch(b);
    await b.quiet(6000, 'Idle', { wco: b.wco });
    if (Math.abs(delta) <= 0.01) {
      expect(b.result).toHaveProperty('ok');
    } else {
      expect(b.result).toMatchObject({ err: { code: 'ETOUCH_ORIGIN_A_UNCONFIRMED' } });
    }
  });
});
