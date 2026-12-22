import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { delByPattern } from "../src/lib/redis";

/**
 * Clears LinkLog.addedById (and LinkLog.updatedById when matching) to NULL ("No Linker")
 * for link logs currently attributed to the specified user, without creating any fake user record.
 *
 * Prerequisite:
 *   Run `npx prisma db push` first so LinkLog.addedById is nullable in MySQL.
 *
 * Usage:
 *   npx tsx scripts/clear-link-added-by.ts --dry-run
 *   npx tsx scripts/clear-link-added-by.ts
 *   npx tsx scripts/clear-link-added-by.ts --name="Abishek Khadka"
 *   npx tsx scripts/clear-link-added-by.ts --email="user@example.com"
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
  const [addedCount, updatedCount] = await Promise.all([
    prisma.linkLog.count({ where: { addedById: { in: userIds } } }),
    prisma.linkLog.count({ where: { updatedById: { in: userIds } } }),
  ]);

  console.log(`\nLink logs with addedById matching user(s): ${addedCount}`);
  console.log(`Link logs with updatedById matching user(s): ${updatedCount}`);

  if (addedCount === 0 && updatedCount === 0) {
    console.log("Nothing to update.");
    return;
  }

  if (dryRun) {
    console.log("\n[DRY RUN] No database changes made. Re-run without --dry-run to apply.");
    return;
  }

  const [addedRes, updatedRes] = await Promise.all([
    prisma.linkLog.updateMany({
      where: { addedById: { in: userIds } },
      data: { addedById: null },
    }),
    prisma.linkLog.updateMany({
      where: { updatedById: { in: userIds } },
      data: { updatedById: null },
    }),
  ]);

  console.log(`\nUpdated ${addedRes.count} link log(s) -> addedById = NULL (No Linker).`);
  console.log(`Updated ${updatedRes.count} link log(s) -> updatedById = NULL.`);

  const nullTotal = await prisma.linkLog.count({
    where: { addedById: null },
  });
  console.log(`Total link logs with No Linker (addedById = NULL): ${nullTotal}`);

  // Best-effort cache invalidation so /links reflects changes immediately
  try {
    await Promise.all([
      delByPattern("links:*"),
      delByPattern("dashboard:*"),
      delByPattern("affiliates:*"),
      delByPattern("commissions:*"),
    ]);
    console.log("Cleared Redis caches (links, dashboard, affiliates, commissions).");
  } catch {
    console.log("Skipped Redis cache invalidation (Redis unavailable or not configured).");
  }
}

main()
  .catch((err) => {
    console.error("Failed to clear link log addedById:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
