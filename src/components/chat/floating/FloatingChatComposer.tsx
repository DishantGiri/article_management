"use client";

import React from "react";
import ChatComposer, { type ChatComposerDropPayload } from "@/components/chat/ChatComposer";

interface FloatingChatComposerProps {
  conversationId: string;
  onOpenSearch?: () => void;
  onOpenMedia?: () => void;
  droppedPayload?: ChatComposerDropPayload | null;
}

/**
 * Thin floating wrapper reusing the single shared ChatComposer — zero duplication.
 */
export default function FloatingChatComposer(props: FloatingChatComposerProps) {
  return <ChatComposer {...props} />;
}
