import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface RemoteResult {
  status: string;
}

/**
 * Cliente HTTP interno hacia el gateway OCPP (apps/ocpp-gateway).
 * El gateway traduce cada comando al mensaje OCPP 1.6J correspondiente.
 */
@Injectable()
export class OcppClientService {
  private readonly logger = new Logger('OcppClient');
  constructor(private readonly cfg: ConfigService) {}

  private async call(path: string, body: Record<string, unknown>): Promise<RemoteResult> {
    const url = `${this.cfg.get<string>('ocpp.gatewayUrl')}/commands/${path}`;
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Internal-Key': this.cfg.get<string>('ocpp.internalKey') ?? '' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (e) {
      this.logger.warn(`Gateway OCPP inaccesible (${path}): ${(e as Error).message}`);
      throw new ServiceUnavailableException('No hay conexión con el sistema de cargadores');
    }
    const data = (await res.json().catch(() => ({}))) as { status?: string; message?: string };
    if (res.status === 404) throw new ServiceUnavailableException('El cargador no está conectado');
    if (!res.ok) throw new ServiceUnavailableException(data.message ?? 'El cargador no respondió');
    return { status: data.status ?? 'Unknown' };
  }

  remoteStart(chargePointId: string, connectorId: number, idTag: string) {
    return this.call('remote-start', { chargePointId, connectorId, idTag });
  }

  remoteStop(chargePointId: string, transactionId: number) {
    return this.call('remote-stop', { chargePointId, transactionId });
  }

  reset(chargePointId: string, type: 'Soft' | 'Hard' = 'Soft') {
    return this.call('reset', { chargePointId, type });
  }

  changeAvailability(chargePointId: string, connectorId: number, type: 'Operative' | 'Inoperative') {
    return this.call('change-availability', { chargePointId, connectorId, type });
  }

  reserveNow(chargePointId: string, connectorId: number, reservationId: number, idTag: string, expiryDate: Date) {
    return this.call('reserve-now', { chargePointId, connectorId, reservationId, idTag, expiryDate: expiryDate.toISOString() });
  }

  cancelReservation(chargePointId: string, reservationId: number) {
    return this.call('cancel-reservation', { chargePointId, reservationId });
  }

  /** Límite de potencia de una transacción (SetChargingProfile TxProfile, en W). 0 = en pausa. */
  setChargingProfile(chargePointId: string, connectorId: number, transactionId: number, limitW: number) {
    return this.call('set-charging-profile', { chargePointId, connectorId, transactionId, limitW });
  }
}
