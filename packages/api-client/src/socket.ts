'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { DispatchOfferView, MeteredAdjustment, TechnicianMeteredAdjustment } from './api';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:3000';

export type SocketConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

let currentSocketState: SocketConnectionState = 'idle';
const socketStateListeners = new Set<(state: SocketConnectionState) => void>();

function publishSocketState(nextState: SocketConnectionState): void {
  if (currentSocketState === nextState) return;
  currentSocketState = nextState;
  socketStateListeners.forEach((listener) => listener(nextState));
}

export function getSocketConnectionState(): SocketConnectionState {
  return currentSocketState;
}

export function subscribeSocketState(
  listener: (state: SocketConnectionState) => void,
): () => void {
  socketStateListeners.add(listener);
  return () => {
    socketStateListeners.delete(listener);
  };
}

/** Subscribes to the shared dispatch socket lifecycle in an SSR-safe manner. */
export function useSocketConnectionState(): SocketConnectionState {
  const [state, setState] = useState<SocketConnectionState>('idle');

  useEffect(() => {
    setState(getSocketConnectionState());
    return subscribeSocketState(setState);
  }, []);

  return state;
}

export const DISPATCH_EVENTS = [
  'ORDER_SEARCHING',
  'DISPATCH_OFFER',
  'OFFER_TAKEN',
  'EXPERT_ASSIGNED',
  'EXPERT_LOCATION_UPDATE',
  'FINAL_QUOTE_READY',
  'WARRANTY_ACTIVATED',
  'METERED_ADJUSTMENT_CHANGED',
] as const;

export type DispatchEventName = (typeof DISPATCH_EVENTS)[number];

export interface DispatchEventPayloads {
  ORDER_SEARCHING: { orderId: string; radiusMeters?: number; offersCreated?: number };
  DISPATCH_OFFER: DispatchOfferView;
  OFFER_TAKEN: { orderId: string; offerId: string; takenByAnotherExpert: boolean };
  EXPERT_ASSIGNED: { orderId: string; technicianUserId: string };
  EXPERT_LOCATION_UPDATE: { orderId: string; lat: number; lng: number; timestamp: string };
  FINAL_QUOTE_READY: { orderId: string; finalQuoteAmount?: number };
  WARRANTY_ACTIVATED: { orderId: string; warrantyId: string; policyNumber: string };
  METERED_ADJUSTMENT_CHANGED: { orderId: string; adjustment: MeteredAdjustment | TechnicianMeteredAdjustment };
  notification: { raw: string };
}

export interface ParsedNotification {
  id?: string;
  type?: string;
  titleFa?: string;
  bodyFa?: string;
  data?: Record<string, unknown> | null;
  createdAt?: string;
}

export function parseNotificationPayload(raw: string): ParsedNotification | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as ParsedNotification;
    }
    return null;
  } catch {
    return null;
  }
}

export type DispatchEventHandler<E extends DispatchEventName> = (
  payload: DispatchEventPayloads[E],
) => void;

export type DispatchSocketHandlers = Partial<{
  [E in DispatchEventName]: DispatchEventHandler<E>;
}> & {
  notification?: (payload: { raw: string }) => void;
  onReconnect?: () => void;
};

export function createDispatchSocket(token: string | null): Socket {
  return io(`${WS_URL}/dispatch`, {
    auth: { token: token ?? '' },
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10_000,
  });
}

interface SharedConnection { socket: Socket; consumers: number; orders: Map<string, number> }
const connections = new Map<string, SharedConnection>();
let connectionReporters = 0;

function retainConnection(token: string): SharedConnection {
  const existing = connections.get(token);
  if (existing) {
    existing.consumers++;
    return existing;
  }
  const socket = createDispatchSocket(token);
  const connection: SharedConnection = { socket, consumers: 1, orders: new Map() };
  socket.on('connect', () => connection.orders.forEach((_count, orderId) => socket.emit('join_order', { orderId })));
  connections.set(token, connection);
  return connection;
}

function retainOrder(connection: SharedConnection, orderId: string) {
  const count = connection.orders.get(orderId) ?? 0;
  connection.orders.set(orderId, count + 1);
  if (!count && connection.socket.connected) connection.socket.emit('join_order', { orderId });
}

function releaseOrder(connection: SharedConnection, orderId: string) {
  const count = connection.orders.get(orderId);
  if (count === undefined) return;
  if (count > 1) {
    connection.orders.set(orderId, count - 1);
    return;
  }
  connection.orders.delete(orderId);
  if (connection.socket.connected) connection.socket.emit('leave_order', { orderId });
}

