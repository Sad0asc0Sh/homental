import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { UserRole } from '@prisma/client';
import { PrismaService } from '@infra/prisma/prisma.service';
import { RealtimeService, sessionRoom } from './realtime.service';
import type { Namespace, Socket } from 'socket.io';

interface SocketUser {
  id: string;
  role: UserRole;
  sessionId: string;
}

/**
 * Live dispatch namespace — `WS /dispatch`.
 * Handshake auth: JWT via `socket.handshake.auth.token` or the
 * `authorization: Bearer …` header; unauthorized sockets are disconnected
 * immediately. Every authenticated socket auto-joins `user:{userId}`;
 * `join_order` verifies visibility before joining `order:{orderId}`.
 */
@WebSocketGateway({ namespace: '/dispatch' })
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Namespace | undefined;

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly realtimeService: RealtimeService,
  ) {}

  afterInit(): void {
    if (!this.server) return;
    this.server.use(async (client, next) => {
      const user = await this.authenticate(client);
      if (!user) {
        next(new Error('Unauthorized'));
        return;
      }
      client.data['user'] = user;
      next();
    });
    this.realtimeService.registerServer(this.server);
  }

  async handleConnection(client: Socket): Promise<void> {
    const user = client.data['user'] as SocketUser;
    await client.join([`user:${user.id}`, sessionRoom(user.sessionId)]);
    // A revocation can race the handshake before the socket joins its rooms.
    try {
      if (await this.prisma.refreshSession.count({ where: this.activeSession(user.id, user.sessionId) })) return;
    } catch {
      // Close the connection when the session cannot be checked.
    }
    client.disconnect(true);
  }

  handleDisconnect(_client: Socket): void {
    // Rooms are cleaned up automatically by socket.io.
  }

  @SubscribeMessage('join_order')
  async handleJoinOrder(
    client: Socket,
    payload: { orderId?: string },
  ): Promise<{ event: string; data: { joined: boolean; orderId?: string } }> {
    const user = client.data['user'] as SocketUser | undefined;
    const orderId = payload?.orderId;
    if (!user || typeof orderId !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(orderId)) {
      return { event: 'join_order', data: { joined: false } };
    }
    const pending = (client.data['pendingOrderJoins'] ??= new Set<string>()) as Set<string>;
    pending.add(orderId);
    const allowed = await this.canJoinOrder(user, orderId);
    if (!pending.delete(orderId) || !allowed) {
      return { event: 'join_order', data: { joined: false, orderId } };
    }
    const room = `order:${orderId}`;
    await client.join(room);
    if (user.role === 'TECHNICIAN' && !await this.canJoinOrder(user, orderId)) {
      await client.leave(room);
      return { event: 'join_order', data: { joined: false, orderId } };
    }
    return { event: 'join_order', data: { joined: true, orderId } };
  }

  @SubscribeMessage('leave_order')
  async handleLeaveOrder(client: Socket, payload: { orderId?: string }): Promise<void> {
    if (typeof payload?.orderId !== 'string') return;
    const pending = client.data['pendingOrderJoins'] as Set<string> | undefined;
    pending?.delete(payload.orderId);
    await client.leave(`order:${payload.orderId}`);
  }

  private async authenticate(client: Socket): Promise<SocketUser | null> {
    const handshake = client.handshake as unknown as {
      auth?: Record<string, unknown>;
      headers?: Record<string, unknown>;
    };
    const rawToken =
      (typeof handshake.auth?.['token'] === 'string' ? handshake.auth['token'] : undefined) ??
      (typeof handshake.headers?.['authorization'] === 'string'
        ? (handshake.headers['authorization'] as string)
        : undefined);
    const token = typeof rawToken === 'string' && rawToken.startsWith('Bearer ')
      ? rawToken.slice('Bearer '.length).trim()
      : rawToken;
    if (typeof token !== 'string' || token.length === 0) return null;

    try {
      const payload = await this.jwtService.verifyAsync<{ sub: string; sid?: string }>(token, { algorithms: ['HS256'] });
      if (!payload.sid) return null;
      const session = await this.prisma.refreshSession.findFirst({
        where: this.activeSession(payload.sub, payload.sid),
        select: { user: { select: { id: true, role: true } } },
      });
      return session ? { ...session.user, sessionId: payload.sid } : null;
    } catch {
      return null;
    }
  }

  private activeSession(userId: string, id: string) {
    return { id, userId, revokedAt: null, expiresAt: { gt: new Date() }, user: { status: 'ACTIVE' as const } };
  }

  private async canJoinOrder(user: SocketUser, orderId: string): Promise<boolean> {
    const order = await this.prisma.serviceOrder.findUnique({
      where: { id: orderId },
      select: { customerId: true, technicianId: true, branchId: true },
    });
    if (!order) return false;
    if (user.role === UserRole.SUPER_ADMIN) return true;
    if (user.role === UserRole.CUSTOMER) return order.customerId === user.id;
    if (user.role === UserRole.TECHNICIAN) return order.technicianId === user.id;
    if (user.role === UserRole.BRANCH_ADMIN) {
      if (order.branchId === null) return false;
      const branch = await this.prisma.branch.findFirst({
        where: { id: order.branchId, adminId: user.id },
        select: { id: true },
      });
      return branch !== null;
    }
    return false;
  }
}
