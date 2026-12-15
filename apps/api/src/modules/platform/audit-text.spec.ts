import { auditText } from './audit-text';

describe('auditText', () => {
  it('describe las acciones con el texto del prototipo', () => {
    expect(auditText('PAYMENTS_RECONCILED', 'Condominium', { count: 3 })).toBe('Conciliación automática de 3 pagos');
    expect(auditText('GRID_OUTAGE_SIMULATED', 'EnergySite', null)).toBe('Simulación de corte de red');
    expect(auditText('MODULE_DISABLED', 'Condominium', { key: 'SMART_ENERGY' })).toBe('Módulo Energía desactivado');
    expect(auditText('EMS_RULES_UPDATED', 'EnergySite', { mode: 'tarifa', reservePct: 40, gridKw: 90 })).toBe(
      'Reglas EMS: modo ahorro en punta, reserva 40 %, límite 90 kW',
    );
    expect(auditText('TICKET_CREATED', 'MaintenanceTicket', { number: 1004 })).toBe('OT-1004 creada');
  });
  it('muestra el código de las acciones sin texto propio', () => {
    expect(auditText('ALGO_NUEVO', 'Cosa', {})).toBe('ALGO_NUEVO · Cosa');
  });
});
