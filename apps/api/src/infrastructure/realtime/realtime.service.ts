import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { RedisService } from '@infra/redis/redis.service';
import type { Namespace } from 'socket.io';

/** Live event names emitted over the WS `/dispatch` namespace. */
export const RealtimeEvent = {
  ORDER_SEARCHING: 'ORDER_SEARCHING',
  DISPATCH_OFFER: 'DISPATCH_OFFER',
  OFFER_TAKEN: 'OFFER_TAKEN',
  EXPERT_ASSIGNED: 'EXPERT_ASSIGNED',
  EXPERT_LOCATION_UPDATE: 'EXPERT_LOCATION_UPDATE',
  FINAL_QUOTE_READY: 'FINAL_QUOTE_READY',
  WARRANTY_ACTIVATED: 'WARRANTY_ACTIVATED',
  METERED_ADJUSTMENT_CHANGED: 'METERED_ADJUSTMENT_CHANGED',
  NOTIFICATION: 'notification',
} as const;

export type RealtimeEventName = (typeof RealtimeEvent)[keyof typeof RealtimeEvent];

const USER_ROOM_PREFIX = 'user:';
const ORDER_ROOM_PREFIX = 'order:';
const EMIT_CHANNEL = 'realtime:emit';
const LEAVE_ORDER_CHANNEL = 'realtime:order:leave';
const DISCONNECT_PREFIX = 'realtime:disconnect:user:';
const NOTIFY_PREFIX = 'notifications:user:';
export const sessionRoom = (sessionId: string) => `session:${sessionId}`;

interface RoomEvent { room: string; event: RealtimeEventName; payload: Record<string, unknown> }

/** Each replica delivers its own room membership from the shared Redis bus. */
@Injectable()
export class RealtimeService implements OnModuleInit {
  private readonly logger = new Logger(RealtimeService.name);
  private server: Namespace | undefined;

  constructor(private readonly redis: RedisService) {}

  async onModuleInit(): Promise<void> {
    await this.redis.subscribe<RoomEvent>(EMIT_CHANNEL, ({ room, event, payload }) => {
      this.server?.to(room).emit(event, payload);
    });
    await this.redis.subscribe<{ userId: string; orderId: string }>(LEAVE_ORDER_CHANNEL, ({ userId, orderId }) => {
      this.server?.in(`${USER_ROOM_PREFIX}${userId}`).socketsLeave(`${ORDER_ROOM_PREFIX}${orderId}`);
    });
    await this.redis.subscribePattern(`${NOTIFY_PREFIX}*`, (channel, message) => {
      this.server?.to(`${USER_ROOM_PREFIX}${channel.slice(NOTIFY_PREFIX.length)}`).emit(RealtimeEvent.NOTIFICATION, { raw: message });
    });
    await this.redis.subscribePattern(`${DISCONNECT_PREFIX}*`, (channel, message) => {
      const { sessionId } = JSON.parse(message) as { sessionId?: string };
      this.disconnectLocal(channel.slice(DISCONNECT_PREFIX.length), sessionId);
    });
  }

  registerServer(server: Namespace): void {
    this.server = server;
  }

  emitToUser(userId: string, event: RealtimeEventName, payload: Record<string, unknown>): void {
    this.publishRoomEvent({ room: `${USER_ROOM_PREFIX}${userId}`, event, payload });
  }

  emitToOrder(orderId: string, event: RealtimeEventName, payload: Record<string, unknown>): void {
    this.publishRoomEvent({ room: `${ORDER_ROOM_PREFIX}${orderId}`, event, payload });
  }

  async disconnectUser(userId: string, sessionId?: string): Promise<void> {
    this.disconnectLocal(userId, sessionId);
    await this.redis.publish(`${DISCONNECT_PREFIX}${userId}`, { sessionId }).catch(() => {
      this.logger.error('Could not broadcast socket session revocation.');
    });
  }

  removeUserFromOrder(userId: string, orderId: string): void {
    void this.redis.publish(LEAVE_ORDER_CHANNEL, { userId, orderId }).catch(() => {
      this.logger.error('Could not broadcast order room removal.');
    });
  }

  private disconnectLocal(userId: string, sessionId?: string): void {
    this.server?.in(sessionId ? sessionRoom(sessionId) : `${USER_ROOM_PREFIX}${userId}`).disconnectSockets(true);
  }

  private publishRoomEvent(message: RoomEvent): void {
    void this.redis.publish(EMIT_CHANNEL, message).catch(() => {
      this.logger.error(`Could not broadcast realtime event ${message.event}.`);
    });
  }
}
