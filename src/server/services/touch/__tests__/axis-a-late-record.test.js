/* eslint-env jest */
import { setup, disposeAll } from './support/c1-bench';

afterEach(disposeAll);

test('L1: settings read on this connection before the lazy record need no reread', async () => {
  const ctx = await setup({ settingsBeforeRecord: true, config: { 'touch.axisA.enabled': true }, a: -30, wcoA: -10 });
  expect(ctx.state().axisA).toEqual({ state: 'available', mpos: -30, wpos: -20, wco: -10, rested: true, scale: 'unqualified' });
  expect(ctx.c.written).toEqual([]);
  ctx.say('Grbl 1.1h [\'$\' for help]');
  ctx.rest({ wco: ctx.wco });
  expect(ctx.state().axisA.state).toBe('unknown');
  ctx.say('$13=0');
  ctx.rest({ wco: ctx.wco });
  expect(ctx.state().axisA.state).toBe('available');
  ctx.say('$13=1');
  ctx.rest({ wco: ctx.wco });
  expect(ctx.state().axisA.state).toBe('unknown');
});
