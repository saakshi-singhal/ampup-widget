# @ampup/chat-widget

Drop-in AI voice & text chat widget powered by [ElevenLabs](https://elevenlabs.io). Renders a floating chat button that opens a branded interface with both **voice calling** and **text chat** — all backed by an ElevenLabs Conversational AI agent.

## Installation

```bash
npm install @ampup/chat-widget
# or
pnpm add @ampup/chat-widget
# or
yarn add @ampup/chat-widget
```

**Peer dependencies** — make sure your project has React 18+:

```bash
npm install react react-dom
```

## Quick Start

```tsx
import { ChatWidget } from "@ampup/chat-widget";

function App() {
  return (
    <ChatWidget agentId="your_elevenlabs_agent_id" />
  );
}
```

That's it. A floating chat button appears in the bottom-right corner of the page. Users can choose between **Call** (voice) or **Chat** (text) to interact with your agent.

## Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `agentId` | `string` | **(required)** | Your ElevenLabs Conversational AI agent ID |
| `position` | `"bottom-right" \| "bottom-left"` | `"bottom-right"` | Widget position on the page |
| `defaultOpen` | `boolean` | `false` | Start with the chat panel open |
| `agentName` | `string` | `"Agent"` | Display name shown in the header and agent card |
| `agentImageUrl` | `string \| null` | `null` | Custom avatar URL. If not set, auto-fetched from the ElevenLabs agent config |
| `dynamicVariables` | `Record<string, any>` | `undefined` | Key-value pairs passed to the ElevenLabs agent as dynamic variables |
| `clientTools` | `Record<string, Function>` | `undefined` | Custom client tools the agent can invoke. Merged with built-in tools |
| `routerType` | `"browser" \| "hash" \| "auto"` | `"auto"` | Router type used by your app. Controls how built-in navigation tools work |
| `className` | `string` | `undefined` | Additional CSS class on the root element |
| `onCallStateChange` | `(state: CallUIState) => void` | `undefined` | Callback when the call/chat state changes |
| `onChatMessage` | `(message: ChatMessage) => void` | `undefined` | Callback fired on every message (user or agent) |

## Examples

### With dynamic variables

```tsx
import { ChatWidget } from "@ampup/chat-widget";

function App() {
  return (
    <ChatWidget
      agentId="agent_xxxxx"
      dynamicVariables={{
        userName: "Jane",
        currentPage: window.location.pathname,
        plan: "enterprise",
      }}
    />
  );
}
```

### With message logging

```tsx
<ChatWidget
  agentId="agent_xxxxx"
  onChatMessage={(msg) => {
    console.log(`[${msg.sender}] ${msg.text}`);
  }}
/>
```

### Custom branding and position

```tsx
<ChatWidget
  agentId="agent_xxxxx"
  agentName="Support Bot"
  agentImageUrl="https://example.com/avatar.png"
  position="bottom-left"
  defaultOpen
/>
```

### Custom client tools

Register tools that the ElevenLabs agent can invoke during a conversation. These are merged with the built-in `navigateToPage` and `scrollToSection` tools:

```tsx
<ChatWidget
  agentId="agent_xxxxx"
  clientTools={{
    openPricingModal: async (params) => {
      document.getElementById("pricing-modal")?.classList.add("open");
      return "Opened pricing modal";
    },
    getCurrentCart: async () => {
      return JSON.stringify(getCartItems());
    },
  }}
/>
```

### Hash router support

```tsx
<ChatWidget
  agentId="agent_xxxxx"
  routerType="hash"
/>
```

## Built-in Client Tools

The widget registers two client tools that your ElevenLabs agent can call:

- **`navigateToPage`** — Navigates the user to a different page within your SPA. Works with both browser and hash routers.
- **`scrollToSection`** — Scrolls to and highlights a specific section on the page using a spotlight effect. Requires elements to have `id` attributes.

## Types

```ts
interface ChatMessage {
  id: string;
  text: string;
  sender: "user" | "agent";
}

type CallUIState = "idle" | "connecting" | "in-call" | "in-chat";

interface ChatWidgetProps {
  agentId: string;
  position?: "bottom-right" | "bottom-left";
  dynamicVariables?: Record<string, any>;
  agentName?: string;
  agentImageUrl?: string | null;
  clientTools?: Record<string, (parameters: any) => Promise<string | undefined>>;
  className?: string;
  defaultOpen?: boolean;
  routerType?: "browser" | "hash" | "auto";
  onCallStateChange?: (state: CallUIState) => void;
  onChatMessage?: (message: ChatMessage) => void;
}
```

## How It Works

1. The `<ChatWidget>` uses `useConversation` from `@elevenlabs/react` to manage two independent sessions — one for voice calls and one for text chat.
2. A **WebSocket proxy** intercepts the ElevenLabs connection to read transcripts and inject context updates in real time.
3. The widget renders a complete UI: floating action button, agent card with avatar, voice call controls with timer, and a full text chat interface.
4. The agent's avatar is automatically fetched from the ElevenLabs widget config (unless `agentImageUrl` is provided).

## Development

```bash
git clone https://github.com/ampup-ai/ampup-widget.git
cd ampup-widget
npm install
npm run dev     # watch mode
npm run build   # production build → dist/
```

## License

MIT
