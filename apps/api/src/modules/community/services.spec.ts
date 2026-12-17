import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ItemDto, RequestDto, isUrgentCategory } from './community.controller';

const errs = async <T extends object>(cls: new () => T, b: object) => (await validate(plainToInstance(cls, b))).map((e) => e.property).sort();

describe('Servicios por categoría (fase 11)', () => {
  it('sólo asistencia inmediata es urgente', () => {
    expect(isUrgentCategory('asistencia_inmediata')).toBe(true);
    expect(['mantenimiento_look', 'muebles_equipos', 'hogar', 'otra'].some(isUrgentCategory)).toBe(false);
  });

  it('el ítem acepta sólo categorías conocidas', async () => {
    const base = { name: 'Fuga de agua', provider: 'ElectroSur', priceCents: 0, unitLabel: 'con cotización' };
    expect(await errs(ItemDto, { ...base, category: 'muebles_equipos' })).toEqual([]);
    expect(await errs(ItemDto, { ...base, category: 'mascotas' })).toEqual(['category']);
  });

  it('el pedido puede venir sin fecha ni hora (urgente) pero no con formatos inválidos', async () => {
    expect(await errs(RequestDto, { serviceId: 's' })).toEqual([]);
    expect(await errs(RequestDto, { serviceId: 's', date: '2026-12-20', time: '10:00' })).toEqual([]);
    expect(await errs(RequestDto, { serviceId: 's', date: '20/12', time: '11:11' })).toEqual(['date', 'time']);
  });
});
