"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSession } from "next-auth/react";
import {
  Camera,
  Paperclip,
  Plus,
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
  Film,
  Sticker,
  FileAudio,
  Clock,
  Calendar,
  Trash2,
} from "lucide-react";
import { useChat } from "@/context/ChatContext";
import {
  CHAT_SLASH_COMMANDS,
  extractSafeUrls,
  isAllowedChatMime,
  CHAT_MAX_FILE_BYTES,
} from "@/lib/chat/types";
import type { KlipyMediaItem, PickerTab } from "@/lib/chat/klipy-types";
import VoiceRecorder from "./VoiceRecorder";
import ScheduleDateTimePicker from "./ScheduleDateTimePicker";
import { PresenceAvatar } from "./TypingIndicator";
import { toast } from "react-hot-toast";

// Dynamically load the unified emoji/GIF/sticker/meme picker ONLY when opened
const UnifiedMediaPicker = dynamic(() => import("./UnifiedMediaPicker"), {
  ssr: false,
  loading: () => (
    <div
      className="fixed inset-x-0 bottom-0 h-[50dvh] rounded-t-3xl z-[95] sm:absolute sm:inset-auto sm:bottom-full sm:left-2.5 sm:mb-2 sm:w-[376px] sm:h-[320px] sm:rounded-3xl border shadow-2xl flex items-center justify-center"
      style={{
        backgroundColor: "var(--chat-panel)",
        borderColor: "var(--chat-line)",
        color: "var(--chat-muted)",
      }}
    >
      <Loader2 className="w-5 h-5 animate-spin" />
    </div>
  ),
});

export interface ChatComposerDropPayload {
  file?: File;
  files?: File[];
  text?: string;
  seq: number;
}

interface StagedAttachment {
  id: string;
  file: Blob;
  fileName: string;
  mimeType: string;
  size: number;
  previewUrl: string | null;
}

const MAX_STAGED_FILES = 10;

interface ChatComposerProps {
  conversationId: string;
  onOpenSearch?: () => void;
  onOpenMedia?: () => void;
  droppedPayload?: ChatComposerDropPayload | null;
  keyboardOpen?: boolean;
}

