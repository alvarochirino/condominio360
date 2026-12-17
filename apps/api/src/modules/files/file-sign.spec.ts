import { signedFileUrl, verifySignature } from './file-sign';

describe('URL firmada de archivos privados', () => {
  const now = Date.UTC(2026, 11, 17, 12);
  const url = new URL(signedFileUrl('https://api.x.bo', 's3cret', 'file1', 3600, now));
  const exp = url.searchParams.get('exp');
  const sig = url.searchParams.get('sig');

  it('arma la URL de descarga y la firma vale mientras no vence', () => {
    expect(url.pathname).toBe('/api/v1/files/file1');
    expect(verifySignature('s3cret', 'file1', exp, sig, now)).toBe(true);
    expect(verifySignature('s3cret', 'file1', exp, sig, now + 3599_000)).toBe(true);
  });

  it('rechaza firmas vencidas, de otro archivo, con otra clave o alteradas', () => {
    expect(verifySignature('s3cret', 'file1', exp, sig, now + 3601_000)).toBe(false);
    expect(verifySignature('s3cret', 'file2', exp, sig, now)).toBe(false);
    expect(verifySignature('otra', 'file1', exp, sig, now)).toBe(false);
    expect(verifySignature('s3cret', 'file1', String(Number(exp) + 999), sig, now)).toBe(false);
    expect(verifySignature('s3cret', 'file1', exp, undefined, now)).toBe(false);
    expect(verifySignature('s3cret', 'file1', 'abc', sig, now)).toBe(false);
  });
});
