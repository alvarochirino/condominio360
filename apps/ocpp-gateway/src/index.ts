/**
 * SMART CHARGE – Servidor central OCPP 1.6J.
 *
 *  Cargadores  ──wss://<host>/ocpp/<chargePointId> (subprotocolo ocpp1.6)──▶  este gateway
 *  Gateway     ──HTTP /internal/ocpp/* (X-Internal-Key)──────────────────▶  API central
 *  API central ──HTTP /commands/* (X-Internal-Key)──────────────────────▶  este gateway ──▶ cargador
 */
import { createServer, IncomingMessage, ServerResponse } from 'http';
import { timingSafeEqual } from 'crypto';
import { RPCServer, createRPCError } from 'ocpp-rpc';
import { ApiClient } from './api';
import { parseMeterValues, type MeterValue } from './meter';

const PORT = Number(process.env.PORT ?? 9000);
const API_URL = process.env.API_URL ?? 'http://localhost:3000/api/v1';
const INTERNAL_KEY = process.env.INTERNAL_API_KEY ?? 'dev-internal-key';
const HEARTBEAT = Number(process.env.HEARTBEAT_INTERVAL ?? 300);

const api = new ApiClient(API_URL, INTERNAL_KEY);
const log = (...a: unknown[]) => console.log(new Date().toISOString(), '[ocpp]', ...a);

// Cargadores conectados, por chargePointId.
const clients = new Map<string, any>();

const rpc = new RPCServer({ protocols: ['ocpp1.6'], strictMode: true });

rpc.auth(async (accept, reject, handshake) => {
  try {
    if (!handshake.endpoint.startsWith('/ocpp')) return reject(404, 'Ruta no válida');
    const password = handshake.password ? handshake.password.toString('utf8') : undefined;
    const r = await api.post<{ accepted: boolean }>('authenticate', { chargePointId: handshake.identity, password });
    if (!r.accepted) {
      log(`Rechazado ${handshake.identity}: no registrado o contraseña inválida`);
      return reject(401, 'No autorizado');
    }
    accept({ chargePointId: handshake.identity });
  } catch (e) {
    log('Error de autenticación', (e as Error).message);
    reject(503, 'API no disponible');
  }
});

rpc.on('client', (client: any) => {
  const cp: string = client.identity;
  const previous = clients.get(cp);
  if (previous && previous !== client) previous.close({ code: 4000, reason: 'Reemplazado por nueva conexión' }).catch(() => undefined);
  clients.set(cp, client);
  log(`Conectado ${cp}`);

  client.on('close', async () => {
    if (clients.get(cp) === client) {
      clients.delete(cp);
      log(`Desconectado ${cp}`);
      await api.post('disconnected', { chargePointId: cp }).catch((e) => log('disconnected', e.message));
    }
  });

  client.handle('BootNotification', async ({ params }: any) => {
    const r = await api.post<{ status: 'Accepted' | 'Rejected'; interval: number }>('boot', {
      chargePointId: cp,
      vendor: params.chargePointVendor,
      model: params.chargePointModel,
      serialNumber: params.chargePointSerialNumber,
      firmware: params.firmwareVersion,
    });
    return { status: r.status, interval: r.interval ?? HEARTBEAT, currentTime: new Date().toISOString() };
  });

  client.handle('Heartbeat', async () => {
    await api.post('heartbeat', { chargePointId: cp }).catch((e) => log('heartbeat', e.message));
    return { currentTime: new Date().toISOString() };
  });

  client.handle('StatusNotification', async ({ params }: any) => {
    await api.post('status', {
      chargePointId: cp,
      connectorId: params.connectorId,
      status: params.status,
      errorCode: params.errorCode,
      info: params.info ?? params.vendorErrorCode,
    });
    return {};
  });

  client.handle('Authorize', async ({ params }: any) => {
    const r = await api.post<{ status: string }>('authorize', { chargePointId: cp, idTag: params.idTag });
    return { idTagInfo: { status: r.status } };
  });

  client.handle('StartTransaction', async ({ params }: any) => {
    const r = await api.post<{ transactionId: number; idTagStatus: string }>('transaction-started', {
      chargePointId: cp,
      connectorId: params.connectorId,
      idTag: params.idTag,
      meterStart: params.meterStart,
      timestamp: params.timestamp,
    });
    return { transactionId: r.transactionId, idTagInfo: { status: r.idTagStatus } };
  });

  client.handle('MeterValues', async ({ params }: any) => {
    const reading = parseMeterValues(params.meterValue as MeterValue[]);
    await api
      .post('meter-values', { chargePointId: cp, transactionId: params.transactionId, ...reading })
      .catch((e) => log('meter-values', e.message));
    return {};
  });

  client.handle('StopTransaction', async ({ params }: any) => {
    if (params.transactionData?.length) {
      const reading = parseMeterValues(params.transactionData as MeterValue[]);
      await api
        .post('meter-values', { chargePointId: cp, transactionId: params.transactionId, ...reading })
        .catch(() => undefined);
    }
    await api.post('transaction-stopped', {
      chargePointId: cp,
      transactionId: params.transactionId,
      meterStop: params.meterStop,
      timestamp: params.timestamp,
      reason: params.reason,
    });
    return { idTagInfo: { status: 'Accepted' } };
  });

  client.handle('DataTransfer', async () => ({ status: 'UnknownVendorId' }));
  client.handle('DiagnosticsStatusNotification', async () => ({}));
  client.handle('FirmwareStatusNotification', async () => ({}));

  client.handle(async ({ method }: any) => {
    log(`Método no implementado de ${cp}: ${method}`);
    throw createRPCError('NotImplemented');
  });
});

