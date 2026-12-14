import type { ReactElement } from 'react';
import type { EnergyLive } from '@condominio360/shared';
import { fmt, pct } from '../lib/format';
import { useSize } from '../lib/useSize';

function niceStep(v: number) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

/** "Curva de potencia" de 24 h: `drawChart` de docs/prototipos/admin-v0.1.html (valores en kW). */
export function PowerChart({ e }: { e: EnergyLive }) {
  const [ref, { w: W, h: H }] = useSize<SVGSVGElement>();
  const out: ReactElement[] = [];
  if (W && H) {
    const nar = W < 520;
    const m = { l: 42, r: nar ? 14 : 112, t: 14, b: 28 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const h = e.hist.map((p) => ({ h: p.h, pv: p.pvW / 1000, load: p.loadW / 1000, ev: p.evW / 1000, grid: p.gridW / 1000, soc: (p.socPct ?? 0) / 100 }));
    const en = e.hasSolar;
    const mx = Math.max(10, ...h.map((p) => Math.max(p.pv, p.load + p.ev, p.grid)));
    const st = niceStep(mx / 4), top = Math.ceil((mx * 1.05) / st) * st;
    const x = (v: number) => m.l + (v / 24) * iw;
    const y = (v: number) => m.t + ih - (v / top) * ih;
    let k = 0;
    for (let v = 0; v <= top + 1e-9; v += st) {
      out.push(<line key={k++} x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} stroke="var(--line)" />);
      out.push(<text key={k++} x={m.l - 6} y={y(v) + 4} textAnchor="end" fontSize={12} fill="var(--mute)">{fmt(v)}</text>);
    }
    out.push(<text key={k++} x={m.l - 6} y={m.t - 2} textAnchor="end" fontSize={11} fill="var(--mute)">kW</text>);
    (nar ? [0, 6, 12, 18, 24] : [0, 3, 6, 9, 12, 15, 18, 21, 24]).forEach((v) =>
      out.push(<text key={k++} x={x(v)} y={H - 8} textAnchor="middle" fontSize={12} fill="var(--mute)">{String(v).padStart(2, '0')}h</text>),
    );
    if (h.length > 1) {
      const L = (f: (p: (typeof h)[number]) => number) => h.map((p, i) => (i ? 'L' : 'M') + x(p.h).toFixed(1) + ' ' + y(f(p)).toFixed(1)).join('');
      if (en) out.push(<path key={k++} d={`M${x(h[0].h)} ${y(0)}${L((p) => p.pv).replace('M', 'L')}L${x(h[h.length - 1].h)} ${y(0)}Z`} fill="color-mix(in srgb,var(--sun) 28%,transparent)" stroke="var(--sun)" strokeWidth={2} />);
      out.push(<path key={k++} d={L((p) => p.load + p.ev)} fill="none" stroke="var(--green)" strokeWidth={2.4} />);
      if (e.hasEv) out.push(<path key={k++} d={L((p) => p.ev)} fill="none" stroke="var(--cyan)" strokeWidth={2} />);
      out.push(<path key={k++} d={L((p) => p.grid)} fill="none" stroke="var(--graph)" strokeWidth={1.6} strokeDasharray="5 4" />);
      if (e.hasBess) out.push(<path key={k++} d={h.map((p, i) => (i ? 'L' : 'M') + x(p.h).toFixed(1) + ' ' + (m.t + ih - p.soc * ih).toFixed(1)).join('')} fill="none" stroke="var(--blue)" strokeWidth={1.6} />);
      const lp = h[h.length - 1], nx = x(lp.h);
      out.push(<line key={k++} x1={nx} x2={nx} y1={m.t} y2={m.t + ih} stroke="var(--mute)" strokeDasharray="2 3" />);
      if (!nar) {
        const labs: [number, string, string][] = [];
        if (en) labs.push([y(lp.pv), 'Solar ' + fmt(lp.pv, 0), 'var(--sun)']);
        labs.push([y(lp.load + lp.ev), 'Demanda ' + fmt(lp.load + lp.ev, 0), 'var(--green)']);
        if (e.hasEv) labs.push([y(lp.ev), 'EV ' + fmt(lp.ev, 0), 'var(--cyan)']);
        labs.push([y(lp.grid), 'Red ' + fmt(lp.grid, 0), 'var(--graph)']);
        if (e.hasBess) labs.push([m.t + ih - lp.soc * ih, 'SOC ' + pct(lp.soc), 'var(--blue)']);
        labs.sort((a, b) => a[0] - b[0]);
        for (let i = 1; i < labs.length; i++) if (labs[i][0] - labs[i - 1][0] < 15) labs[i][0] = labs[i - 1][0] + 15;
        const over = labs.length ? labs[labs.length - 1][0] - (m.t + ih) : 0;
        if (over > 0) labs.forEach((l) => (l[0] -= over));
        labs.forEach((l) => out.push(<text key={k++} x={W - m.r + 8} y={l[0] + 4} fontSize={12} fontWeight={600} fill={l[2]}>{l[1]}</text>));
      }
    }
  }
  return <svg ref={ref} id="ch">{out}</svg>;
}

/** `legend(t)` del prototipo. */
export function PowerLegend({ e }: { e: EnergyLive }) {
  return (
    <div className="legend">
      {e.hasSolar && <span><i style={{ background: 'var(--sun)' }} />Generación solar</span>}
      <span><i style={{ background: 'var(--green)' }} />Demanda total</span>
      {e.hasEv && <span><i style={{ background: 'var(--cyan)' }} />Carga EV</span>}
      <span><i style={{ background: 'var(--graph)' }} />Importación de red</span>
      {e.hasBess && <span><i style={{ background: 'var(--blue)' }} />Estado de carga BESS (0–100 %)</span>}
    </div>
  );
}
