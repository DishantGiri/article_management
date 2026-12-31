export interface CommissionSaleRecord {
  amount: number;
  partyAmount: number;
  bonusAmount: number;
  seoAmount: number;
  linkerAmount: number;
  writerAmount: number;
  tlAmount: number;
  paymentStatus: string;
  saleType: string;
  saleDate: Date | string;
}

export interface MonthlyCommissionBucket {
  monthKey: string;
  label: string;
  shortLabel: string;
  salesCount: number;
  totalCommission: number;
  partyFund: number;
  bonusPool: number;
  seoPool: number;
  linkerCommission: number;
  writerCommission: number;
  tlCommission: number;
  paidAmount: number;
  pendingAmount: number;
  firstSalesCount: number;
  resalesCount: number;
}

export interface SuperAdminCommissionOverview {
  currentMonthKey: string;
  months: MonthlyCommissionBucket[];
  allTimeTotals: {
    salesCount: number;
    totalCommission: number;
    partyFund: number;
    bonusPool: number;
    seoPool: number;
  };
}

const REPORTING_TZ = "Asia/Kathmandu";
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function getKathmanduYearMonth(date: Date): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: REPORTING_TZ,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const year = Number(parts.find((p) => p.type === "year")?.value ?? date.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === "month")?.value ?? date.getUTCMonth() + 1);
  return { year, month };
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function aggregateMonthlyCommissions(
  sales: CommissionSaleRecord[],
  monthCount = 6,
  referenceDate: Date = new Date()
): SuperAdminCommissionOverview {
  const { year: curY, month: curM } = getKathmanduYearMonth(referenceDate);
  const currentMonthKey = `${curY}-${String(curM).padStart(2, "0")}`;

  const bucketsMap = new Map<string, MonthlyCommissionBucket>();
  const orderedKeys: string[] = [];

  for (let i = monthCount - 1; i >= 0; i--) {
    const dt = new Date(Date.UTC(curY, curM - 1 - i, 1));
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth() + 1;
    const key = `${y}-${String(m).padStart(2, "0")}`;
    orderedKeys.push(key);
    bucketsMap.set(key, {
      monthKey: key,
      label: `${MONTH_SHORT[m - 1]} ${y}`,
      shortLabel: MONTH_SHORT[m - 1],
      salesCount: 0,
      totalCommission: 0,
      partyFund: 0,
      bonusPool: 0,
      seoPool: 0,
      linkerCommission: 0,
      writerCommission: 0,
      tlCommission: 0,
      paidAmount: 0,
      pendingAmount: 0,
      firstSalesCount: 0,
      resalesCount: 0,
    });
  }

  let allTotal = 0;
  let allParty = 0;
  let allBonus = 0;
  let allSeo = 0;

  for (const s of sales) {
    const amount = s.amount || 0;
    const party = s.partyAmount || 0;
    const bonus = s.bonusAmount || 0;
    const seo = s.seoAmount || 0;
    const linker = s.linkerAmount || 0;
    const writer = s.writerAmount || 0;
    const tl = s.tlAmount || 0;

    allTotal += amount;
    allParty += party;
    allBonus += bonus;
    allSeo += seo;

    const d = typeof s.saleDate === "string" ? new Date(s.saleDate) : s.saleDate;
    if (isNaN(d.getTime())) continue;
    const { year, month } = getKathmanduYearMonth(d);
    const key = `${year}-${String(month).padStart(2, "0")}`;
    const bucket = bucketsMap.get(key);
    if (!bucket) continue;

    bucket.salesCount += 1;
    bucket.totalCommission += amount;
    bucket.partyFund += party;
    bucket.bonusPool += bonus;
    bucket.seoPool += seo;
    bucket.linkerCommission += linker;
    bucket.writerCommission += writer;
    bucket.tlCommission += tl;

    if (s.paymentStatus === "PAID") {
      bucket.paidAmount += amount;
    } else {
      // Party Fund is always directly settled as Paid
      bucket.paidAmount += party;
      bucket.pendingAmount += Math.max(0, amount - party);
    }

    const st = (s.saleType || "").toUpperCase();
    if (st === "FIRST_SALE" || st === "REDIRECT_FIRST_SALE") {
      bucket.firstSalesCount += 1;
    } else {
      bucket.resalesCount += 1;
    }
  }

  const months = orderedKeys.map((k) => {
    const b = bucketsMap.get(k)!;
    return {
      ...b,
      totalCommission: round2(b.totalCommission),
      partyFund: round2(b.partyFund),
      bonusPool: round2(b.bonusPool),
      seoPool: round2(b.seoPool),
      linkerCommission: round2(b.linkerCommission),
      writerCommission: round2(b.writerCommission),
      tlCommission: round2(b.tlCommission),
      paidAmount: round2(b.paidAmount),
      pendingAmount: round2(b.pendingAmount),
    };
  });

  return {
    currentMonthKey,
    months,
    allTimeTotals: {
      salesCount: sales.length,
      totalCommission: round2(allTotal),
      partyFund: round2(allParty),
      bonusPool: round2(allBonus),
      seoPool: round2(allSeo),
    },
  };
}
