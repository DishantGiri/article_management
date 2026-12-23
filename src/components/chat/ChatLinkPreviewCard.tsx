"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Globe } from "lucide-react";
import { toast } from "react-hot-toast";

type LinkKind = "sheets" | "docs" | "slides" | "forms" | "drive" | "web";

interface ParsedLinkMeta {
  kind: LinkKind;
  title: string;
  subtitle: string;
}

interface FetchedLinkPreview {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  favicon: string | null;
  siteName: string | null;
}

const clientPreviewCache = new Map<string, FetchedLinkPreview>();

export function parseLinkMeta(rawUrl: string): ParsedLinkMeta {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const path = u.pathname.toLowerCase();

    if (host === "docs.google.com") {
      if (path.startsWith("/spreadsheets")) {
        return {
          kind: "sheets",
          title: "Google Sheets",
          subtitle: "docs.google.com/spreadsheets",
        };
      }
      if (path.startsWith("/document")) {
        return {
          kind: "docs",
          title: "Google Docs",
          subtitle: "docs.google.com/document",
        };
      }
      if (path.startsWith("/presentation")) {
        return {
          kind: "slides",
          title: "Google Slides",
          subtitle: "docs.google.com/presentation",
        };
      }
      if (path.startsWith("/forms")) {
        return {
          kind: "forms",
          title: "Google Forms",
          subtitle: "docs.google.com/forms",
        };
      }
    }

    if (host === "drive.google.com") {
      return {
        kind: "drive",
        title: "Google Drive",
        subtitle: "drive.google.com",
      };
    }

    const cleanPath = u.pathname && u.pathname !== "/" ? u.pathname : "";
    return {
      kind: "web",
      title: host,
      subtitle: `${host}${cleanPath}`.slice(0, 64),
    };
  } catch {
    return {
      kind: "web",
      title: "Link",
      subtitle: rawUrl.slice(0, 64),
    };
  }
}

function WorkspaceLogo({
  kind,
  favicon,
}: {
  kind: LinkKind;
  favicon?: string | null;
}) {
  const [faviconErr, setFaviconErr] = useState(false);

  if (kind === "sheets") {
    return (
      <svg viewBox="0 0 36 36" className="w-6 h-6 shrink-0" aria-hidden="true">
        <path
          d="M8 3h13l9 9v20a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"
          fill="#0F9D58"
        />
        <path d="M21 3v9h9l-9-9z" fill="#87CEAC" />
        <rect x="10.5" y="16" width="15" height="11" rx="1" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
        <line x1="10.5" y1="20" x2="25.5" y2="20" stroke="#FFFFFF" strokeWidth="1.4" />
        <line x1="10.5" y1="23.5" x2="25.5" y2="23.5" stroke="#FFFFFF" strokeWidth="1.4" />
        <line x1="16" y1="16" x2="16" y2="27" stroke="#FFFFFF" strokeWidth="1.4" />
      </svg>
    );
  }
  if (kind === "docs") {
    return (
      <svg viewBox="0 0 36 36" className="w-6 h-6 shrink-0" aria-hidden="true">
        <path
          d="M8 3h13l9 9v20a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"
          fill="#4285F4"
        />
        <path d="M21 3v9h9l-9-9z" fill="#A8C7FA" />
        <line x1="11" y1="17" x2="25" y2="17" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="11" y1="21" x2="25" y2="21" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="11" y1="25" x2="20" y2="25" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "slides") {
    return (
      <svg viewBox="0 0 36 36" className="w-6 h-6 shrink-0" aria-hidden="true">
        <path
          d="M8 3h13l9 9v20a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"
          fill="#F4B400"
        />
        <path d="M21 3v9h9l-9-9z" fill="#FCE293" />
        <rect x="10.5" y="16.5" width="15" height="10" rx="1.2" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
      </svg>
    );
  }
  if (kind === "forms") {
    return (
      <svg viewBox="0 0 36 36" className="w-6 h-6 shrink-0" aria-hidden="true">
        <path
          d="M8 3h13l9 9v20a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"
          fill="#7248B9"
        />
        <path d="M21 3v9h9l-9-9z" fill="#C4B0EA" />
        <circle cx="12.5" cy="17.5" r="1.3" fill="#FFFFFF" />
        <line x1="16" y1="17.5" x2="24.5" y2="17.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="12.5" cy="21.5" r="1.3" fill="#FFFFFF" />
        <line x1="16" y1="21.5" x2="24.5" y2="21.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="12.5" cy="25.5" r="1.3" fill="#FFFFFF" />
        <line x1="16" y1="25.5" x2="22" y2="25.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "drive") {
    return (
      <svg viewBox="0 0 36 36" className="w-6 h-6 shrink-0" aria-hidden="true">
        <path d="M14.5 7h7l8.5 14.5h-7L14.5 7z" fill="#FFBA00" />
        <path d="M14.5 7l-8.5 14.5 3.5 6 8.5-14.5L14.5 7z" fill="#00AC47" />
        <path d="M9.5 27.5h17l3.5-6h-17l-3.5 6z" fill="#2684FC" />
      </svg>
    );
  }

  if (favicon && !faviconErr) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={favicon}
        alt=""
        onError={() => setFaviconErr(true)}
        className="w-5 h-5 rounded-sm object-contain shrink-0"
      />
    );
  }

  return (
    <div className="w-6 h-6 rounded-md bg-black/10 dark:bg-white/10 flex items-center justify-center shrink-0">
      <Globe className="w-3.5 h-3.5 opacity-80" />
    </div>
  );
}

