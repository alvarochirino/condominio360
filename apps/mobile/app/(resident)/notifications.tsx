import { Pressable } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../src/api';
import { Card, fmtDate, fmtTime, P, Screen } from '../../src/ui';

export default function Notifications() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notifications'], queryFn: api.notifications.list });
  const read = useMutation({ mutationFn: (id: string) => api.notifications.markRead(id), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });
  return (
    <Screen title="Notificaciones" onRefresh={() => void q.refetch()} refreshing={q.isFetching}>
      {q.data?.length === 0 && <P muted>Sin notificaciones.</P>}
      {q.data?.map((n) => (
        <Pressable key={n.id} onPress={() => !n.readAt && read.mutate(n.id)}>
          <Card tone={n.readAt ? undefined : 'primary'}>
            <P bold>{n.title}</P>
            <P>{n.body}</P>
            <P muted size={12}>{fmtDate(n.createdAt)} {fmtTime(n.createdAt)}</P>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
