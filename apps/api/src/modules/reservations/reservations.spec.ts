import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MAX_PHOTOS, UpdateAreaDto } from './reservations.controller';

const errors = async (b: object) => (await validate(plainToInstance(UpdateAreaDto, b))).map((e) => e.property);

describe('Áreas comunes: fotos', () => {
  it('acepta URLs http/https (también la de archivos subidos en local) y la lista vacía', async () => {
    expect(await errors({ photos: ['https://api-demo.up.railway.app/api/v1/files/abc', 'http://localhost:3000/api/v1/files/x'] })).toEqual([]);
    expect(await errors({ photos: [] })).toEqual([]);
  });

  it('rechaza textos que no son URL, otros protocolos y más fotos del máximo', async () => {
    expect(await errors({ photos: ['salon.jpg'] })).toEqual(['photos']);
    expect(await errors({ photos: ['javascript:alert(1)'] })).toEqual(['photos']);
    const many = Array.from({ length: MAX_PHOTOS + 1 }, (_, i) => `https://x.bo/f/${i}`);
    expect(await errors({ photos: many })).toEqual(['photos']);
  });
});
