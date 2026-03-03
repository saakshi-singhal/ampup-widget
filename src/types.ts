export interface ChatMessage {
  id: string;
  text: string;
  sender: "user" | "agent";
}

export type CallUIState = "idle" | "connecting" | "in-call" | "in-chat";

export interface ChatWidgetProps {
  /** ElevenLabs agent ID */
  agentId: string;
  /** Widget position on the page */
  position?: "bottom-right" | "bottom-left";
  /** Dynamic variables to pass to the ElevenLabs agent */
  dynamicVariables?: Record<string, any>;
  /** Agent display name shown in the overlay */
  agentName?: string;
  /** Agent avatar image URL */
  agentImageUrl?: string | null;
  /** Client tools the ElevenLabs agent can invoke (e.g. navigateToPage) */
  clientTools?: Record<string, (parameters: any) => Promise<string | undefined>>;
  /** Custom class name for the outer container */
  className?: string;
  /** Start with the chat panel open */
  defaultOpen?: boolean;
  /**
   * Router type used by the host application.
   * - "browser" — BrowserRouter (default HTML5 pushState)
   * - "hash"    — HashRouter (routes live in window.location.hash, e.g. /#/about)
   * - "auto"    — Auto-detect based on current URL (default)
   */
  routerType?: "browser" | "hash" | "auto";
  /** Callback when call state changes */
  onCallStateChange?: (state: CallUIState) => void;
  /** Callback fired on every chat message */
  onChatMessage?: (message: ChatMessage) => void;
}

export interface WebSocketProxyHandlers {
  onMessageData?: (data: any) => void;
  onOpen?: (event: Event) => void;
  onClose?: (event: CloseEvent) => void;
  onError?: (event: Event) => void;
}
