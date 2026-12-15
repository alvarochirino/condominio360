import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chargePowerKw, chargeTime, energyCostCents, estimateCharge, formatBs, whToKwh } from './money';

test('costo de energía en centavos', () => {
  // 10 kWh a Bs 1,80/kWh = Bs 18,00
  assert.equal(energyCostCents(10_000, 180), 1800);
});

test('conversión Wh → kWh', () => {
  assert.equal(whToKwh(12_345), 12.35);
});

test('formato en bolivianos', () => {
  assert.match(formatBs(160000), /^Bs 1[.,\s]?600,00$/);
});

test('estimación de carga 20 % → 80 %', () => {
  const e = estimateCharge({ batteryKwh: 60, currentSoc: 20, targetSoc: 80, connectorKw: 7, centsPerKwh: 180 });
  // 36 kWh en batería / 0,9 = 40 kWh de red
  assert.equal(e.energyWh, 40_000);
  assert.equal(e.costCents, 7200);
  assert.ok(e.minutes > 330 && e.minutes < 350);
});

test('el tramo 80 → 100 % carga a la mitad de potencia', () => {
  const e = estimateCharge({ batteryKwh: 50, currentSoc: 80, targetSoc: 100, connectorKw: 10, centsPerKwh: 100 });
  // 10 kWh / 0,9 = 11,11 kWh; a 5 kW = 2,22 h
  assert.equal(e.minutes, 133);
});

test('chargeTime replica est() del prototipo: BYD 45 kWh, 7 kW, 30 % → 80 %', () => {
  const e = chargeTime({ batteryKwh: 45, vehicleKw: 7, chargerKw: 7, fromSoc: 0.3, toSoc: 0.8 });
  // 22,5 kWh útiles / 0,92 ≈ 24,46 kWh de red a 7 kW ≈ 210 min
  assert.ok(e.minutes >= 208 && e.minutes <= 212, String(e.minutes));
  assert.ok(Math.abs(e.kwh - 24.46) < 0.1, String(e.kwh));
  // Del 80 % al 100 % la potencia baja: tarda más por punto.
  const tail = chargeTime({ batteryKwh: 45, vehicleKw: 7, chargerKw: 7, fromSoc: 0.8, toSoc: 1 });
  assert.ok(tail.minutes > (e.minutes / 50) * 20);
  assert.equal(chargePowerKw(7, 22, 0.5), 7);
  assert.ok(Math.abs(chargePowerKw(7, 7, 0.9) - 7 * 0.65) < 1e-9);
});
