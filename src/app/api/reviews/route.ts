import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendRealtimeNotification } from "@/lib/notifier";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { delByPattern } from "@/lib/redis";
import { getWriterTeamLeadIds } from "@/lib/team-lead-helpers";

// POST /api/reviews - Team Lead submits a review remark (Approve or Redo)
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { articleId, suggestion, approved, priority } = await req.json();

    if (articleId === undefined || approved === undefined) {
      return NextResponse.json(
        { error: "articleId and approved are required fields" },
        { status: 400 }
      );
    }

    const reviewedById = String(session.user.id);
    const reviewerRole = session.user.role;

    if (reviewerRole !== "TEAM_LEAD" && reviewerRole !== "ADMIN" && reviewerRole !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Only Team Leads and Admins can submit article reviews." },
        { status: 403 }
      );
    }

    // Get reviewer details
    const reviewer = await prisma.user.findUnique({
      where: { id: reviewedById },
      select: { name: true, role: true },
    });

    if (!reviewer) {
      return NextResponse.json({ error: "Reviewer not found" }, { status: 404 });
    }

    const reviewerRoleTitle = reviewer.role === "SUPER_ADMIN" ? "Super Admin" : reviewer.role === "ADMIN" ? "Admin" : reviewer.role === "TEAM_LEAD" ? "Team Lead" : (reviewer.role || reviewerRole || "Team Lead").replace("_", " ");

    const targetArticleId = String(articleId);

    // Validate article exists
    const article = await prisma.article.findUnique({
      where: { id: targetArticleId },
      include: { product: true }
    });

    if (!article) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }

    if (reviewerRole === "TEAM_LEAD" && article.writerId && article.writerId !== reviewedById) {
      const writer = await prisma.user.findUnique({
        where: { id: article.writerId },
        select: {
          teamLeadId: true,
          writerTeamLeads: { select: { teamLeadId: true } },
        },
      });
      const writerTlIds = getWriterTeamLeadIds(writer);
      if (writerTlIds.length > 0 && !writerTlIds.includes(reviewedById)) {
        return NextResponse.json(
          { error: "Access denied: This writer is not assigned to your team." },
          { status: 403 }
        );
      }
    }

    if (!article.writerId) {
      return NextResponse.json(
        { error: "Cannot review or approve an article with no assigned writer." },
        { status: 400 }
      );
    }

    if (article.status === "PENDING" && !(article.articleLink && article.articleLink.trim().length > 0)) {
      return NextResponse.json(
        { error: "Cannot review an article that has not been started yet." },
        { status: 400 }
      );
    }

    if (article.status === "IN_PROGRESS") {
      return NextResponse.json(
        { error: "Cannot review an article while the writer is actively writing it. Please wait for the writer to complete and submit it." },
        { status: 400 }
      );
    }

    if (article.status === "REDO") {
      return NextResponse.json(
        { error: "A revision has already been requested. Please wait for the writer to fix the problem and resubmit the article before submitting another review command." },
        { status: 400 }
      );
    }

    if (approved && article.status === "APPROVED") {
      return NextResponse.json(
        { error: "This article has already been approved." },
        { status: 400 }
      );
    }

    // 1. Create the ArticleReview entry
    const review = await prisma.articleReview.create({
      data: {
        articleId: targetArticleId,
        reviewedById,
        suggestion: suggestion || null,
        approved: Boolean(approved),
      },
    });

    // 2. Determine new status
    const newStatus = approved ? "APPROVED" : "REDO";

    // 3. Update the Article status
    // On REDO: null out startedAt so timer does NOT auto-start - writer must click "Start Revision"
    const updatedArticle = await prisma.article.update({
      where: { id: targetArticleId },
      data: {
        status: newStatus,
        ...(newStatus === "REDO" ? { startedAt: null, specialApprovalRequested: false, specialApprovalRequestReason: null } : {}),
        ...(priority && ["LOW", "MEDIUM", "HIGH"].includes(priority)
          ? { priority: priority as "LOW" | "MEDIUM" | "HIGH" }
          : {}),
      },
      include: {
        product: { select: { name: true } },
        writer: { select: { id: true, name: true } },
      },
    });

    Promise.all([
      delByPattern("dashboard:*"),
      delByPattern("articles:*"),
    ]).catch(() => {});

    // 4. Log to ArticleHistory
    try {
      const priorityChanged = Boolean(
        priority &&
        article.priority &&
        ["LOW", "MEDIUM", "HIGH"].includes(priority) &&
        article.priority !== priority
      );

      if (priorityChanged) {
        await prisma.articleHistory.create({
          data: {
            articleId: targetArticleId,
            updatedById: reviewedById,
            oldStatus: article.status,
            newStatus: newStatus,
            notes: `Priority changed from ${article.priority} to ${priority}`,
          },
        });
      }

      await prisma.articleHistory.create({
        data: {
          articleId: targetArticleId,
          updatedById: reviewedById,
          oldStatus: article.status,
          newStatus: newStatus,
          notes: approved
            ? `Approved by ${reviewerRoleTitle} ${reviewer.name}. Feedback: ${suggestion || "none"}`
            : `Redo requested by ${reviewerRoleTitle} ${reviewer.name}. Feedback: ${suggestion || "none"}`,
        },
      });
    } catch (historyErr) {
      console.error("Failed to log article history on review:", historyErr);
    }

    // 5. Notify the writer of the review
    if (updatedArticle.writerId) {
      try {
        const notifMessage = approved
          ? `Your article for "${updatedArticle.product.name}" was APPROVED by ${reviewerRoleTitle} ${reviewer.name}.`
          : `Changes requested on your article for "${updatedArticle.product.name}" by ${reviewerRoleTitle} ${reviewer.name}. Remark: ${suggestion || "No remarks provided"}`;

        const notif = await prisma.notification.create({
          data: {
            recipientId: updatedArticle.writerId,
            senderId: reviewedById,
            type: "ARTICLE_SUGGESTION",
            message: notifMessage,
          },
        });
        await sendRealtimeNotification(updatedArticle.writerId, notif);
      } catch (notifErr) {
        console.error("Failed to send notification to writer:", notifErr);
      }
    }

    // 6. Broadcast general status update via WebSockets
    try {
      const baseUrl = (process.env.NEXTAUTH_URL || process.env.SITE_URL || process.env.NEXT_PUBLIC_APP_URL || `http://localhost:${process.env.PORT || "3022"}`).replace(/\/$/, "");
      const secret = process.env.NEXTAUTH_SECRET;
      fetch(`${baseUrl}/notify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${secret}`
        },
        body: JSON.stringify({
          broadcast: true,
          type: "ARTICLE_STATUS_UPDATED",
          silent: true,
          id: updatedArticle.id,
          createdAt: new Date().toISOString(),
          data: updatedArticle,
        }),
      }).catch((e) => console.error("WS Notification failed", e));
    } catch (e) { }

    return NextResponse.json({ success: true, review, article: updatedArticle });
  } catch (err) {
    console.error("[POST /api/reviews]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
