/* eslint-env jest */
// Config changes between reports must invalidate display-only A for every observed controller.
import { setup, disposeAll } from './support/c1-bench';

const KEY = 'touch.axisA.enabled';
const ON = { [KEY]: true };
const UNKNOWN = { state: 'unknown', scale: 'unqualified' };

afterEach(disposeAll);

describe('lot L1: configstore changes invalidate A without a report or publication', () => {
  test.each([
    ['disabled', false, 6000],
    ['removed', undefined, 6000],
    ['not strictly true', 'true', 0],
    ['two consecutive changes', false, 0]
  ])('%s: re-enabling needs a new A, WCO and rest', async (name, disabled, silence) => {
    const values = { ...ON };
    const ctx = await setup({ config: values, a: 30, wcoA: 10 });
    expect(ctx.state().axisA).toMatchObject({ state: 'available', mpos: 30, wpos: 20, wco: 10, rested: true });
    const written = ctx.c.written.slice();
    values[KEY] = disabled;
    ctx.config.emit('change');
    await ctx.tick(silence);
    values[KEY] = true;
    ctx.config.emit('change');
    // Deliberately no snapshot between the two events or before this new report without WCO.
    ctx.rep('Idle');
    expect(ctx.state().axisA).toEqual({ state: 'available', mpos: 30, wpos: null, wco: null, rested: false, scale: 'unqualified' });
    ctx.rep('Idle', { wco: ctx.wco, wcoA: 12 });
    expect(ctx.state().axisA).toMatchObject({ mpos: 30, wpos: 18, wco: 12, rested: true });
    expect(ctx.c.written).toEqual(written);
  });

  test('two changes invalidate every controller already observed by the service', async () => {
    const values = { ...ON };
    const ctx = await setup({ config: values, a: 30, wcoA: 10 });
    const other = await setup({ config: ON, a: 80, wcoA: 15 });
    other.service.dispose();
    other.c.options.port = 'SECOND';
    ctx.controllers.SECOND = other.c;
    ctx.service.observe();
    other.say('$13=0');
    other.rest({ wco: other.wco });
    expect(ctx.service.list().map((state) => state.axisA.wpos)).toEqual([20, 65]);
    const writes = [ctx.c.written.slice(), other.c.written.slice()];
    values[KEY] = false;
    ctx.config.emit('change');
    values[KEY] = true;
    ctx.config.emit('change');
    expect(ctx.service.list().map((state) => state.axisA)).toEqual([UNKNOWN, UNKNOWN]);
    ctx.rep('Idle');
    other.rep('Idle');
    expect(ctx.service.list().map((state) => state.axisA)).toEqual([30, 80].map((mpos) => ({
      state: 'available', mpos, wpos: null, wco: null, rested: false, scale: 'unqualified'
    })));
    expect([ctx.c.written, other.c.written]).toEqual(writes);
  });

  test('an unrelated config change preserves the current A session', async () => {
    const values = { ...ON };
    const ctx = await setup({ config: values, a: 30, wcoA: 10 });
    const before = ctx.state().axisA;
    values['touch.unrelated'] = true;
    ctx.config.emit('change');
    expect(ctx.state().axisA).toEqual(before);
    expect(ctx.c.written).toEqual([]);
  });

  test('the config listener is removed on disposal without removing other listeners', async () => {
    const ctx = await setup({ config: ON, a: 30, wcoA: 10 });
    const external = jest.fn();
    ctx.config.on('change', external);
    expect(ctx.config.listenerCount('change')).toBe(2);
    ctx.service.dispose();
    expect(ctx.config.listeners('change')).toEqual([external]);
    ctx.config.emit('change');
    expect(external).toHaveBeenCalledTimes(1);
    ctx.service.dispose();
    expect(ctx.config.listeners('change')).toEqual([external]);
  });
});
