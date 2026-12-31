import assert from "node:assert/strict";
import { aggregateMonthlyCommissions, CommissionSaleRecord } from "../src/lib/dashboard-commissions";

const ref = new Date("2026-12-31T06:00:00.000Z"); // 2026-12-31 in Asia/Kathmandu
const sales: CommissionSaleRecord[] = [
  {
    amount: 1000,
    partyAmount: 100,
    bonusAmount: 120,
    seoAmount: 80,
    linkerAmount: 300,
    writerAmount: 250,
    tlAmount: 150,
    paymentStatus: "PENDING",
    saleType: "FIRST_SALE",
    saleDate: "2026-12-15T10:00:00.000Z",
  },
  {
    amount: 500,
    partyAmount: 50,
    bonusAmount: 50,
    seoAmount: 40,
    linkerAmount: 160,
    writerAmount: 120,
    tlAmount: 80,
    paymentStatus: "PAID",
    saleType: "REDIRECT_RESALE",
    saleDate: "2026-12-20T10:00:00.000Z",
  },
  {
    amount: 800,
    partyAmount: 80,
    bonusAmount: 80,
    seoAmount: 60,
    linkerAmount: 240,
    writerAmount: 200,
    tlAmount: 140,
    paymentStatus: "PAID",
    saleType: "RESALE",
    saleDate: "2026-11-10T10:00:00.000Z",
  },
];

const overview = aggregateMonthlyCommissions(sales, 6, ref);
assert.equal(overview.currentMonthKey, "2026-12");
assert.equal(overview.months.length, 6);

const dec = overview.months.find((m) => m.monthKey === "2026-12")!;
assert.equal(dec.salesCount, 2);
assert.equal(dec.totalCommission, 1500);
assert.equal(dec.partyFund, 150);
assert.equal(dec.bonusPool, 170);
assert.equal(dec.seoPool, 120);
assert.equal(dec.firstSalesCount, 1);
assert.equal(dec.resalesCount, 1);
// Pending sale has partyAmount (100) paid + 900 pending; Paid sale has 500 paid -> 600 paid, 900 pending
assert.equal(dec.paidAmount, 600);
assert.equal(dec.pendingAmount, 900);

const nov = overview.months.find((m) => m.monthKey === "2026-11")!;
assert.equal(nov.totalCommission, 800);
assert.equal(nov.partyFund, 80);

assert.equal(overview.allTimeTotals.totalCommission, 2300);
assert.equal(overview.allTimeTotals.partyFund, 230);
assert.equal(overview.allTimeTotals.bonusPool, 250);
assert.equal(overview.allTimeTotals.seoPool, 180);

console.log("All Super Admin monthly commission & pool tests passed!");
