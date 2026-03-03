import React, { useEffect, useState, useRef, useCallback } from "react";
import { useConversation } from "@elevenlabs/react";
import type { ChatWidgetProps, ChatMessage, CallUIState } from "./types";

function getCallUIState(
  isCallOngoing: boolean,
  isConnecting: boolean,
  isChatOngoing: boolean,
): CallUIState {
  if (!isCallOngoing && !isChatOngoing) return "idle";
  if (isChatOngoing) return "in-chat";
  if (isConnecting) return "connecting";
  return "in-call";
}

export function ChatWidget({
  agentId,
  position = "bottom-right",
  dynamicVariables,
  agentName = "Agent",
  agentImageUrl,
  clientTools,
  className,
  defaultOpen = false,
  routerType = "auto",
  onCallStateChange,
  onChatMessage,
}: ChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [isCallOngoing, setIsCallOngoing] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isStartingCall, setIsStartingCall] = useState(false);
  const [isChatOngoing, setIsChatOngoing] = useState(false);
  const [isChatStarting, setIsChatStarting] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [chatMessage, setChatMessage] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [fetchedAvatarUrl, setFetchedAvatarUrl] = useState<string | null>(null);

  // Resolve avatar: prop > fetched from ElevenLabs
  const avatarUrl = agentImageUrl || fetchedAvatarUrl;

  // ---- Fetch agent avatar from ElevenLabs widget config (public, no API key) ----
  useEffect(() => {
    if (agentImageUrl) return; // prop takes precedence
    const controller = new AbortController();
    fetch(`https://api.elevenlabs.io/v1/convai/agents/${agentId}/widget`, {
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((data) => {
        const avatar = data?.widget_config?.avatar;
        if (avatar?.type === "url" && avatar?.custom_url) {
          setFetchedAvatarUrl(avatar.custom_url);
        } else if (avatar?.type === "image" && avatar?.url) {
          setFetchedAvatarUrl(avatar.url);
        }
      })
      .catch(() => {}); // silently fail
    return () => controller.abort();
  }, [agentId, agentImageUrl]);

  // ---- Spotlight highlight ----
  const spotlightSection = useCallback((sectionId: string) => {
    console.log("[ampup-widget] spotlightSection called:", sectionId);
    const el = document.getElementById(sectionId);
    if (!el) { console.warn("[ampup-widget] element not found:", sectionId); return; }

    document.querySelectorAll("[data-ampup-spotlight]").forEach((s) => s.remove());

    const HEADER_OFFSET = 100;
    const top = el.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET;
    window.scrollTo({ top, behavior: "smooth" });

    setTimeout(() => {
      const rect = el.getBoundingClientRect();
      const PADDING = 16;

      const spotlight = document.createElement("div");
      spotlight.setAttribute("data-ampup-spotlight", "true");
      Object.assign(spotlight.style, {
        position: "fixed",
        top: `${rect.top - PADDING}px`,
        left: `${rect.left - PADDING}px`,
        width: `${rect.width + PADDING * 2}px`,
        height: `${rect.height + PADDING * 2}px`,
        borderRadius: "12px",
        boxShadow: [
          "0 0 0 9999px rgba(0, 0, 0, 0.45)",
          "0 0 0 3px rgba(210, 162, 50, 0.6)",
          "0 0 16px 6px rgba(210, 162, 50, 0.3)",
          "0 0 30px 10px rgba(210, 162, 50, 0.15)",
        ].join(", "),
        zIndex: "10000",
        pointerEvents: "none",
        transition: "opacity 0.3s ease",
        opacity: "0",
      });
      document.body.appendChild(spotlight);

      requestAnimationFrame(() => { spotlight.style.opacity = "1"; });

      const updatePosition = () => {
        const r = el.getBoundingClientRect();
        spotlight.style.top = `${r.top - PADDING}px`;
        spotlight.style.left = `${r.left - PADDING}px`;
        spotlight.style.width = `${r.width + PADDING * 2}px`;
        spotlight.style.height = `${r.height + PADDING * 2}px`;
      };
      const scrollHandler = () => requestAnimationFrame(updatePosition);
      window.addEventListener("scroll", scrollHandler, { passive: true });

      setTimeout(() => {
        spotlight.style.opacity = "0";
        setTimeout(() => {
          spotlight.remove();
          window.removeEventListener("scroll", scrollHandler);
        }, 300);
      }, 3000);
    }, 400);
  }, []);

  // ---- SPA-friendly navigation (supports BrowserRouter & HashRouter) ----
  const isHashRouter = useCallback(() => {
    if (routerType === "hash") return true;
    if (routerType === "browser") return false;
    // Auto-detect: if the current hash looks like a route path, assume HashRouter
    return /^#\//.test(window.location.hash);
  }, [routerType]);

  const navigateInternal = useCallback((pathname: string, sectionId: string) => {
    if (isHashRouter()) {
      // HashRouter: the route path lives inside window.location.hash (e.g. /#/about)
      const currentHashPath = window.location.hash.replace(/^#/, "") || "/";
      const needsRouteChange = pathname && pathname !== currentHashPath;
      if (needsRouteChange) {
        window.location.hash = "#" + pathname;
        // The browser fires hashchange automatically; react-router listens for it.
      }
      if (sectionId) {
        const delay = needsRouteChange ? 500 : 0;
        setTimeout(() => spotlightSection(sectionId), delay);
      }
    } else {
      // BrowserRouter: standard HTML5 pushState
      const needsRouteChange = pathname && pathname !== window.location.pathname;
      if (needsRouteChange) {
        window.history.pushState({}, "", pathname + (sectionId ? "#" + sectionId : ""));
        window.dispatchEvent(new PopStateEvent("popstate", { state: {} }));
      }
      if (sectionId) {
        const delay = needsRouteChange ? 500 : 0;
        setTimeout(() => spotlightSection(sectionId), delay);
      }
    }
  }, [spotlightSection, isHashRouter]);

  // Built-in client tools — use ref so startSession always gets the latest handlers
  const clientToolsRef = useRef<Record<string, (parameters: any) => Promise<string | undefined>>>({});
  clientToolsRef.current = {
    navigateToPage: async (params: any) => {
      const page = params?.page || params?.url || params?.path;
      console.log("[ampup-widget] navigateToPage called:", page, params);
      if (!page) return "No page specified";
      try {
        const target = new URL(page, window.location.origin);
        if (target.origin !== window.location.origin) {
          window.location.href = page;
          return `Navigated to ${page}`;
        }
        // For hash router, if the incoming URL has a hash that looks like a route
        // (e.g. /#/about), treat the hash as the pathname
        if (isHashRouter() && target.hash.startsWith("#/")) {
          const hashPath = target.hash.replace(/^#/, "");
          const [routePath, section] = hashPath.split("#");
          navigateInternal(routePath || "", section || "");
        } else {
          navigateInternal(target.pathname, target.hash?.replace("#", "") || "");
        }
      } catch {
        const [pathname, hash] = page.split("#");
        navigateInternal(pathname || "", hash || "");
      }
      return `Navigated to ${page}`;
    },
    scrollToSection: async (params: any) => {
      const section = params?.section || params?.sectionId || params?.id;
      console.log("[ampup-widget] scrollToSection called:", section, params);
      if (!section) return "No section specified";
      spotlightSection(section);
      return `Scrolled to section ${section}`;
    },
    ...clientTools,
  };

  // Stable wrapper functions that delegate to the ref — these never go stale
  const mergedClientTools = useRef<Record<string, (parameters: any) => Promise<string | undefined>>>({
    navigateToPage: async (params: any) => clientToolsRef.current.navigateToPage(params),
    scrollToSection: async (params: any) => clientToolsRef.current.scrollToSection(params),
  }).current;
  // Add any custom clientTools as stable wrappers too
  if (clientTools) {
    for (const key of Object.keys(clientTools)) {
      if (!mergedClientTools[key]) {
        const toolKey = key;
        mergedClientTools[toolKey] = async (params: any) => clientToolsRef.current[toolKey]?.(params);
      }
    }
  }

  const chatMessagesContainerRef = useRef<HTMLDivElement>(null);
  const chatMessagesEndRef = useRef<HTMLDivElement>(null);
  const prevCallOngoingRef = useRef(false);
  const lastUserMessageRef = useRef<{ text: string; at: number } | null>(null);

  // ---- Voice call conversation ----
  const voiceConversation = useConversation({
    onConnect: () => { setIsCallOngoing(true); setIsConnecting(false); },
    onDisconnect: () => { setIsCallOngoing(false); setIsConnecting(false); },
    onError: (error) => { console.warn("[ampup-widget] voice error:", error); },
    onMessage: (message) => {
      const text = typeof message?.message === "string" ? message.message.trim() : "";
      if (!text) return;
      const source = message.source === "ai" ? "agent" : message.source === "user" ? "user" : null;
      if (!source) return;
      appendChatMessage(source, text);
    },
  });

  // ---- Text chat conversation ----
  const chatConversation = useConversation({
    textOnly: true,
    onConnect: () => { setIsChatOngoing(true); },
    onDisconnect: () => { setIsChatOngoing(false); },
    onError: (error) => { console.warn("[ampup-widget] chat error:", error); },
    onMessage: (message) => {
      const text = typeof message?.message === "string" ? message.message.trim() : "";
      if (!text) return;
      const source = message.source === "ai" ? "agent" : message.source === "user" ? "user" : null;
      if (!source) return;
      if (source === "user") {
        const last = lastUserMessageRef.current;
        if (last && last.text === text && Date.now() - last.at < 4000) return;
      }
      appendChatMessage(source, text);
    },
  });

  // ---- Timer ----
  useEffect(() => {
    if (isCallOngoing && !prevCallOngoingRef.current) setElapsedSeconds(0);
    prevCallOngoingRef.current = isCallOngoing;
    if (!isCallOngoing) return;
    const interval = setInterval(() => setElapsedSeconds((prev) => prev + 1), 1000);
    return () => clearInterval(interval);
  }, [isCallOngoing]);

  const formatElapsed = (totalSeconds: number) => {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  useEffect(() => {
    const state = getCallUIState(isCallOngoing, isConnecting, isChatOngoing);
    onCallStateChange?.(state);
  }, [isCallOngoing, isConnecting, isChatOngoing, onCallStateChange]);

  useEffect(() => {
    if (chatMessagesContainerRef.current && chatMessages.length > 0) {
      chatMessagesContainerRef.current.scrollTop = chatMessagesContainerRef.current.scrollHeight;
    }
  }, [chatMessages]);

  const appendChatMessage = useCallback(
    (sender: "user" | "agent", text: string) => {
      const msg: ChatMessage = { id: `${sender}-${Date.now()}-${Math.random()}`, text, sender };
      setChatMessages((prev) => [...prev, msg]);
      onChatMessage?.(msg);
    },
    [onChatMessage]
  );

  const handleStartCall = useCallback(async () => {
    try {
      setIsStartingCall(true);
      setIsConnecting(true);
      await voiceConversation.startSession({ agentId, connectionType: "websocket", dynamicVariables, clientTools: mergedClientTools });
    } catch (error) {
      console.error("[ampup-widget] Failed to start call:", error);
      setIsConnecting(false);
      alert("Could not start call. Make sure microphone permission is allowed.");
    } finally {
      setIsStartingCall(false);
    }
  }, [agentId, dynamicVariables, voiceConversation, clientTools]);

  const handleEndCall = useCallback(async () => {
    try { await voiceConversation.endSession(); } catch (e) { console.error("[ampup-widget] Failed to end call:", e); }
    setIsCallOngoing(false);
    setIsConnecting(false);
  }, [voiceConversation]);

  const handleStartChat = useCallback(async () => {
    try {
      setIsChatStarting(true);
      setShowChat(true);
      setChatMessages([]);
      setChatMessage("");
      await chatConversation.startSession({ agentId, connectionType: "websocket", dynamicVariables, clientTools: mergedClientTools });
      setIsChatOngoing(true);
    } catch (error) {
      console.error("[ampup-widget] Failed to start chat:", error);
      setShowChat(false);
    } finally {
      setIsChatStarting(false);
    }
  }, [agentId, dynamicVariables, chatConversation, clientTools]);

  const handleEndChat = useCallback(async () => {
    try { await chatConversation.endSession(); } catch (e) { console.error("[ampup-widget] Failed to end chat:", e); }
    setIsChatOngoing(false);
    setShowChat(false);
    setChatMessages([]);
  }, [chatConversation]);

  const handleSendChatMessage = useCallback(() => {
    if (!chatMessage.trim() || !isChatOngoing) return;
    const text = chatMessage.trim();
    appendChatMessage("user", text);
    setChatMessage("");
    lastUserMessageRef.current = { text, at: Date.now() };
    chatConversation.sendUserMessage(text);
  }, [chatMessage, isChatOngoing, chatConversation, appendChatMessage]);

  useEffect(() => {
    return () => {
      voiceConversation.endSession().catch(() => {});
      chatConversation.endSession().catch(() => {});
    };
  }, []);

  const callState = getCallUIState(isCallOngoing, isConnecting, isChatOngoing);
  const positionStyle: React.CSSProperties = position === "bottom-left" ? { bottom: 20, left: 20 } : { bottom: 20, right: 20 };

  // ---- Avatar component ----
  const Avatar = ({ size = 56, glow = false }: { size?: number; glow?: boolean }) => (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        overflow: "hidden",
        flexShrink: 0,
        background: "linear-gradient(135deg, #1a1a2e 0%, #16213e 100%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: glow ? "0 0 20px rgba(99, 102, 241, 0.4), 0 0 40px rgba(99, 102, 241, 0.15)" : "none",
        transition: "box-shadow 0.4s ease",
      }}
    >
      {avatarUrl ? (
        <img src={avatarUrl} alt={agentName} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      ) : (
        <svg width={size * 0.45} height={size * 0.45} viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="1.5">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
        </svg>
      )}
    </div>
  );

  // ---------- Render ----------
  return (
    <div className={className || ""} style={{ position: "fixed", zIndex: 10001, ...positionStyle }}>

      {/* ---- FAB ---- */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          aria-label="Open chat"
          style={{
            width: 60,
            height: 60,
            borderRadius: "50%",
            border: "none",
            cursor: "pointer",
            padding: 0,
            background: "linear-gradient(135deg, #0f0f23 0%, #1a1a3e 100%)",
            boxShadow: "0 4px 24px rgba(0,0,0,0.25), 0 0 0 1px rgba(255,255,255,0.06), inset 0 1px 0 rgba(255,255,255,0.08)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transition: "transform 0.2s ease, box-shadow 0.2s ease",
            position: "relative",
            overflow: "hidden",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = "scale(1.08)";
            e.currentTarget.style.boxShadow = "0 8px 32px rgba(99,102,241,0.3), 0 0 0 1px rgba(99,102,241,0.2), inset 0 1px 0 rgba(255,255,255,0.1)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = "scale(1)";
            e.currentTarget.style.boxShadow = "0 4px 24px rgba(0,0,0,0.25), 0 0 0 1px rgba(255,255,255,0.06), inset 0 1px 0 rgba(255,255,255,0.08)";
          }}
        >
          {avatarUrl ? (
            <img src={avatarUrl} alt={agentName} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }} />
          ) : (
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          )}
          {/* Subtle pulse ring */}
          <div style={{
            position: "absolute", inset: -3, borderRadius: "50%",
            border: "2px solid rgba(99, 102, 241, 0.3)",
            animation: "ampup-ring 3s ease-in-out infinite",
          }} />
        </button>
      )}

      {/* ---- Panel ---- */}
      {isOpen && (
        <div style={{
          position: "relative",
          width: 380,
          height: showChat ? 580 : "auto",
          borderRadius: 24,
          overflow: "hidden",
          boxShadow: "0 24px 80px rgba(0,0,0,0.35), 0 0 0 1px rgba(255,255,255,0.06)",
          display: "flex",
          flexDirection: "column",
          background: "#0d0d1a",
          color: "#fff",
          fontFamily: '"DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          transition: "height 0.35s cubic-bezier(0.4, 0, 0.2, 1)",
        }}>
          {/* Decorative gradient bar */}
          <div style={{
            position: "absolute", top: 0, left: 0, right: 0, height: 3,
            background: "linear-gradient(90deg, #6366f1, #8b5cf6, #a855f7, #6366f1)",
            backgroundSize: "200% 100%",
            animation: "ampup-gradient 4s linear infinite",
          }} />

          {/* Header */}
          <div style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            padding: "16px 18px 0",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Avatar size={32} />
              <span style={{ fontSize: 13, fontWeight: 500, color: "rgba(255,255,255,0.5)", letterSpacing: "0.02em" }}>{agentName}</span>
            </div>
            <button
              onClick={() => {
                if (isCallOngoing) handleEndCall();
                if (isChatOngoing) handleEndChat();
                setIsOpen(false);
              }}
              aria-label="Close"
              style={{
                background: "rgba(255,255,255,0.05)", border: "none", color: "rgba(255,255,255,0.4)",
                cursor: "pointer", padding: 6, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center",
                transition: "all 0.15s ease",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = "rgba(255,255,255,0.1)";
                e.currentTarget.style.color = "rgba(255,255,255,0.8)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "rgba(255,255,255,0.05)";
                e.currentTarget.style.color = "rgba(255,255,255,0.4)";
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* ---- Agent card (idle / voice call) ---- */}
          {!showChat && (
            <div style={{ padding: "24px 24px 20px", display: "flex", flexDirection: "column", alignItems: "center", gap: 16 }}>
              {/* Avatar with voice visualizer */}
              <div style={{ position: "relative" }}>
                <Avatar size={80} glow={isCallOngoing} />
                {isCallOngoing && !isConnecting && (
                  <div style={{
                    position: "absolute", inset: -8, borderRadius: "50%",
                    border: "2px solid rgba(99, 102, 241, 0.3)",
                    animation: "ampup-ring 2s ease-in-out infinite",
                  }} />
                )}
                {isConnecting && (
                  <div style={{
                    position: "absolute", inset: -6, borderRadius: "50%",
                    border: "2px solid rgba(168, 85, 247, 0.4)",
                    animation: "ampup-spin 1.5s linear infinite",
                    borderTopColor: "transparent",
                  }} />
                )}
              </div>

              {/* Agent name */}
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: "-0.01em" }}>{agentName}</div>
                <div style={{ fontSize: 13, color: "rgba(255,255,255,0.4)", marginTop: 4 }}>
                  {callState === "idle" ? "Ready to help" : callState === "connecting" ? "Connecting..." : "On a call"}
                </div>
              </div>

              {/* Call timer */}
              {isCallOngoing && (
                <div style={{
                  fontVariantNumeric: "tabular-nums", fontSize: 28, fontWeight: 300,
                  color: "rgba(255,255,255,0.7)", letterSpacing: "0.05em",
                }}>
                  {formatElapsed(elapsedSeconds)}
                </div>
              )}

              {/* Voice bars during call */}
              {isCallOngoing && !isConnecting && (
                <div style={{ display: "flex", gap: 3, alignItems: "center", height: 24 }}>
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div key={i} style={{
                      width: 3, borderRadius: 2,
                      background: "linear-gradient(to top, #6366f1, #a855f7)",
                      animation: `ampup-bar 1.2s ease-in-out ${i * 0.15}s infinite`,
                    }} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ---- Chat section ---- */}
          {showChat && (
            <div style={{
              flex: 1, display: "flex", flexDirection: "column",
              margin: "12px 12px 0", borderRadius: "16px 16px 0 0",
              overflow: "hidden", minHeight: 0,
              background: "#fff",
            }}>
              {/* Chat header */}
              <div style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "12px 16px", borderBottom: "1px solid #f0f0f0",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Avatar size={28} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#111" }}>{agentName}</div>
                    <div style={{ fontSize: 11, color: "#999", display: "flex", alignItems: "center", gap: 4 }}>
                      {isChatOngoing && <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#22c55e" }} />}
                      {isChatStarting ? "Connecting..." : isChatOngoing ? "Online" : "Offline"}
                    </div>
                  </div>
                </div>
                <button
                  onClick={handleEndChat}
                  aria-label="Close chat"
                  style={{
                    background: "none", border: "none", cursor: "pointer", padding: 4, color: "#aaa",
                    borderRadius: 6, transition: "color 0.15s",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = "#666"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = "#aaa"; }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>

              {/* Messages */}
              <div ref={chatMessagesContainerRef} style={{
                flex: 1, overflowY: "auto", padding: "16px 16px 8px",
                display: "flex", flexDirection: "column", gap: 6, minHeight: 0,
              }}>
                {chatMessages.length === 0 && (
                  <div style={{ color: "#bbb", fontSize: 13, textAlign: "center", marginTop: 60, lineHeight: 1.6 }}>
                    Ask me anything...
                  </div>
                )}
                {chatMessages.map((msg) => (
                  <div key={msg.id} style={{
                    display: "flex",
                    justifyContent: msg.sender === "user" ? "flex-end" : "flex-start",
                    animation: "ampup-msgIn 0.25s ease-out",
                  }}>
                    <div style={{
                      maxWidth: "78%", borderRadius: 16, padding: "10px 14px", fontSize: 13.5,
                      lineHeight: 1.5,
                      background: msg.sender === "user"
                        ? "linear-gradient(135deg, #6366f1, #7c3aed)"
                        : "#f4f4f5",
                      color: msg.sender === "user" ? "#fff" : "#1a1a1a",
                      borderBottomRightRadius: msg.sender === "user" ? 4 : 16,
                      borderBottomLeftRadius: msg.sender === "agent" ? 4 : 16,
                    }}>
                      {msg.text}
                    </div>
                  </div>
                ))}
                <div ref={chatMessagesEndRef} />
              </div>

              {/* Text input */}
              <div style={{
                padding: "10px 12px 12px", borderTop: "1px solid #f0f0f0",
                display: "flex", gap: 8, alignItems: "flex-end", background: "#fff",
              }}>
                <textarea
                  value={chatMessage}
                  onChange={(e) => setChatMessage(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSendChatMessage(); } }}
                  placeholder="Type a message..."
                  rows={1}
                  style={{
                    flex: 1, resize: "none", border: "1px solid #e5e5e5", borderRadius: 12,
                    padding: "8px 12px", fontSize: 13.5, fontFamily: "inherit", outline: "none",
                    minHeight: 36, maxHeight: 80, color: "#111", background: "#fafafa",
                    transition: "border-color 0.15s, background 0.15s",
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = "#6366f1";
                    e.currentTarget.style.background = "#fff";
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = "#e5e5e5";
                    e.currentTarget.style.background = "#fafafa";
                  }}
                />
                <button
                  onClick={handleSendChatMessage}
                  disabled={!chatMessage.trim()}
                  aria-label="Send"
                  style={{
                    background: chatMessage.trim() ? "linear-gradient(135deg, #6366f1, #7c3aed)" : "#e5e5e5",
                    border: "none", borderRadius: 12, width: 36, height: 36,
                    cursor: chatMessage.trim() ? "pointer" : "not-allowed",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    flexShrink: 0, transition: "all 0.15s ease",
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={chatMessage.trim() ? "#fff" : "#aaa"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {/* ---- Action buttons ---- */}
          <div style={{ padding: showChat ? "0 12px 12px" : "0 24px 24px", display: "flex", gap: 10 }}>
            {callState === "idle" && !isChatOngoing && (
              <>
                <button
                  onClick={handleStartCall}
                  disabled={isStartingCall}
                  style={{
                    flex: 1, padding: "13px 0", borderRadius: 14, border: "none",
                    background: "linear-gradient(135deg, #6366f1, #7c3aed)",
                    color: "#fff", fontWeight: 600, fontSize: 14, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                    boxShadow: "0 4px 16px rgba(99, 102, 241, 0.3)",
                    transition: "all 0.2s ease", letterSpacing: "0.01em",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.boxShadow = "0 6px 24px rgba(99, 102, 241, 0.45)"; e.currentTarget.style.transform = "translateY(-1px)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.boxShadow = "0 4px 16px rgba(99, 102, 241, 0.3)"; e.currentTarget.style.transform = "translateY(0)"; }}
                >
                  {isStartingCall ? (
                    <div style={{ width: 16, height: 16, border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "#fff", borderRadius: "50%", animation: "ampup-spin 0.6s linear infinite" }} />
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                    </svg>
                  )}
                  {isStartingCall ? "Connecting..." : "Call"}
                </button>
                <button
                  onClick={handleStartChat}
                  disabled={isChatStarting}
                  style={{
                    flex: 1, padding: "13px 0", borderRadius: 14,
                    border: "1px solid rgba(255,255,255,0.1)",
                    background: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.8)",
                    fontWeight: 600, fontSize: 14, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                    transition: "all 0.2s ease", letterSpacing: "0.01em",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.18)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)"; }}
                >
                  {isChatStarting ? (
                    <div style={{ width: 16, height: 16, border: "2px solid rgba(255,255,255,0.2)", borderTopColor: "rgba(255,255,255,0.7)", borderRadius: "50%", animation: "ampup-spin 0.6s linear infinite" }} />
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>
                  )}
                  {isChatStarting ? "Connecting..." : "Chat"}
                </button>
              </>
            )}
            {callState === "connecting" && (
              <button disabled style={{
                flex: 1, padding: "13px 0", borderRadius: 14, border: "none",
                background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.5)",
                fontWeight: 600, fontSize: 14, cursor: "not-allowed",
                display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              }}>
                <div style={{ width: 16, height: 16, border: "2px solid rgba(255,255,255,0.15)", borderTopColor: "rgba(255,255,255,0.5)", borderRadius: "50%", animation: "ampup-spin 0.6s linear infinite" }} />
                Connecting...
              </button>
            )}
            {callState === "in-call" && (
              <button
                onClick={handleEndCall}
                style={{
                  flex: 1, padding: "13px 0", borderRadius: 14, border: "none",
                  background: "linear-gradient(135deg, #ef4444, #dc2626)",
                  color: "#fff", fontWeight: 600, fontSize: 14, cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                  boxShadow: "0 4px 16px rgba(239, 68, 68, 0.3)",
                  transition: "all 0.2s ease",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.boxShadow = "0 6px 24px rgba(239, 68, 68, 0.45)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.boxShadow = "0 4px 16px rgba(239, 68, 68, 0.3)"; }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91" />
                  <line x1="23" y1="1" x2="1" y2="23" />
                </svg>
                End Call
              </button>
            )}
            {callState === "in-chat" && !showChat && (
              <button
                onClick={handleEndChat}
                style={{
                  flex: 1, padding: "13px 0", borderRadius: 14, border: "none",
                  background: "linear-gradient(135deg, #ef4444, #dc2626)",
                  color: "#fff", fontWeight: 600, fontSize: 14, cursor: "pointer",
                  boxShadow: "0 4px 16px rgba(239, 68, 68, 0.3)",
                }}
              >
                End Chat
              </button>
            )}
          </div>

          {/* Subtle noise texture overlay */}
          <div style={{
            position: "absolute", inset: 0, pointerEvents: "none", borderRadius: 24,
            opacity: 0.03,
            backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E")`,
          }} />
        </div>
      )}

      {/* ---- Injected styles ---- */}
      <style dangerouslySetInnerHTML={{ __html: `
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&display=swap');

        html { scroll-behavior: smooth; }
        section[id], div[id] { scroll-margin-top: 80px; }

        @keyframes ampup-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }

        @keyframes ampup-ring {
          0% { transform: scale(1); opacity: 0.6; }
          50% { transform: scale(1.12); opacity: 0; }
          100% { transform: scale(1); opacity: 0; }
        }

        @keyframes ampup-spin { to { transform: rotate(360deg); } }

        @keyframes ampup-gradient {
          0% { background-position: 0% 50%; }
          100% { background-position: 200% 50%; }
        }

        @keyframes ampup-bar {
          0%, 100% { height: 4px; }
          50% { height: 20px; }
        }

        @keyframes ampup-msgIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}} />
    </div>
  );
}
