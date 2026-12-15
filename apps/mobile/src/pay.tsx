import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import type { PaymentCheckout } from '@condominio360/shared';
import { api } from './api';
import { useAuth } from './auth';
import { bs, laPaz, hh } from './format';
import { Ico, Mute, Money, QrBox, Sum, Box } from './kit';
import { heading, body, tint, useTheme } from './theme';
import { Button, ErrorText, Sheet, useToast } from './ui';

/** Medios de pago de la hoja (`PM` del prototipo). */
export type PayMethod = 'qr' | 'card' | 'transfer' | 'wallet';
export const PM: [PayMethod, string, string][] = [
  ['qr', 'QR interoperable', 'Desde la app de cualquier banco'],
  ['card', 'Tarjeta de débito o crédito', 'Proveedor autorizado; no guardamos tu tarjeta'],
  ['transfer', 'Transferencia bancaria', 'Se acredita en hasta 24 h'],
  ['wallet', 'Billetera electrónica', 'Aprobás desde tu billetera'],
];
/** Etiqueta del medio en el comprobante y en el estado de cuenta (`MET`). */
export const MET: Record<string, string> = { QR: 'QR interoperable', CARD: 'Tarjeta (proveedor)', TRANSFER: 'Transferencia', EWALLET: 'Billetera electrónica', CASH: 'Efectivo' };
const API_METHOD = { qr: 'QR', card: 'CARD', transfer: 'TRANSFER', wallet: 'EWALLET' } as const;

interface SheetApi {
  /** `sheet(html)`: abre la hoja inferior con el contenido dado. */
  sheet: (content: ReactNode) => void;
  closeSheet: () => void;
  /** Medio de pago elegido (`S.payMethod`). */
  payMethod: PayMethod;
  setPayMethod: (m: PayMethod) => void;
  /** `paySheet(amt, concept, after)`: cobro en la pasarela; `after` corre cuando queda pagado. */
  paySheet: (amountCents: number, concept: string, after?: () => void, method?: PayMethod) => void;
}

const Ctx = createContext<SheetApi | null>(null);
export function useSheet() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSheet fuera de SheetProvider');
  return v;
}

