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

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').trim().replace(/\/+$/, '');

export function resolveRealtimeWsUrl(): string | null {
  if (typeof window === 'undefined') return null;

  if (API_BASE) {
    if (/^https:\/\//i.test(API_BASE)) {
      return `${API_BASE.replace(/^https:/i, 'wss:')}/api/ws`;
    }
    if (/^http:\/\//i.test(API_BASE)) {
      return `${API_BASE.replace(/^http:/i, 'ws:')}/api/ws`;
    }
  }

  if (window.location.hostname.endsWith('.github.io')) {
    return null;
  }

  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${window.location.host}/api/ws`;
}

export function subscribeRealtimeUpdates(options: RealtimeSubscriptionOptions): () => void {
  const { enabled = true, syncOnHello = false, scopes, onUpdate } = options;
  if (!enabled) return () => {};

  const wsUrl = resolveRealtimeWsUrl();
  if (!wsUrl) return () => {};

  let disposed = false;
  let socket: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let debounceTimer: number | null = null;
  let attempt = 0;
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

  const clearReconnect = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const scheduleReconnect = () => {
    if (disposed) return;
    clearReconnect();
    const delay = Math.min(15000, 1000 * Math.pow(2, attempt));
    attempt = Math.min(attempt + 1, 4);
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  const connect = () => {
    if (disposed) return;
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
        if (disposed || typeof evt.data !== 'string') return;
        let msg: RealtimeDbEvent | null = null;
        try {
          msg = JSON.parse(evt.data) as RealtimeDbEvent;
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

      ws.onerror = () => {
        // handled on close
      };

      ws.onclose = () => {
        if (socket === ws) {
          socket = null;
        }
        if (!disposed) {
          scheduleReconnect();
        }
      };
    } catch {
      scheduleReconnect();
    }
  };

  const handleVisibilityChange = () => {
    if (disposed || document.visibilityState !== 'visible') return;
    if (!socket || socket.readyState === WebSocket.CLOSED) {
      attempt = 0;
      clearReconnect();
      connect();
    }
  };

  connect();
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
  };
}