export default function ChatLinkPreviewCard({
  url,
  isMine = false,
}: {
  url: string;
  isMine?: boolean;
}) {
  const baseMeta = parseLinkMeta(url);
  const [preview, setPreview] = useState<FetchedLinkPreview | null>(() =>
    clientPreviewCache.get(url) || null
  );
  const [imageErr, setImageErr] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setImageErr(false);
    const cached = clientPreviewCache.get(url);
    if (cached) {
      setPreview(cached);
      return;
    }
    let active = true;
    fetch(`/api/chat/link-preview?url=${encodeURIComponent(url)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.preview) return;
        clientPreviewCache.set(url, data.preview);
        setPreview(data.preview);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [url]);

  const displayTitle = preview?.title || baseMeta.title;
  const displaySubtitle =
    preview?.title && baseMeta.kind === "web"
      ? preview.siteName || baseMeta.subtitle
      : preview?.title
      ? baseMeta.title
      : baseMeta.subtitle;
  const showImage = Boolean(preview?.image && !imageErr);

  const handleCopy = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    navigator.clipboard?.writeText(url);
    setCopied(true);
    toast.success("Link copied");
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={`mt-1.5 block w-[260px] sm:w-[292px] rounded-2xl border overflow-hidden transition shadow-xs group/link ${
        isMine ? "self-end" : "self-start"
      }`}
      style={{
        backgroundColor: "var(--chat-panel, #15191F)",
        borderColor: "var(--chat-line, #2A313B)",
        color: "var(--chat-text, #F3F5F7)",
      }}
    >
      {showImage && preview?.image && (
        <div className="w-full h-[146px] bg-white overflow-hidden border-b" style={{ borderColor: "var(--chat-line, #2A313B)" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview.image}
            alt={displayTitle}
            onError={() => setImageErr(true)}
            loading="lazy"
            className="w-full h-full object-cover object-top"
          />
        </div>
      )}

      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <WorkspaceLogo kind={baseMeta.kind} favicon={preview?.favicon} />
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] font-semibold leading-tight truncate">
            {displayTitle}
          </p>
          {displaySubtitle && displaySubtitle !== displayTitle && (
            <p
              className="text-[10.5px] truncate mt-0.5"
              style={{ color: "var(--chat-muted, #A3ACB8)" }}
            >
              {displaySubtitle}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 transition shrink-0 cursor-pointer"
          style={{ color: "var(--chat-muted, #A3ACB8)" }}
          title="Copy link"
          aria-label="Copy link"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[#35C98A]" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
      </div>
    </a>
  );
}
