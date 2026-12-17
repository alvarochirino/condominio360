import { ALL_MODULES, LABELS } from '@condominio360/shared';

type Data = Record<string, unknown> | null | undefined;

const MODE: Record<string, string> = { solar: 'autoconsumo solar', tarifa: 'ahorro en punta', respaldo: 'respaldo' };
const bs = (cents: unknown) => `Bs ${(Number(cents) / 100).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const moduleName = (key: unknown) => ALL_MODULES.find((m) => m.key === key)?.label ?? String(key);
const ticketStatus = (s: unknown) => (s ? (LABELS.ticketStatus as Record<string, string>)[String(s)] ?? String(s) : '');

/**
 * Texto de auditoría como lo muestra el prototipo (`audit(msg)`): una frase en castellano por acción.
 * Las acciones sin texto propio muestran su código.
 */
export function auditText(action: string, entity: string, data: Data): string {
  const d = data ?? {};
  switch (action) {
    case 'LOGIN':
      return 'Inicio de sesión';
    case 'MODULE_ENABLED':
      return `Módulo ${moduleName(d.key)} activado`;
    case 'MODULE_DISABLED':
      return `Módulo ${moduleName(d.key)} desactivado`;
    case 'SETTINGS_UPDATED':
      return 'Configuración del condominio actualizada';
    case 'BUDGET_UPDATED':
      return `Presupuesto mensual: ${bs(d.budgetCents)}`;
    case 'EMS_RULES_UPDATED': {
      const parts = [
        d.mode && `modo ${MODE[String(d.mode)] ?? d.mode}`,
        d.reservePct !== undefined && `reserva ${d.reservePct} %`,
        d.gridKw !== undefined && `límite ${d.gridKw} kW`,
      ].filter(Boolean);
      return parts.length ? `Reglas EMS: ${parts.join(', ')}` : 'Reglas EMS actualizadas';
    }
    case 'GRID_OUTAGE_SIMULATED':
      return 'Simulación de corte de red';
    case 'GRID_RESTORED':
      return 'Red restablecida';
    case 'EV_POLICY_UPDATED':
      return 'Políticas de carga EV actualizadas';
    case 'TARIFF_UPDATED':
      return `Tarifa EV: ${bs(d.centsPerKwh)}/kWh`;
    case 'CHARGER_CREATED':
      return `Cargador registrado: ${d.chargePointId ?? ''}`.trim();
    case 'CHARGER_FAULT_REPORTED':
      return d.ticket ? `Falla reportada en un cargador · OT-${d.ticket} creada` : 'Falla reportada en un cargador';
    case 'CHARGER_REPAIRED':
      return 'Cargador marcado como reparado';
    case 'CHARGER_RESET':
    case 'CHARGER_ENABLE':
    case 'CHARGER_DISABLE':
      return `Comando al cargador: ${action.slice(8).toLowerCase()}`;
    case 'EV_SESSION_REQUESTED':
      return 'Carga EV autorizada';
    case 'EV_SESSION_STOP_REQUESTED':
      return 'Carga EV detenida manualmente';
    case 'EV_RESERVATION_CREATED':
      return 'Reserva de cargador';
    case 'EV_RESERVATION_CANCELLED':
      return 'Reserva de cargador cancelada';
    case 'PACK_CREATED':
      return 'Pack de energía creado';
    case 'PACK_PURCHASED':
      return 'Pack de energía comprado';
    case 'TICKET_CREATED':
      return d.number ? `OT-${d.number} creada` : 'Ticket de mantenimiento creado';
    case 'TICKET_UPDATED':
      return d.status ? `Orden de trabajo → ${ticketStatus(d.status).toLowerCase()}` : 'Orden de trabajo actualizada';
    case 'EXPENSAS_EMITTED':
      return `Expensas emitidas ${d.period ?? ''}: ${d.created ?? 0} unidades`;
    case 'EXTRAORDINARY_CHARGED':
      return `Cuota extraordinaria: ${d.concept ?? ''}`.trim();
    case 'CHARGE_CREATED':
      return `Cargo registrado: ${bs(d.amountCents)}`;
    case 'PAYMENTS_RECONCILED':
      return `Conciliación automática de ${d.count ?? 0} pagos`;
    case 'PAYMENT_REPORTED':
      return `Pago informado: ${bs(d.amountCents)}`;
    case 'PAYMENT_CONFIRMED':
      return `Pago confirmado: ${bs(d.amountCents)}`;
    case 'PAYMENT_REJECTED':
      return 'Pago rechazado';
    case 'RESERVATION_CREATED':
      return 'Reserva de área común';
    case 'RESERVATION_CANCELLED':
      return Number(d.penaltyCents) > 0 ? 'Reserva cancelada con penalización' : 'Reserva cancelada';
    case 'PASS_CREATED':
      return `Pase QR para ${d.visitor ?? 'visita'}`;
    case 'PASS_REVOKED':
      return 'Pase QR revocado';
    case 'PARCEL_RECEIVED':
      return 'Paquete recibido en portería';
    case 'PARCEL_DELIVERED':
      return 'Paquete entregado';
    case 'ECO_LOGGED':
      return `EcoResidente: ${d.action ?? 'acción'} × ${d.quantity ?? ''}${d.pending ? ' (por validar)' : ''}`;
    case 'ECO_LOG_UPDATED':
      return 'EcoResidente: registro corregido';
    case 'ECO_LOG_DELETED':
      return `EcoResidente: registro borrado (${d.action ?? ''})`;
    case 'ECO_LOG_VALIDATED':
      return `EcoResidente: acción validada (${d.action ?? ''})`;
    case 'ECO_LOG_REJECTED':
      return `EcoResidente: acción rechazada (${d.action ?? ''})`;
    case 'ECO_ACTION_CREATED':
      return `EcoResidente: acción nueva en el catálogo: ${d.label ?? ''}`;
    case 'ECO_ACTION_UPDATED':
      return `EcoResidente: acción del catálogo editada: ${d.label ?? ''}`;
    case 'ECO_CHALLENGE_CREATED':
      return `EcoResidente: reto publicado: ${d.title ?? ''}`;
    case 'ECO_CHALLENGE_UPDATED':
      return `EcoResidente: reto editado: ${d.title ?? ''}`;
    case 'ECO_RANKING_OPT':
      return d.optIn ? 'EcoResidente: la unidad aparece en el ranking' : 'EcoResidente: la unidad sale del ranking';
    case 'PET_CREATED':
      return `Mascota registrada: ${d.name ?? ''}`;
    case 'PET_UPDATED':
      return 'Ficha de mascota actualizada';
    case 'PET_DEACTIVATED':
      return 'Mascota dada de baja';
    case 'PET_PHOTO_UPDATED':
      return 'Foto de mascota actualizada';
    case 'PET_VACCINATION_ADDED':
      return `Vacuna cargada: ${d.vaccine ?? ''}`;
    case 'PET_VACCINATION_DELETED':
      return 'Vacuna borrada del carnet';
    case 'PET_TREATMENT_ADDED':
      return `Tratamiento cargado (${d.doses ?? ''} dosis)`;
    case 'PET_TREATMENT_CLOSED':
      return 'Tratamiento cerrado';
    case 'PET_DOSE_TAKEN':
      return 'Dosis marcada como dada';
    case 'PET_BOOKING_CREATED':
      return `Reserva pa’ mascota${d.nights ? ` (${d.nights} noches)` : ''}`;
    case 'PET_BOOKING_CONFIRMADA':
      return 'Reserva de mascota confirmada';
    case 'PET_BOOKING_EN_CURSO':
      return 'Reserva de mascota en curso';
    case 'PET_BOOKING_FINALIZADA':
      return 'Reserva de mascota finalizada';
    case 'PET_BOOKING_CANCELADA':
      return 'Reserva de mascota cancelada';
    case 'PET_BOOKING_RATED':
      return `Reserva de mascota calificada con ${d.rating ?? ''}`;
    case 'PET_BOOKING_UPDATED':
      return 'Reserva de mascota actualizada';
    case 'PET_SERVICE_CREATED':
      return `Servicio pa’ mascotas: ${d.name ?? ''}`;
    case 'PET_SERVICE_UPDATED':
      return 'Servicio pa’ mascotas editado';
    case 'PET_TIP_CREATED':
      return `Consejo pa’ mascotas: ${d.title ?? ''}`;
    case 'PET_TIP_UPDATED':
      return 'Consejo pa’ mascotas editado';
    case 'PET_VET_CREATED':
      return `Veterinaria agregada: ${d.name ?? ''}`;
    case 'PET_VET_UPDATED':
      return 'Veterinaria editada';
    case 'PET_VET_DELETED':
      return `Veterinaria quitada: ${d.name ?? ''}`;
    case 'PET_RULES_UPDATED':
      return 'Normas de mascotas actualizadas';
    case 'SERVICE_URGENT':
      return `Asistencia inmediata pedida: ${d.service ?? ''}`.trim();
    case 'PARCEL_OPTION_CREATED':
      return `Opción de paquetería agregada: ${d.label ?? ''}`.trim();
    case 'PARCEL_OPTION_UPDATED':
      return d.active === false ? `Opción de paquetería pausada: ${d.label ?? ''}`.trim() : `Opción de paquetería editada: ${d.label ?? ''}`.trim();
    case 'CONTACT_CREATED':
      return `Contacto de emergencia agregado: ${d.label ?? ''}`.trim();
    case 'CONTACT_UPDATED':
      return `Contacto de emergencia editado: ${d.label ?? ''}`.trim();
    case 'CONTACT_DELETED':
      return `Contacto de emergencia quitado: ${d.label ?? ''}`.trim();
    case 'ANNOUNCEMENT_CREATED':
      return 'Publicación creada';
    case 'ANNOUNCEMENT_UPDATED':
      return 'Publicación actualizada';
    case 'ANNOUNCEMENT_DELETED':
      return 'Publicación eliminada';
    case 'ANNOUNCEMENT_INTEREST':
      return 'Interés en una publicación';
    case 'UNIT_CREATED':
      return `Unidad creada: ${d.code ?? ''}`.trim();
    case 'RESIDENT_ADDED':
      return 'Residente agregado a una unidad';
    case 'RESIDENT_REMOVED':
      return 'Residente quitado de una unidad';
    case 'PLATFORM_BOOTSTRAP':
      return 'Plataforma inicializada (superadministrador y primer condominio)';
    case 'PUSH_TEST_SENT':
      return 'Aviso de prueba enviado a sus teléfonos';
    case 'AREA_CREATED':
      return 'Área común creada';
    case 'AREA_UPDATED':
      return 'Área común editada';
    case 'USER_ADDED':
      return 'Personal agregado';
    case 'MEMBERSHIP_ENABLED':
      return 'Acceso de usuario habilitado';
    case 'MEMBERSHIP_DISABLED':
      return 'Acceso de usuario deshabilitado';
    case 'KID_CONSENT_GIVEN':
      return `Consentimiento del adulto responsable para ${d.name ?? 'un velatacú'}`;
    case 'KID_CONSENT_REVOKED':
      return 'Consentimiento infantil revocado';
    case 'CARBON_FACTOR_SAVED':
      return `Factor de captura de ${d.key}: ${d.kgPerYear} kg CO₂/año`;
    case 'TREE_ADOPTED':
      return `Árbol adoptado por ${d.kid}`;
    default:
      if (action.startsWith('RESERVATION_')) return `Reserva ${action.slice(12).toLowerCase()}`;
      return `${action} · ${entity}`;
  }
}