// ---------------------------------------------------------------
// Comandos internos (API → cargador)
// ---------------------------------------------------------------

function readJson(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 1e5) reject(new Error('Cuerpo demasiado grande'));
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(e);
      }
    });
  });
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function authorized(req: IncomingMessage) {
  const a = Buffer.from(String(req.headers['x-internal-key'] ?? ''));
  const b = Buffer.from(INTERNAL_KEY);
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

const commands: Record<string, (b: any) => [method: string, params: Record<string, unknown>]> = {
  'remote-start': (b) => ['RemoteStartTransaction', { connectorId: b.connectorId, idTag: b.idTag }],
  'remote-stop': (b) => ['RemoteStopTransaction', { transactionId: b.transactionId }],
  reset: (b) => ['Reset', { type: b.type ?? 'Soft' }],
  'change-availability': (b) => ['ChangeAvailability', { connectorId: b.connectorId ?? 0, type: b.type }],
  'reserve-now': (b) => [
    'ReserveNow',
    { connectorId: b.connectorId, expiryDate: b.expiryDate, idTag: b.idTag, reservationId: b.reservationId },
  ],
  'cancel-reservation': (b) => ['CancelReservation', { reservationId: b.reservationId }],
  unlock: (b) => ['UnlockConnector', { connectorId: b.connectorId }],
  // Límite de potencia de una transacción en curso (EMS del condominio). 0 W = carga en pausa.
  'set-charging-profile': (b) => [
    'SetChargingProfile',
    {
      connectorId: b.connectorId,
      csChargingProfiles: {
        chargingProfileId: Number(b.transactionId),
        transactionId: Number(b.transactionId),
        stackLevel: 0,
        chargingProfilePurpose: 'TxProfile',
        chargingProfileKind: 'Relative',
        chargingSchedule: {
          chargingRateUnit: 'W',
          chargingSchedulePeriod: [{ startPeriod: 0, limit: Math.max(0, Math.round(Number(b.limitW))) }],
        },
      },
    },
  ],
};

const http = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/health') {
    return send(res, 200, { status: 'ok', connected: clients.size });
  }
  if (!authorized(req)) return send(res, 401, { message: 'No autorizado' });

  if (req.method === 'GET' && url.pathname === '/status') {
    return send(res, 200, { connected: [...clients.keys()] });
  }

  const m = url.pathname.match(/^\/commands\/([a-z-]+)$/);
  if (req.method === 'POST' && m && commands[m[1]]) {
    try {
      const body = await readJson(req);
      const client = clients.get(body.chargePointId);
      if (!client) return send(res, 404, { message: 'Cargador no conectado' });
      const [method, params] = commands[m[1]](body);
      log(`→ ${body.chargePointId} ${method}`, params);
      const result = await client.call(method, params, { callTimeoutMs: 15_000 });
      return send(res, 200, result);
    } catch (e) {
      log('Error de comando', (e as Error).message);
      return send(res, 502, { message: (e as Error).message });
    }
  }
  send(res, 404, { message: 'No encontrado' });
});

http.on('upgrade', rpc.handleUpgrade);

http.listen(PORT, () => {
  log(`Gateway OCPP 1.6J escuchando en ws://0.0.0.0:${PORT}/ocpp/<chargePointId> · API ${API_URL}`);
});

async function shutdown() {
  log('Cerrando conexiones...');
  await rpc.close({ awaitPending: true }).catch(() => undefined);
  http.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

