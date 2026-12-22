"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Paperclip,
  Smile,
  Mic,
  Send,
  X,
  FileText,
  ClipboardCheck,
  Sparkles,
  Image as ImageIcon,
  Search,
  Pin,
  VolumeX,
  HelpCircle,
  Loader2,
} from "lucide-react";
import { useChat } from "@/context/ChatContext";
import {
  CHAT_LOCAL_GIFS,
  CHAT_SLASH_COMMANDS,
  extractSafeUrls,
  isAllowedChatMime,
  CHAT_MAX_FILE_BYTES,
} from "@/lib/chat/types";
import VoiceRecorder from "./VoiceRecorder";
import { toast } from "react-hot-toast";

const QUICK_EMOJIS = [
  "👍", "❤️", "😂", "🎉", "👀", "✅", "🔥", "🙏", "💯", "🚀", "👏", "😮",
  "😊", "🤔", "😢", "✨", "⚡", "📝", "📎", "💡", "🛠️", "📌", "⏰", "🎯",
];

interface ChatComposerProps {
  conversationId: string;
  onOpenSearch?: () => void;
  onOpenMedia?: () => void;
}

export default function ChatComposer({
  conversationId,
  onOpenSearch,
  onOpenMedia,
}: ChatComposerProps) {
  const {
    drafts,
    setDraft,
    replyToByConv,
    setReplyTo,
    pendingArticleShare,
    setPendingArticleShare,
    sendMessage,
    sendTyping,
    updateConversationPrefs,
    conversations,
  } = useChat();

  const text = drafts[conversationId] || "";
  const replyTo = replyToByConv[conversationId] || null;
  const activeConv = conversations.find((c) => c.id === conversationId);

  const [showEmoji, setShowEmoji] = useState(false);
  const [showGif, setShowGif] = useState(false);
  const [showVoice, setShowVoice] = useState(false);
  const [showArticlePicker, setShowArticlePicker] = useState<"article" | "review" | null>(null);
  const [articleQuery, setArticleQuery] = useState("");
  const [articleResults, setArticleResults] = useState<
    Array<{ id: string; title: string; siteName: string; status: string }>
  >([]);
  const [loadingArticles, setLoadingArticles] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [sending, setSending] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isComposingRef = useRef(false);

  // Auto-grow textarea height smoothly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(140, Math.max(40, el.scrollHeight))}px`;
  }, [text]);

  // Slash command filtering
  const isSlashOpen = text.startsWith("/") && !text.includes("\n");
  const slashQuery = isSlashOpen ? text.slice(1).toLowerCase().trim() : "";
  const matchingCommands = isSlashOpen
    ? CHAT_SLASH_COMMANDS.filter(
        (c) =>
          c.id.includes(slashQuery) ||
          c.label.toLowerCase().includes(slashQuery) ||
          c.description.toLowerCase().includes(slashQuery)
      )
    : [];

  useEffect(() => {
    setSlashIndex(0);
  }, [slashQuery]);

  // Load accessible articles for /article or /review picker
  useEffect(() => {
    if (!showArticlePicker) return;
    let active = true;
    setLoadingArticles(true);
    fetch(`/api/chat/articles?q=${encodeURIComponent(articleQuery.trim())}`)
      .then((res) => (res.ok ? res.json() : { articles: [] }))
      .then((data) => {
        if (active) setArticleResults(Array.isArray(data?.articles) ? data.articles : []);
      })
      .finally(() => {
        if (active) setLoadingArticles(false);
      });
    return () => {
      active = false;
    };
  }, [showArticlePicker, articleQuery]);

  const handleSendText = async () => {
    const trimmed = text.trim();
    if ((!trimmed && !pendingArticleShare) || sending) return;
    // Never send raw slash command by accident
    if (isSlashOpen && matchingCommands.length > 0 && !pendingArticleShare) {
      executeCommand(matchingCommands[slashIndex]?.id || matchingCommands[0].id);
      return;
    }

    setSending(true);
    sendTyping(conversationId, false);
    const links = trimmed ? extractSafeUrls(trimmed) : [];
    const ok = await sendMessage(
      conversationId,
      {
        text: trimmed || undefined,
        ...(pendingArticleShare
          ? {
              articleId: pendingArticleShare.id,
              articleTitleHint: pendingArticleShare.title,
            }
          : {}),
        ...(replyTo
          ? {
              replyPreview:
                replyTo.decrypted?.text?.slice(0, 80) ||
                replyTo.decrypted?.caption?.slice(0, 80) ||
                replyTo.type,
              replySenderName: replyTo.senderName || "User",
            }
          : {}),
        ...(links.length > 0 ? { links } : {}),
      },
      {
        type: pendingArticleShare ? "ARTICLE_REF" : "TEXT",
        replyToId: replyTo?.id || null,
        articleId: pendingArticleShare?.id || null,
      }
    );
    setSending(false);
    if (ok) {
      setDraft(conversationId, "");
      setReplyTo(conversationId, null);
      setPendingArticleShare(null);
      textareaRef.current?.focus();
    }
  };

  const handleUploadFile = async (file: File | Blob, fileName: string, mimeType: string, durationMs?: number) => {
    if (!isAllowedChatMime(mimeType)) {
      toast.error("Unsupported file type.");
      return;
    }
    if (file.size > CHAT_MAX_FILE_BYTES) {
      toast.error("File exceeds 25 MB limit.");
      return;
    }
    const msgType = mimeType.startsWith("image/")
      ? "IMAGE"
      : mimeType.startsWith("video/")
      ? "VIDEO"
      : mimeType.startsWith("audio/")
      ? "VOICE"
      : "FILE";

    setSending(true);
    const ok = await sendMessage(
      conversationId,
      {
        fileName,
        mimeType,
        sizeBytes: file.size,
        durationMs,
        caption: text.trim() || undefined,
      },
      {
        type: msgType,
        replyToId: replyTo?.id || null,
        attachment: { file, mimeType, fileName, durationMs },
      }
    );
    setSending(false);
    if (ok) {
      setDraft(conversationId, "");
      setReplyTo(conversationId, null);
      setShowVoice(false);
    }
  };

  const executeCommand = (cmdId: string) => {
    setDraft(conversationId, "");
    if (cmdId === "article") {
      setShowArticlePicker("article");
    } else if (cmdId === "review") {
      setShowArticlePicker("review");
    } else if (cmdId === "gif") {
      setShowGif(true);
      setShowEmoji(false);
    } else if (cmdId === "emoji") {
      setShowEmoji(true);
      setShowGif(false);
    } else if (cmdId === "voice") {
      setShowVoice(true);
    } else if (cmdId === "attach") {
      fileInputRef.current?.click();
    } else if (cmdId === "search") {
      onOpenSearch?.();
    } else if (cmdId === "media") {
      onOpenMedia?.();
    } else if (cmdId === "pin" && activeConv) {
      updateConversationPrefs(conversationId, { isPinned: !activeConv.me.isPinned });
      toast.success(activeConv.me.isPinned ? "Unpinned conversation" : "Pinned conversation");
    } else if (cmdId === "mute" && activeConv) {
      updateConversationPrefs(conversationId, { isMuted: !activeConv.me.isMuted });
      toast.success(activeConv.me.isMuted ? "Unmuted conversation" : "Muted conversation");
    } else if (cmdId === "help") {
      toast("Type / for commands: /article, /review, /gif, /emoji, /voice, /attach, /search, /media, /pin, /mute");
    }
  };

  const getCmdIcon = (id: string) => {
    switch (id) {
      case "article": return FileText;
      case "review": return ClipboardCheck;
      case "gif": return Sparkles;
      case "emoji": return Smile;
      case "voice": return Mic;
      case "attach": return ImageIcon;
      case "search": return Search;
      case "media": return Paperclip;
      case "pin": return Pin;
      case "mute": return VolumeX;
      default: return HelpCircle;
    }
  };

  return (
    <div
      className={`border-t border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#101318] p-2.5 sm:p-3 space-y-2 relative ${
        isDragging ? "ring-2 ring-inset ring-[#8B7CFF]" : ""
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleUploadFile(file, file.name, file.type || "application/octet-stream");
      }}
    >
      {/* Reply preview chip */}
      {replyTo && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#1C222B] text-xs border-l-2 border-[#8B7CFF]">
          <div className="min-w-0 flex-1">
            <span className="font-bold text-[#6D8196] dark:text-[#A7BED3] mr-1.5">
              Replying to {replyTo.senderName || "User"}:
            </span>
            <span className="text-slate-600 dark:text-[#A3ACB8] truncate">
              {replyTo.unsentAt
                ? "Message unsent"
                : replyTo.decrypted?.text || replyTo.decrypted?.caption || replyTo.type}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setReplyTo(conversationId, null)}
            className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-[#F3F5F7] cursor-pointer"
            aria-label="Cancel reply"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Pending Share in Chat article chip */}
      {pendingArticleShare && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#6D8196]/10 dark:bg-[#8EAAC4]/15 border border-[#6D8196]/30 dark:border-[#8EAAC4]/30 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-3.5 h-3.5 text-[#6D8196] dark:text-[#8EAAC4] shrink-0" />
            <span className="font-semibold text-slate-800 dark:text-[#F3F5F7] truncate">
              {pendingArticleShare.title}
            </span>
            {pendingArticleShare.siteName && (
              <span className="text-[10px] text-slate-500 dark:text-[#77818E] truncate">
                {pendingArticleShare.siteName}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setPendingArticleShare(null)}
            className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-[#F3F5F7] cursor-pointer"
            aria-label="Remove shared article"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Slash Command Menu */}
      {isSlashOpen && matchingCommands.length > 0 && (
        <div className="absolute bottom-full left-2.5 right-2.5 mb-1.5 max-h-60 overflow-y-auto rounded-2xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] shadow-2xl p-1.5 z-40">
          {matchingCommands.map((cmd, idx) => {
            const Icon = getCmdIcon(cmd.id);
            return (
              <button
                key={cmd.id}
                type="button"
                onClick={() => executeCommand(cmd.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition cursor-pointer ${
                  idx === slashIndex
                    ? "bg-[#6D8196]/15 dark:bg-[#1C222B] text-slate-900 dark:text-[#F3F5F7]"
                    : "text-slate-600 dark:text-[#A3ACB8] hover:bg-slate-50 dark:hover:bg-[#1C222B]/60"
                }`}
              >
                <Icon className="w-4 h-4 text-[#6D8196] dark:text-[#8EAAC4] shrink-0" />
                <div className="min-w-0 flex-1">
                  <span className="font-bold mr-2">{cmd.command}</span>
                  <span className="text-[11px] opacity-75">{cmd.description}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Emoji Picker */}
      {showEmoji && (
        <div className="absolute bottom-full left-2.5 mb-1.5 p-2.5 rounded-2xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] shadow-2xl grid grid-cols-8 gap-1 z-40">
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => {
                setDraft(conversationId, `${text}${em}`);
                setShowEmoji(false);
                textareaRef.current?.focus();
              }}
              className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1C222B] text-base flex items-center justify-center cursor-pointer"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {/* Local Encrypted GIF Picker */}
      {showGif && (
        <div className="absolute bottom-full left-2.5 right-2.5 mb-1.5 p-2.5 rounded-2xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] shadow-2xl z-40 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-[#A3ACB8] px-1">
            <span>Local Quick GIFs (Private)</span>
            <button type="button" onClick={() => setShowGif(false)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {CHAT_LOCAL_GIFS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={async () => {
                  setShowGif(false);
                  await sendMessage(
                    conversationId,
                    { gifId: g.id, text: `${g.emoji} ${g.text}` },
                    { type: "GIF" }
                  );
                }}
                className={`p-2.5 rounded-xl bg-gradient-to-br ${g.bg} border border-slate-200/60 dark:border-[#2A313B] text-center cursor-pointer hover:scale-[1.02] transition`}
              >
                <div className="text-xl">{g.emoji}</div>
                <div className="text-[10px] font-bold text-slate-800 dark:text-[#F3F5F7] mt-0.5">
                  {g.label}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Accessible Article Picker for /article & /review */}
      {showArticlePicker && (
        <div className="absolute bottom-full left-2.5 right-2.5 mb-1.5 rounded-2xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] shadow-2xl p-3 z-40 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800 dark:text-[#F3F5F7]">
              {showArticlePicker === "review" ? "Request Review for Article" : "Share Accessible Article"}
            </span>
            <button type="button" onClick={() => setShowArticlePicker(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
          <input
            type="text"
            value={articleQuery}
            onChange={(e) => setArticleQuery(e.target.value)}
            placeholder="Search accessible articles..."
            className="w-full px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-[#101318] border border-slate-200 dark:border-[#2A313B] focus:outline-none focus:border-[#8B7CFF]"
          />
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-[#2A313B]">
            {loadingArticles ? (
              <div className="py-4 text-center text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin inline mr-1.5" /> Loading...
              </div>
            ) : articleResults.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">No accessible articles found.</p>
            ) : (
              articleResults.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={async () => {
                    const mode = showArticlePicker;
                    setShowArticlePicker(null);
                    setArticleQuery("");
                    if (mode === "review") {
                      await sendMessage(
                        conversationId,
                        {
                          articleId: a.id,
                          articleTitleHint: a.title,
                          reviewNote: text.trim() || "Please review this article.",
                        },
                        { type: "REVIEW_REQUEST", articleId: a.id }
                      );
                      setDraft(conversationId, "");
                    } else {
                      setPendingArticleShare({
                        id: a.id,
                        title: a.title,
                        siteName: a.siteName,
                        status: a.status,
                      });
                    }
                  }}
                  className="w-full py-2 px-2 text-left hover:bg-slate-50 dark:hover:bg-[#1C222B] rounded-lg flex items-center justify-between gap-2 text-xs cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 dark:text-[#F3F5F7] truncate">{a.title}</p>
                    <p className="text-[10px] text-slate-400 truncate">{a.siteName}</p>
                  </div>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1C222B] text-slate-600 dark:text-[#A3ACB8] shrink-0">
                    {a.status.replace(/_/g, " ")}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Voice Recorder or Multiline Composer */}
      {showVoice ? (
        <VoiceRecorder
          onCancel={() => setShowVoice(false)}
          onSend={(blob, mime, durationMs) => {
            const ext = mime.includes("mp4") ? "m4a" : "webm";
            handleUploadFile(blob, `voice-note-${Date.now()}.${ext}`, mime, durationMs);
          }}
        />
      ) : (
        <div className="flex items-end gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept="image/*,video/*,audio/*,.pdf,.txt,.csv,.doc,.docx"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleUploadFile(f, f.name, f.type || "application/octet-stream");
              e.target.value = "";
            }}
          />

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2 rounded-full text-slate-500 dark:text-[#A3ACB8] hover:bg-slate-100 dark:hover:bg-[#1C222B] cursor-pointer"
              title="Attach file"
              aria-label="Attach file"
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowEmoji((v) => !v);
                setShowGif(false);
              }}
              className="p-2 rounded-full text-slate-500 dark:text-[#A3ACB8] hover:bg-slate-100 dark:hover:bg-[#1C222B] cursor-pointer"
              title="Emoji"
              aria-label="Emoji picker"
            >
              <Smile className="w-4 h-4" />
            </button>
          </div>

          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={() => {
              isComposingRef.current = false;
            }}
            onPaste={(e) => {
              const file = e.clipboardData.files?.[0];
              if (file) {
                e.preventDefault();
                handleUploadFile(file, file.name, file.type || "application/octet-stream");
              }
            }}
            onChange={(e) => {
              const val = e.target.value;
              setDraft(conversationId, val);
              sendTyping(conversationId, Boolean(val.trim()));
            }}
            onKeyDown={(e) => {
              if (isComposingRef.current) return;
              if (isSlashOpen && matchingCommands.length > 0) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setSlashIndex((i) => (i + 1) % matchingCommands.length);
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setSlashIndex((i) => (i - 1 + matchingCommands.length) % matchingCommands.length);
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setDraft(conversationId, "");
                  return;
                }
              }
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSendText();
              }
            }}
            placeholder="Message or type / for commands..."
            className="flex-1 min-h-[40px] max-h-[140px] resize-none rounded-2xl px-3.5 py-2.5 text-[14px] leading-snug bg-slate-100 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] text-slate-900 dark:text-[#F3F5F7] placeholder-slate-400 dark:placeholder-[#77818E] focus:outline-none focus:border-[#8B7CFF]"
          />

          {text.trim() || pendingArticleShare ? (
            <button
              type="button"
              disabled={sending}
              onClick={handleSendText}
              className="w-10 h-10 rounded-full bg-[#6D8196] hover:bg-[#5A6D81] dark:bg-[#8EAAC4] dark:hover:bg-[#A7BED3] text-white dark:text-[#0B0D10] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
              aria-label="Send message"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowVoice(true)}
              className="w-10 h-10 rounded-full bg-slate-100 dark:bg-[#1C222B] hover:bg-slate-200 dark:hover:bg-[#2A313B] text-slate-700 dark:text-[#F3F5F7] flex items-center justify-center shrink-0 cursor-pointer"
              title="Record voice note"
              aria-label="Record voice note"
            >
              <Mic className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
