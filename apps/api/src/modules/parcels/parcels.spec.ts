import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ContactDto } from '../condominiums/condominiums.controller';
import { CreateParcelDto, ParcelOptionDto } from './parcels.controller';

const errs = async <T extends object>(cls: new () => T, b: object) => (await validate(plainToInstance(cls, b))).map((e) => e.property).sort();

describe('Paquetería y contactos (fase 9)', () => {
  it('el alta de paquete acepta opción de lista, texto libre y foto', async () => {
    expect(await errs(CreateParcelDto, { unitId: 'u', optionId: 'o', carrierOptionId: 'c', photoFileId: 'f' })).toEqual([]);
    expect(await errs(CreateParcelDto, { unitId: 'u', description: 'Caja mediana', carrier: 'DHL' })).toEqual([]);
    expect(await errs(CreateParcelDto, { unitId: 'u', description: 'x' })).toEqual(['description']);
    expect(await errs(CreateParcelDto, {})).toEqual(['unitId']);
  });

  it('las opciones tienen tipo válido y texto corto', async () => {
    expect(await errs(ParcelOptionDto, { kind: 'EMPRESA', label: 'Yaigo' })).toEqual([]);
    expect(await errs(ParcelOptionDto, { kind: 'OTRA', label: 'y' })).toEqual(['kind', 'label']);
  });

  it('los contactos piden un teléfono marcable', async () => {
    expect(await errs(ContactDto, { kind: 'BOMBEROS', label: 'Bomberos', phone: '119' })).toEqual([]);
    expect(await errs(ContactDto, { kind: 'ADMINISTRACION', label: 'Administración', phone: '+591 3 340-0001' })).toEqual([]);
    expect(await errs(ContactDto, { kind: 'POLICIA', label: 'Policía', phone: 'javascript:1' })).toEqual(['phone']);
  });
});
