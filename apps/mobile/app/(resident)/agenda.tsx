import { useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { CommunityEvent } from '@condominio360/shared';
import { api } from '../../src/api';
import { EvItem } from '../../src/community';
import { addD, dateLaPaz, dayName, laPaz, longDate } from '../../src/format';
import { H3, Hdr, Mute, Page, Seg } from '../../src/kit';

type F = 'todo' | 'act' | 'avisos' | 'mios';

/** Agenda del condominio (prototipo `P.agenda`, filtro `agf`). */
export default function Agenda() {
  const [f, setF] = useState<F>('todo');
  const ev = useQuery({ queryKey: ['agenda'], queryFn: () => api.agenda.list() });
  const today = laPaz().date;
  const keep = (e: CommunityEvent) =>
    f === 'todo' || (f === 'act' && (e.kind === 'ACTIVIDAD' || e.kind === 'VERDE')) || (f === 'avisos' && (e.kind === 'AVISO' || e.kind === 'ASAMBLEA')) || (f === 'mios' && e.going);
  const g = new Map<string, CommunityEvent[]>();
  for (const e of (ev.data ?? []).filter(keep)) {
    const d = dateLaPaz(e.startsAt);
    g.set(d, [...(g.get(d) ?? []), e]);
  }
  return (
    <Page>
      <Hdr title="Agenda del condominio" />
      <Seg
        value={f}
        onChange={setF}
        options={[
          { key: 'todo', label: 'Todo' },
          { key: 'act', label: 'Actividades' },
          { key: 'avisos', label: 'Avisos' },
          { key: 'mios', label: 'Mi agenda' },
        ]}
      />
      {[...g.entries()].map(([d, list]) => (
        <View key={d}>
          <H3 style={{ fontSize: 15, marginTop: 8, marginBottom: 10, marginHorizontal: 20 }}>{`${dayName(d)}${d === today || d === addD(today, 1) ? ' · ' + longDate(d) : ''}`}</H3>
          <View style={{ gap: 10, marginHorizontal: 16 }}>
            {list.map((e) => (
              <EvItem key={e.id} e={e} />
            ))}
          </View>
        </View>
      ))}
      {ev.data && g.size === 0 && <Mute center style={{ marginTop: 12 }}>Nada por aquí todavía.</Mute>}
      <View style={{ height: 24 }} />
    </Page>
  );
}
