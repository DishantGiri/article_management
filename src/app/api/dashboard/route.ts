import { NextRequest, NextResponse } from "next/server";
import { prisma, Prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { cached } from "@/lib/redis";
import { isWriterAssignedToTlFilter } from "@/lib/team-lead-helpers";
import { aggregateMonthlyCommissions } from "@/lib/dashboard-commissions";

// GET /api/dashboard - role-aware stats
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userRole = (session.user.role || "ADMIN").toUpperCase();
    const rawRoles: string[] = (session.user as any)?.roles || [];
    const normalizedUserRoles = Array.from(new Set([...rawRoles, userRole].filter(Boolean).map((r) => r.toUpperCase())));
    const requestedRole = req.nextUrl.searchParams.get("role") || req.nextUrl.searchParams.get("viewRole");
    const role = (requestedRole && normalizedUserRoles.includes(requestedRole.toUpperCase()))
      ? requestedRole.toUpperCase()
      : userRole;

    const userId = session.user.id;
    const cacheKey =
      role === "SUPER_ADMIN" || role === "ADMIN"
        ? `dashboard:global:${role}`
        : `dashboard:user:${userId}:${role}`;

    const dashboardPayload = await cached(cacheKey, 45, async () => {
      let allowedSiteIds: string[] = [];

      // Fetch site access
      if (role === "WRITER" || role === "TEAM_LEAD" || role === "LINKER" || role === "PRODUCT_RESEARCHER") {
        const accesses = await prisma.siteAccess.findMany({
          where: { userId },
          select: { siteId: true },
        });
        allowedSiteIds = accesses.map((a) => a.siteId);
      }

      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

    const [
      totalProducts,
      articleStatusGroups,
      linkStatusGroups,
      todaysProducts,
      totalSites,
      totalCategories,
      recentProducts,
      recentArticles,
      unlinkedProducts,
      writerPendingArticles,
      writerInProgressArticles,
      writerCompletedArticles,
      linkerProducts,
      linkerLinks,
      affiliateNetworksGroup,
      deadLinksCount,
      flaggedLinks,
    ] = await Promise.all([
      // General counts (grouped to avoid 7 separate COUNT queries)
      prisma.product.count(),
      prisma.article.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.linkLog.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.product.count({ where: { addedAt: { gte: startOfToday } } }),
      prisma.site.count(),
      prisma.category.count(),

      // General recent products (not needed for WRITER)
      role !== "WRITER"
        ? prisma.product.findMany({
            take: 5,
            orderBy: { addedAt: "desc" },
            include: {
              site: { select: { id: true, name: true } },
              category: { select: { id: true, name: true } },
              addedBy: { select: { name: true } },
              articles: { select: { id: true, status: true, articleLink: true, writerId: true } },
            },
          })
        : Promise.resolve([]),

      // General recent articles (not needed for WRITER)
      role !== "WRITER"
        ? prisma.article.findMany({
            take: 5,
            orderBy: { updatedAt: "desc" },
            where: { status: { in: ["IN_PROGRESS", "COMPLETED", "APPROVED", "REDO"] } },
            include: {
              product: { select: { name: true } },
              writer: { select: { name: true } },
            },
          })
        : Promise.resolve([]),

      // Unlinked products (Alerts for Linkers/Admins) - only for products assigned to publishing sites
      role !== "WRITER"
        ? prisma.product.findMany({
            where: {
              linkLogs: { none: {} },
              site: { name: { notIn: ["Product Research", "Product Research Hub"] } },
            },
            select: { id: true, name: true, site: { select: { name: true } } },
            take: 5,
          })
        : Promise.resolve([]),

      // WRITER & TEAM_LEAD: Pending articles (including writer's paused PENDING articles ready to continue anytime)
      role === "WRITER" || role === "TEAM_LEAD"
        ? prisma.article.findMany({
          where: {
            status: "PENDING",
            AND: [{ OR: [{ articleLink: null }, { articleLink: "" }] }],
            ...(role === "WRITER"
              ? {
                  OR: [
                    { writerId: userId },
                    { writerId: null, product: { siteId: { in: allowedSiteIds } } },
                  ],
                }
              : { product: { siteId: { in: allowedSiteIds } } }),
          },
          include: {
            writer: { select: { id: true, name: true } },
            specialApproval: {
              select: {
                reason: true,
                approvedAt: true,
                approvedBy: { select: { name: true } },
              },
            },
            product: {
              include: {
                site: {
                  select: {
                    id: true,
                    name: true,
                    allowCountrySpecific: true,
                    articlesPerProduct: true,
                    countries: true,
                  },
                },
                category: { select: { id: true, name: true } },
                linkLogs: { include: { geos: true } }
              },
            },
          },
          orderBy: [
            { writerId: "desc" },
            { updatedAt: "desc" },
          ],
          take: 60,
        })
        : Promise.resolve([]),

      // ANY ROLE: User's own In-Progress articles
      prisma.article.findMany({
        where: { writerId: userId, status: { in: ["IN_PROGRESS", "REDO"] } },
        orderBy: [
          { startedAt: "desc" },
          { updatedAt: "desc" },
          { id: "desc" },
        ],
        include: {
          reviews: {
            orderBy: { reviewedAt: 'desc' },
            take: 1,
            include: { reviewedBy: { select: { name: true } } }
          },
          product: {
            include: {
              site: {
                select: {
                  id: true,
                  name: true,
                  allowCountrySpecific: true,
                  articlesPerProduct: true,
                  countries: true,
                },
              },
              category: { select: { id: true, name: true } },
              linkLogs: { include: { geos: true } }
            },
          },
        },
      }),

      // ANY ROLE: User's recently completed articles
      prisma.article.findMany({
        where: { writerId: userId, status: { in: ["COMPLETED", "APPROVED"] } },
        orderBy: { completedAt: "desc" },
        include: {
          product: {
            include: {
              site: { select: { name: true } },
              category: { select: { name: true } },
            },
          },
          reviews: {
            orderBy: { reviewedAt: "desc" },
            take: 1,
            select: { suggestion: true, approved: true, reviewedBy: { select: { name: true } } },
          },
        },
        take: 10,
      }),

      // LINKER or PRODUCT_RESEARCHER: Products added by this user
      role === "LINKER" || role === "PRODUCT_RESEARCHER"
        ? prisma.product.findMany({
          where: { addedById: userId },
          include: {
            site: { select: { id: true, name: true } },
            category: { select: { id: true, name: true } },
            articles: { select: { id: true, status: true, articleLink: true, writerId: true } },
          },
          take: 10,
        })
        : Promise.resolve([]),

      // LINKER: Links added by this linker
      role === "LINKER"
        ? prisma.linkLog.findMany({
          where: { addedById: userId },
          include: {
            product: { select: { name: true } },
          },
          take: 5,
        })
        : Promise.resolve([]),

      // Defined affiliate names
      prisma.affiliateName.findMany({ select: { name: true } }),

      // Dead links
      prisma.linkLog.count({
        where: {
          status: "ISSUE",
          OR: [
            { linkerRemarks: { contains: "dead" } },
            { linkerRemarks: { contains: "down" } },
            { linkerRemarks: { contains: "404" } },
            { linkerRemarks: { contains: "broken" } }
          ]
        }
      }),

      // Flagged links for linker warnings
      role === "LINKER"
        ? prisma.linkLog.findMany({
          where: { status: "ISSUE" },
          select: { id: true, affiliateName: true, product: { select: { name: true, site: { select: { name: true } } } } },
          take: 10,
        })
        : Promise.resolve([]),
    ]);

    const articleCountMap = new Map(articleStatusGroups.map((g) => [g.status, g._count._all]));
    const pendingArticles = articleCountMap.get("PENDING") ?? 0;
    const inProgressArticles = (articleCountMap.get("IN_PROGRESS") ?? 0) + (articleCountMap.get("REDO") ?? 0);
    const completedArticles = (articleCountMap.get("COMPLETED") ?? 0) + (articleCountMap.get("APPROVED") ?? 0);

    const linkCountMap = new Map(linkStatusGroups.map((g) => [g.status, g._count._all]));
    const totalLinks = linkStatusGroups.reduce((sum, g) => sum + g._count._all, 0);
    const requestedLinks = linkCountMap.get("REQUESTED") ?? 0;
    const acceptedLinks = linkCountMap.get("ACCEPTED") ?? 0;
    const issueLinks = linkCountMap.get("ISSUE") ?? 0;

    // ─────────────────────────────────────────────
    // ROLE SPECIFIC DATA FETCHING
    // ─────────────────────────────────────────────

    // ─── TEAM_LEAD specific data ───
    let teamLeadData = null;
    if (role === "TEAM_LEAD") {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const teamLeadMemberFilter = {
        OR: [
          { writerId: String(userId) },
          { writer: { teamLeadId: String(userId) } },
          { writer: { writerTeamLeads: { some: { teamLeadId: String(userId) } } } },
        ],
      };

      const [
        pendingReviewArticles,
        completedTodayCount,
        specialApprovalsCount,
        teamLeadWriters,
        reviewQueueArticles,
        editRequestArticles,
      ] = await Promise.all([
        // Articles submitted (COMPLETED) waiting for team lead approval for their team
        prisma.article.count({
          where: {
            status: "COMPLETED",
            ...teamLeadMemberFilter,
          },
        }),

        // Articles approved today by this TL or for their assigned team
        // Uses review/history approval timestamp rather than writer completedAt
        prisma.article.count({
          where: {
            status: "APPROVED",
            OR: [
              {
                reviews: {
                  some: {
                    approved: true,
                    reviewedAt: { gte: today },
                    reviewedById: String(userId),
                  },
                },
              },
              {
                history: {
                  some: {
                    newStatus: "APPROVED",
                    updatedAt: { gte: today },
                    updatedById: String(userId),
                  },
                },
              },
              {
                ...teamLeadMemberFilter,
                OR: [
                  {
                    reviews: {
                      some: {
                        approved: true,
                        reviewedAt: { gte: today },
                      },
                    },
                  },
                  {
                    history: {
                      some: {
                        newStatus: "APPROVED",
                        updatedAt: { gte: today },
                      },
                    },
                  },
                  {
                    completedAt: { gte: today },
                  },
                ],
              },
            ],
          },
        }),

        // Articles with special approval requested for their team
        // Articles with edit / special approval requested for their team
        prisma.article.count({
          where: {
            specialApprovalRequested: true,
            ...teamLeadMemberFilter,
          },
        }),

        // Writer performance: ONLY writers assigned under this team lead
        prisma.user.findMany({
          where: { role: "WRITER", ...isWriterAssignedToTlFilter(String(userId)) },
          include: {
            _count: {
              select: {
                articles: {
                  where: {
                    status: { in: ["COMPLETED", "APPROVED"] },
                  },
                },
              },
            },
          },
        }),

        // Review queue: recent COMPLETED articles awaiting review from this team lead's writers
        prisma.article.findMany({
          where: {
            status: "COMPLETED",
            ...teamLeadMemberFilter,
          },
          orderBy: { completedAt: "desc" },
          take: 10,
          include: {
            product: {
              include: {
                site: { select: { name: true } },
              },
            },
            writer: { select: { name: true } },
            history: {
              orderBy: { updatedAt: "desc" },
              take: 1,
              select: { notes: true }
            }
          },
        }),

        // Edit requests on approved / old articles awaiting TL approval
        prisma.article.findMany({
          where: {
            specialApprovalRequested: true,
            ...teamLeadMemberFilter,
          },
          orderBy: { updatedAt: "desc" },
          take: 10,
          include: {
            product: {
              include: {
                site: { select: { name: true } },
              },
            },
            writer: { select: { name: true } },
          },
        }),
      ]);

      teamLeadData = {
        pendingReview: pendingReviewArticles,
        completedToday: completedTodayCount,
        specialApprovals: specialApprovalsCount,
        issueLinks: issueLinks,
        writerPerformance: teamLeadWriters
          .map((w) => ({ name: w.name, completed: w._count.articles }))
          .sort((a, b) => b.completed - a.completed)
          .slice(0, 10),
        editRequests: editRequestArticles.map((a) => ({
          id: a.id,
          product: a.product.name,
          writer: a.writer?.name || "Writer",
          site: a.product.site.name,
          status: a.status,
          reason: a.specialApprovalRequestReason || "Requested edit permission",
          updatedAt: a.updatedAt,
        })),
        reviewQueue: reviewQueueArticles.map((a) => {
          const latestHistory = a.history?.[0]?.notes || "";
          const hasRemarks = latestHistory.includes("Writer remarks:");
          const remark = hasRemarks ? latestHistory.split("Writer remarks:")[1].trim() : null;
          return {
            id: a.id,
            product: a.product.name,
            writer: a.writer?.name || "Unassigned",
            site: a.product.site.name,
            completedAt: a.completedAt,
            remark,
          };
        }),
      };
    }

    let superAdminData = null;
    let superAdminError = null;

    if (role === "SUPER_ADMIN" || role === "ADMIN") {
      try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const [
          userRoleGroups,
          avgWritingTimeAgg,
          allWriters,
          allProductsRecent,
          allArticlesRecent,
          allLinksRecent,
          commissionSales
        ] = await Promise.all([
          prisma.user.groupBy({ by: ["role"], _count: { _all: true } }),
          prisma.article.aggregate({
            where: { status: { in: ["COMPLETED", "APPROVED"] }, writingTimeMin: { not: null } },
            _avg: { writingTimeMin: true },
          }),
          prisma.user.findMany({
            where: { role: "WRITER" },
            select: {
              name: true,
              _count: { select: { articles: { where: { status: { in: ["COMPLETED", "APPROVED"] } } } } },
            },
          }),
          prisma.product.findMany({ take: 20, orderBy: { addedAt: 'desc' }, select: { id: true, name: true, addedAt: true, addedBy: { select: { name: true } } } }),
          prisma.article.findMany({ take: 20, orderBy: { updatedAt: 'desc' }, select: { id: true, status: true, updatedAt: true, product: { select: { name: true } }, writer: { select: { name: true } } } }),
          prisma.linkLog.findMany({ take: 20, orderBy: { addedAt: 'desc' }, select: { id: true, status: true, addedAt: true, product: { select: { name: true } }, addedBy: { select: { name: true } } } }),
          role === "SUPER_ADMIN"
            ? prisma.commissionSale.findMany({
                select: {
                  amount: true,
                  partyAmount: true,
                  bonusAmount: true,
                  seoAmount: true,
                  linkerAmount: true,
                  writerAmount: true,
                  tlAmount: true,
                  paymentStatus: true,
                  saleType: true,
                  saleDate: true,
                },
              })
            : Promise.resolve([]),
        ]);

        const roleCountMap = new Map(userRoleGroups.map((g) => [g.role, g._count._all]));
        const totalWriters = roleCountMap.get("WRITER") ?? 0;
        const totalLinkers = roleCountMap.get("LINKER") ?? 0;
        const totalTeamLeads = roleCountMap.get("TEAM_LEAD") ?? 0;
        const affiliateNetworksGroupSuper = affiliateNetworksGroup;
        const deadLinksSuper = deadLinksCount;
        const issueLinksSuper = issueLinks;

        const avgWritingTime = avgWritingTimeAgg._avg.writingTimeMin
          ? avgWritingTimeAgg._avg.writingTimeMin / 60
          : 0;

        // --- Monthly Data (Mocked from actual DB if possible, but for now we aggregate the last 6 months from recent) ---
        // To do a real aggregation we fetch everything, but for a lightweight approach let's just group the recent ones
        const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const monthlyDataMap: Record<string, { name: string, articles: number, products: number }> = {};

        // Initialize last 6 months
        for (let i = 5; i >= 0; i--) {
          const d = new Date();
          d.setMonth(d.getMonth() - i);
          const key = monthNames[d.getMonth()];
          monthlyDataMap[key] = { name: key, articles: 0, products: 0 };
        }

        allProductsRecent.forEach(p => {
          const m = monthNames[p.addedAt.getMonth()];
          if (monthlyDataMap[m]) monthlyDataMap[m].products += 1;
        });

        allArticlesRecent.forEach(a => {
          const m = monthNames[a.updatedAt.getMonth()];
          if (monthlyDataMap[m]) monthlyDataMap[m].articles += 1;
        });

        const monthlyData = Object.values(monthlyDataMap);

        // --- Writer Performance ---
        const writerPerformance = allWriters.map(w => ({
          name: w.name,
          completed: w._count.articles
        })).sort((a, b) => b.completed - a.completed).slice(0, 6);

        // --- Recent Activity ---
        const activityMap = [
          ...allProductsRecent.map(p => ({
            id: `p_${p.id}`,
            type: "product_added",
            user: p.addedBy?.name || "System",
            item: p.name,
            date: p.addedAt
          })),
          ...allArticlesRecent.map(a => ({
            id: `a_${a.id}`,
            type: `article_${a.status.toLowerCase()}`,
            user: a.writer?.name || "Unassigned",
            item: a.product.name,
            date: a.updatedAt
          })),
          ...allLinksRecent.map(l => ({
            id: `l_${l.id}`,
            type: `link_${l.status.toLowerCase()}`,
            user: l.addedBy?.name || "Linker",
            item: l.product.name,
            date: l.addedAt
          }))
        ];

        activityMap.sort((a, b) => b.date.getTime() - a.date.getTime());
        const recentActivity = activityMap.slice(0, 10);

        const DEFAULT_AFFILIATES = [
          "Admitad", "Amazon Associates", "BuyGoods", "CJ Affiliate", "Clickadv", "ClickBank",
          "Clickhunts", "Lead Bit", "MaxWeb", "Mediascalers", "SellHealth", "Smartadv",
          "Smashloud", "TerraLeads", "Traffic Light"
        ];
        const superAffiliateNames = new Set([
          ...DEFAULT_AFFILIATES,
          ...(affiliateNetworksGroupSuper || []).map((a: any) => a.name)
        ]);

        const commissionOverview =
          role === "SUPER_ADMIN" ? aggregateMonthlyCommissions(commissionSales, 6) : null;

        superAdminData = {
          totalWriters, totalLinkers, totalTeamLeads,
          totalSites, totalCategories, affiliateNetworks: superAffiliateNames.size,
          deadLinks: deadLinksSuper, issueLinks: issueLinksSuper, todaysProducts,
          avgWritingTime: avgWritingTime.toFixed(1),
          monthlyData,
          writerPerformance,
          recentActivity,
          commissionOverview,
        };
      } catch (e: any) {
        console.error("Super Admin Fetch Error:", e);
        superAdminError = e.message;
      }
    }

    const DEFAULT_AFFILIATES = [
      "Admitad", "Amazon Associates", "BuyGoods", "CJ Affiliate", "Clickadv", "ClickBank",
      "Clickhunts", "Lead Bit", "MaxWeb", "Mediascalers", "SellHealth", "Smartadv",
      "Smashloud", "TerraLeads", "Traffic Light"
    ];
    const generalAffiliateNames = new Set([
      ...DEFAULT_AFFILIATES,
      ...(affiliateNetworksGroup || []).map((a: any) => a.name)
    ]);

    // ─── Individual Unpaid Commission for WRITER, LINKER, TEAM_LEAD ───
    let individualCommission = null;
    const targetUserId = String(userId || session.user.id || "");

    if (targetUserId && role !== "ADMIN" && role !== "SUPER_ADMIN") {
      try {
        const userPendingSales = await prisma.commissionSale.findMany({
          where: {
            paymentStatus: "PENDING",
            OR: [
              { writerId: targetUserId },
              { linkerId: targetUserId },
              { teamLeadId: targetUserId },
            ],
          },
          include: {
            product: { select: { name: true } },
            site: { select: { name: true } },
          },
          orderBy: { saleDate: "desc" },
        });

        let unpaidAmount = 0;
        let pendingSalesCount = 0;
        const recentPendingSales = [];

        for (const sale of userPendingSales) {
          let earned = 0;
          const roles: string[] = [];

          if (sale.writerId === targetUserId && !sale.writerLeftCompany && (sale.writerAmount || 0) > 0) {
            earned += sale.writerAmount;
            roles.push("Writer");
          }
          if (sale.linkerId === targetUserId && (sale.linkerAmount || 0) > 0) {
            earned += sale.linkerAmount;
            roles.push("Linker");
          }
          if (sale.teamLeadId === targetUserId && (sale.tlAmount || 0) > 0) {
            earned += sale.tlAmount;
            roles.push("Team Lead");
          }

          if (earned > 0) {
            unpaidAmount += earned;
            pendingSalesCount += 1;
            if (recentPendingSales.length < 5) {
              recentPendingSales.push({
                saleId: sale.id,
                productName: sale.product?.name || "Product",
                siteName: sale.site?.name || "Site",
                saleType: sale.saleType,
                saleDate: sale.saleDate.toISOString(),
                roleEarnedAs: roles.join(" & "),
                amount: parseFloat(earned.toFixed(2)),
              });
            }
          }
        }

        individualCommission = {
          unpaidAmount: parseFloat(unpaidAmount.toFixed(2)),
          pendingSalesCount,
          recentPendingSales,
        };
      } catch (err) {
        console.error("Failed to compute individualCommission:", err);
      }
    }

    // ─── WRITER PERFORMANCE METRICS & VELOCITY ───
    let writerStats = null;
    if (targetUserId && (role === "WRITER" || role === "TEAM_LEAD")) {
      try {
        const [
          writerApprovedCount,
          writerInReviewCount,
          writerRedoCount,
          writerCompletedToday,
          writerTotalCompleted,
          writerTimeAgg,
        ] = await Promise.all([
          prisma.article.count({ where: { writerId: targetUserId, status: "APPROVED" } }),
          prisma.article.count({ where: { writerId: targetUserId, status: "COMPLETED" } }),
          prisma.article.count({ where: { writerId: targetUserId, status: "REDO" } }),
          prisma.article.count({
            where: {
              writerId: targetUserId,
              status: { in: ["COMPLETED", "APPROVED"] },
              completedAt: { gte: startOfToday },
            },
          }),
          prisma.article.count({
            where: { writerId: targetUserId, status: { in: ["COMPLETED", "APPROVED"] } },
          }),
          prisma.article.aggregate({
            where: {
              writerId: targetUserId,
              status: { in: ["COMPLETED", "APPROVED"] },
              writingTimeMin: { gt: 0 },
            },
            _avg: { writingTimeMin: true },
          }),
        ]);

        writerStats = {
          approvedCount: writerApprovedCount,
          inReviewCount: writerInReviewCount,
          redoCount: writerRedoCount,
          completedToday: writerCompletedToday,
          totalCompleted: writerTotalCompleted,
          avgWritingTimeMin: role !== "WRITER" && writerTimeAgg._avg.writingTimeMin
            ? Math.round(writerTimeAgg._avg.writingTimeMin)
            : null,
        };
      } catch (err) {
        console.error("Failed to compute writerStats:", err);
      }
    }

    // ─── PRODUCT_RESEARCHER METRICS & BREAKDOWN ───
    let productResearcherData = null;
    if (role === "PRODUCT_RESEARCHER" || normalizedUserRoles.includes("PRODUCT_RESEARCHER")) {
    try {
      const targetResearcherId = String(userId);
      const [
        myProductsCount,
        todaysMyProductsCount,
        recentResearched,
        siteGroup,
        catGroup,
        allPublishingSites,
        liveSiteProductCounts,
        researchedProductsWithTargets,
      ] = await Promise.all([
        prisma.product.count({ where: { addedById: targetResearcherId } }),
        prisma.product.count({
          where: {
            addedById: targetResearcherId,
            addedAt: { gte: startOfToday },
          },
        }),
        prisma.product.findMany({
          where: { addedById: targetResearcherId },
          orderBy: { addedAt: "desc" },
          take: 8,
          include: {
            site: { select: { id: true, name: true } },
            category: { select: { id: true, name: true } },
            articles: { select: { id: true, status: true, articleLink: true, writerId: true } },
            linkLogs: { select: { id: true, status: true } },
          },
        }),
        prisma.product.groupBy({
          by: ["siteId"],
          _count: { id: true },
          orderBy: { _count: { id: "desc" } },
          take: 6,
        }),
        prisma.product.groupBy({
          by: ["categoryId"],
          _count: { id: true },
          orderBy: { _count: { id: "desc" } },
          take: 6,
        }),
        prisma.site.findMany({
          where: { name: { not: "Product Research" } },
          select: { id: true, name: true },
        }),
        prisma.product.groupBy({
          by: ["siteId"],
          where: {
            site: { name: { not: "Product Research" } },
          },
          _count: { id: true },
        }),
        prisma.product.findMany({
          where: {
            targetSites: { not: null },
          },
          select: {
            id: true,
            targetSites: true,
            site: { select: { name: true } },
          },
        }),
      ]);

      const siteCountMap = new Map<string, number>();
      const siteIdToNameMap = new Map<string, string>();
      for (const s of allPublishingSites) {
        siteCountMap.set(s.name.toLowerCase(), 0);
        siteIdToNameMap.set(s.id, s.name);
      }

      for (const group of liveSiteProductCounts) {
        const sName = siteIdToNameMap.get(group.siteId);
        if (sName) {
          siteCountMap.set(sName.toLowerCase(), (siteCountMap.get(sName.toLowerCase()) || 0) + group._count.id);
        }
      }

      for (const p of researchedProductsWithTargets) {
        if (!p.targetSites) continue;
        const targets = p.targetSites
          .toLowerCase()
          .split(/[,|]/)
          .map((t) => t.trim())
          .filter(Boolean);

        for (const t of targets) {
          for (const s of allPublishingSites) {
            const sLower = s.name.toLowerCase();
            if (sLower === t || sLower.includes(t) || t.includes(sLower)) {
              if (p.site?.name.toLowerCase() !== sLower) {
                siteCountMap.set(sLower, (siteCountMap.get(sLower) || 0) + 1);
              }
            }
          }
        }
      }

      const sitesDistribution = allPublishingSites
        .map((s) => ({
          siteName: s.name,
          count: siteCountMap.get(s.name.toLowerCase()) || 0,
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

      const catIds = catGroup.map((c) => c.categoryId).filter(Boolean);
      const catsList = await prisma.category.findMany({
        where: { id: { in: catIds } },
        select: { id: true, name: true },
      });
      const catNameMap = new Map(catsList.map((c) => [c.id, c.name]));

      productResearcherData = {
        myProductsCount,
        todaysMyProductsCount,
        recentResearchedProducts: recentResearched,
        sitesDistribution,
        categoryDistribution: catGroup.map((c) => ({
          categoryName: catNameMap.get(c.categoryId) || `Category #${c.categoryId}`,
          count: c._count.id,
        })),
      };
    } catch (err) {
      console.error("Failed to compute productResearcherData:", err);
    }
    }

    // ─────────────────────────────────────────────
    // ENRICH PRODUCTS WITH SITE AVAILABILITY METRICS
    // ─────────────────────────────────────────────
    const totalPublishingSites = await prisma.site.count({
      where: { name: { not: "Product Research" } },
    });

    const rawDashboardProducts = [
      ...recentProducts,
      ...(productResearcherData?.recentResearchedProducts || []),
      ...linkerProducts,
    ];

    const uniqueProductNames = Array.from(
      new Set(
        rawDashboardProducts
          .map((p: any) => p?.name?.trim())
          .filter(Boolean)
      )
    );

    let productSiteOccurrences: { name: string; siteId: string }[] = [];
    if (uniqueProductNames.length > 0) {
      productSiteOccurrences = await prisma.$queryRaw<Array<{ name: string; siteId: string }>>`
        SELECT LOWER(TRIM(p.name)) as name, p.siteId 
        FROM Product p
        JOIN Site s ON p.siteId = s.id
        WHERE s.name != "Product Research"
        AND p.name IN (${Prisma.join(uniqueProductNames)})
        GROUP BY LOWER(TRIM(p.name)), p.siteId
      `;
    }

    const availabilityMap = new Map<string, Set<string>>();
    for (const item of productSiteOccurrences) {
      const key = item.name.trim().toLowerCase();
      if (!availabilityMap.has(key)) {
        availabilityMap.set(key, new Set());
      }
      availabilityMap.get(key)!.add(item.siteId);
    }

    const enrichDashboardProduct = (p: any) => {
      if (!p || !p.name) return p;
      const key = p.name.trim().toLowerCase();
      const liveSiteIds = availabilityMap.get(key) || new Set<string>();
      const isResearchSite = p.site?.name === "Product Research";
      const availableCount = liveSiteIds.size;
      const missingCount = Math.max(0, totalPublishingSites - availableCount);

      return {
        ...p,
        isResearchSite,
        availableCount,
        missingCount,
        totalSitesCount: totalPublishingSites,
      };
    };

    const enrichedRecentProducts = recentProducts.map(enrichDashboardProduct);
    const enrichedLinkerProducts = linkerProducts.map(enrichDashboardProduct);
    if (productResearcherData?.recentResearchedProducts) {
      productResearcherData.recentResearchedProducts =
        productResearcherData.recentResearchedProducts.map(enrichDashboardProduct);
    }

      return {
        role,
        general: {
          totalProducts,
          pendingArticles,
          inProgressArticles,
          completedArticles,
          totalLinks,
          requestedLinks,
          acceptedLinks,
          issueLinks,
          todaysProducts,
          totalSites,
          totalCategories,
        },
        linkStats: {
          affiliateNetworks: generalAffiliateNames.size,
          deadLinks: deadLinksCount,
          issueLinks: issueLinks,
        },
        superAdmin: superAdminData,
        superAdminError,
        teamLead: teamLeadData,
        productResearcher: productResearcherData,
        recentProducts: enrichedRecentProducts,
        recentArticles,
        unlinkedProducts,
        writerPendingArticles,
        writerInProgressArticles,
        writerCompletedArticles,
        linkerProducts: enrichedLinkerProducts,
        linkerLinks,
        flaggedLinks,
        individualCommission,
        writerStats,
      };
    });

    return NextResponse.json(dashboardPayload);
  } catch (e: any) {
    return NextResponse.json({ error: e.message, stack: e.stack }, { status: 500 });
  }
}
