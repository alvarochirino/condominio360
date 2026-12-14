import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMeterValues } from './meter';

test('interpreta energía en kWh, potencia en kW y SoC', () => {
  const r = parseMeterValues([
    {
      timestamp: '2026-12-14T12:00:00Z',
      sampledValue: [
        { value: '12.5', measurand: 'Energy.Active.Import.Register', unit: 'kWh' },
        { value: '7.2', measurand: 'Power.Active.Import', unit: 'kW' },
        { value: '64', measurand: 'SoC', unit: 'Percent' },
        { value: '230', measurand: 'Voltage', phase: 'L1' },
      ],
    },
  ]);
  assert.deepEqual(r, { timestamp: '2026-12-14T12:00:00Z', energyWh: 12500, powerW: 7200, soc: 64 });
});

test('sin measurand se asume energía en Wh', () => {
  assert.equal(parseMeterValues([{ timestamp: 't', sampledValue: [{ value: '1500' }] }]).energyWh, 1500);
});
