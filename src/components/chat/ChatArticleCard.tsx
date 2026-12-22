"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, Lock, ArrowUpRight, ClipboardCheck } from "lucide-react";

interface ResolvedArticle {
  id: string;
  title: string;
  status: string;
  siteName: string;
  categoryName?: string;
  country?: string | null;
  writerName?: string;
}

interface ChatArticleCardProps {
  articleId: string;
  isReviewRequest?: boolean;
  reviewNote?: string;
  reviewerName?: string;
}

export default function ChatArticleCard({
  articleId,
  isReviewRequest = false,
  reviewNote,
  reviewerName,
}: ChatArticleCardProps) {
  const [loading, setLoading] = useState(true);
  const [available, setAvailable] = useState<boolean>(true);
  const [article, setArticle] = useState<ResolvedArticle | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/chat/articles?id=${encodeURIComponent(articleId)}`)
      .then((res) => (res.ok ? res.json() : { available: false, article: null }))
      .then((data) => {
        if (!active) return;
        setAvailable(Boolean(data?.available && data?.article));
        setArticle(data?.article || null);
      })
      .catch(() => {
        if (!active) return;
        setAvailable(false);
        setArticle(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [articleId]);

  if (loading) {
    return (
      <div className="px-3 py-2 rounded-xl bg-black/5 dark:bg-white/5 text-[11px] opacity-75">
        Checking article access...
      </div>
    );
  }

  if (!available || !article) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-black/10 dark:bg-white/5 border border-black/10 dark:border-white/10 text-xs">
        <Lock className="w-3.5 h-3.5 shrink-0 opacity-70" />
        <span>Article unavailable</span>
      </div>
    );
  }

  const slug = article.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-[#2A313B] bg-white/90 dark:bg-[#101318] p-2.5 text-left space-y-1.5 min-w-[210px]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {isReviewRequest ? (
            <ClipboardCheck className="w-3.5 h-3.5 text-[#8B7CFF] shrink-0" />
          ) : (
            <FileText className="w-3.5 h-3.5 text-[#6D8196] dark:text-[#8EAAC4] shrink-0" />
          )}
          <span className="text-xs font-bold text-slate-900 dark:text-[#F3F5F7] truncate">
            {article.title}
          </span>
        </div>
        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 dark:bg-[#1C222B] text-slate-600 dark:text-[#A3ACB8] shrink-0">
          {article.status.replace(/_/g, " ")}
        </span>
      </div>

      <p className="text-[10px] text-slate-500 dark:text-[#77818E] truncate">
        {article.siteName}
        {article.country ? ` · ${article.country}` : ""}
        {isReviewRequest && reviewerName ? ` · Reviewer: ${reviewerName}` : ""}
      </p>

      {isReviewRequest && reviewNote && (
        <p className="text-[11px] text-slate-700 dark:text-[#A3ACB8] italic leading-snug">
          &ldquo;{reviewNote}&rdquo;
        </p>
      )}

      <Link
        href={`/articles/${article.id}-${slug}`}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D8196] dark:text-[#8EAAC4] hover:underline"
      >
        <span>{isReviewRequest ? "Open review" : "Open article"}</span>
        <ArrowUpRight className="w-3 h-3" />
      </Link>
    </div>
  );
}