/**
 * Live dispatch socket — connects with the JWT handshake, registers typed
 * event handlers with automatic cleanup on unmount/token change, auto-recovers
 * on network/app-foreground transitions, and exposes `joinOrder` for
 * permission-checked order rooms (`join_order`).
 */
export function useDispatchSocket(
  accessToken: string | null,
  handlers: DispatchSocketHandlers = {},
  { reportConnection = true }: { reportConnection?: boolean } = {},
): {
  socket: Socket | null;
  connected: boolean;
  connectionState: SocketConnectionState;
  joinOrder: (orderId: string) => void;
} {
  const socketRef = useRef<Socket | null>(null);
  const connectionRef = useRef<SharedConnection | null>(null);
  const handlersRef = useRef<DispatchSocketHandlers>(handlers);
  handlersRef.current = handlers;
  const joinedOrderIdsRef = useRef<Set<string>>(new Set());
  const hasConnectedOnceRef = useRef(false);
  const [connected, setConnected] = useState(false);
  const [connectionState, setConnectionState] = useState<SocketConnectionState>('idle');

  useEffect(() => {
    if (!accessToken) {
      hasConnectedOnceRef.current = false;
      setConnected(false);
      setConnectionState('idle');
      return;
    }

    const connection = retainConnection(accessToken);
    connectionRef.current = connection;
    const { socket } = connection;
    socketRef.current = socket;
    if (reportConnection) connectionReporters++;
    const orderIds = joinedOrderIdsRef.current;
    orderIds.forEach((orderId) => retainOrder(connection, orderId));
    hasConnectedOnceRef.current = socket.connected;

    const updateState = (next: SocketConnectionState, isConnected: boolean) => {
      setConnected(isConnected);
      setConnectionState(next);
      if (reportConnection) publishSocketState(next);
    };

    updateState(socket.connected ? 'connected' : 'connecting', socket.connected);

    const onConnect = () => {
      const isReconnect = hasConnectedOnceRef.current;
      hasConnectedOnceRef.current = true;
      updateState('connected', true);
      if (isReconnect) {
        handlersRef.current.onReconnect?.();
      }
    };

    const onDisconnect = () => {
      updateState(socket.active ? 'reconnecting' : 'disconnected', false);
    };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onDisconnect);

    const onReconnectAttempt = () => {
      updateState('reconnecting', false);
    };
    const onReconnectFailed = () => {
      updateState('disconnected', false);
    };

    socket.io.on('reconnect_attempt', onReconnectAttempt);
    socket.io.on('reconnect_error', onReconnectAttempt);
    socket.io.on('reconnect_failed', onReconnectFailed);

    const dispatchListeners = DISPATCH_EVENTS.map((event) => {
      const listener = (payload: unknown) => {
        const handler = handlersRef.current[event] as ((p: unknown) => void) | undefined;
        if (handler) handler(payload);
      };
      socket.on(event, listener);
      return { event, listener };
    });
    const onNotification = (payload: unknown) => {
      handlersRef.current.notification?.(payload as { raw: string });
    };
    socket.on('notification', onNotification);

    const reconnectIfNeeded = () => {
      if (socketRef.current && !socketRef.current.connected) {
        updateState('reconnecting', false);
        socketRef.current.connect();
      }
    };
    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        reconnectIfNeeded();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', reconnectIfNeeded);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', reconnectIfNeeded);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      socket.io.off('reconnect_attempt', onReconnectAttempt);
      socket.io.off('reconnect_error', onReconnectAttempt);
      socket.io.off('reconnect_failed', onReconnectFailed);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onDisconnect);
      socket.off('notification', onNotification);
      dispatchListeners.forEach(({ event, listener }) => socket.off(event, listener));
      orderIds.forEach((orderId) => releaseOrder(connection, orderId));
      connection.consumers--;
      if (connection.consumers === 0) {
        socket.disconnect();
        connections.delete(accessToken);
      }
      if (reportConnection) {
        connectionReporters--;
        if (connectionReporters === 0) publishSocketState('idle');
      }
      connectionRef.current = null;
      socketRef.current = null;
      hasConnectedOnceRef.current = false;
      setConnected(false);
      setConnectionState('idle');
    };
  }, [accessToken, reportConnection]);

  const joinOrder = useCallback((orderId: string) => {
    if (!orderId || joinedOrderIdsRef.current.has(orderId)) return;
    joinedOrderIdsRef.current.add(orderId);
    if (connectionRef.current) retainOrder(connectionRef.current, orderId);
  }, []);

  return { socket: socketRef.current, connected, connectionState, joinOrder };
}