/** Contenido de la hoja de pago: inicia el checkout y sigue los pasos del prototipo hasta «¡Listo, pagado!». */
function PayFlow({ amountCents, concept, method, after, onClose }: { amountCents: number; concept: string; method: PayMethod; after?: () => void; onClose: () => void }) {
  const t = useTheme();
  const qc = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const { unitId, membership } = useAuth();
  const [co, setCo] = useState<PaymentCheckout | null>(null);
  const [step, setStep] = useState<'loading' | 'ready' | 'confirming' | 'done'>('loading');
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<{ n: string; when: string; met: string } | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void api.finance
      .checkout({ unitId: unitId ?? undefined, amountCents, method: API_METHOD[method], concept })
      .then((r) => {
        setCo(r);
        setStep('ready');
      })
      .catch((e) => {
        setError(e);
        setStep('ready');
      });
  }, [amountCents, concept, method, unitId]);

  const paid = async () => {
    if (!co) return;
    setStep('confirming');
    setError(null);
    try {
      const p = await api.finance.checkoutStatus(co.payment.id);
      if (p.status !== 'CONFIRMED') {
        setError(new Error(p.status === 'REJECTED' ? (p.rejectionReason ?? 'El pago fue rechazado') : 'El banco todavía no confirmó el pago. Probá de nuevo en un ratito.'));
        setStep('ready');
        return;
      }
      ['statement', 'wallet', 'sessions'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      const now = laPaz();
      setDone({ n: p.reference ?? p.id.slice(-8).toUpperCase(), when: `${now.date} ${hh(now.minutes)}`, met: MET[p.method] ?? p.method });
      setStep('done');
      if (after) after();
      else router.navigate('/(resident)/payments');
    } catch (e) {
      setError(e);
      setStep('ready');
    }
  };

  const h2 = [heading(19), { color: t.ink, marginBottom: 4 }];
  if (step === 'done' && done) {
    const unitCode = membership?.units[0]?.code ?? '';
    return (
      <View>
        <View style={{ alignItems: 'center' }}>
          <Ico icon="check" color={t.green} size={66} bg={tint(t.green, 16)} />
          <Text style={[heading(19), { color: t.ink, marginTop: 12 }]}>¡Listo, pagado!</Text>
          <Money style={{ marginVertical: 6 }}>{bs(amountCents)}</Money>
          <Mute center>{`Comprobante ${done.n} · ${done.when} · ${done.met}`}</Mute>
        </View>
        <View style={{ gap: 8, marginTop: 14 }}>
          <Button
            variant="soft"
            block
            title="Copiar comprobante"
            onPress={() =>
              void Clipboard.setStringAsync(`Comprobante ${done.n} · ${bs(amountCents)} · Casa ${unitCode} · ${done.met}`).then(
                () => toast('Copiado.', 'check'),
                () => toast('No se pudo copiar en este navegador.'),
              )
            }
          />
          <Button block title="Listo" onPress={onClose} />
        </View>
      </View>
    );
  }
  if (step === 'confirming') return <Text style={[body(15), { color: t.ink, textAlign: 'center', paddingVertical: 40 }]}>Confirmando con el banco…</Text>;
  if (step === 'loading' || !co) {
    return (
      <View style={{ paddingVertical: 30 }}>
        {error ? <ErrorText error={error} /> : <Text style={[body(15), { color: t.mute, textAlign: 'center' }]}>…</Text>}
      </View>
    );
  }

  const sim = co.simulated;
  return (
    <View>
      {method === 'qr' && (
        <>
          <Text style={h2}>Pagá con QR interoperable</Text>
          <Mute>{`${concept} · escaneá desde la app de tu banco. Monto fijo ${bs(amountCents)}.`}</Mute>
          <QrBox value={co.qrPayload ?? co.payment.id} />
          <Mute center style={{ marginBottom: 10 }}>{sim ? 'QR simulado · vence en 15 min' : 'Vence en 15 min'}</Mute>
          <Button block title="Ya pagué desde mi banco" onPress={paid} />
        </>
      )}
      {method === 'card' && (
        <>
          <Text style={h2}>Pago con tarjeta</Text>
          <Mute>Te llevamos a la página segura del proveedor de pagos autorizado. SMART CHARGE no recibe ni guarda los datos de tu tarjeta.</Mute>
          <Box style={{ marginHorizontal: 0, marginVertical: 14 }}>
            <Sum rows={[{ dt: 'Concepto', dd: concept }, { dt: 'Monto', dd: bs(amountCents) }]} />
          </Box>
          <Button block title="Simular pago aprobado" onPress={paid} />
        </>
      )}
      {method === 'transfer' && co.bank && (
        <>
          <Text style={h2}>Transferencia bancaria</Text>
          <Box style={{ marginHorizontal: 0, marginVertical: 12 }}>
            <Sum rows={[{ dt: 'Titular', dd: co.bank.holder }, { dt: 'Banco', dd: co.bank.bank }, { dt: 'Referencia', dd: co.bank.reference }, { dt: 'Monto', dd: bs(amountCents) }]} />
          </Box>
          <Mute style={{ marginBottom: 12 }}>Usá la referencia y se concilia solito.</Mute>
          <Button block title="Ya transferí" onPress={paid} />
        </>
      )}
      {method === 'wallet' && (
        <>
          <Text style={h2}>Billetera electrónica</Text>
          <Mute>{`Se abre tu billetera pa’ aprobar ${bs(amountCents)}.`}</Mute>
          <View style={{ marginTop: 14 }}>
            <Button block title="Simular aprobación" onPress={paid} />
          </View>
        </>
      )}
      {!!error && (
        <View style={{ marginTop: 10 }}>
          <ErrorText error={error} />
        </View>
      )}
    </View>
  );
}

export function SheetProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<ReactNode>(null);
  const [payMethod, setPayMethod] = useState<PayMethod>('qr');
  const key = useRef(0);
  const closeSheet = useCallback(() => setContent(null), []);
  const sheet = useCallback((c: ReactNode) => {
    key.current++;
    setContent(c);
  }, []);
  const paySheet = useCallback(
    (amountCents: number, concept: string, after?: () => void, method?: PayMethod) => {
      key.current++;
      setContent(<PayFlow key={key.current} amountCents={amountCents} concept={concept} method={method ?? payMethod} after={after} onClose={() => setContent(null)} />);
    },
    [payMethod],
  );
  const value = useMemo(() => ({ sheet, closeSheet, payMethod, setPayMethod, paySheet }), [sheet, closeSheet, payMethod, paySheet]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <Sheet visible={content !== null} onClose={closeSheet}>
        <View key={key.current}>{content}</View>
      </Sheet>
    </Ctx.Provider>
  );
}
