import { Injectable, NotImplementedException } from '@nestjs/common';
import type { EnergyProvider, EnergySample, SampleQuery } from './energy.provider';

/**
 * Adaptador Huawei FusionSolar (inversor SUN2000, BESS LUNA2000, Smart Power Sensor). PENDIENTE.
 *
 * TODO(integración Huawei) — no implementado a propósito para no inventar la API del fabricante:
 *  1. Elegir la vía de integración con el instalador: API Northbound de FusionSolar (nube) o Modbus TCP local
 *     a través del SmartLogger / inversor. Confirmar con la documentación vigente de Huawei para el modelo y la
 *     versión de firmware instalados: autenticación, límites de consulta, nombres de puntos y registros, unidades.
 *  2. Mapear las lecturas a `EnergySample`: generación FV, consumo del condominio (Smart Power Sensor),
 *     importación/inyección de red, carga/descarga y estado de carga del BESS. La carga EV sigue saliendo de OCPP.
 *  3. Definir qué reglas del EMS se envían al equipo (modo de operación del BESS, reserva, límite de inyección)
 *     y cuáles quedan en el EMS (margen para cargadores EV).
 *  4. Guardar credenciales por condominio fuera de la base (gestor de secretos) y registrar el estado de la
 *     integración en EnergyAsset (status CONNECTED / PENDING).
 * Hasta entonces, `EnergySite.provider = HUAWEI_FUSIONSOLAR` no se puede usar: el servicio cae al simulador.
 */
@Injectable()
export class HuaweiFusionSolarProvider implements EnergyProvider {
  readonly source = 'huawei' as const;

  async sample(_q: SampleQuery): Promise<EnergySample> {
    throw new NotImplementedException('La integración con Huawei FusionSolar todavía no está disponible');
  }
}
