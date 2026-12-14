import type { EnergyLive } from '@condominio360/shared';
import { fmt, pct } from '../lib/format';
import { useSize } from '../lib/useSize';

type NodeKey = 'solar' | 'red' | 'bess' | 'cond' | 'ev';

/** Colores de `FLOWC` del prototipo. */
export const FLOWC: Record<NodeKey, string> = { solar: 'var(--sun)', red: 'var(--graph)', bess: 'var(--blue)', cond: 'var(--green)', ev: 'var(--cyan)' };

/** Duración de la animación según potencia (kW): `setFlow` del prototipo. */
function flowAnim(p: number, rev = false) {
  const on = p > 0.05;
  return {
    className: `flow${on ? '' : ' off'}${rev ? ' rev' : ''}`,
    style: { animationDuration: on ? `${Math.max(0.35, 1.6 - p / 30).toFixed(2)}s` : '1s' },
  };
}

/**
 * "Flujo de potencia en tiempo real": `flowBuild` + `flowUpdate` de docs/prototipos/admin-v0.1.html.
 * Mismas posiciones relativas, curvas, cajas, tipografías y colores; valores en kW.
 */
export function PowerFlow({ e }: { e: EnergyLive }) {
  const [ref, { w: W, h: H }] = useSize<SVGSVGElement>();
  const n = e.now;
  const kw = (w: number) => w / 1000;
  const pv = kw(n.pvW), load = kw(n.loadW), ev = kw(n.evW), grid = kw(n.gridW), exp = kw(n.exportW), bch = kw(n.bessChargeW), bdis = kw(n.bessDischargeW);

  let body = null;
  if (W && H) {
    const nar = W < 520, bw = nar ? 100 : 136, bh = nar ? 52 : 60;
    const P: Record<NodeKey | 'hub', [number, number]> = {
      solar: [W * 0.18, H * 0.2], red: [W * 0.18, H * 0.78], cond: [W * 0.82, H * 0.2], ev: [W * 0.82, H * 0.78], bess: [W * 0.5, H - bh / 2 - 6], hub: [W * 0.5, H * 0.42],
    };
    const nodes = ([
      ['solar', 'Solar FV', e.hasSolar],
      ['red', 'Red eléctrica', true],
      ['bess', 'BESS', e.hasBess],
      ['cond', 'Condominio', true],
      ['ev', 'Cargadores EV', e.hasEv],
    ] as [NodeKey, string, boolean][]).filter((x) => x[2]);
    const [hx, hy] = P.hub;
    const path = (k: NodeKey) => {
      const [x, y] = P[k];
      if (k === 'bess') return `M${x} ${y - bh / 2}L${hx} ${hy + 22}`;
      const src = k === 'solar' || k === 'red';
      const mx = (x + hx) / 2;
      return src ? `M${x} ${y}C${mx} ${y} ${mx} ${hy} ${hx} ${hy}` : `M${hx} ${hy}C${mx} ${hy} ${mx} ${y} ${x} ${y}`;
    };
    const anim: Record<NodeKey, ReturnType<typeof flowAnim>> = {
      solar: flowAnim(pv),
      red: flowAnim(grid + exp, exp > 0.05 && grid < 0.05),
      bess: flowAnim(bch + bdis, bch > bdis),
      cond: flowAnim(load),
      ev: flowAnim(ev),
    };
    const value: Record<NodeKey, string> = {
      solar: `${fmt(pv, 1)} kW`,
      red: e.outage ? 'Sin servicio' : exp > 0.05 ? `−${fmt(exp, 1)} kW` : `${fmt(grid, 1)} kW`,
      bess: `${pct((n.socPct ?? 0) / 100)} · ${bdis > 0.05 ? '−' + fmt(bdis, 1) : bch > 0.05 ? '+' + fmt(bch, 1) : '0'} kW`,
      cond: `${fmt(load, 1)} kW`,
      ev: `${fmt(ev, 1)} kW · ${n.evSessions}`,
    };
    body = (
      <>
        {nodes.map(([k]) => (
          <g key={`p-${k}`}>
            <path d={path(k)} stroke="var(--line)" strokeWidth={7} fill="none" />
            <path d={path(k)} stroke={FLOWC[k]} strokeWidth={4.5} className={anim[k].className} style={anim[k].style} />
          </g>
        ))}
        <circle cx={hx} cy={hy} r={24} fill="var(--leaf)" />
        <text x={hx} y={hy + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff">
          EMS
        </text>
        {nodes.map(([k, label]) => {
          const [x, y] = P[k];
          return (
            <g key={`n-${k}`}>
              <rect x={x - bw / 2} y={y - bh / 2} width={bw} height={bh} rx={12} fill="var(--panel)" stroke="var(--line)" />
              <circle cx={x - bw / 2 + 14} cy={y - bh / 2 + 17} r={5} fill={FLOWC[k]} />
              <text x={x - bw / 2 + 25} y={y - bh / 2 + 21} fontSize={nar ? 11 : 12.5} fill="var(--mute)">
                {label}
              </text>
              <text x={x - bw / 2 + 12} y={y + bh / 2 - 12} fontSize={nar ? 14 : 17} fontWeight={700} fill="var(--ink)">
                {value[k]}
              </text>
            </g>
          );
        })}
      </>
    );
  }
  return (
    <svg ref={ref} id="flow" aria-label="Diagrama de flujo de potencia">
      {body}
    </svg>
  );
}
