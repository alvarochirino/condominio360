import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { SvgXml } from 'react-native-svg';
import { api } from '../../src/api';
import { CallGateSheet, camScene, IncidentSheet, Live, useClock } from '../../src/community';
import { laPaz } from '../../src/format';
import { Hdr, Page } from '../../src/kit';
import { useSheet } from '../../src/pay';
import { body } from '../../src/theme';
import { Button } from '../../src/ui';

/** Cámara a pantalla completa (prototipo `P.cam`): hablar con portería o reportar algo. */
export default function Cam() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const { sheet } = useSheet();
  const ts = useClock();
  const cams = useQuery({ queryKey: ['cameras'], queryFn: api.security.cameras });
  const condo = useQuery({ queryKey: ['condo'], queryFn: api.condominiums.current });
  const c = cams.data?.find((x) => x.key === key);
  useEffect(() => {
    if (key) void api.security.viewCamera(key).catch(() => undefined);
  }, [key]);
  return (
    <Page>
      <Hdr title={c?.name ?? 'Cámara'} />
      <View style={{ marginHorizontal: 16, borderRadius: 20, overflow: 'hidden', aspectRatio: 4 / 3, backgroundColor: '#11201a' }}>
        <SvgXml xml={camScene(key ?? '')} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
        <Live />
        <View style={{ position: 'absolute', left: 10, right: 10, bottom: 8, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={[body(13), { color: '#fff', textShadowColor: '#000c', textShadowRadius: 3 }]}>{c?.zone ?? ''}</Text>
          <Text style={[body(13), { color: '#fff', fontVariant: ['tabular-nums'], textShadowColor: '#000c', textShadowRadius: 3 }]}>{`${laPaz().date} ${ts}`}</Text>
        </View>
      </View>
      <View style={{ marginHorizontal: 16, marginTop: 16, gap: 10 }}>
        <Button block icon="phone" title="Hablar con portería" onPress={() => sheet(<CallGateSheet phone={condo.data?.settings.gatePhone} />)} />
        <Button block variant="soft" title="Reportar algo en esta cámara" onPress={() => sheet(<IncidentSheet cameraKey={key} />)} />
      </View>
    </Page>
  );
}
