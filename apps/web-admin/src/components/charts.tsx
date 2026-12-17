import { useState, type ReactNode } from 'react';
import { useSize } from '../lib/useSize';

/**
 * Gráficos SVG livianos del panel (Indicadores). Colores categóricos en orden fijo desde charts.css
 * (--c1 verde, --c2 azul, --c3 ámbar, --c4 cian; --c0 gris de contexto), validados en claro y oscuro.
 * Cada gráfico tiene tooltip al pasar el mouse y su tabla en «Ver datos».
 */
export const SERIES = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)'] as const;
export const CONTEXT = 'var(--c0)';

export type Series = { name: string; color: string; values: number[] };

/** Máximo «redondo» del eje y sus marcas. */
function niceScale(max: number, integer = false, ticks = 4) {
  if (max <= 0) return { top: integer ? 4 : 1, step: integer ? 1 : 0.25 };
  const raw = max / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  // Conteos (visitas, cargas): marcas enteras, sin «2,5» ni repetidos.
  if (integer) step = step < 1 ? 1 : step === 2.5 * mag && mag < 10 ? 3 * mag : Math.ceil(step);
  return { top: step * Math.ceil(max / step), step };
}

/** Barra con las puntas de arriba redondeadas (4 px) y apoyada en la base. */
function barPath(x: number, y: number, w: number, h: number) {
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

function Legend({ items }: { items: { name: string; color: string }[] }) {
  return (
    <div className="ch-legend">
      {items.map((s) => (
        <span key={s.name}>
          <i style={{ background: s.color }} />
          {s.name}
        </span>
      ))}
    </div>
  );
}

/** Columnas agrupadas sobre un único eje. */
export function Columns({
  labels,
  series,
  format,
  axisFormat = format,
  height = 220,
  tickEvery = 1,
  integer = false,
}: {
  labels: string[];
  series: Series[];
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  height?: number;
  tickEvery?: number;
  integer?: boolean;
}) {
  const [ref, { w }] = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 56, r: 8, t: 10, b: 26 };
  const W = Math.max(w, 280);
  const ih = height - pad.t - pad.b;
  const iw = W - pad.l - pad.r;
  const max = Math.max(0, ...series.flatMap((s) => s.values));
  const { top, step } = niceScale(max, integer);
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  const band = iw / Math.max(1, labels.length);
  const groupW = Math.min(band * 0.72, series.length * 26);
  const gap = 2;
  const barW = (groupW - gap * (series.length - 1)) / series.length;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);

  return (
    <div className="ch" ref={ref}>
      {series.length > 1 && <Legend items={series} />}
      <svg width={W} height={height} role="img" aria-label={series.map((s) => s.name).join(', ')} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'ch-base' : 'ch-grid'} />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="ch-ax">
              {axisFormat(t)}
            </text>
          </g>
        ))}
        {labels.map((lab, i) => {
          const gx = pad.l + band * i + (band - groupW) / 2;
          return (
            <g key={lab + i}>
              {hover === i && <rect x={pad.l + band * i} y={pad.t} width={band} height={ih} className="ch-hl" />}
              {series.map((s, k) => {
                const v = s.values[i] ?? 0;
                return <path key={s.name} d={barPath(gx + k * (barW + gap), y(v), barW, y(0) - y(v))} fill={s.color} />;
              })}
              {i % tickEvery === 0 && (
                <text x={pad.l + band * i + band / 2} y={height - 8} textAnchor="middle" className="ch-ax">
                  {lab}
                </text>
              )}
              <rect x={pad.l + band * i} y={pad.t} width={band} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="ch-tip" style={{ left: Math.min(pad.l + band * hover + band / 2, W - 90), top: 18 }}>
          <b>{labels[hover]}</b>
          {series.map((s) => (
            <span key={s.name}>
              <i style={{ background: s.color }} />
              {s.name}
              <em>{format(s.values[hover] ?? 0)}</em>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Anillo con huecos de 2 px entre segmentos y leyenda con valor y porcentaje. */
export function Donut({ items, format, center, sub }: { items: { name: string; value: number; color: string }[]; format: (v: number) => string; center: string; sub: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = items.reduce((t, i) => t + i.value, 0);
  const R = 70;
  const r = 48;
  let acc = 0;
  const arcs = items.map((it) => {
    const a0 = (acc / (total || 1)) * Math.PI * 2;
    acc += it.value;
    const a1 = (acc / (total || 1)) * Math.PI * 2;
    return { ...it, a0, a1 };
  });
  const pt = (a: number, rad: number) => [80 + rad * Math.sin(a), 80 - rad * Math.cos(a)];
  const arc = (a0: number, a1: number) => {
    if (a1 - a0 >= Math.PI * 2 - 1e-6) a1 = a0 + Math.PI * 2 - 1e-4;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const [x0, y0] = pt(a0, R);
    const [x1, y1] = pt(a1, R);
    const [x2, y2] = pt(a1, r);
    const [x3, y3] = pt(a0, r);
    return `M${x0},${y0}A${R},${R} 0 ${large} 1 ${x1},${y1}L${x2},${y2}A${r},${r} 0 ${large} 0 ${x3},${y3}Z`;
  };
  const h = hover !== null ? arcs[hover] : null;
  return (
    <div className="donut">
      <svg viewBox="0 0 160 160" width="170" height="170" role="img" aria-label={sub} onMouseLeave={() => setHover(null)}>
        {total === 0 ? (
          <circle cx="80" cy="80" r={(R + r) / 2} fill="none" strokeWidth={R - r} className="ch-empty" />
        ) : (
          arcs.map((a, i) => (
            <path
              key={a.name}
              d={arc(a.a0, a.a1)}
              fill={a.color}
              className="ch-seg"
              opacity={hover === null || hover === i ? 1 : 0.35}
              onMouseEnter={() => setHover(i)}
            />
          ))
        )}
        <text x="80" y="78" textAnchor="middle" className="donut-v">
          {h ? (total ? `${Math.round((h.value / total) * 100)}%` : '0%') : center}
        </text>
        <text x="80" y="96" textAnchor="middle" className="ch-ax">
          {h ? format(h.value) : sub}
        </text>
      </svg>
      <ul className="donut-l">
        {items.map((it, i) => (
          <li key={it.name} className={hover === i ? 'on' : ''} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <i style={{ background: it.color }} />
            <span>{it.name}</span>
            <b>{format(it.value)}</b>
            <em>{total ? `${Math.round((it.value / total) * 100)}%` : '–'}</em>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Indicador de proporción (0–1) en anillo, pa' las tarjetas de arriba. */
export function RingStat({ value, label, detail, color = SERIES[0] }: { value: number; label: string; detail: ReactNode; color?: string }) {
  const v = Math.max(0, Math.min(1, value || 0));
  const C = 2 * Math.PI * 22;
  return (
    <div className="kpi ring-kpi">
      <svg viewBox="0 0 56 56" width="56" height="56" aria-hidden="true">
        <circle cx="28" cy="28" r="22" className="ring-tr" />
        <circle cx="28" cy="28" r="22" className="ring-v" stroke={color} strokeDasharray={`${v * C} ${C}`} transform="rotate(-90 28 28)" />
      </svg>
      <div>
        <span>{label}</span>
        <b>{Math.round(v * 100)}%</b>
        <em>{detail}</em>
      </div>
    </div>
  );
}

/** Barras horizontales de una sola serie (magnitud), con el valor escrito al final. */
export function HBars({ rows, color = SERIES[0], format = (v: number) => String(v) }: { rows: { name: string; value: number }[]; color?: string; format?: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="bars">
      {rows.map((r) => (
        <div key={r.name} className="bar" title={`${r.name}: ${format(r.value)}`}>
          <span>{r.name}</span>
          <div className="tr">
            <i style={{ width: `${(r.value / max) * 100}%`, background: color }} />
          </div>
          <span className="num">{format(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** Tabla accesible con los mismos datos del gráfico. */
export function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="tv">
      <summary>Ver datos</summary>
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={h} className={i ? 'num' : undefined}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={j ? 'num' : undefined}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
