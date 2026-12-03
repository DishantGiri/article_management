/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { cached, delByPattern } from "@/lib/redis";
import { syncArticleToEs } from "@/lib/elasticsearch";

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const role = session.user.role;
    if (
      role !== "SUPER_ADMIN" &&
      role !== "ADMIN" &&
      role !== "LINKER" &&
      role !== "TEAM_LEAD"
    ) {
      return NextResponse.json({ error: "Forbidden: Access denied" }, { status: 403 });
    }

    const combined = await cached("history:latest", 45, async () => {
    const [articleHistories, linkHistories] = await Promise.all([
      prisma.articleHistory.findMany({
        take: 250,
        include: {
          updatedBy: { select: { id: true, name: true, role: true, email: true } },
          article: {
            select: {
              writer: { select: { id: true, name: true, role: true, email: true } },
              product: {
                select: { id: true, name: true, site: { select: { name: true } } },
              },
              reviews: {
                take: 3,
                select: {
                  approved: true,
                  suggestion: true,
                  reviewedAt: true,
                  reviewedBy: { select: { id: true, name: true, role: true, email: true } },
                },
                orderBy: { reviewedAt: "desc" },
              },
              specialApproval: {
                select: {
                  approvedBy: { select: { id: true, name: true, role: true, email: true } },
                },
              },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.linkHistory.findMany({
        take: 250,
        include: {
          updatedBy: { select: { id: true, name: true, role: true, email: true } },
          linkLog: {
            select: {
              addedBy: { select: { id: true, name: true, role: true, email: true } },
              product: {
                select: { id: true, name: true, site: { select: { name: true } } },
              },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
    ]);

    const formattedArticles = articleHistories.map((h) => {
      let actionType = "ARTICLE_UPDATE";
      let actionLabel = "Article Modified";
      let suggestion: string | null = null;

      // Identify TL Suggestion / Redo
      if (h.newStatus === "REDO") {
        actionType = "TL_SUGGESTION";
        actionLabel = "TL Suggestion (Redo)";
        if (h.notes?.includes("Feedback:")) {
          suggestion = h.notes.split("Feedback:")[1]?.trim() || null;
        } else {
          // Look in reviews for matching review around updatedAt or latest unapproved review
          const matchingReview =
            h.article?.reviews?.find(
              (r) => !r.approved && Math.abs(new Date(r.reviewedAt).getTime() - new Date(h.updatedAt).getTime()) < 60000
            ) || h.article?.reviews?.find((r) => !r.approved);
          suggestion = matchingReview?.suggestion || null;
        }
      } else if (h.newStatus === "APPROVED") {
        actionType = "ARTICLE_APPROVAL";
        actionLabel = "Article Approved";
        if (h.notes?.includes("Feedback:")) {
          suggestion = h.notes.split("Feedback:")[1]?.trim() || null;
        }
      } else if (h.oldStatus === "REDO" && h.newStatus === "COMPLETED") {
        actionType = "REVISION_SUBMITTED";
        actionLabel = "Revision Resubmitted";
      } else if (h.oldStatus === "IN_PROGRESS" && h.newStatus === "COMPLETED") {
        actionType = "ARTICLE_COMPLETED";
        actionLabel = "Article Submitted";
      } else if (h.oldStatus === "PENDING" && h.newStatus === "IN_PROGRESS") {
        actionType = "WRITING_STARTED";
        actionLabel = "Started Writing";
      } else if (h.notes?.includes("Released to ")) {
        actionType = "ARTICLE_RELEASED";
        actionLabel = "Released to Site Pool";
      } else if (h.notes?.includes("Writer changed")) {
        actionType = "WRITER_ASSIGNED";
        actionLabel = "Writer Assigned / Changed";
      } else if (h.notes?.includes("Product Added By changed") || h.notes?.includes("Product renamed") || h.notes?.includes("Product details updated")) {
        actionType = "PRODUCT_UPDATED";
        actionLabel = "Product Updated";
      } else if (h.notes?.toLowerCase().includes("added to site")) {
        actionType = "PRODUCT_ADDED_TO_SITE";
        actionLabel = "Added to Site";
      } else if (h.oldLink !== h.newLink && h.newLink) {
        actionType = "LINK_UPDATED";
        actionLabel = "Doc Link Updated";
      }

      // Determine approvedBy
      let approvedBy: any = null;
      if (h.newStatus === "APPROVED") {
        approvedBy = h.updatedBy;
      } else {
        const approvedReview = h.article?.reviews?.find((r) => r.approved);
        if (approvedReview) {
          approvedBy = approvedReview.reviewedBy;
        } else if (h.article?.specialApproval?.approvedBy) {
          approvedBy = h.article.specialApproval.approvedBy;
        }
      }

      return {
        id: `art-${h.id}`,
        articleId: h.articleId,
        productId: h.article?.product?.id || null,
        linkLogId: null,
        type: "ARTICLE",
        actionType,
        actionLabel,
        updatedById: h.updatedById,
        updatedBy: h.updatedBy,
        writtenBy: h.article?.writer || null,
        approvedBy: approvedBy,
        productName: h.article?.product?.name || "Unknown Product",
        siteName: h.article?.product?.site?.name || "Unknown Site",
        oldStatus: h.oldStatus,
        newStatus: h.newStatus,
        oldLink: h.oldLink,
        newLink: h.newLink,
        notes: h.notes,
        suggestion,
        updatedAt: h.updatedAt.toISOString(),
      };
    });

    const formattedLinks = linkHistories
      .filter((h) => {
        const isNoChangeHistory =
          h.oldBridgeLink === h.newBridgeLink &&
          h.oldBuyLink === h.newBuyLink &&
          h.oldAffiliateLink === h.newAffiliateLink &&
          h.oldStatus === h.newStatus &&
          (h.oldRemarks || "").trim() === (h.newRemarks || "").trim();
        return !isNoChangeHistory;
      })
      .map((h) => {
      const oldL = h.oldBridgeLink || h.oldBuyLink || h.oldAffiliateLink;
      const newL = h.newBridgeLink || h.newBuyLink || h.newAffiliateLink;
      const isFlaggedIssue =
        h.newStatus === "ISSUE" ||
        Boolean(h.newRemarks && h.newRemarks.includes("[Flagged by"));

      // Detect new link creation: no old values at all
      const isNewLinkCreation =
        !isFlaggedIssue &&
        !h.oldStatus &&
        !h.oldBridgeLink &&
        !h.oldBuyLink &&
        !h.oldAffiliateLink &&
        !h.oldRemarks;

      const noteDetails =
        h.newRemarks ||
        (h.oldStatus && h.newStatus
          ? `Status changed from ${h.oldStatus} to ${h.newStatus}`
          : isNewLinkCreation
            ? `New link log added (${h.newStatus || "REQUESTED"})`
            : "Link log updated");

      return {
        id: `link-${h.id}`,
        articleId: null,
        productId: h.linkLog?.product?.id || null,
        linkLogId: h.linkLogId,
        type: "LINK",
        actionType: isFlaggedIssue ? "LINK_FLAGGED" : isNewLinkCreation ? "LINK_ADDED" : "LINK_LOG",
        actionLabel: isFlaggedIssue ? "Link Issue Flagged" : isNewLinkCreation ? "New Link Added" : "Link Log Update",
        updatedById: h.updatedById,
        updatedBy: h.updatedBy,
        writtenBy: h.linkLog?.addedBy || null,
        approvedBy: null,
        productName: h.linkLog?.product?.name || "Unknown Product",
        siteName: h.linkLog?.product?.site?.name || "Unknown Site",
        oldStatus: h.oldStatus,
        newStatus: h.newStatus,
        oldLink: oldL,
        newLink: newL,
        notes: noteDetails,
        suggestion: null,
        updatedAt: h.updatedAt.toISOString(),
      };
    });

    return [...formattedArticles, ...formattedLinks].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    });

    return NextResponse.json(combined);
  } catch (err: any) {
    console.error("[GET /api/history]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// PATCH /api/history - Super Admin updates user attribution (updatedBy / writtenBy) on history entries
export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.user.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Only Super Admin can modify history attribution." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { id, type, updatedById, writtenById } = body;

    if (!id || !type) {
      return NextResponse.json({ error: "History record id and type are required" }, { status: 400 });
    }

    const rawId = String(id).replace(/^(art|link)-/, "");

    if (updatedById) {
      const targetUser = await prisma.user.findUnique({ where: { id: String(updatedById) }, select: { id: true } });
      if (!targetUser) return NextResponse.json({ error: "Selected Updated By user not found" }, { status: 404 });
    }
    if (writtenById) {
      const targetAuthor = await prisma.user.findUnique({ where: { id: String(writtenById) }, select: { id: true, name: true } });
      if (!targetAuthor) return NextResponse.json({ error: "Selected Author/Writer user not found" }, { status: 404 });
    }

    if (type === "ARTICLE") {
      const hist = await prisma.articleHistory.findUnique({
        where: { id: rawId },
        select: { id: true, articleId: true },
      });
      if (!hist) return NextResponse.json({ error: "Article history record not found" }, { status: 404 });

      if (updatedById) {
        await prisma.articleHistory.update({
          where: { id: rawId },
          data: { updatedById: String(updatedById) },
        });
      }
      if (writtenById !== undefined) {
        const nextWriter = writtenById ? String(writtenById) : null;
        const updatedArt = await prisma.article.update({
          where: { id: hist.articleId },
          data: { writerId: nextWriter },
          include: { writer: { select: { name: true } } },
        });
        if (updatedArt.writer?.name) {
          await prisma.specialApproval
            .updateMany({
              where: { articleId: hist.articleId },
              data: { writerName: updatedArt.writer.name },
            })
            .catch(() => {});
        }
        syncArticleToEs(hist.articleId).catch(() => {});
      }
    } else if (type === "LINK") {
      const hist = await prisma.linkHistory.findUnique({
        where: { id: rawId },
        select: { id: true, linkLogId: true },
      });
      if (!hist) return NextResponse.json({ error: "Link history record not found" }, { status: 404 });

      if (updatedById) {
        await prisma.linkHistory.update({
          where: { id: rawId },
          data: { updatedById: String(updatedById) },
        });
      }
      if (writtenById) {
        await prisma.linkLog.update({
          where: { id: hist.linkLogId },
          data: { addedById: String(writtenById) },
        });
      }
    } else {
      return NextResponse.json({ error: "Unsupported history record type" }, { status: 400 });
    }

    await Promise.all([
      delByPattern("history:*"),
      delByPattern("articles:*"),
      delByPattern("products:*"),
      delByPattern("links:*"),
      delByPattern("commissions:*"),
      delByPattern("dashboard:*"),
      delByPattern("reports:*"),
      delByPattern("calendar:*"),
    ]);

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("[PATCH /api/history]", err);
    return NextResponse.json({ error: err.message || "Internal server error" }, { status: 500 });
  }
}
