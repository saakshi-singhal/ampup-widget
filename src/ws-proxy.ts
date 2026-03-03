import type { WebSocketProxyHandlers } from "./types";

let originalWebSocket: typeof WebSocket | null = null;
let proxyActive = false;
const subscribers = new Set<WebSocketProxyHandlers>();
let activeWebSocket: WebSocket | null = null;
let onConnectionOpenCallback: (() => void) | null = null;

export const ensureProxy = () => {
  if (proxyActive) return;
  if (typeof window === "undefined") return;

  if (!originalWebSocket) {
    originalWebSocket = window.WebSocket;
  }

  const WebSocketProxy = class extends originalWebSocket! {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols);

      const urlString = typeof url === "string" ? url : url.toString();
      const isElevenLabs =
        urlString.includes("elevenlabs.io") ||
        urlString.includes("elevenlabs.com");

      if (isElevenLabs) {
        activeWebSocket = this;

        this.addEventListener("open", (event) => {
          subscribers.forEach((handler) => handler.onOpen?.(event));
          if (onConnectionOpenCallback) {
            setTimeout(() => {
              onConnectionOpenCallback?.();
            }, 100);
          }
        });

        this.addEventListener("message", (event) => {
          const messageEvent = event as MessageEvent;
          let parsed: any = null;
          try {
            parsed = JSON.parse(messageEvent.data);
          } catch {
            // ignore non-JSON messages
          }
          if (parsed) {
            subscribers.forEach((handler) => handler.onMessageData?.(parsed));
          }
        });

        this.addEventListener("close", (event) => {
          if (activeWebSocket === this) {
            activeWebSocket = null;
          }
          subscribers.forEach((handler) => handler.onClose?.(event));
        });

        this.addEventListener("error", (event) => {
          subscribers.forEach((handler) => handler.onError?.(event));
        });
      }
    }
  };

  window.WebSocket = WebSocketProxy as any;
  proxyActive = true;
};

// Set up proxy immediately when module loads (before widget script)
if (typeof window !== "undefined") {
  ensureProxy();
}

const maybeCleanupProxy = () => {
  if (proxyActive && subscribers.size === 0 && originalWebSocket) {
    window.WebSocket = originalWebSocket;
    proxyActive = false;
  }
};

export const setupWebSocketProxy = (
  handlers: WebSocketProxyHandlers
): (() => void) => {
  subscribers.add(handlers);
  ensureProxy();
  return () => {
    subscribers.delete(handlers);
    maybeCleanupProxy();
  };
};

/**
 * Send a contextual update to the active ElevenLabs WebSocket connection.
 * Returns true if the message was sent, false if no active connection.
 */
export const sendContextUpdate = (text: string): boolean => {
  if (!activeWebSocket) return false;
  if (activeWebSocket.readyState === WebSocket.CONNECTING) return false;
  if (activeWebSocket.readyState !== WebSocket.OPEN) return false;

  try {
    activeWebSocket.send(
      JSON.stringify({ type: "contextual_update", text })
    );
    return true;
  } catch {
    return false;
  }
};

export const setConnectionOpenCallback = (cb: (() => void) | null) => {
  onConnectionOpenCallback = cb;
};

export const getActiveWebSocket = () => activeWebSocket;
