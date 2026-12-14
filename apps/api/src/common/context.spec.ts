import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { RequestContext } from './context';

const user = { id: 'u1', email: 'a@b.c', fullName: 'Ana', isSuperAdmin: false };

describe('RequestContext', () => {
  it('residente: usa su primera unidad por defecto y rechaza unidades ajenas', () => {
    const ctx = new RequestContext(user, 'c1', ['RESIDENTE'], ['unitA', 'unitB'], ['CORE']);
    expect(ctx.resolveUnit()).toBe('unitA');
    expect(ctx.resolveUnit('unitB')).toBe('unitB');
    expect(() => ctx.resolveUnit('otra')).toThrow(ForbiddenException);
    expect(ctx.isStaff).toBe(false);
  });

  it('personal: debe indicar la unidad y puede acceder a cualquiera del condominio', () => {
    const ctx = new RequestContext(user, 'c1', ['CONTADOR'], [], ['CORE']);
    expect(() => ctx.resolveUnit()).toThrow(BadRequestException);
    expect(ctx.resolveUnit('cualquiera')).toBe('cualquiera');
    expect(ctx.isFinance).toBe(true);
    expect(ctx.isManager).toBe(false);
  });

  it('superadministrador tiene todos los roles', () => {
    const ctx = new RequestContext({ ...user, isSuperAdmin: true }, 'c1', [], [], []);
    expect(ctx.hasRole('ADMINISTRADOR')).toBe(true);
    expect(() => ctx.assertUnitAccess('x')).not.toThrow();
  });
});