export default function ChatComposer({
  conversationId,
  onOpenSearch,
  onOpenMedia,
  droppedPayload,
  keyboardOpen = false,
}: ChatComposerProps) {
  const { data: session } = useSession();
  const meId = session?.user?.id ? String(session.user.id) : null;
  const {
    drafts,
    setDraft,
    replyToByConv,
    setReplyTo,
    pendingArticleShare,
    setPendingArticleShare,
    sendMessage,
    scheduledMessagesByConv,
    scheduleMessage,
    cancelScheduledMessage,
    sendScheduledNow,
    sendTyping,
    updateConversationPrefs,
    conversations,
    getResolvedAppearance,
    systemDark,
    prefersReducedMotion,
    isUserOnline,
  } = useChat();

  const resolvedAppearance = getResolvedAppearance(conversationId);
  const isDarkChatTheme =
    resolvedAppearance.mode === "Dark" || (resolvedAppearance.mode === "System" && systemDark);

  const text = drafts[conversationId] || "";
  const replyTo = replyToByConv[conversationId] || null;
  const activeConv = conversations.find((c) => c.id === conversationId);

  const [pickerTab, setPickerTab] = useState<PickerTab | null>(null);
  const [showVoice, setShowVoice] = useState(false);
  const [showAttachSheet, setShowAttachSheet] = useState(false);
  const [showArticlePicker, setShowArticlePicker] = useState<"article" | "review" | null>(null);
  const [articleQuery, setArticleQuery] = useState("");
  const [articleResults, setArticleResults] = useState<
    Array<{ id: string; title: string; siteName: string; status: string }>
  >([]);
  const [loadingArticles, setLoadingArticles] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [mentionMatch, setMentionMatch] = useState<{ query: string; start: number } | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [sending, setSending] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [stagedFiles, setStagedFiles] = useState<StagedAttachment[]>([]);
  const stagedFilesRef = useRef<StagedAttachment[]>([]);
  stagedFilesRef.current = stagedFiles;

  const [showScheduleMenu, setShowScheduleMenu] = useState(false);
  const [showCustomSchedule, setShowCustomSchedule] = useState(false);
  const [showScheduledList, setShowScheduledList] = useState(false);
  const scheduleMenuRef = useRef<HTMLDivElement | null>(null);
  const sendLongPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressSendClickRef = useRef(false);

  const scheduledMessages = scheduledMessagesByConv[conversationId] || [];

  // Close schedule popover on outside click or Escape
  useEffect(() => {
    if (!showScheduleMenu) return;
    const onDown = (e: MouseEvent) => {
      if (scheduleMenuRef.current && !scheduleMenuRef.current.contains(e.target as Node)) {
        setShowScheduleMenu(false);
        setShowCustomSchedule(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowScheduleMenu(false);
        setShowCustomSchedule(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showScheduleMenu]);

  const getSchedulePresets = (): Array<{ label: string; date: Date }> => {
    const now = new Date();
    const presets: Array<{ label: string; date: Date }> = [];

    // Today preset: 1:00 PM if before 12:55 PM, else 5:00 PM if before 4:55 PM, else 8:00 PM if before 7:55 PM
    const t1 = new Date(now);
    t1.setHours(13, 0, 0, 0);
    const t2 = new Date(now);
    t2.setHours(17, 0, 0, 0);
    const t3 = new Date(now);
    t3.setHours(20, 0, 0, 0);
    if (t1.getTime() > now.getTime() + 5 * 60 * 1000) {
      presets.push({ label: "Today at 1:00 PM", date: t1 });
    } else if (t2.getTime() > now.getTime() + 5 * 60 * 1000) {
      presets.push({ label: "Today at 5:00 PM", date: t2 });
    } else if (t3.getTime() > now.getTime() + 5 * 60 * 1000) {
      presets.push({ label: "Tonight at 8:00 PM", date: t3 });
    }

    // Tomorrow at 8:00 AM
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(8, 0, 0, 0);
    presets.push({ label: "Tomorrow at 8:00 AM", date: tomorrow });

    // Next Monday at 8:00 AM
    const nextMon = new Date(now);
    const day = nextMon.getDay(); // 0=Sun..1=Mon..6=Sat
    const daysUntilMon = day === 0 ? 1 : 8 - day;
    nextMon.setDate(nextMon.getDate() + daysUntilMon);
    nextMon.setHours(8, 0, 0, 0);
    if (nextMon.toDateString() !== tomorrow.toDateString()) {
      presets.push({ label: "Next Monday at 8:00 AM", date: nextMon });
    } else {
      const followingMon = new Date(nextMon);
      followingMon.setDate(followingMon.getDate() + 7);
      presets.push({ label: "Next Monday at 8:00 AM", date: followingMon });
    }

    return presets;
  };

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const isComposingRef = useRef(false);
  const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pickedMentionsRef = useRef<Map<string, string>>(new Map());

  // Build mentionable candidate list from active conversation members
  const mentionCandidates = React.useMemo(() => {
    const base: Array<{ id: string; name: string; role?: string | null; image?: string | null; isEveryone?: boolean }> = [];
    if (activeConv?.type === "GROUP") {
      base.push({ id: "everyone", name: "everyone", role: "Notify all members", isEveryone: true });
    }
    for (const m of activeConv?.members || []) {
      if (m.userId === meId) continue;
      base.push({
        id: m.userId,
        name: m.user.name,
        role: m.user.role,
        image: m.user.image,
      });
    }
    return base;
  }, [activeConv, meId]);

  const matchingMentions = React.useMemo(() => {
    if (!mentionMatch) return [];
    const q = mentionMatch.query.toLowerCase();
    return mentionCandidates.filter((c) => {
      if (!q) return true;
      return c.name.toLowerCase().includes(q);
    }).slice(0, 8);
  }, [mentionMatch, mentionCandidates]);

  useEffect(() => {
    setMentionIndex(0);
  }, [mentionMatch?.query]);

  const updateMentionMatch = (val: string, cursorPos: number | null) => {
    if (cursorPos === null) {
      setMentionMatch(null);
      return;
    }
    const before = val.slice(0, cursorPos);
    const m = before.match(/(?:^|\s)@([^\s@]*)$/);
    if (m) {
      const start = before.lastIndexOf("@");
      setMentionMatch({ query: m[1] || "", start });
    } else {
      setMentionMatch(null);
    }
  };

  const insertMention = (candidate: { id: string; name: string }) => {
    if (!mentionMatch) return;
    const el = textareaRef.current;
    const cursor = el?.selectionStart ?? text.length;
    const insertText = `@${candidate.name} `;
    const next = text.slice(0, mentionMatch.start) + insertText + text.slice(cursor);
    pickedMentionsRef.current.set(candidate.name.toLowerCase(), candidate.id);
    setDraft(conversationId, next);
    setMentionMatch(null);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const pos = mentionMatch.start + insertText.length;
      try {
        el.setSelectionRange(pos, pos);
      } catch {
        // Ignore
      }
    });
  };

  const extractMentionIds = (body: string): string[] => {
    const ids = new Set<string>();
    const lower = body.toLowerCase();
    if (activeConv?.type === "GROUP" && /(?:^|\s)@everyone\b/i.test(body)) {
      ids.add("everyone");
    }
    for (const c of mentionCandidates) {
      if (c.isEveryone) continue;
      if (lower.includes(`@${c.name.toLowerCase()}`)) {
        ids.add(c.id);
      }
    }
    pickedMentionsRef.current.forEach((id, name) => {
      if (lower.includes(`@${name}`)) ids.add(id);
    });
    return Array.from(ids);
  };

  // Revoke all staged object URLs on unmount
  useEffect(() => {
    return () => {
      for (const item of stagedFilesRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const removeStagedFile = (id: string) => {
    setStagedFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const clearStagedFiles = () => {
    setStagedFiles((prev) => {
      for (const item of prev) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      return [];
    });
  };

  const buildStagedItem = (file: Blob, rawName: string, mimeType: string): StagedAttachment | null => {
    const safeMime = mimeType || "application/octet-stream";
    if (!isAllowedChatMime(safeMime)) {
      toast.error(`Unsupported file type${rawName ? `: ${rawName}` : "."}`);
      return null;
    }
    if (file.size > CHAT_MAX_FILE_BYTES) {
      toast.error(`${rawName || "File"} exceeds 25 MB limit.`);
      return null;
    }
    const isImg = safeMime.startsWith("image/");
    const ext = safeMime.includes("png") ? "png" : safeMime.includes("webp") ? "webp" : "jpg";
    const fileName =
      rawName && rawName !== "image.png"
        ? rawName
        : isImg
        ? `pasted-image-${Date.now()}.${ext}`
        : `attachment-${Date.now()}`;
    const previewUrl = isImg ? URL.createObjectURL(file) : null;
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      fileName,
      mimeType: safeMime,
      size: file.size,
      previewUrl,
    };
  };

  const stageAttachmentFiles = (incoming: FileList | File[]) => {
    const fileArr = Array.from(incoming);
    if (fileArr.length === 0) return;

    const availableSlots = MAX_STAGED_FILES - stagedFilesRef.current.length;
    if (availableSlots <= 0) {
      toast.error(`You can attach up to ${MAX_STAGED_FILES} files per message.`);
      return;
    }

    const toProcess = fileArr.slice(0, availableSlots);
    if (fileArr.length > availableSlots) {
      toast.error(`Only ${MAX_STAGED_FILES} files can be attached per message.`);
    }

    const nextItems: StagedAttachment[] = [];
    for (const file of toProcess) {
      const item = buildStagedItem(file, file.name, file.type || "application/octet-stream");
      if (item) nextItems.push(item);
    }

    if (nextItems.length > 0) {
      setStagedFiles((prev) => [...prev, ...nextItems]);
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  };

  const stageAttachmentFile = (file: Blob, rawName: string, mimeType: string) => {
    if (stagedFilesRef.current.length >= MAX_STAGED_FILES) {
      toast.error(`You can attach up to ${MAX_STAGED_FILES} files per message.`);
      return;
    }
    const item = buildStagedItem(file, rawName, mimeType);
    if (!item) return;
    setStagedFiles((prev) => [...prev, item]);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  // Alias kept clean for paste/select calls
  const stageImageFile = stageAttachmentFile;

  // Receive files or text dropped anywhere over the parent chat thread
  useEffect(() => {
    if (!droppedPayload?.seq) return;
    if (droppedPayload.files && droppedPayload.files.length > 0) {
      stageAttachmentFiles(droppedPayload.files);
    } else if (droppedPayload.file) {
      const f = droppedPayload.file;
      stageAttachmentFile(f, f.name, f.type || "application/octet-stream");
    } else if (droppedPayload.text) {
      const incoming = droppedPayload.text.trim();
      if (incoming) {
        const next = text ? `${text}${text.endsWith(" ") ? "" : " "}${incoming}` : incoming;
        setDraft(conversationId, next);
        requestAnimationFrame(() => {
          textareaRef.current?.focus();
          const len = next.length;
          try {
            textareaRef.current?.setSelectionRange(len, len);
          } catch {
            // Ignore
          }
        });
      }
    }
  }, [droppedPayload?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  // Stop typing when switching conversations or unmounting
  useEffect(() => {
    return () => {
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      sendTyping(conversationId, false);
    };
  }, [conversationId, sendTyping]);

  const scheduleStopTyping = () => {
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
    }
    typingStopTimerRef.current = setTimeout(() => {
      sendTyping(conversationId, false);
      typingStopTimerRef.current = null;
    }, 2800);
  };

  // Auto-grow textarea height smoothly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(140, Math.max(38, el.scrollHeight))}px`;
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

  const buildOutgoingPayload = () => {
    const trimmed = text.trim();
    const replyMeta = replyTo
      ? {
          replyPreview:
            replyTo.decrypted?.text?.slice(0, 80) ||
            replyTo.decrypted?.caption?.slice(0, 80) ||
            replyTo.type,
          replySenderName: replyTo.senderName || "User",
        }
      : {};

    if (stagedFiles.length > 0) {
      const items = stagedFiles;
      const allImages = items.every((i) => i.mimeType.startsWith("image/"));
      const allVideos = items.every((i) => i.mimeType.startsWith("video/"));
      const allAudio = items.every((i) => i.mimeType.startsWith("audio/"));
      const msgType: "IMAGE" | "VIDEO" | "VOICE" | "FILE" = allImages
        ? "IMAGE"
        : allVideos
        ? "VIDEO"
        : allAudio
        ? "VOICE"
        : "FILE";
      const first = items[0];
      const captionMentions = trimmed ? extractMentionIds(trimmed) : [];
      return {
        isMediaBatch: true,
        payload: {
          fileName: first.fileName,
          mimeType: first.mimeType,
          sizeBytes: first.size,
          caption: trimmed || undefined,
          ...(captionMentions.length > 0 ? { mentions: captionMentions } : {}),
          ...replyMeta,
        },
        options: {
          type: msgType,
          replyToId: replyTo?.id || null,
          attachments: items.map((i) => ({
            file: i.file,
            mimeType: i.mimeType,
            fileName: i.fileName,
          })),
        },
      };
    }

    const links = trimmed ? extractSafeUrls(trimmed) : [];
    const mentions = trimmed ? extractMentionIds(trimmed) : [];
    return {
      isMediaBatch: false,
      payload: {
        text: trimmed || undefined,
        ...(mentions.length > 0 ? { mentions } : {}),
        ...(pendingArticleShare
          ? {
              articleId: pendingArticleShare.id,
              articleTitleHint: pendingArticleShare.title,
            }
          : {}),
        ...replyMeta,
        ...(links.length > 0 ? { links } : {}),
      },
      options: {
        type: (pendingArticleShare ? "ARTICLE_REF" : "TEXT") as "ARTICLE_REF" | "TEXT",
        replyToId: replyTo?.id || null,
        articleId: pendingArticleShare?.id || null,
      },
    };
  };

  const handleScheduleSend = async (targetDate: Date, label?: string) => {
    const trimmed = text.trim();
    if ((!trimmed && !pendingArticleShare && stagedFiles.length === 0) || sending) return;
    if (isNaN(targetDate.getTime()) || targetDate.getTime() <= Date.now() + 5000) {
      toast.error("Please pick a time in the future");
      return;
    }

    setSending(true);
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    sendTyping(conversationId, false);

    const built = buildOutgoingPayload();
    const ok = await scheduleMessage(conversationId, built.payload, targetDate, built.options);
    setSending(false);
    if (ok) {
      if (built.isMediaBatch) clearStagedFiles();
      setDraft(conversationId, "");
      setReplyTo(conversationId, null);
      setPendingArticleShare(null);
      setShowScheduleMenu(false);
      setShowCustomSchedule(false);
      const formatted =
        label ||
        targetDate.toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        });
      toast.success(`Scheduled for ${formatted}`);
      textareaRef.current?.focus();
    }
  };

  const handleSendText = async () => {
    const trimmed = text.trim();
    if ((!trimmed && !pendingArticleShare && stagedFiles.length === 0) || sending) return;
    // Never send raw slash command by accident
    if (isSlashOpen && matchingCommands.length > 0 && !pendingArticleShare && stagedFiles.length === 0) {
      executeCommand(matchingCommands[slashIndex]?.id || matchingCommands[0].id);
      return;
    }

    // If attachments are staged (pasted, dropped, or selected), upload & send them together
    if (stagedFiles.length > 0) {
      const items = stagedFiles;
      setSending(true);
      if (typingStopTimerRef.current) {
        clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      sendTyping(conversationId, false);
      const allImages = items.every((i) => i.mimeType.startsWith("image/"));
      const allVideos = items.every((i) => i.mimeType.startsWith("video/"));
      const allAudio = items.every((i) => i.mimeType.startsWith("audio/"));
      const msgType = allImages ? "IMAGE" : allVideos ? "VIDEO" : allAudio ? "VOICE" : "FILE";
      const first = items[0];
      const captionMentions = trimmed ? extractMentionIds(trimmed) : [];
      const ok = await sendMessage(
        conversationId,
        {
          fileName: first.fileName,
          mimeType: first.mimeType,
          sizeBytes: first.size,
          caption: trimmed || undefined,
          ...(captionMentions.length > 0 ? { mentions: captionMentions } : {}),
          ...(replyTo
            ? {
                replyPreview:
                  replyTo.decrypted?.text?.slice(0, 80) ||
                  replyTo.decrypted?.caption?.slice(0, 80) ||
                  replyTo.type,
                replySenderName: replyTo.senderName || "User",
              }
            : {}),
        },
        {
          type: msgType,
          replyToId: replyTo?.id || null,
          attachments: items.map((i) => ({
            file: i.file,
            mimeType: i.mimeType,
            fileName: i.fileName,
          })),
        }
      );
      setSending(false);
      if (ok) {
        clearStagedFiles();
        setDraft(conversationId, "");
        setReplyTo(conversationId, null);
        textareaRef.current?.focus();
      }
      return;
    }

    setSending(true);
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    sendTyping(conversationId, false);
    const links = trimmed ? extractSafeUrls(trimmed) : [];
    const mentions = trimmed ? extractMentionIds(trimmed) : [];
    const ok = await sendMessage(
      conversationId,
      {
        text: trimmed || undefined,
        ...(mentions.length > 0 ? { mentions } : {}),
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
      setMentionMatch(null);
      pickedMentionsRef.current.clear();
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

  const insertEmojiAtCursor = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraft(conversationId, `${text}${emoji}`);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    setDraft(conversationId, next);
    requestAnimationFrame(() => {
      try {
        el.focus();
        const pos = start + emoji.length;
        el.setSelectionRange(pos, pos);
      } catch {
        // Ignore
      }
    });
  };

  const handleSendKlipyMedia = async (item: KlipyMediaItem) => {
    const ok = await sendMessage(
      conversationId,
      {
        gifId: item.id,
        mediaUrl: item.fullUrl,
        mediaPreviewUrl: item.previewUrl,
        mediaStillUrl: item.stillUrl,
        mediaTitle: item.title,
        mediaWidth: item.width,
        mediaHeight: item.height,
        mediaKind: item.kind,
        mediaProvider: "KLIPY",
        mediaSlug: item.slug,
        ...(replyTo
          ? {
              replyPreview:
                replyTo.decrypted?.text?.slice(0, 80) ||
                replyTo.decrypted?.caption?.slice(0, 80) ||
                replyTo.type,
              replySenderName: replyTo.senderName || "User",
            }
          : {}),
      },
      {
        type: "GIF",
        replyToId: replyTo?.id || null,
      }
    );
    if (ok) {
      setReplyTo(conversationId, null);
    }
  };

  const executeCommand = (cmdId: string) => {
    setDraft(conversationId, "");
    if (cmdId === "article") {
      setShowArticlePicker("article");
    } else if (cmdId === "review") {
      setShowArticlePicker("review");
    } else if (cmdId === "gif") {
      setPickerTab("gifs");
    } else if (cmdId === "sticker") {
      setPickerTab("stickers");
    } else if (cmdId === "meme") {
      setPickerTab("memes");
    } else if (cmdId === "emoji") {
      setPickerTab("emojis");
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
      toast("Type / for commands: /article, /review, /gif, /sticker, /meme, /emoji, /voice, /attach, /search, /media, /pin, /mute");
    }
  };

  const getCmdIcon = (id: string) => {
    switch (id) {
      case "article": return FileText;
      case "review": return ClipboardCheck;
      case "gif": return Sparkles;
      case "sticker": return Sticker;
      case "meme": return ImageIcon;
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
      className={`border-t px-2.5 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-3 space-y-2 relative shrink-0 transition-colors ${
        isDragging ? "ring-2 ring-inset ring-[#8B7CFF]" : ""
      }`}
      style={{
        backgroundColor: "var(--chat-panel, #ffffff)",
        borderColor: "var(--chat-line, #e2e8f0)",
        color: "var(--chat-text, #1e1d29)",
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          stageAttachmentFiles(e.dataTransfer.files);
          return;
        }
        const droppedText = e.dataTransfer.getData("text/plain") || e.dataTransfer.getData("text/uri-list");
        if (droppedText?.trim()) {
          const next = text ? `${text}${text.endsWith(" ") ? "" : " "}${droppedText.trim()}` : droppedText.trim();
          setDraft(conversationId, next);
          requestAnimationFrame(() => textareaRef.current?.focus());
        }
      }}
    >
      {/* Pending scheduled messages banner */}
      {scheduledMessages.length > 0 && (
        <div
          className="rounded-2xl border px-3 py-2 text-xs space-y-1.5"
          style={{
            backgroundColor: "var(--chat-soft, rgba(148,163,184,0.12))",
            borderColor: "var(--chat-line, #e2e8f0)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold" style={{ color: "var(--chat-text)" }}>
              <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--chat-accent, #8B7CFF)" }} />
              <span>
                {scheduledMessages.length} scheduled message{scheduledMessages.length === 1 ? "" : "s"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowScheduledList((v) => !v)}
              className="text-[11px] font-semibold cursor-pointer hover:underline"
              style={{ color: "var(--chat-accent, #8B7CFF)" }}
            >
              {showScheduledList ? "Hide" : "View"}
            </button>
          </div>
          {showScheduledList && (
            <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: "var(--chat-line, #e2e8f0)" }}>
              {scheduledMessages.map((sm) => {
                const preview =
                  sm.decrypted?.text ||
                  sm.decrypted?.caption ||
                  sm.decrypted?.fileName ||
                  (sm.mediaIds.length > 0 ? `${sm.mediaIds.length} attachment(s)` : sm.type);
                const timeStr = new Date(sm.scheduledFor).toLocaleString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                  hour12: true,
                });
                return (
                  <div
                    key={sm.id}
                    className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 border"
                    style={{
                      backgroundColor: "var(--chat-panel)",
                      borderColor: "var(--chat-line, #e2e8f0)",
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium" style={{ color: "var(--chat-text)" }}>
                        {preview}
                      </p>
                      <p className="text-[10.5px] opacity-75" style={{ color: "var(--chat-muted)" }}>
                        Sends {timeStr}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => sendScheduledNow(conversationId, sm.id)}
                        className="px-2 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer hover:opacity-90 transition"
                        style={{
                          backgroundColor: "var(--chat-accent, #8B7CFF)",
                          color: "var(--chat-on-accent, #ffffff)",
                        }}
                      >
                        Send now
                      </button>
                      <button
                        type="button"
                        onClick={() => cancelScheduledMessage(conversationId, sm.id)}
                        className="p-1 rounded-lg opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition"
                        title="Cancel scheduled message"
                        aria-label="Cancel scheduled message"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Staged Pasted / Dropped / Selected Attachments Strip (Messenger-style) */}
      {stagedFiles.length > 0 && (
        <div
          className="flex items-center gap-2 overflow-x-auto pt-1.5 pb-1 px-0.5"
          style={{ scrollbarWidth: "thin" }}
        >
          {stagedFiles.map((item) => {
            const isVideo = item.mimeType.startsWith("video/");
            const isAudio = item.mimeType.startsWith("audio/");
            return (
              <div
                key={item.id}
                className="relative shrink-0 w-[72px] h-[72px] rounded-2xl border overflow-hidden group flex items-center justify-center"
                style={{
                  backgroundColor: "var(--chat-soft, #f1f5f9)",
                  borderColor: "var(--chat-line, #e2e8f0)",
                }}
                title={`${item.fileName} (${Math.max(1, Math.round(item.size / 1024))} KB)`}
              >
                {item.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.previewUrl}
                    alt={item.fileName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center px-1.5 text-center gap-1">
                    {isVideo ? (
                      <Film className="w-5 h-5 shrink-0" style={{ color: "var(--chat-accent, #8B7CFF)" }} />
                    ) : isAudio ? (
                      <FileAudio className="w-5 h-5 shrink-0" style={{ color: "var(--chat-accent, #8B7CFF)" }} />
                    ) : (
                      <FileText className="w-5 h-5 shrink-0" style={{ color: "var(--chat-accent, #8B7CFF)" }} />
                    )}
                    <span
                      className="text-[10px] font-medium leading-tight line-clamp-2 break-all"
                      style={{ color: "var(--chat-text, #1e1d29)" }}
                    >
                      {item.fileName}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => removeStagedFile(item.id)}
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center shadow-sm hover:bg-black cursor-pointer transition-transform active:scale-90"
                  aria-label={`Remove ${item.fileName}`}
                  title="Remove attachment"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
          {stagedFiles.length < MAX_STAGED_FILES && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="shrink-0 w-[72px] h-[72px] rounded-2xl border border-dashed flex flex-col items-center justify-center gap-1 cursor-pointer hover:opacity-80 transition"
              style={{
                backgroundColor: "var(--chat-soft, rgba(148,163,184,0.08))",
                borderColor: "var(--chat-line, #cbd5e1)",
                color: "var(--chat-muted, #64748b)",
              }}
              title="Add more files"
              aria-label="Add more files"
            >
              <Plus className="w-5 h-5" />
              <span className="text-[10px] font-medium">Add</span>
            </button>
          )}
        </div>
      )}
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

      {/* @Mention Autocomplete Popover */}
      {mentionMatch && matchingMentions.length > 0 && !isSlashOpen && (
        <div
          role="listbox"
          aria-label="Mention a teammate"
          className="absolute bottom-full left-2.5 right-2.5 sm:right-auto sm:w-72 mb-1.5 max-h-60 overflow-y-auto rounded-2xl border shadow-2xl p-1.5 z-40"
          style={{
            backgroundColor: "var(--chat-panel, #ffffff)",
            borderColor: "var(--chat-line, #e2e8f0)",
            color: "var(--chat-text, #1e1d29)",
          }}
        >
          <p
            className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider"
            style={{ color: "var(--chat-muted, #64748b)" }}
          >
            Mention
          </p>
          {matchingMentions.map((c, idx) => (
            <button
              key={c.id}
              type="button"
              role="option"
              aria-selected={idx === mentionIndex}
              onMouseDown={(e) => {
                // Prevent textarea blur before click executes
                e.preventDefault();
                insertMention(c);
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs transition cursor-pointer ${
                idx === mentionIndex
                  ? "bg-[#8B7CFF]/15 font-semibold"
                  : "hover:bg-black/5 dark:hover:bg-white/10"
              }`}
            >
              {c.isEveryone ? (
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0"
                  style={{
                    backgroundColor: "var(--chat-accent, #8B7CFF)",
                    color: "var(--chat-on-accent, #ffffff)",
                  }}
                >
                  @
                </div>
              ) : (
                <PresenceAvatar name={c.name} online={isUserOnline(c.id)} image={c.image} size="sm" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">@{c.name}</p>
                {c.role && (
                  <p className="text-[10px] truncate" style={{ color: "var(--chat-muted, #64748b)" }}>
                    {c.isEveryone ? c.role : c.role.replace(/_/g, " ")}
                  </p>
                )}
              </div>
            </button>
          ))}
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

      {/* Unified Emoji / GIF / Sticker / Meme Picker (dynamically loaded on open) */}
      {pickerTab && (
        <UnifiedMediaPicker
          userId={meId}
          initialTab={pickerTab}
          isDarkTheme={isDarkChatTheme}
          prefersReducedMotion={prefersReducedMotion}
          onSelectEmoji={insertEmojiAtCursor}
          onSendKlipyMedia={handleSendKlipyMedia}
          onClose={() => setPickerTab(null)}
        />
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

      {/* Material Design Attachment Bottom Sheet (Mobile) / Popover (Desktop) */}
      {showAttachSheet && (
        <>
          <div
            className="fixed inset-0 z-[85] bg-black/45 md:hidden"
            onClick={() => setShowAttachSheet(false)}
          />
          <div
            className="fixed inset-x-0 bottom-0 z-[86] rounded-t-3xl md:absolute md:inset-auto md:bottom-full md:left-2.5 md:mb-2 md:w-[300px] md:rounded-2xl border shadow-2xl p-4 md:p-3 chat-picker-reveal"
            style={{
              backgroundColor: "var(--chat-panel, #ffffff)",
              borderColor: "var(--chat-line, #e2e8f0)",
              color: "var(--chat-text, #1e1d29)",
              paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
            }}
          >
            <div className="md:hidden w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20 mx-auto mb-3" />
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                {
                  id: "camera",
                  label: "Camera",
                  icon: Camera,
                  tint: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
                  onClick: () => cameraInputRef.current?.click(),
                },
                {
                  id: "gallery",
                  label: "Gallery",
                  icon: ImageIcon,
                  tint: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
                  onClick: () => galleryInputRef.current?.click(),
                },
                {
                  id: "video",
                  label: "Video",
                  icon: Film,
                  tint: "bg-purple-500/15 text-purple-600 dark:text-purple-400",
                  onClick: () => videoInputRef.current?.click(),
                },
                {
                  id: "document",
                  label: "Document",
                  icon: FileText,
                  tint: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
                  onClick: () => docInputRef.current?.click(),
                },
                {
                  id: "gif",
                  label: "GIF",
                  icon: Film,
                  tint: "bg-pink-500/15 text-pink-600 dark:text-pink-400",
                  onClick: () => setPickerTab("gifs"),
                },
                {
                  id: "sticker",
                  label: "Sticker",
                  icon: Sticker,
                  tint: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
                  onClick: () => setPickerTab("stickers"),
                },
                {
                  id: "article",
                  label: "Article",
                  icon: ClipboardCheck,
                  tint: "bg-teal-500/15 text-teal-600 dark:text-teal-400",
                  onClick: () => setShowArticlePicker("article"),
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setShowAttachSheet(false);
                      item.onClick();
                    }}
                    className="flex flex-col items-center gap-1.5 py-2 rounded-2xl hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer min-h-[64px]"
                  >
                    <span className={`w-11 h-11 rounded-2xl flex items-center justify-center ${item.tint}`}>
                      <Icon className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-medium">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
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
        <div
          className="flex items-end gap-1.5"
          style={{
            paddingBottom: keyboardOpen ? "0px" : "env(safe-area-inset-bottom, 0px)",
          }}
        >
          {/* Hidden specialized file inputs */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            accept="image/*,video/*,audio/*,.pdf,.txt,.csv,.doc,.docx"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                stageAttachmentFiles(e.target.files);
              }
              e.target.value = "";
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            className="hidden"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                stageAttachmentFiles(e.target.files);
              }
              e.target.value = "";
            }}
          />
          <input
            ref={galleryInputRef}
            type="file"
            multiple
            className="hidden"
            accept="image/*"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                stageAttachmentFiles(e.target.files);
              }
              e.target.value = "";
            }}
          />
          <input
            ref={videoInputRef}
            type="file"
            multiple
            className="hidden"
            accept="video/*"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                stageAttachmentFiles(e.target.files);
              }
              e.target.value = "";
            }}
          />
          <input
            ref={docInputRef}
            type="file"
            multiple
            className="hidden"
            accept=".pdf,.txt,.csv,.doc,.docx,application/pdf"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                stageAttachmentFiles(e.target.files);
              }
              e.target.value = "";
            }}
          />

          {/* Compact + button (opens MD3 bottom sheet on mobile, popover on desktop) */}
          <button
            type="button"
            onClick={() => setShowAttachSheet((v) => !v)}
            className="w-11 h-11 md:w-9 md:h-9 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition shrink-0"
            style={{
              backgroundColor: showAttachSheet ? "var(--chat-accent)" : "var(--chat-soft, transparent)",
              color: showAttachSheet ? "var(--chat-on-accent, #ffffff)" : "var(--chat-muted, #64748b)",
            }}
            title="Attach media or share article"
            aria-label="Add attachment"
          >
            <Plus className={`w-5 h-5 md:w-4 md:h-4 transition-transform duration-150 ${showAttachSheet ? "rotate-45" : ""}`} />
          </button>

          {/* Desktop-only quick GIF button (on mobile, lives in + sheet to keep bar spacious) */}
          {!text.trim() && (
            <button
              type="button"
              onClick={() => setPickerTab((cur) => (cur === "gifs" ? null : "gifs"))}
              className="hidden sm:flex w-9 h-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition shrink-0"
              style={{ color: pickerTab === "gifs" || pickerTab === "stickers" || pickerTab === "memes" ? "var(--chat-accent)" : "var(--chat-muted, #64748b)" }}
              title="GIFs, stickers & memes (KLIPY)"
              aria-label="GIFs, stickers and memes picker"
            >
              <Film className="w-4 h-4" />
            </button>
          )}

          {/* Pill-shaped auto-growing input container (16px font prevents iOS Safari auto-zoom) */}
          <div
            className="flex-1 min-w-0 flex items-end rounded-[24px] border transition-shadow focus-within:ring-2 focus-within:ring-[var(--chat-accent,#8B7CFF)]/40"
            style={{
              backgroundColor: "var(--chat-soft, #f1f5f9)",
              borderColor: "var(--chat-line, #e2e8f0)",
            }}
          >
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
                const directFiles = Array.from(e.clipboardData.files || []);
                if (directFiles.length > 0) {
                  e.preventDefault();
                  stageAttachmentFiles(directFiles);
                  return;
                }
                const items = Array.from(e.clipboardData.items || []);
                const pastedFiles = items
                  .filter((item) => item.kind === "file")
                  .map((item) => item.getAsFile())
                  .filter((f): f is File => Boolean(f));
                if (pastedFiles.length > 0) {
                  e.preventDefault();
                  stageAttachmentFiles(pastedFiles);
                }
              }}
              onChange={(e) => {
                const val = e.target.value;
                setDraft(conversationId, val);
                updateMentionMatch(val, e.target.selectionStart);
                if (val.trim()) {
                  sendTyping(conversationId, true);
                  scheduleStopTyping();
                } else {
                  if (typingStopTimerRef.current) {
                    clearTimeout(typingStopTimerRef.current);
                    typingStopTimerRef.current = null;
                  }
                  sendTyping(conversationId, false);
                }
              }}
              onClick={(e) => {
                updateMentionMatch(e.currentTarget.value, e.currentTarget.selectionStart);
              }}
              onKeyUp={(e) => {
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  updateMentionMatch(e.currentTarget.value, e.currentTarget.selectionStart);
                }
              }}
              onBlur={() => {
                setMentionMatch(null);
                if (typingStopTimerRef.current) {
                  clearTimeout(typingStopTimerRef.current);
                  typingStopTimerRef.current = null;
                }
                sendTyping(conversationId, false);
              }}
              onKeyDown={(e) => {
                if (isComposingRef.current) return;
                if (mentionMatch && matchingMentions.length > 0 && !isSlashOpen) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setMentionIndex((i) => (i + 1) % matchingMentions.length);
                    return;
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setMentionIndex((i) => (i - 1 + matchingMentions.length) % matchingMentions.length);
                    return;
                  }
                  if (e.key === "Enter" || e.key === "Tab") {
                    e.preventDefault();
                    insertMention(matchingMentions[mentionIndex] || matchingMentions[0]);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setMentionMatch(null);
                    return;
                  }
                }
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
              placeholder="Message..."
              style={{
                color: "var(--chat-text, #1e1d29)",
              }}
              className="chat-input-bare flex-1 min-w-0 min-h-[42px] md:min-h-[38px] max-h-[126px] resize-none bg-transparent pl-4 pr-1 py-2.5 md:py-2 text-[16px] md:text-[14.5px] leading-snug placeholder:opacity-60 focus:outline-none transition-[height] duration-150"
            />
            <button
              type="button"
              onClick={() => setPickerTab((cur) => (cur === "emojis" ? null : "emojis"))}
              className="w-10 h-10 md:w-9 md:h-9 mr-0.5 mb-0.5 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition shrink-0"
              style={{ color: pickerTab === "emojis" ? "var(--chat-accent)" : "var(--chat-muted, #64748b)" }}
              title="Emoji picker"
              aria-label="Emoji picker"
            >
              <Smile className="w-5 h-5 md:w-4 md:h-4" />
            </button>
          </div>

          {text.trim() || pendingArticleShare || stagedFiles.length > 0 ? (
            <div ref={scheduleMenuRef} className="relative flex items-center shrink-0">
              {/* Schedule send popover */}
              {showScheduleMenu && (
                <div
                  className={`absolute right-0 bottom-full mb-2 rounded-2xl border shadow-2xl overflow-hidden z-[95] ${
                    showCustomSchedule ? "w-[360px] max-w-[calc(100vw-24px)]" : "w-64"
                  }`}
                  style={{
                    backgroundColor: "var(--chat-panel, #15191F)",
                    borderColor: "var(--chat-line, #2A313B)",
                    color: "var(--chat-text, #F3F5F7)",
                  }}
                >
                  <div
                    className="px-4 pt-3 pb-2 text-xs font-medium border-b"
                    style={{
                      color: "var(--chat-muted, #A3ACB8)",
                      borderColor: showCustomSchedule ? "var(--chat-line, #2A313B)" : "transparent",
                    }}
                  >
                    Schedule send
                  </div>

                  {!showCustomSchedule ? (
                    <>
                      <div className="py-1">
                        {getSchedulePresets().map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            disabled={sending}
                            onClick={() => handleScheduleSend(preset.date, preset.label)}
                            className="w-full text-left px-4 py-2.5 text-[13.5px] font-medium hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <div
                        className="border-t"
                        style={{ borderColor: "var(--chat-line, #2A313B)" }}
                      >
                        <button
                          type="button"
                          onClick={() => setShowCustomSchedule(true)}
                          className="w-full flex items-center gap-2.5 px-4 py-3 text-[13.5px] font-medium hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                        >
                          <Calendar className="w-4 h-4 opacity-80" />
                          <span>Pick a custom time</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <ScheduleDateTimePicker
                      sending={sending}
                      onBack={() => setShowCustomSchedule(false)}
                      onConfirm={(date) => handleScheduleSend(date)}
                    />
                  )}
                </div>
              )}

              {/* Circular Send button (Right-click or long-press for Schedule send) */}
              <button
                type="button"
                disabled={sending}
                onClick={() => {
                  if (suppressSendClickRef.current) {
                    suppressSendClickRef.current = false;
                    return;
                  }
                  handleSendText();
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setShowCustomSchedule(false);
                  setShowScheduleMenu((v) => !v);
                }}
                onTouchStart={() => {
                  suppressSendClickRef.current = false;
                  if (sendLongPressTimerRef.current) clearTimeout(sendLongPressTimerRef.current);
                  sendLongPressTimerRef.current = setTimeout(() => {
                    suppressSendClickRef.current = true;
                    setShowCustomSchedule(false);
                    setShowScheduleMenu(true);
                  }, 450);
                }}
                onTouchEnd={() => {
                  if (sendLongPressTimerRef.current) {
                    clearTimeout(sendLongPressTimerRef.current);
                    sendLongPressTimerRef.current = null;
                  }
                }}
                onTouchCancel={() => {
                  if (sendLongPressTimerRef.current) {
                    clearTimeout(sendLongPressTimerRef.current);
                    sendLongPressTimerRef.current = null;
                  }
                }}
                style={{
                  backgroundColor: "var(--chat-accent, #8B7CFF)",
                  color: "var(--chat-on-accent, #ffffff)",
                }}
                className="w-11 h-11 md:w-9 md:h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50 hover:opacity-90 active:scale-95 transition-transform shadow-xs"
                aria-label="Send message (right-click to schedule)"
                title="Send message (Right-click to schedule)"
              >
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-5 h-5 md:w-4 md:h-4" />}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowVoice(true)}
              style={{
                backgroundColor: "var(--chat-soft, #f1f5f9)",
                color: "var(--chat-text, #334155)",
              }}
              className="w-11 h-11 md:w-9 md:h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer hover:opacity-85 active:scale-95 transition"
              title="Record voice note"
              aria-label="Record voice note"
            >
              <Mic className="w-5 h-5 md:w-4 md:h-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
