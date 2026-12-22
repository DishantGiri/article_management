import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { delByPattern } from "@/lib/redis";
import { broadcastRealtimeEvent } from "@/lib/notifier";
import { DEFAULT_COMMISSION_TIERS } from "@/app/api/commission-settings/route";
import {
  type CommissionSaleTypeValue,
  isFirstSaleType,
  isRedirectSaleType,
  resolveSiteProductCategory,
} from "@/lib/commission-sale-type";

function userHasRole(user: any, role: string): boolean {
  if (!user) return false;
  if (user.role === role) return true;
  if (Array.isArray(user.roles) && user.roles.includes(role)) return true;
  return false;
}

const ALLOWED_SALE_TYPES = new Set<CommissionSaleTypeValue>([
  "FIRST_SALE",
  "RESALE",
  "REDIRECT_FIRST_SALE",
  "REDIRECT_RESALE",
]);

// PATCH /api/commissions/[id] - Update payment status, per-role paid flags, sale type, or commission amounts
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const isSuperAdmin = userHasRole(session.user, "SUPER_ADMIN");
    const isAdmin = userHasRole(session.user, "ADMIN");
    if (!isSuperAdmin && !isAdmin) {
      return NextResponse.json({ error: "Forbidden: Admin access required" }, { status: 403 });
    }

    const { id } = await params;
    const saleId = id?.trim() || "";
    if (!saleId) {
      return NextResponse.json({ error: "Invalid sale ID" }, { status: 400 });
    }

    const existingSale = await prisma.commissionSale.findUnique({ where: { id: saleId } });
    if (!existingSale) {
      return NextResponse.json({ error: "Sale record not found" }, { status: 404 });
    }

    const body = await req.json();
    const {
      paymentStatus,
      notes,
      saleDate,
      writerLeftCompany,
      writerPaid,
      linkerPaid,
      tlPaid,
      saleType,
      recalculateRates,
      amount,
      writerAmount,
      linkerAmount,
      tlAmount,
      seoAmount,
      bonusAmount,
      partyAmount,
    } = body;

    const wantsPrivilegedEdit =
      writerPaid !== undefined ||
      linkerPaid !== undefined ||
      tlPaid !== undefined ||
      saleType !== undefined ||
      amount !== undefined ||
      writerAmount !== undefined ||
      linkerAmount !== undefined ||
      tlAmount !== undefined ||
      seoAmount !== undefined ||
      bonusAmount !== undefined ||
      partyAmount !== undefined;

    if (wantsPrivilegedEdit && !isSuperAdmin) {
      return NextResponse.json(
        { error: "Forbidden: Only Super Admin can edit sale types, amounts, or role payout flags" },
        { status: 403 }
      );
    }

    const now = new Date();
    const data: any = {};

    if (notes !== undefined) {
      data.notes = notes?.trim() || null;
    }
    if (saleDate) {
      const parsed = new Date(saleDate);
      if (!isNaN(parsed.getTime())) {
        data.saleDate = parsed;
      }
    }

    // 1. Optional saleType update (+ optional tier rate recalculation)
    let nextWriterAmount = existingSale.writerAmount;
    let nextLinkerAmount = existingSale.linkerAmount;
    let nextTlAmount = existingSale.tlAmount;
    let nextSeoAmount = existingSale.seoAmount;
    let nextBonusAmount = existingSale.bonusAmount;
    let nextPartyAmount = existingSale.partyAmount;
    let nextWriterLeft = existingSale.writerLeftCompany;
    let nextWriterTransferred = existingSale.writerTransferredToParty || 0;

    if (saleType !== undefined) {
      const normalizedType = String(saleType).toUpperCase().trim() as CommissionSaleTypeValue;
      if (!ALLOWED_SALE_TYPES.has(normalizedType)) {
        return NextResponse.json({ error: "Invalid saleType" }, { status: 400 });
      }
      data.saleType = normalizedType;

      const hasExplicitAmountInputs =
        amount !== undefined ||
        writerAmount !== undefined ||
        linkerAmount !== undefined ||
        tlAmount !== undefined ||
        seoAmount !== undefined ||
        bonusAmount !== undefined ||
        partyAmount !== undefined;

      if (recalculateRates && !hasExplicitAmountInputs) {
        const prod = await prisma.product.findUnique({
          where: { id: existingSale.productId },
          include: {
            category: { select: { name: true } },
            site: { select: { categories: { select: { id: true, name: true } } } },
          },
        });
        const { categoryKey } = resolveSiteProductCategory(
          prod?.category?.name,
          prod?.site?.categories
        );
        const baseLookupType = isFirstSaleType(normalizedType) ? "FIRST_SALE" : "RESALE";
        const setting = await prisma.commissionSetting.findUnique({
          where: { category_saleType: { category: categoryKey, saleType: baseLookupType } },
        });
        const fallbackTier = DEFAULT_COMMISSION_TIERS.find(
          (t) => t.category === categoryKey && t.saleType === baseLookupType
        );
        const isPercentage = setting?.rateType === "PERCENTAGE";
        const totalSaleBase =
          fallbackTier?.total && fallbackTier.total > 0
            ? fallbackTier.total
            : setting?.total && setting.total > 100
            ? setting.total
            : 320;
        const calcVal = (raw: number) =>
          isPercentage ? parseFloat(((raw / 100) * totalSaleBase).toFixed(2)) : raw;

        const baseLinker = calcVal(setting?.linker ?? fallbackTier?.linker ?? 0);
        const isRedirect = isRedirectSaleType(normalizedType);
        const effLinker = isRedirect ? parseFloat((baseLinker * 1.5).toFixed(2)) : baseLinker;
        const baseWriter = calcVal(setting?.writer ?? fallbackTier?.writer ?? 0);
        const baseTl = calcVal(setting?.tl ?? fallbackTier?.tl ?? 0);
        const baseSeo = calcVal(setting?.seo ?? fallbackTier?.seo ?? 0);
        const baseBonus = calcVal(setting?.bonusPool ?? fallbackTier?.bonusPool ?? 0);
        const baseParty = calcVal(setting?.partyFund ?? fallbackTier?.partyFund ?? 0);

        const effectiveLeft =
          writerLeftCompany !== undefined ? Boolean(writerLeftCompany) : existingSale.writerLeftCompany;
        nextWriterLeft = effectiveLeft;
        nextWriterTransferred = effectiveLeft ? baseWriter : 0;
        nextWriterAmount = effectiveLeft ? 0 : baseWriter;
        nextLinkerAmount = existingSale.linkerId ? effLinker : 0;
        nextTlAmount = existingSale.teamLeadId ? baseTl : 0;
        nextSeoAmount = baseSeo;
        nextBonusAmount = baseBonus;
        nextPartyAmount =
          baseParty +
          nextWriterTransferred +
          (existingSale.linkerId ? 0 : effLinker) +
          (existingSale.teamLeadId ? 0 : baseTl);

        data.writerAmount = nextWriterAmount;
        data.linkerAmount = nextLinkerAmount;
        data.tlAmount = nextTlAmount;
        data.seoAmount = nextSeoAmount;
        data.bonusAmount = nextBonusAmount;
        data.partyAmount = nextPartyAmount;
        data.writerLeftCompany = nextWriterLeft;
        data.writerTransferredToParty = nextWriterTransferred;
        data.amount = parseFloat(
          (
            nextWriterAmount +
            nextLinkerAmount +
            nextTlAmount +
            nextSeoAmount +
            nextBonusAmount +
            nextPartyAmount
          ).toFixed(2)
        );
      }
    }

    // 2. Manual component / total amount edits (if provided)
    const sanitizeNonNegative = (val: any, fallback: number): number => {
      if (val === undefined || val === null || val === "") return fallback;
      const num = Number(val);
      if (!Number.isFinite(num) || num < 0) return fallback;
      return parseFloat(num.toFixed(2));
    };

    const anyComponentProvided =
      writerAmount !== undefined ||
      linkerAmount !== undefined ||
      tlAmount !== undefined ||
      seoAmount !== undefined ||
      bonusAmount !== undefined ||
      partyAmount !== undefined;

    if (anyComponentProvided) {
      if (writerAmount !== undefined) {
        nextWriterAmount = sanitizeNonNegative(writerAmount, nextWriterAmount);
        data.writerAmount = nextWriterAmount;
      }
      if (linkerAmount !== undefined) {
        nextLinkerAmount = sanitizeNonNegative(linkerAmount, nextLinkerAmount);
        data.linkerAmount = nextLinkerAmount;
      }
      if (tlAmount !== undefined) {
        nextTlAmount = sanitizeNonNegative(tlAmount, nextTlAmount);
        data.tlAmount = nextTlAmount;
      }
      if (seoAmount !== undefined) {
        nextSeoAmount = sanitizeNonNegative(seoAmount, nextSeoAmount);
        data.seoAmount = nextSeoAmount;
      }
      if (bonusAmount !== undefined) {
        nextBonusAmount = sanitizeNonNegative(bonusAmount, nextBonusAmount);
        data.bonusAmount = nextBonusAmount;
      }
      if (partyAmount !== undefined) {
        nextPartyAmount = sanitizeNonNegative(partyAmount, nextPartyAmount);
        data.partyAmount = nextPartyAmount;
      }

      if (amount === undefined) {
        data.amount = parseFloat(
          (
            nextWriterAmount +
            nextLinkerAmount +
            nextTlAmount +
            nextSeoAmount +
            nextBonusAmount +
            nextPartyAmount
          ).toFixed(2)
        );
      }
    }

    if (amount !== undefined) {
      const explicitTotal = sanitizeNonNegative(amount, existingSale.amount);
      data.amount = explicitTotal;
    }

    // 3. Writer Left Company transfer toggle (when not already overridden by explicit amounts)
    if (writerLeftCompany !== undefined && !anyComponentProvided && !recalculateRates) {
      if (existingSale.writerLeftCompany !== Boolean(writerLeftCompany)) {
        const isNowLeft = Boolean(writerLeftCompany);
        data.writerLeftCompany = isNowLeft;
        if (isNowLeft) {
          const transfer = existingSale.writerAmount;
          nextWriterAmount = 0;
          nextPartyAmount = existingSale.partyAmount + transfer;
          nextWriterTransferred = (existingSale.writerTransferredToParty || 0) + transfer;
          data.writerAmount = nextWriterAmount;
          data.partyAmount = nextPartyAmount;
          data.writerTransferredToParty = nextWriterTransferred;
        } else {
          const restore = existingSale.writerTransferredToParty || 0;
          nextWriterAmount = restore;
          nextPartyAmount = Math.max(0, existingSale.partyAmount - restore);
          nextWriterTransferred = 0;
          data.writerAmount = nextWriterAmount;
          data.partyAmount = nextPartyAmount;
          data.writerTransferredToParty = nextWriterTransferred;
        }
      }
    }

    // 4. Payment status & individual role paid toggles
    const hasRolePaidOverrides =
      writerPaid !== undefined || linkerPaid !== undefined || tlPaid !== undefined;

    if (hasRolePaidOverrides) {
      if (writerPaid !== undefined) {
        const wp = Boolean(writerPaid);
        data.writerPaid = wp;
        data.writerPaidAt = wp ? existingSale.writerPaidAt || now : null;
      }
      if (linkerPaid !== undefined) {
        const lp = Boolean(linkerPaid);
        data.linkerPaid = lp;
        data.linkerPaidAt = lp ? existingSale.linkerPaidAt || now : null;
      }
      if (tlPaid !== undefined) {
        const tp = Boolean(tlPaid);
        data.tlPaid = tp;
        data.tlPaidAt = tp ? existingSale.tlPaidAt || now : null;
      }
    }

    if (paymentStatus !== undefined) {
      const nextStatus = paymentStatus === "PAID" ? "PAID" : "PENDING";
      data.paymentStatus = nextStatus;
      data.paidAt = nextStatus === "PAID" ? existingSale.paidAt || now : null;

      if (!hasRolePaidOverrides) {
        if (nextStatus === "PAID") {
          const hasWriter = Boolean(existingSale.writerId) && nextWriterAmount > 0;
          const hasLinker = Boolean(existingSale.linkerId) && nextLinkerAmount > 0;
          const hasTl = Boolean(existingSale.teamLeadId) && nextTlAmount > 0;
          data.writerPaid = hasWriter;
          data.writerPaidAt = hasWriter ? existingSale.writerPaidAt || now : null;
          data.linkerPaid = hasLinker;
          data.linkerPaidAt = hasLinker ? existingSale.linkerPaidAt || now : null;
          data.tlPaid = hasTl;
          data.tlPaidAt = hasTl ? existingSale.tlPaidAt || now : null;
        } else {
          data.writerPaid = false;
          data.writerPaidAt = null;
          data.linkerPaid = false;
          data.linkerPaidAt = null;
          data.tlPaid = false;
          data.tlPaidAt = null;
        }
      }
    } else if (hasRolePaidOverrides) {
      const finalWp =
        data.writerPaid !== undefined ? data.writerPaid : existingSale.writerPaid;
      const finalLp =
        data.linkerPaid !== undefined ? data.linkerPaid : existingSale.linkerPaid;
      const finalTp = data.tlPaid !== undefined ? data.tlPaid : existingSale.tlPaid;

      const writerDone = !existingSale.writerId || nextWriterAmount <= 0 || finalWp;
      const linkerDone = !existingSale.linkerId || nextLinkerAmount <= 0 || finalLp;
      const tlDone = !existingSale.teamLeadId || nextTlAmount <= 0 || finalTp;

      const nextDerivedStatus = writerDone && linkerDone && tlDone ? "PAID" : "PENDING";
      data.paymentStatus = nextDerivedStatus;
      data.paidAt = nextDerivedStatus === "PAID" ? existingSale.paidAt || now : null;
    }

    const updated = await prisma.commissionSale.update({
      where: { id: saleId },
      data,
    });

    await delByPattern("dashboard:*");
    await delByPattern("commissions:*");
    await broadcastRealtimeEvent({
      type: "COMMISSION_UPDATED",
      senderId: session.user.id ? String(session.user.id) : null,
      data: { id: saleId, productId: updated.productId, action: "SALE_UPDATED" },
    });

    return NextResponse.json({
      message: "Sale record updated successfully",
      sale: updated,
    });
  } catch (err: any) {
    console.error("[PATCH /api/commissions/[id]]", err);
    return NextResponse.json(
      { error: err.message || "Failed to update sale" },
      { status: 500 }
    );
  }
}

// DELETE /api/commissions/[id] - Delete a recorded sale entry
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!userHasRole(session.user, "SUPER_ADMIN")) {
      return NextResponse.json({ error: "Forbidden: Super Admin access required" }, { status: 403 });
    }

    const { id } = await params;
    const saleId = id?.trim() || "";
    if (!saleId) {
      return NextResponse.json({ error: "Invalid sale ID" }, { status: 400 });
    }

    await prisma.commissionSale.delete({
      where: { id: saleId },
    });

    await delByPattern("dashboard:*");
    await delByPattern("commissions:*");
    await broadcastRealtimeEvent({
      type: "COMMISSION_UPDATED",
      senderId: session.user.id ? String(session.user.id) : null,
      data: { id: saleId, action: "SALE_DELETED" },
    });

    return NextResponse.json({
      message: "Sale record deleted successfully",
    });
  } catch (err: any) {
    console.error("[DELETE /api/commissions/[id]]", err);
    return NextResponse.json(
      { error: err.message || "Failed to delete sale" },
      { status: 500 }
    );
  }
}
