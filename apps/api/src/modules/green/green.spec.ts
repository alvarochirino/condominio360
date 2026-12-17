import { BadRequestException } from '@nestjs/common';
import { auditText } from '../platform/audit-text';
import { checkContent } from './green.controller';

describe('Rincón de los velatacuses: validación del contenido', () => {
  it('acepta un video con escenas [escena, texto]', () => {
    expect(() => checkContent('VIDEO', 'changuito', { min: '1 min', scenes: [['plaza', '¡Hola, velatacuses!']] })).not.toThrow();
  });
  it('rechaza videos sin escenas o sin edad', () => {
    expect(() => checkContent('VIDEO', 'joven', { min: '1 min', scenes: [] })).toThrow(BadRequestException);
    expect(() => checkContent('VIDEO', null, { min: '1 min', scenes: [['plaza', 'x']] })).toThrow(BadRequestException);
  });
  it('la respuesta correcta tiene que ser una de las opciones', () => {
    expect(() => checkContent('QUIZ', 'joven', { options: ['a', 'b'], answer: 1, explain: 'porque sí' })).not.toThrow();
    expect(() => checkContent('QUIZ', 'joven', { options: ['a', 'b'], answer: 2, explain: 'x' })).toThrow(BadRequestException);
    expect(() => checkContent('QUIZ', 'joven', { options: ['a'], answer: 0, explain: 'x' })).toThrow(BadRequestException);
  });
  it('las normas valen pa’ todas las edades pero necesitan escena', () => {
    expect(() => checkContent('NORMA', null, { scene: 'pool' })).not.toThrow();
    expect(() => checkContent('NORMA', null, {})).toThrow(BadRequestException);
  });
  it('la auditoría registra el consentimiento del adulto', () => {
    expect(auditText('KID_CONSENT_GIVEN', 'KidProfile', { name: 'Sofía' })).toBe('Consentimiento del adulto responsable para Sofía');
  });
});
