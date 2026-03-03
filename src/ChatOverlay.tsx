import React, { useRef, useEffect } from "react";
import type { ChatMessage } from "./types";

interface ChatOverlayProps {
  isOpen: boolean;
  onToggle: () => void;
  messages: ChatMessage[];
  isConnected: boolean;
  widgetContainerRef: React.RefObject<HTMLDivElement | null>;
  labels: {
    placeholder: string;
    sendButton: string;
    title: string;
    emptyState: string;
  };
}

export function ChatOverlay({
  isOpen,
  onToggle,
  messages,
  isConnected,
  widgetContainerRef,
  labels,
}: ChatOverlayProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (!isOpen) {
    return (
      <button
        onClick={onToggle}
        className="ampup-widget-fab"
        aria-label="Open chat"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      </button>
    );
  }

  return (
    <div className="ampup-widget-panel">
      {/* Header */}
      <div className="ampup-widget-header">
        <span className="ampup-widget-header-title">{labels.title}</span>
        <div className="ampup-widget-header-actions">
          <span
            className="ampup-widget-status-dot"
            data-connected={isConnected}
            title={isConnected ? "Connected" : "Disconnected"}
          />
          <button
            onClick={onToggle}
            className="ampup-widget-close-btn"
            aria-label="Close chat"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </div>

      {/* ElevenLabs widget renders here */}
      <div className="ampup-widget-agent-area" ref={widgetContainerRef} />

      {/* Transcript log */}
      <div className="ampup-widget-messages">
        {messages.length === 0 && (
          <p className="ampup-widget-empty">{labels.emptyState}</p>
        )}
        {messages.map((msg, i) => (
          <div
            key={i}
            className="ampup-widget-msg"
            data-role={msg.role}
          >
            <p>{msg.content}</p>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>
    </div>
  );
}
