import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, Role } from '@prisma/client';
import { Expo, ExpoPushMessage } from 'expo-server-sdk';
import { RealtimeEvent, pushChannel, type NotificationCategory } from '@condominio360/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

export interface NotifyInput {
  condominiumId?: string | null;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  /** «Avisos que querés recibir»: si el usuario la apagó en este condominio, no se le envía. */
  category?: NotificationCategory;
}

/**
 * Notificaciones: bandeja in-app (tabla Notification) + tiempo real + push Expo (FCM/APNs).
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Notifications');
  private readonly expo: Expo;

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    cfg: ConfigService,
  ) {
    this.expo = new Expo({ accessToken: cfg.get<string>('expoAccessToken') });
  }

  async toUsers(userIds: string[], n: NotifyInput) {
    let unique = [...new Set(userIds)].filter(Boolean);
    if (n.category && n.condominiumId && unique.length) {
      const off = await this.prisma.notificationPreference.findMany({
        where: { condominiumId: n.condominiumId, userId: { in: unique }, [n.category]: false },
        select: { userId: true },
      });
      const muted = new Set(off.map((p) => p.userId));
      unique = unique.filter((id) => !muted.has(id));
    }
    if (unique.length === 0) return;
    await this.prisma.notification.createMany({
      data: unique.map((userId) => ({
        userId,
        condominiumId: n.condominiumId ?? null,
        title: n.title,
        body: n.body,
        data: (n.data ?? undefined) as Prisma.InputJsonValue | undefined,
      })),
    });
    for (const id of unique) this.realtime.toUser(id, RealtimeEvent.NOTIFICATION_NEW, n);
    await this.push(unique, n);
  }

  /** Notifica a todos los residentes de una unidad. */
  async toUnit(unitId: string, n: NotifyInput) {
    const residents = await this.prisma.unitResident.findMany({
      where: { unitId, endDate: null },
      select: { userId: true },
    });
    await this.toUsers(residents.map((r) => r.userId), n);
  }

  /** Notifica a los usuarios con ciertos roles en un condominio. */
  async toRoles(condominiumId: string, roles: Role[], n: NotifyInput) {
    const members = await this.prisma.membership.findMany({
      where: { condominiumId, role: { in: roles }, active: true },
      select: { userId: true },
    });
    await this.toUsers(members.map((m) => m.userId), { ...n, condominiumId });
  }

  private async push(userIds: string[], n: NotifyInput) {
    const devices = await this.prisma.deviceToken.findMany({ where: { userId: { in: userIds } } });
    const messages = devices.filter((d) => Expo.isExpoPushToken(d.token)).map((d) => pushMessage(d.token, n));
    if (messages.length === 0) return;
    try {
      for (const chunk of this.expo.chunkPushNotifications(messages)) {
        const tickets = await this.expo.sendPushNotificationsAsync(chunk);
        const failed: Record<string, number> = {};
        tickets.forEach((t, i) => {
          if (t.status !== 'error') return;
          const code = t.details?.error ?? 'Desconocido';
          failed[code] = (failed[code] ?? 0) + 1;
          if (code === 'DeviceNotRegistered') {
            void this.prisma.deviceToken.deleteMany({ where: { token: chunk[i].to as string } });
          }
        });
        // Sin tokens ni datos personales: sólo el código de error y cuántos avisos lo tuvieron.
        const summary = Object.entries(failed).map(([k, v]) => `${k} ×${v}`).join(', ');
        if (summary) this.logger.warn(`Push rechazado por Expo: ${summary}`);
      }
    } catch (e) {
      this.logger.warn(`Fallo de envío push: ${(e as Error).message}`);
    }
  }
}

/**
 * Mensaje para Expo Push: canal de Android según la pantalla del aviso, prioridad alta y el condominio en
 * `data` (la app cambia de condominio antes de abrir la pantalla si el aviso es de otro).
 */
export function pushMessage(to: string, n: NotifyInput): ExpoPushMessage {
  const screen = typeof n.data?.screen === 'string' ? n.data.screen : undefined;
  return {
    to,
    title: n.title,
    body: n.body,
    data: { ...(n.data ?? {}), condominiumId: n.condominiumId ?? null },
    sound: 'default',
    channelId: pushChannel(screen),
    priority: 'high',
    // Foto del paquete (fase 9): Android/iOS la muestran grande en el aviso.
    ...(typeof n.data?.photoUrl === 'string' ? { richContent: { image: n.data.photoUrl } } : {}),
  };
}
