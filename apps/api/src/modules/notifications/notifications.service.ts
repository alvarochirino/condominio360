import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, Role } from '@prisma/client';
import { Expo, ExpoPushMessage } from 'expo-server-sdk';
import { RealtimeEvent } from '@condominio360/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

export interface NotifyInput {
  condominiumId?: string | null;
  title: string;
  body: string;
  data?: Record<string, unknown>;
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
    const unique = [...new Set(userIds)].filter(Boolean);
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
    const messages: ExpoPushMessage[] = devices
      .filter((d) => Expo.isExpoPushToken(d.token))
      .map((d) => ({ to: d.token, title: n.title, body: n.body, data: n.data, sound: 'default' }));
    if (messages.length === 0) return;
    try {
      for (const chunk of this.expo.chunkPushNotifications(messages)) {
        const tickets = await this.expo.sendPushNotificationsAsync(chunk);
        tickets.forEach((t, i) => {
          if (t.status === 'error' && t.details?.error === 'DeviceNotRegistered') {
            const token = chunk[i].to as string;
            void this.prisma.deviceToken.deleteMany({ where: { token } });
          }
        });
      }
    } catch (e) {
      this.logger.warn(`Fallo de envío push: ${(e as Error).message}`);
    }
  }
}
