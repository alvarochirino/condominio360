/**
 * `qrSvg(tok)` del prototipo admin: patrón determinístico de 21×21 a partir del código, con los tres
 * marcadores de posición. Es un QR simulado (no decodificable); en portería el código se valida igual
 * contra POST /access/validate. Blanco y negro fijos, como en el prototipo, para que contraste en ambos temas.
 */
export function QrSvg({ token }: { token: string }) {
  let h = 0;
  for (const c of token) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  let s2 = h || 7;
  const rr = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;
  const N = 21;
  const cells: [number, number][] = [];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const inF = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
      if (!inF && rr() < 0.48) cells.push([x, y]);
    }
  const fin = (x: number, y: number) => (
    <g key={`f${x}-${y}`}>
      <rect x={x} y={y} width="7" height="7" fill="#111" />
      <rect x={x + 1} y={y + 1} width="5" height="5" fill="#fff" />
      <rect x={x + 2} y={y + 2} width="3" height="3" fill="#111" />
    </g>
  );
  return (
    <svg viewBox={`0 0 ${N} ${N}`} shapeRendering="crispEdges" aria-label="Código QR simulado">
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#111" />
      ))}
      {fin(0, 0)}
      {fin(14, 0)}
      {fin(0, 14)}
    </svg>
  );
}
