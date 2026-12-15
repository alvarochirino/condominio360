import { Image, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { SvgXml } from 'react-native-svg';
import type { CommonArea, Reservation } from '@condominio360/shared';
import { spaceSvg } from './art';
import { areaKey, SheetTitle } from './community';
import { dateLaPaz, longDate, timeLaPaz } from './format';
import { Mute, QrBox } from './kit';
import { useSheet } from './pay';
import { body, heading, useTheme } from './theme';
import { Button, useToast } from './ui';

/** `spacePic(k)`: primera foto real del área o la ilustración de ejemplo, con su etiqueta. */
export function SpacePic({ area, height }: { area: CommonArea; height: number }) {
  const t = useTheme();
  const photo = area.photos[0];
  return (
    <View style={{ height, backgroundColor: t.soft, overflow: 'hidden' }}>
      {photo ? (
        <Image source={{ uri: photo }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" accessibilityLabel={`Foto de ${area.name}`} />
      ) : (
        <SvgXml xml={spaceSvg(areaKey(area.name))} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
      )}
      <View style={{ position: 'absolute', top: 10, left: 10, backgroundColor: '#000000a6', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
        <Text style={[body(11, 700), { color: '#fff' }]}>{photo ? 'Foto del condominio' : 'Imagen de ejemplo'}</Text>
      </View>
    </View>
  );
}

/** Hoja `respass`: pase pa’ los invitados con QR y «Copiar invitación». */
export function PassSheet({ r, condo }: { r: Reservation; condo: string }) {
  const { closeSheet } = useSheet();
  const toast = useToast();
  const d = dateLaPaz(r.startsAt);
  const slot = `${timeLaPaz(r.startsAt)}–${timeLaPaz(r.endsAt)}`;
  const what = r.honoree ? `el cumple de ${r.honoree}` : (r.motive ?? 'mi reserva').toLowerCase();
  return (
    <View>
      <SheetTitle>Pase pa’ tus invitados</SheetTitle>
      <Mute>{`${r.commonAreaName} · ${longDate(d)} · ${slot} · ${r.guests ?? 0} invitados`}</Mute>
      {r.passCode ? (
        <>
          <QrBox value={r.passCode} />
          <Text style={[heading(18, 800, 1.4), { textAlign: 'center' }]}>{r.passCode}</Text>
          <Mute center style={{ marginTop: 6 }}>{`Portería valida este código pa’ ${r.guests ?? 0} personas, solo en el turno reservado.`}</Mute>
          <View style={{ marginTop: 14 }}>
            <Button
              block
              title="Copiar invitación"
              onPress={() =>
                void Clipboard.setStringAsync(`¡Te invito a ${what}! ${condo}, ${longDate(d)}, ${slot}. Código de ingreso: ${r.passCode}`).then(() => toast('Invitación copiada.', 'check'))
              }
            />
          </View>
        </>
      ) : (
        <Mute style={{ marginTop: 10 }}>{r.status === 'PENDING' ? 'La administración tiene que aprobar la reserva.' : 'Esta reserva no tiene invitados.'}</Mute>
      )}
      <View style={{ marginTop: 8 }}>
        <Button block variant="soft" title="Cerrar" onPress={closeSheet} />
      </View>
    </View>
  );
}

