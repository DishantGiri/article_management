import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { delByPattern } from "../src/lib/redis";

/**
 * Clears Product.addedById to NULL ("No User") for products currently attributed
 * to the specified user, without creating any fake "No User" record.
 *
 * Usage:
 *   npx tsx scripts/clear-product-added-by.ts --dry-run
 *   npx tsx scripts/clear-product-added-by.ts
 *   npx tsx scripts/clear-product-added-by.ts --name="Abishek Khadka"
 *   npx tsx scripts/clear-product-added-by.ts --email="user@example.com"
 */
async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");

  const nameArg = args.find((a) => a.startsWith("--name="))?.slice("--name=".length).trim();
  const emailArg = args.find((a) => a.startsWith("--email="))?.slice("--email=".length).trim();

  const whereUser = emailArg
    ? { email: emailArg }
    : { name: { contains: nameArg || "Abishek Khadka" } };

  const users = await prisma.user.findMany({
    where: whereUser,
    select: { id: true, name: true, email: true, role: true },
  });

  if (users.length === 0) {
    console.log("No matching users found for:", whereUser);
    return;
  }

  console.log(`Matched ${users.length} user(s):`);
  for (const u of users) {
    console.log(`  - ${u.name} (${u.email}) [${u.role ?? "NO_ROLE"}] id=${u.id}`);
  }

  const userIds = users.map((u) => u.id);
  const matchingCount = await prisma.product.count({
    where: { addedById: { in: userIds } },
  });

  console.log(`\nProducts currently attributed to matched user(s): ${matchingCount}`);

  if (matchingCount === 0) {
    console.log("Nothing to update.");
    return;
  }

  if (dryRun) {
    console.log("\n[DRY RUN] No database changes made. Re-run without --dry-run to apply.");
    return;
  }

  const result = await prisma.product.updateMany({
    where: { addedById: { in: userIds } },
    data: { addedById: null },
  });

  console.log(`\nUpdated ${result.count} product(s) -> addedById = NULL (No User).`);

  const nullTotal = await prisma.product.count({
    where: { addedById: null },
  });
  console.log(`Total products with No User (addedById = NULL): ${nullTotal}`);

  // Best-effort cache invalidation so UI reflects changes immediately
  try {
    await Promise.all([
      delByPattern("products:*"),
      delByPattern("dashboard:*"),
      delByPattern("affiliates:*"),
      delByPattern("commissions:*"),
    ]);
    console.log("Cleared Redis caches (products, dashboard, affiliates, commissions).");
  } catch {
    console.log("Skipped Redis cache invalidation (Redis unavailable or not configured).");
  }
}

main()
  .catch((err) => {
    console.error("Failed to clear product addedById:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
