export type WorkflowSceneId = "overview" | "products" | "articles" | "links";

export interface WorkflowChapterItem {
  id: WorkflowSceneId;
  num: string;
  label: string;
  headline: string;
  caption: string;
  targetProgress: number;
  accessibleSummary: string;
}

export const WORKFLOW_TABS: WorkflowChapterItem[] = [
  {
    id: "overview",
    num: "01",
    label: "Overview",
    headline: "See what moved this month.",
    caption: "Track products, drafts, affiliate links, and writing time in one view.",
    targetProgress: 0.34,
    accessibleSummary:
      "Workspace overview showing 128 products, 48 articles, 92 affiliate links, 2h 15m average writing time, monthly productivity curve, and pipeline split between completed and in review.",
  },
  {
    id: "products",
    num: "02",
    label: "Products",
    headline: "Find the next product.",
    caption: "Compare availability and trends across your sites.",
    targetProgress: 0.55,
    accessibleSummary:
      "Product catalog showing Cedar Desk Lamp, Orbit Travel Mug, and Northline Daypack with site availability indicators, categories, and a High interest badge on Cedar Desk Lamp.",
  },
  {
    id: "articles",
    num: "03",
    label: "Articles",
    headline: "Review every detail.",
    caption: "Keep feedback beside the draft and resolve edits in place.",
    targetProgress: 0.75,
    accessibleSummary:
      "Article review view for Cedar Desk Lamp review showing a writing timer, draft and revision labels, reviewer note reading Add the dimensions to the comparison, and status transition from In review to Approved.",
  },
  {
    id: "links",
    num: "04",
    label: "Links",
    headline: "Check every destination.",
    caption: "Verify the right affiliate link for each region.",
    targetProgress: 0.98,
    accessibleSummary:
      "Regional link verification for Cedar Desk Lamp review checking US, UK, and CA example destinations with 3 destinations checked confirmation.",
  },
];

export const OVERVIEW_METRICS = [
  { id: "products", label: "Products", value: "128", sub: "+14 this month", tone: "blue" as const },
  { id: "articles", label: "Articles", value: "48", sub: "36 completed", tone: "emerald" as const },
  { id: "links", label: "Affiliate links", value: "92", sub: "3 regions active", tone: "violet" as const },
  { id: "time", label: "Avg. writing time", value: "2h 15m", sub: "1.4 revisions", tone: "amber" as const },
];

export const DEMO_PRODUCTS = [
  {
    id: "cedar-lamp",
    name: "Cedar Desk Lamp",
    category: "Home Office",
    trend: "High interest",
    isHighlighted: true,
    sites: [true, true, true, false, true],
  },
  {
    id: "orbit-mug",
    name: "Orbit Travel Mug",
    category: "Drinkware",
    trend: "Steady",
    isHighlighted: false,
    sites: [true, true, false, true, false],
  },
  {
    id: "northline-pack",
    name: "Northline Daypack",
    category: "Carry",
    trend: "Rising",
    isHighlighted: false,
    sites: [true, false, true, true, true],
  },
];

export const DEMO_DESTINATIONS = [
  { region: "US", domain: "shop.example.com/cedar-desk-lamp", status: "Active" },
  { region: "UK", domain: "store.example.org/cedar-lamp-uk", status: "Active" },
  { region: "CA", domain: "ca.example.net/cedar-desk-lamp", status: "Active" },
];

export const FEATURE_TILES = [
  {
    id: "research",
    title: "Product research",
    description: "Compare product categories, site availability and trends.",
  },
  {
    id: "timers",
    title: "Writing timers",
    description: "Track the time spent on drafts and revisions.",
  },
  {
    id: "review",
    title: "Editorial review",
    description: "Keep reviewer feedback beside the draft.",
  },
  {
    id: "links",
    title: "Affiliate links",
    description: "Check where each regional link sends readers.",
  },
] as const;
