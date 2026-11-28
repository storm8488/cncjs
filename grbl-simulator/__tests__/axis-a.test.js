/* eslint-env jest */
// Optional A model only: the ordinary three-axis simulator retains its wire format.
const GrblSimulator = require('../grbl-simulator');

describe('simulator optional axis A for L2/L3', () => {
    let sim;
    const make = (options = {}) => {
        sim = new GrblSimulator({ profile: 'lunyee', axisA: true, ...options });
        sim.processLine('$X');
        return sim;
    };
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => {
        if (sim) {
            sim.stopPlannerExecutor();
        }
        jest.useRealTimers();
    });

    test('the optional fourth coordinate appears in status, WCO and stored offsets', () => {
        make();
        expect(sim.processLine('$$')).toContain('$103=53.333');
        expect(sim.generateStatusReport()).toMatch(/MPos:0.000,0.000,0.000,0.000\|/);
        sim.reportWcoCounter = 0;
        expect(sim.generateStatusReport()).toContain('WCO:0.000,0.000,0.000,0.000');
        expect(sim.listParameters()).toContain('[G54:0.000,0.000,0.000,0.000]');
        expect(sim.listParameters()).toContain('[G92:0.000,0.000,0.000,0.000]');
    });

    test('G10 L20 A alone changes the stored and reported A offset without changing XYZ or MPos', () => {
        make();
        sim.machinePosition.a = -90;
        sim.workCoordinateOffsets.G54.x = 12;
        expect(sim.processLine('G10 L20 P1 A0')).toBe('ok\r\n');
        expect(sim.machinePosition).toEqual({ x: 0, y: 0, z: 0, a: -90 });
        expect(sim.listParameters()).toContain('[G54:12.000,0.000,0.000,-90.000]');
        expect(sim.generateStatusReport()).toContain('WCO:12.000,0.000,0.000,-90.000');
        expect(sim.workPosition.a).toBe(0);
    });

    test('the injected non-applying G10 writes storage but not WCO (unconfirmed-zero case)', () => {
        make({ axisAOriginApplies: false });
        sim.machinePosition.a = -90;
        expect(sim.processLine('G10 L20 P1 A0')).toBe('ok\r\n');
        expect(sim.listParameters()).toContain('[G54:0.000,0.000,0.000,-90.000]');
        expect(sim.generateStatusReport()).toContain('WCO:0.000,0.000,0.000,0.000');
        expect(sim.workPosition.a).toBe(-90);
    });

    test('a relative A jog preserves XYZ and parser modes', () => {
        make();
        const parser = { ...sim.parserState };
        expect(sim.processLine('$J=G91 G21 A-90 F720')).toMatchObject({ response: 'ok\r\n', duration: 7500 });
        jest.advanceTimersByTime(8000);
        expect(sim.machinePosition).toEqual({ x: 0, y: 0, z: 0, a: -90 });
        expect(sim.parserState).toEqual(parser);
        expect(sim.machineState).toBe('Idle');
    });

    test('A is interpolated during a jog and existing 0x85 cancels it', () => {
        make();
        sim.processLine('$J=G91 G21 A-90 F720');
        jest.advanceTimersByTime(1000);
        const before = sim.getCurrentPosition().a;
        expect(before).toBeLessThan(0);
        expect(before).toBeGreaterThan(-90);
        sim.processRealtimeCommand('\x85');
        jest.advanceTimersByTime(10000);
        expect(sim.machinePosition.a).toBeCloseTo(before);
        expect(sim.machineState).toBe('Idle');
    });

    test.each([[0, 1], [-36000, -1]])('the configured A bound refuses A=%s plus %s', (a, step) => {
        make();
        sim.machinePosition.a = a;
        expect(sim.processLine('$J=G91 G21 A' + step + ' F720')).toBe('error:15\r\n');
        expect(sim.machinePosition.a).toBe(a);
    });

    test('without soft limits the model can represent an unbounded A', () => {
        make();
        sim.settings[20] = 0;
        expect(sim.processLine('$J=G91 G21 A90 F720')).toMatchObject({ response: 'ok\r\n', duration: 7500 });
        jest.advanceTimersByTime(8000);
        expect(sim.machinePosition.a).toBe(90);
    });

    test('without the option, raw status and parameter formats remain three-axis', () => {
        make({ axisA: false });
        expect(sim.generateStatusReport()).toContain('MPos:0.000,0.000,0.000|');
        expect(sim.listParameters()).toContain('[G54:0.000,0.000,0.000]');
        expect(sim.settings).not.toHaveProperty('103');
        expect(sim.processLine('$J=G91 G21 A-1 F720')).toBe('error:26\r\n');
    });
});
