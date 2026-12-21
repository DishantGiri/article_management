/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { broadcastRealtimeEvent, sendRealtimeNotification } from "@/lib/notifier";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { delByPattern } from "@/lib/redis";
import { syncArticleToEs } from "@/lib/elasticsearch";
import { getWriterTeamLeadIds } from "@/lib/team-lead-helpers";

function broadcastArticleStatusUpdate(updated: unknown, id: string) {
  broadcastRealtimeEvent({
    id,
    type: "ARTICLE_STATUS_UPDATED",
    data: updated,
  }).catch(() => {});
}

// POST /api/approvals - Team Lead approves/rejects edit request on an approved article
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { articleId, reason, action = "APPROVE" } = await req.json();
    if (!articleId) {
      return NextResponse.json({ error: "articleId is required" }, { status: 400 });
    }

    const approvedById = String(session.user.id);
    const primaryRole = session.user.role;
    const rawRoles: string[] = Array.isArray((session.user as any)?.roles)
      ? (session.user as any).roles.map((r: any) => String(r).toUpperCase())
      : [];
    const roleSet = new Set<string>([
      ...(primaryRole ? [String(primaryRole).toUpperCase()] : []),
      ...rawRoles,
    ]);
    const isSuperAdmin = roleSet.has("SUPER_ADMIN");
    const isAdmin = roleSet.has("ADMIN");
    const isTeamLead = roleSet.has("TEAM_LEAD");

    if (!isSuperAdmin && !isAdmin && !isTeamLead) {
      return NextResponse.json({ error: "Only Team Leads or Admins can grant update approvals." }, { status: 403 });
    }
    const userRole = isSuperAdmin ? "SUPER_ADMIN" : isAdmin ? "ADMIN" : "TEAM_LEAD";

    const targetArticleId = String(articleId);

    const article = await prisma.article.findUnique({
      where: { id: targetArticleId },
      include: {
        product: { select: { name: true } },
        writer: {
          select: {
            id: true,
            name: true,
            teamLeadId: true,
            writerTeamLeads: { select: { teamLeadId: true } },
          },
        },
      },
    });
    if (!article) return NextResponse.json({ error: "Article not found" }, { status: 404 });

    if (userRole === "TEAM_LEAD" && article.writerId && article.writerId !== approvedById) {
      const writerTlIds = getWriterTeamLeadIds(article.writer);
      if (writerTlIds.length > 0 && !writerTlIds.includes(approvedById)) {
        return NextResponse.json({ error: "Access denied: This writer is not assigned to your team." }, { status: 403 });
      }
    }

    const approverRole = userRole === "SUPER_ADMIN" ? "Super Admin" : userRole === "ADMIN" ? "Admin" : "Team Lead";
    const approverName = session.user.name || approverRole;
    const isPauseToPendingRequest = article.status === "IN_PROGRESS" || article.status === "REDO";

    // ─── ACTION: REJECT REQUEST ────────────────────────────────────
    if (action === "REJECT") {
      const updated = await prisma.article.update({
        where: { id: targetArticleId },
        data: {
          specialApprovalRequested: false,
          specialApprovalRequestReason: null,
        },
        include: {
          product: { select: { name: true } },
          writer: { select: { id: true, name: true } },
        },
      });

      // Audit log in ArticleHistory
      await prisma.articleHistory.create({
        data: {
          articleId: targetArticleId,
          updatedById: approvedById,
          oldStatus: article.status,
          newStatus: article.status,
          notes: `${isPauseToPendingRequest ? "Special approval pause request" : "Update request"} rejected by ${approverRole} ${approverName}. Note: ${reason || "Declined"}`,
        },
      });

      Promise.all([
        delByPattern("dashboard:*"),
        delByPattern("articles:*"),
      ]).catch(() => {});

      // Notify the writer
      if (article.writer?.id) {
        const notif = await prisma.notification.create({
          data: {
            recipientId: article.writer.id,
            senderId: approvedById,
            type: "ARTICLE_SUGGESTION",
            message: isPauseToPendingRequest
              ? `Your special approval request to move "${article.product.name}" to Pending was DECLINED by ${approverRole} ${approverName}. Reason: ${reason || "No reason provided"}`
              : `Your request to update the article for "${article.product.name}" was DECLINED by ${approverRole} ${approverName}. Reason: ${reason || "No reason provided"}`,
          },
        });
        await sendRealtimeNotification(article.writer.id, notif);
      }

      broadcastArticleStatusUpdate(updated, updated.id);
      return NextResponse.json({ success: true, rejected: true }, { status: 200 });
    }

    // ─── ACTION: APPROVE REQUEST ───────────────────────────────────
    const approvalReason =
      reason ||
      article.specialApprovalRequestReason ||
      (isPauseToPendingRequest
        ? "Approved to pause as Pending (cannot complete right now)"
        : "Approved for update and revisions");

    const approval = await prisma.specialApproval.upsert({
      where: { articleId: targetArticleId },
      create: {
        articleId: targetArticleId,
        approvedById: approvedById,
        writerName: article.writer?.name || "Unknown",
        productName: article.product.name,
        reason: approvalReason,
      },
      update: {
        approvedById: approvedById,
        writerName: article.writer?.name || "Unknown",
        productName: article.product.name,
        reason: approvalReason,
        approvedAt: new Date(),
      },
    });

    // Calculate elapsed time if pausing an active in-progress/revision article so progress isn't lost
    let pauseTimeData: { writingTimeMin?: number; updateTimeMin?: number } = {};
    if (isPauseToPendingRequest && article.startedAt) {
      const elapsedMin = Math.max(0, Math.round((Date.now() - article.startedAt.getTime()) / 60000));
      if (article.status === "REDO") {
        pauseTimeData = { updateTimeMin: (article.updateTimeMin || 0) + elapsedMin };
      } else {
        pauseTimeData = { writingTimeMin: (article.writingTimeMin || 0) + elapsedMin };
      }
    }

    // For IN_PROGRESS/REDO (writer cannot complete now): move to PENDING and keep writerId so writer can continue anytime.
    // For APPROVED (writer requested edit): unlock back to IN_PROGRESS.
    const nextStatus = isPauseToPendingRequest ? "PENDING" : "IN_PROGRESS";
    const updated = await prisma.article.update({
      where: { id: targetArticleId },
      data: {
        status: nextStatus,
        startedAt: isPauseToPendingRequest ? null : new Date(),
        specialApprovalRequested: false,
        specialApprovalRequestReason: null,
        ...pauseTimeData,
      },
      include: {
        product: { select: { name: true } },
        writer: { select: { id: true, name: true } },
      },
    });

    // Audit log in ArticleHistory
    await prisma.articleHistory.create({
      data: {
        articleId: targetArticleId,
        updatedById: approvedById,
        oldStatus: article.status,
        newStatus: nextStatus,
        notes: isPauseToPendingRequest
          ? `Special approval granted by ${approverRole} ${approverName}. Article moved to Pending so writer ${article.writer?.name || ""} can continue anytime. Reason: ${approvalReason}`
          : `Update request approved by ${approverRole} ${approverName}. Article unlocked for writer ${article.writer?.name || ""}. Reason: ${approvalReason}`,
      },
    });

    Promise.all([
      delByPattern("dashboard:*"),
      delByPattern("articles:*"),
      delByPattern("calendar:*"),
    ]).catch(() => {});
    syncArticleToEs(updated.id).catch(() => {});

    // Notify the writer
    if (article.writer?.id) {
      const notif = await prisma.notification.create({
        data: {
          recipientId: article.writer.id,
          senderId: approvedById,
          type: "APPROVAL_GRANTED",
          message: isPauseToPendingRequest
            ? `Your special approval request for "${article.product.name}" was APPROVED by ${approverRole} ${approverName}. The article is now Pending and you can continue it anytime.`
            : `Your request to update the approved article for "${article.product.name}" was APPROVED by ${approverRole} ${approverName}. The article is now unlocked for you to edit.`,
        },
      });
      await sendRealtimeNotification(article.writer.id, notif);
    }

    broadcastArticleStatusUpdate(updated, updated.id);

    return NextResponse.json({ ...approval, newStatus: nextStatus }, { status: 200 });
  } catch (err) {
    console.error("[POST /api/approvals]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// GET /api/approvals
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = String(session.user.id);
  const primaryRole = session.user.role;
  const rawRoles: string[] = Array.isArray((session.user as any)?.roles)
    ? (session.user as any).roles.map((r: any) => String(r).toUpperCase())
    : [];
  const roleSet = new Set<string>([
    ...(primaryRole ? [String(primaryRole).toUpperCase()] : []),
    ...rawRoles,
  ]);
  const isSuperAdmin = roleSet.has("SUPER_ADMIN");
  const isAdmin = roleSet.has("ADMIN");
  const isTeamLead = roleSet.has("TEAM_LEAD");

  if (!isSuperAdmin && !isAdmin && !isTeamLead) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const userRole = isSuperAdmin ? "SUPER_ADMIN" : isAdmin ? "ADMIN" : "TEAM_LEAD";

  const approvals = await prisma.specialApproval.findMany({
    where: userRole === "TEAM_LEAD" ? {
      OR: [
        { approvedById: userId },
        { article: { writer: { teamLeadId: userId } } },
        { article: { writer: { writerTeamLeads: { some: { teamLeadId: userId } } } } },
      ],
    } : {},
    include: { approvedBy: { select: { name: true } } },
    orderBy: { approvedAt: "desc" },
  });
  return NextResponse.json(approvals);
}
