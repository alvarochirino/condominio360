/**
 * Simulador de cargador OCPP 1.6J para pruebas sin hardware.
 *
 *   npm run simulate -- --id TOBOROCHI-CP01 --url ws://localhost:9000/ocpp --kw 7.4 --connectors 2
 *
 * Acepta RemoteStart/RemoteStop y SetChargingProfile (límite en W del EMS; por debajo de 1,4 kW pausa la carga),
 * envía MeterValues cada 5 s (energía, potencia y SoC simulados)
 * y StopTransaction al detenerse o al llegar al 100 %.
 */
import { RPCClient } from 'ocpp-rpc';

const args = process.argv.slice(2);
const arg = (name: string, def: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

const ID = arg('id', 'TOBOROCHI-CP01');
const URL_ = arg('url', 'ws://localhost:9000/ocpp');
const KW = Number(arg('kw', '7.4'));
const CONNECTORS = Number(arg('connectors', '2'));
const PASSWORD = arg('password', '');
const SPEED = Number(arg('speed', '60')); // factor de aceleración del tiempo simulado
const log = (...a: unknown[]) => console.log(new Date().toISOString(), `[${ID}]`, ...a);

interface Tx {
  transactionId: number;
  connectorId: number;
  idTag: string;
  meterWh: number;
  soc: number;
  /** Límite recibido por SetChargingProfile (W); null = potencia del cargador. */
  limitW: number | null;
  timer: NodeJS.Timeout;
}

/** Por debajo de 1,4 kW (6 A) la carga AC se pausa. */
const MIN_AC_W = 1400;

let meterWh = 1_000_000; // contador acumulado del cargador
const txs = new Map<number, Tx>();

const cli = new RPCClient({
  endpoint: URL_,
  identity: ID,
  protocols: ['ocpp1.6'],
  strictMode: true,
  ...(PASSWORD ? { password: Buffer.from(PASSWORD) } : {}),
  // Las definiciones de tipos de ocpp-rpc marcan todas las opciones como obligatorias.
} as any);

async function status(connectorId: number, s: string, errorCode = 'NoError') {
  await cli.call('StatusNotification', { connectorId, errorCode, status: s, timestamp: new Date().toISOString() });
}

async function startTx(connectorId: number, idTag: string) {
  await status(connectorId, 'Preparing');
  const meterStart = meterWh;
  const r: any = await cli.call('StartTransaction', { connectorId, idTag, meterStart, timestamp: new Date().toISOString() });
  if (r.idTagInfo.status !== 'Accepted') {
    log('Inicio rechazado por el servidor', r.idTagInfo.status);
    await status(connectorId, 'Available');
    return;
  }
  await status(connectorId, 'Charging');
  const tx: Tx = {
    transactionId: r.transactionId,
    connectorId,
    idTag,
    meterWh: meterStart,
    soc: 20 + Math.round(Math.random() * 20),
    limitW: null,
    timer: setInterval(() => void tick(tx), 5000),
  };
  txs.set(tx.transactionId, tx);
  log(`Transacción ${tx.transactionId} iniciada en conector ${connectorId}, SoC ${tx.soc} %`);
}

async function tick(tx: Tx) {
  const full = tx.soc >= 80 ? KW / 2 : KW;
  const capped = tx.limitW === null ? full : Math.min(full, tx.limitW / 1000);
  const kw = capped * 1000 < MIN_AC_W ? 0 : capped;
  const wh = Math.round((kw * 1000 * 5 * SPEED) / 3600);
  tx.meterWh += wh;
  meterWh = Math.max(meterWh, tx.meterWh);
  if (wh > 0) tx.soc = Math.min(100, tx.soc + Math.max(1, Math.round((wh / 60_000) * 100)));
  await cli
    .call('MeterValues', {
      connectorId: tx.connectorId,
      transactionId: tx.transactionId,
      meterValue: [
        {
          timestamp: new Date().toISOString(),
          sampledValue: [
            { value: String(tx.meterWh), measurand: 'Energy.Active.Import.Register', unit: 'Wh' },
            { value: String(Math.round(kw * 1000)), measurand: 'Power.Active.Import', unit: 'W' },
            { value: String(tx.soc), measurand: 'SoC', unit: 'Percent' },
          ],
        },
      ],
    })
    .catch((e) => log('MeterValues', e.message));
  if (tx.soc >= 100) await stopTx(tx.transactionId, 'EVDisconnected');
}

async function stopTx(transactionId: number, reason = 'Remote') {
  const tx = txs.get(transactionId);
  if (!tx) return false;
  clearInterval(tx.timer);
  txs.delete(transactionId);
  await status(tx.connectorId, 'Finishing');
  await cli.call('StopTransaction', {
    transactionId,
    idTag: tx.idTag,
    meterStop: tx.meterWh,
    timestamp: new Date().toISOString(),
    reason,
  });
  log(`Transacción ${transactionId} detenida: ${((tx.meterWh - 0) / 1000).toFixed(1)} kWh en contador`);
  await status(tx.connectorId, 'Available');
  return true;
}

cli.handle('RemoteStartTransaction', async ({ params }: any) => {
  const connectorId = params.connectorId ?? 1;
  const busy = [...txs.values()].some((t) => t.connectorId === connectorId);
  if (busy) return { status: 'Rejected' };
  setTimeout(() => void startTx(connectorId, params.idTag), 1500);
  return { status: 'Accepted' };
});

cli.handle('RemoteStopTransaction', async ({ params }: any) => {
  if (!txs.has(params.transactionId)) return { status: 'Rejected' };
  setTimeout(() => void stopTx(params.transactionId, 'Remote'), 500);
  return { status: 'Accepted' };
});

cli.handle('SetChargingProfile', async ({ params }: any) => {
  const p = params.csChargingProfiles;
  const tx = [...txs.values()].find((t) => t.transactionId === p.transactionId || (!p.transactionId && t.connectorId === params.connectorId));
  if (!tx) return { status: 'Rejected' };
  tx.limitW = p.chargingSchedule.chargingSchedulePeriod[0]?.limit ?? null;
  log(`Límite de potencia ${tx.limitW} W en transacción ${tx.transactionId}`);
  return { status: 'Accepted' };
});

cli.handle('ReserveNow', async () => ({ status: 'Accepted' }));
cli.handle('CancelReservation', async () => ({ status: 'Accepted' }));
cli.handle('ChangeAvailability', async () => ({ status: 'Accepted' }));
cli.handle('Reset', async () => ({ status: 'Accepted' }));
cli.handle('UnlockConnector', async () => ({ status: 'Unlocked' }));

async function main() {
  await cli.connect();
  const boot: any = await cli.call('BootNotification', {
    chargePointVendor: 'Simulador C360',
    chargePointModel: `SIM-${KW}kW`,
    firmwareVersion: '1.0.0',
  });
  log('BootNotification', boot.status);
  if (boot.status !== 'Accepted') process.exit(1);
  await status(0, 'Available');
  for (let c = 1; c <= CONNECTORS; c++) await status(c, 'Available');
  setInterval(() => void cli.call('Heartbeat', {}).catch(() => undefined), Math.max(10, boot.interval) * 1000);

  // Inicio local con tarjeta RFID: --rfid RFID-C07-0001
  const rfid = arg('rfid', '');
  if (rfid) {
    const a: any = await cli.call('Authorize', { idTag: rfid });
    log('Authorize', rfid, a.idTagInfo.status);
    if (a.idTagInfo.status === 'Accepted') await startTx(1, rfid);
  }
}

main().catch((e) => {
  log('Error', e.message);
  process.exit(1);
});
