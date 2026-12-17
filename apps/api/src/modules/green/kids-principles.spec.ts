import { parseRange } from '../files/files.controller';
import { checkContent } from './green.controller';
import { checkPrincipio, DEFAULT_PRINCIPLES, parseVideoUrl, videoThumb } from './kids-principles';

describe('Guardianes del monte', () => {
  it('las 7 estaciones de ejemplo son válidas y tienen 3 situaciones', () => {
    expect(DEFAULT_PRINCIPLES).toHaveLength(7);
    for (const p of DEFAULT_PRINCIPLES) {
      expect(() => checkPrincipio(p.data as unknown as Record<string, unknown>)).not.toThrow();
      expect(p.data.situaciones).toHaveLength(3);
    }
  });

  it('rechaza estaciones mal armadas', () => {
    const ok = DEFAULT_PRINCIPLES[0].data;
    const bad = (patch: object) => () => checkPrincipio({ ...ok, ...patch } as unknown as Record<string, unknown>);
    expect(bad({ situaciones: ok.situaciones.slice(0, 2) })).toThrow('3 a 5');
    expect(bad({ color: 'rojo' })).toThrow('Color');
    expect(bad({ icon: 'fuego' })).toThrow('Ícono');
    expect(bad({ situaciones: ok.situaciones.map((s) => ({ ...s, correcta: 9 })) })).toThrow('correcta');
    expect(bad({ situaciones: ok.situaciones.map((s) => ({ ...s, escena: 'marte' })) })).toThrow('Escena');
  });

  it('las estaciones no piden edad; el canal sí', () => {
    expect(() => checkContent('PRINCIPIO', null, DEFAULT_PRINCIPLES[1].data as unknown as Record<string, unknown>)).not.toThrow();
    expect(() => checkContent('CANAL', null, { provider: 'youtube', videoId: 'abcdefghijk', duracionSeg: 60 })).toThrow('edad');
    expect(() => checkContent('CANAL', 'changuito', { provider: 'youtube', videoId: 'abcdefghijk', duracionSeg: 5 })).toThrow('duración');
    expect(() => checkContent('CANAL', 'changuito', { provider: 'archivo', duracionSeg: 60 })).toThrow('Video inválido');
  });
});

describe('La tele del velatacú: enlaces', () => {
  it('acepta videos sueltos de YouTube y Vimeo', () => {
    expect(parseVideoUrl('https://www.youtube.com/watch?v=abcDEF12_-x&t=10')).toEqual({ provider: 'youtube', videoId: 'abcDEF12_-x' });
    expect(parseVideoUrl('https://youtu.be/abcDEF12_-x')).toEqual({ provider: 'youtube', videoId: 'abcDEF12_-x' });
    expect(parseVideoUrl('https://m.youtube.com/shorts/abcDEF12_-x')).toEqual({ provider: 'youtube', videoId: 'abcDEF12_-x' });
    expect(parseVideoUrl('https://vimeo.com/76979871')).toEqual({ provider: 'vimeo', videoId: '76979871' });
  });

  it('rechaza listas, canales y otros dominios', () => {
    expect(() => parseVideoUrl('https://www.youtube.com/playlist?list=PL123')).toThrow();
    expect(() => parseVideoUrl('https://www.youtube.com/@canal')).toThrow();
    expect(() => parseVideoUrl('https://vimeo.com/channels/staffpicks')).toThrow();
    expect(() => parseVideoUrl('https://evil.com/watch?v=abcDEF12_-x')).toThrow();
    expect(() => parseVideoUrl('https://youtube.com.evil.com/watch?v=abcDEF12_-x')).toThrow();
    expect(() => parseVideoUrl('javascript:alert(1)')).toThrow();
    expect(() => parseVideoUrl('no es un enlace')).toThrow();
  });

  it('miniatura de YouTube; Vimeo y MP4 sin miniatura externa', () => {
    expect(videoThumb({ provider: 'youtube', videoId: 'abcDEF12_-x', duracionSeg: 60 })).toBe('https://i.ytimg.com/vi/abcDEF12_-x/hqdefault.jpg');
    expect(videoThumb({ provider: 'vimeo', videoId: '1', duracionSeg: 60 })).toBeNull();
  });
});

describe('Descarga por partes (Range)', () => {
  it('interpreta rangos válidos', () => {
    expect(parseRange(undefined, 100)).toBeNull();
    expect(parseRange('bytes=0-9', 100)).toEqual({ start: 0, end: 9 });
    expect(parseRange('bytes=90-', 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange('bytes=-10', 100)).toEqual({ start: 90, end: 99 });
    expect(parseRange('bytes=50-500', 100)).toEqual({ start: 50, end: 99 });
  });
  it('rechaza rangos imposibles', () => {
    expect(parseRange('bytes=100-', 100)).toBe('invalid');
    expect(parseRange('bytes=9-1', 100)).toBe('invalid');
    expect(parseRange('items=0-1', 100)).toBe('invalid');
  });
});
