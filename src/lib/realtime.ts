import { getApiBase } from './api';

export interface RealtimeDbEvent {
  type: 'db:hello' | 'db:updated';
  revision: number;
  scopes?: string[];
  at?: string;
}

export interface RealtimeSubscriptionOptions {
  enabled?: boolean;
  syncOnHello?: boolean;
  scopes?: readonly string[];
  onUpdate: (changedScopes: string[]) => void;
}

export function resolveRealtimeWsUrl(): string | null {
  if (typeof window === 'undefined') return null;

  const apiBase = getApiBase();
  if (apiBase) {
    if (/^https:\/\//i.test(apiBase)) {
      return `${apiBase.replace(/^https:/i, 'wss:')}/api/ws`;
    }
    if (/^http:\/\//i.test(apiBase)) {
      return `${apiBase.replace(/^http:/i, 'ws:')}/api/ws`;
    }
  }

  if (window.location.hostname.endsWith('.github.io')) {
    return null;
  }

  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${window.location.host}/api/ws`;
}

export function resolveRealtimeSseUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const apiBase = getApiBase();
  if (apiBase) {
    return `${apiBase}/api/realtime/events`;
  }
  if (window.location.hostname.endsWith('.github.io')) {
    return null;
  }
  return '/api/realtime/events';
}

export function subscribeRealtimeUpdates(options: RealtimeSubscriptionOptions): () => void {
  const { enabled = true, syncOnHello = false, scopes, onUpdate } = options;
  if (!enabled) return () => {};

  const wsUrl = resolveRealtimeWsUrl();
  const sseUrl = resolveRealtimeSseUrl();
  if (!wsUrl && !sseUrl) return () => {};

  let disposed = false;
  let socket: WebSocket | null = null;
  let eventSource: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let debounceTimer: number | null = null;
  let attempt = 0;
  let wsConfirmed = false;
  let usingSse = false;
  let lastSeenRevision: number | null = null;
  let pendingScopes = new Set<string>();

  const scheduleTrigger = (incomingScopes: string[]) => {
    for (const s of incomingScopes) {
      pendingScopes.add(s);
    }
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      if (disposed) return;
      const merged = Array.from(pendingScopes);
      pendingScopes = new Set<string>();
      onUpdate(merged);
    }, 150);
  };

  const handleIncomingPayload = (raw: string) => {
    if (disposed) return;
    let msg: RealtimeDbEvent | null = null;
    try {
      msg = JSON.parse(raw) as RealtimeDbEvent;
    } catch {
      return;
    }
    if (!msg || typeof msg.revision !== 'number') return;

    if (msg.type === 'db:hello') {
      if (
        (syncOnHello && lastSeenRevision === null) ||
        (lastSeenRevision !== null && msg.revision > lastSeenRevision)
      ) {
        scheduleTrigger(['*']);
      }
      lastSeenRevision = msg.revision;
      return;
    }

    if (msg.type === 'db:updated') {
      if (lastSeenRevision !== null && msg.revision <= lastSeenRevision) {
        return;
      }
      lastSeenRevision = msg.revision;
      const eventScopes = Array.isArray(msg.scopes) ? msg.scopes : [];
      if (
        !scopes ||
        scopes.length === 0 ||
        eventScopes.length === 0 ||
        eventScopes.includes('*') ||
        eventScopes.some((s) => scopes.includes(s))
      ) {
        scheduleTrigger(eventScopes.length > 0 ? eventScopes : ['*']);
      }
    }
  };

  const clearReconnect = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const connectSse = () => {
    if (disposed || !sseUrl || typeof EventSource === 'undefined') return;
    if (eventSource && eventSource.readyState !== EventSource.CLOSED) return;
    usingSse = true;

    try {
      const es = new EventSource(sseUrl);
      eventSource = es;

      es.onopen = () => {
        attempt = 0;
      };

      es.onmessage = (evt) => {
        if (typeof evt.data === 'string') {
          handleIncomingPayload(evt.data);
        }
      };

      es.onerror = () => {
        if (es.readyState === EventSource.CLOSED && eventSource === es) {
          eventSource = null;
          if (!disposed) {
            scheduleReconnect();
          }
        }
      };
    } catch {
      scheduleReconnect();
    }
  };

  const scheduleReconnect = () => {
    if (disposed) return;
    clearReconnect();
    const delay = Math.min(15000, 1000 * Math.pow(2, attempt));
    attempt = Math.min(attempt + 1, 4);
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      if (usingSse) {
        connectSse();
      } else {
        connectWs();
      }
    }, delay);
  };

  const connectWs = () => {
    if (disposed) return;
    if (!wsUrl) {
      connectSse();
      return;
    }
    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      const ws = new WebSocket(wsUrl);
      socket = ws;

      ws.onopen = () => {
        attempt = 0;
      };

      ws.onmessage = (evt) => {
        if (typeof evt.data !== 'string') return;
        wsConfirmed = true;
        handleIncomingPayload(evt.data);
      };

      ws.onerror = () => {
        // handled on close
      };

      ws.onclose = () => {
        if (socket === ws) {
          socket = null;
        }
        if (disposed) return;

        // If WebSocket failed before ever receiving db:hello (e.g. serverless platform),
        // seamlessly switch to SSE /api/realtime/events backed by Turso.
        if (!wsConfirmed && sseUrl) {
          connectSse();
          return;
        }
        scheduleReconnect();
      };
    } catch {
      if (sseUrl) {
        connectSse();
      } else {
        scheduleReconnect();
      }
    }
  };

  const handleVisibilityChange = () => {
    if (disposed || document.visibilityState !== 'visible') return;
    if (usingSse) {
      if (!eventSource || eventSource.readyState === EventSource.CLOSED) {
        attempt = 0;
        clearReconnect();
        connectSse();
      }
    } else if (!socket || socket.readyState === WebSocket.CLOSED) {
      attempt = 0;
      clearReconnect();
      connectWs();
    }
  };

  connectWs();
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return () => {
    disposed = true;
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    clearReconnect();
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (socket) {
      try {
        socket.close();
      } catch {
        // ignore close error
      }
      socket = null;
    }
    if (eventSource) {
      try {
        eventSource.close();
      } catch {
        // ignore close error
      }
      eventSource = null;
    }
  };
}
