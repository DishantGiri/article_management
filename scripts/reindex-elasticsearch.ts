import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { reindexAllToElasticsearch } from "../src/lib/elasticsearch";

async function main() {
  console.log("Reindexing Products, Articles, LinkLogs, and TrendmapProducts to Elasticsearch...");
  const result = await reindexAllToElasticsearch();
  if (!result.success) {
    console.error("Elasticsearch reindex failed:", result.error);
    process.exit(1);
  }
  console.log("Elasticsearch reindex complete:", result.counts);
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("Reindex error:", err);
  process.exit(1);
});
