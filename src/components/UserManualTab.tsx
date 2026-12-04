/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useState, useMemo, useEffect } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
  BookOpen,
  ShieldCheck,
  Shield,
  ClipboardList,
  Link2,
  PenTool,
  Compass,
  Eye,
  ArrowRight,
  CheckCircle2,
  Package,
  FileText,
  Globe,
  Tag,
  Calendar as CalendarIcon,
  BarChart2,
  Users,
  Bell,
  Megaphone,
  Coins,
  Cloud,
  FileSpreadsheet,
  Key,
  Clock,
  AlertTriangle,
  Sparkles,
  Layers,
  ChevronDown,
  ChevronUp,
  Keyboard,
  ExternalLink,
  Workflow,
  ListChecks,
} from "lucide-react";
import SearchInput from "@/components/SearchInput";
import { fuzzyMatchAny } from "@/lib/fuzzy";
import { getActiveWorkspace } from "@/lib/workspace";

type RoleKey =
  | "SUPER_ADMIN"
  | "ADMIN"
  | "TEAM_LEAD"
  | "LINKER"
  | "WRITER"
  | "PRODUCT_RESEARCHER"
  | "GUEST";

interface ManualSection {
  id: string;
  title: string;
  badge?: string;
  summary: string;
  steps: { title: string; detail: string }[];
  tips?: string[];
  quickLink?: { href: string; label: string };
}

interface RoleManualData {
  key: RoleKey;
  label: string;
  tagline: string;
  overview: string;
  icon: any;
  badgeClass: string;
  accentBg: string;
  accessiblePages: { label: string; href: string; note: string }[];
  dailyChecklist: string[];
  sections: ManualSection[];
}

const ROLE_ORDER: RoleKey[] = [
  "WRITER",
  "LINKER",
  "TEAM_LEAD",
  "PRODUCT_RESEARCHER",
  "ADMIN",
  "SUPER_ADMIN",
  "GUEST",
];

const PIPELINE_STAGES = [
  {
    step: "01",
    title: "Product Research",
    owner: "Product Researcher / Linker / Admin",
    desc: "Discover trending products via Trendmap or Research Hub, verify duplicates, set category (Ecom/Nutra), and push to publishing sites.",
    roles: ["PRODUCT_RESEARCHER", "LINKER", "ADMIN", "SUPER_ADMIN"] as RoleKey[],
    color: "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300",
  },
  {
    step: "02",
    title: "Article Writing",
    owner: "Writer",
    desc: "Start PENDING product assignment (IN_PROGRESS timer tracks writing minutes), write review article, attach Google Doc / live link, and mark COMPLETED.",
    roles: ["WRITER", "TEAM_LEAD", "ADMIN", "SUPER_ADMIN"] as RoleKey[],
    color: "bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300",
  },
  {
    step: "03",
    title: "Team Lead Review",
    owner: "Team Lead / Admin",
    desc: "Review COMPLETED drafts. Approve (APPROVED) to finalize, or return with revision notes (REDO). Grant Special Approval when post-approval edits are requested.",
    roles: ["TEAM_LEAD", "ADMIN", "SUPER_ADMIN"] as RoleKey[],
    color: "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300",
  },
  {
    step: "04",
    title: "Affiliate & GEO Linking",
    owner: "Linker / Admin",
    desc: "Configure Buy Now (Bridge Page) URL, affiliate network(s), and country-specific GEO links (US, UK, CA, AU, DE, etc.). Mark ACCEPTED once verified.",
    roles: ["LINKER", "ADMIN", "SUPER_ADMIN"] as RoleKey[],
    color: "bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-300",
  },
  {
    step: "05",
    title: "Sales & Commissions",
    owner: "Super Admin (Viewable by Team)",
    desc: "Record First Sales, Resales, and Redirect Sales. Payouts auto-split across Writer, Linker, Team Lead, SEO, Bonus Pool, and Party Fund.",
    roles: ["SUPER_ADMIN", "ADMIN", "TEAM_LEAD", "LINKER", "WRITER", "GUEST"] as RoleKey[],
    color: "bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800 text-purple-800 dark:text-purple-300",
  },
];

const ARTICLE_STATUS_DOCS = [
  {
    status: "PENDING",
    color: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    meaning: "Product has been added to a site and is waiting for a Writer to claim or be assigned.",
  },
  {
    status: "IN_PROGRESS",
    color: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800",
    meaning: "Writer has actively started drafting. The system tracks elapsed writing minutes automatically.",
  },
  {
    status: "COMPLETED",
    color: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    meaning: "Writer submitted the article link and marked it finished. Queued for Team Lead review & notifies assigned TL(s).",
  },
  {
    status: "APPROVED",
    color: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    meaning: "Team Lead or Admin reviewed and approved the article. Locked unless Special Approval / Flag for Update is granted.",
  },
  {
    status: "REDO",
    color: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    meaning: "Team Lead requested changes with feedback notes. Writer must click Re-start / Resume, fix issues, and resubmit.",
  },
  {
    status: "REDIRECTED",
    color: "bg-yellow-50 text-yellow-800 border-yellow-200 dark:bg-yellow-950/60 dark:text-yellow-300 dark:border-yellow-800",
    meaning: "Product/article has been redirected to an updated product or destination URL.",
  },
];

const LINK_STATUS_DOCS = [
  {
    status: "REQUESTED",
    color: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800",
    meaning: "Link configuration created or requested, pending bridge page verification before going live.",
  },
  {
    status: "ACCEPTED",
    color: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    meaning: "Affiliate link + Bridge Page (Buy Now Link) are verified and active. Note: A Bridge Page URL is required for Accepted status.",
  },
  {
    status: "ISSUE",
    color: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800",
    meaning: "Reported broken, dead (404), or misconfigured by a Writer/TL/Admin. Needs Linker attention and resolution.",
  },
  {
    status: "NEED_TO_CHECK",
    color: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    meaning: "Flagged for manual verification of landing page, GEO routing, or affiliate offer status.",
  },
  {
    status: "PRESELL_PAGE",
    color: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
    meaning: "Points through a presell or advertorial bridge funnel before the affiliate checkout.",
  },
  {
    status: "REDIRECTED",
    color: "bg-yellow-50 text-yellow-800 border-yellow-200 dark:bg-yellow-950/60 dark:text-yellow-300 dark:border-yellow-800",
    meaning: "Affiliate offer redirected to an alternative offer/network; eligible for Redirect commission handling.",
  },
  {
    status: "CANCELED",
    color: "bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
    meaning: "Offer discontinued, paused, or decommissioned by the affiliate network.",
  },
];

const ROLE_MANUALS: Record<RoleKey, RoleManualData> = {
  WRITER: {
    key: "WRITER",
    label: "Writer",
    tagline: "Author articles, manage revisions, track writing time, and use verified affiliate/GEO links.",
    overview:
      "As a Writer, your primary workspace covers Products and Articles for the publishing websites assigned to you. You can claim open assignments, track writing duration, submit completed Google Doc/article links to your Team Lead(s), handle revision requests, and inspect affiliate/Buy Now links inside Assignment Details.",
    icon: PenTool,
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    accentBg: "from-amber-500/10 via-orange-500/5 to-transparent border-amber-200/70 dark:border-amber-800/50",
    accessiblePages: [
      { label: "Overview", href: "/", note: "Active writing timer card, pending assignments, REDO queue, and quick stats." },
      { label: "Articles", href: "/articles", note: "Full article queue for your assigned sites—start, update doc link, complete, or request edit." },
      { label: "Products", href: "/products", note: "Browse product specs, preview links, trend notes, and Assignment Details." },
      { label: "Work Calendar", href: "/calendar", note: "Daily output calendar with AD & Bikram Sambat (BS) date views." },
      { label: "Work Report", href: "/reports", note: "Generate & copy your daily/monthly article summary report." },
      { label: "User Commissions", href: "/user-commissions", note: "Track your earned First Sale / Resale commissions and payment status." },
      { label: "Notice Board & Notifications", href: "/notices", note: "Read and acknowledge announcements; review TL feedback alerts." },
    ],
    dailyChecklist: [
      "Check Notifications & Notice Board for any REDO feedback or urgent announcements.",
      "Open Overview or Articles (/articles) to inspect PENDING products or resume IN_PROGRESS work.",
      "Review Assignment Details before writing to verify Target GEOs, Preview Links, and Remarks.",
      "Attach your Google Doc / Article URL and mark status as COMPLETED when ready for Team Lead review.",
      "Copy your end-of-day Work Report (/reports) if required by your Team Lead.",
    ],
    sections: [
      {
        id: "writer-lifecycle",
        title: "Article Writing Workflow (Start → Complete → Approval)",
        badge: "Core Workflow",
        summary: "How assignments move from PENDING to APPROVED while tracking accurate writing turnaround.",
        quickLink: { href: "/articles", label: "Open Articles" },
        steps: [
          {
            title: "1. Inspect Product & Assignment Details",
            detail:
              "Click any product or article row to open Assignment Details. Check Preview Link, Trend Link, Remarks, Site availability, and the Links & Geos tabs (use the left/right arrow buttons to browse multiple network configurations).",
          },
          {
            title: "2. Start Writing (PENDING → IN_PROGRESS)",
            detail:
              "Click Start Writing on a PENDING assignment. This assigns the article to you, starts the writing timer (startedAt), and automatically notifies your assigned Team Lead(s).",
          },
          {
            title: "3. Save Progress & Submit Article Link (→ COMPLETED)",
            detail:
              "Paste your completed Google Doc or article link in the Article Link field and click Mark Completed. The system calculates writingTimeMin and sends an instant notification to all Team Leads assigned to you.",
          },
          {
            title: "4. Cannot Complete Right Now? (Pause to Pending via Special Approval)",
            detail:
              "If you cannot complete an IN_PROGRESS article right now, click Request Special Approval with a reason. Once your Team Lead approves, the article moves to PENDING (assigned to you) so you are unblocked to write other articles and can click Continue Writing anytime.",
          },
          {
            title: "5. Handling REDO Revision Requests",
            detail:
              "If a Team Lead marks your article REDO with review notes, read their feedback, click Start/Resume Revision (tracks updateTimeMin separately), update your document, and resubmit as COMPLETED.",
          },
        ],
        tips: [
          "You can be assigned to multiple Team Leads—any of your assigned Team Leads can review and approve your submissions.",
          "If a Buy Now or Affiliate link inside Assignment Details is broken or 404, click Report Issue to alert the Linker team immediately.",
        ],
      },
      {
        id: "writer-special-approval",
        title: "Editing Already-Approved Articles (Special Approval)",
        badge: "Permissions",
        summary: "Once an article is APPROVED, direct edits are locked to protect live content.",
        steps: [
          {
            title: "1. Click Request Update Permission",
            detail:
              "On an APPROVED article in Articles or Overview, click Request Update / Edit Access and enter a clear reason explaining what needs updating.",
          },
          {
            title: "2. Wait for Team Lead / Admin Approval",
            detail:
              "Your Team Lead(s) receive a real-time notification. Once approved, the article unlocks so you can update links/content and resubmit.",
          },
        ],
      },
      {
        id: "writer-reports-commissions",
        title: "Work Calendar, Daily Reports & Commissions",
        summary: "Track daily consistency, generate formatted end-of-day reports, and inspect payouts.",
        quickLink: { href: "/calendar", label: "Open Work Calendar" },
        steps: [
          {
            title: "Work Calendar (AD & BS)",
            detail:
              "Switch between Gregorian (AD) and Bikram Sambat (BS) calendars in /calendar to review completed articles per day and writing turnaround times.",
          },
          {
            title: "Work Report (/reports)",
            detail:
              "Filter by date range and click Copy Report or Export to share a formatted list of started/completed/revised articles.",
          },
          {
            title: "User Commissions (/user-commissions)",
            detail:
              "View First Sale & Resale earnings credited from your approved articles along with PAID/PENDING payout status.",
          },
        ],
      },
    ],
  },

  LINKER: {
    key: "LINKER",
    label: "Linker",
    tagline: "Manage affiliate networks, Buy Now bridge pages, GEO routing, and broken link resolution.",
    overview:
      "As a Linker, you own affiliate monetization and URL routing across publishing websites. You push researched products into target sites, configure affiliate links + Buy Now (Bridge Page) links + country-specific GEO overrides, resolve reported link issues, and keep cross-site product coverage synchronized.",
    icon: Link2,
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800",
    accentBg: "from-emerald-500/10 via-teal-500/5 to-transparent border-emerald-200/70 dark:border-emerald-800/50",
    accessiblePages: [
      { label: "Overview", href: "/", note: "Unlinked products counter, flagged/dead link queue, and live stats." },
      { label: "Link Logs", href: "/links", note: "Server-paginated link configurations, Pending unlinked queue, By User view, & Compare." },
      { label: "Products", href: "/products", note: "Add new products, push from Research Hub to sites, and inspect site coverage." },
      { label: "Products from Trendmap", href: "/trendmap-products", note: "Convert Trendmap opportunities directly into catalog products." },
      { label: "Sites", href: "/sites", note: "Manage publishing websites, categories, and product type assignments." },
      { label: "Affiliates", href: "/affiliates", note: "Inspect affiliate network coverage and product volumes per linker." },
      { label: "Work Calendar & Reports", href: "/reports", note: "Track link logs added/updated per day and export work reports." },
      { label: "User Commissions", href: "/user-commissions", note: "View Linker First Sale, Resale, and +50% Redirect bonus earnings." },
    ],
    dailyChecklist: [
      "Check Overview & Link Logs (/links?status=ISSUE) for any ISSUE / Dead Link reports from writers.",
      "Review Pending Requests & Unlinked Products inside Link Logs to attach affiliate & bridge links.",
      "Ensure every ACCEPTED link has a valid Bridge Page (Buy Now) URL configured.",
      "Check Products from Trendmap (/trendmap-products) or Cross-Site Compare (/links?tab=compare) for missing site coverage.",
    ],
    sections: [
      {
        id: "linker-adding-links",
        title: "Adding & Configuring Product Links & Country GEOs",
        badge: "Core Workflow",
        summary: "Attach Bridge Pages (Buy Now), Affiliate Networks, and Country-Specific URLs cleanly.",
        quickLink: { href: "/links", label: "Open Link Logs" },
        steps: [
          {
            title: "1. Open Add Link (from Link Logs or Product)",
            detail:
              "Use the Pending Link Logs section at the top of /links, or click + Add Link / Edit Link from Assignment Details. Use the top site-switcher bar to configure links across multiple sites for the same product.",
          },
          {
            title: "2. Set Affiliate Network, Link & GEOs",
            detail:
              "Select one or more Affiliate Networks (top networks like SmashLoud, MediaScalers, SmartADV appear first), choose target GEO countries (US, UK, CA, AU, DE, etc.), and enable Country-Specific Links if different GEOs route to different URLs or networks.",
          },
          {
            title: "3. Add Bridge Page (Buy Now Link) & Status",
            detail:
              "Enter the site's Bridge Page Link (shown to writers as Buy Now Link). Note that a Bridge Page Link is required before changing status from REQUESTED to ACCEPTED.",
          },
          {
            title: "4. Navigating Link Logs, By User & Compare Tabs",
            detail:
              "Link Logs uses fast server-side pagination (10 consolidated product cards per page) and Elasticsearch/Fuse search. In By User, click any user row to expand their paginated links (10/page). Use Compare for side-by-side cross-site syncing.",
          },
        ],
        tips: [
          "Multiple LinkLogs for the same product are automatically consolidated into neat configuration pills inside Assignment Details.",
          "Clicking Affiliates or GEOs buttons in the /links header lets you manage global Affiliate networks and GEO codes.",
        ],
      },
      {
        id: "linker-issues",
        title: "Resolving Flagged & Dead Link Issues",
        badge: "Priority",
        summary: "Handle ISSUE reports raised by Writers or Team Leads and keep remarks audited.",
        quickLink: { href: "/links?status=ISSUE", label: "View Flagged Links" },
        steps: [
          {
            title: "1. Filter Flagged Links",
            detail:
              "Click the Flagged Links tab or Dead Links metric card on /links to list ISSUE / NEED_TO_CHECK items.",
          },
          {
            title: "2. Fix URL & Resolve",
            detail:
              "Click Resolve Issue on the row hover bar, update the Affiliate or Bridge Page link, switch status back to ACCEPTED (or REDIRECTED / CANCELED if the offer ended), and add resolution notes in Remarks.",
          },
          {
            title: "3. Automatic Notification & Audit Trail",
            detail:
              "All changes record an immutable LinkHistory entry (old vs new links/status) and notify the person who reported the issue.",
          },
        ],
      },
      {
        id: "linker-sites-compare",
        title: "Sites, Affiliates & Cross-Site Product Distribution",
        summary: "Push products from Research Hub or one site to missing websites in bulk.",
        quickLink: { href: "/links?tab=compare", label: "Open Cross-Site Compare" },
        steps: [
          {
            title: "Cross-Site Product Comparison",
            detail:
              "Open Compare in /links or /products to view which products exist on which sites (Similar vs Missing). Missing products can be added to other sites with one click.",
          },
          {
            title: "Sites & Product Types (/sites)",
            detail:
              "View products per website, inspect Product Types (Ecom / Nutra) assigned to each site, and browse site-specific articles.",
          },
        ],
      },
    ],
  },

  TEAM_LEAD: {
    key: "TEAM_LEAD",
    label: "Team Lead",
    tagline: "Review writer drafts, approve quality articles, manage revisions, and track team velocity.",
    overview:
      "As a Team Lead, you oversee your assigned Writers (including writers shared across multiple Team Leads). You review COMPLETED submissions, approve publish-ready articles or issue REDO revisions, authorize post-approval edit requests, and monitor daily output & writing speed across your squad.",
    icon: ClipboardList,
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800",
    accentBg: "from-sky-500/10 via-blue-500/5 to-transparent border-sky-200/70 dark:border-sky-800/50",
    accessiblePages: [
      { label: "Overview", href: "/", note: "Team Lead Mission Control: Review queue, Edit Requests, and Writer leaderboard." },
      { label: "Articles", href: "/articles", note: "Filter COMPLETED/REDO/APPROVED articles, open docs, approve or request changes." },
      { label: "Team Members", href: "/team-members", note: "Live writer activity (Drafting indicator), avg turnaround speed, & daily/weekly pace." },
      { label: "Work Calendar", href: "/calendar", note: "Switch between your own calendar and any assigned writer's AD/BS calendar." },
      { label: "Products & Link Logs", href: "/links", note: "Check product routing, affiliate readiness, and report broken links." },
      { label: "Work Report", href: "/reports", note: "Review team reviews conducted, approvals, redos, and new articles." },
      { label: "User Commissions", href: "/user-commissions", note: "Track Team Lead commission payouts earned on sales." },
    ],
    dailyChecklist: [
      "Open Overview or /articles?status=COMPLETED to review articles submitted by your writers.",
      "Check Special Approval / Update Requests so writers needing post-approval edits aren't blocked.",
      "Monitor /team-members to verify writer workloads and average turnaround times.",
      "Use /calendar to review each assigned writer's daily completion streaks.",
    ],
    sections: [
      {
        id: "tl-review-flow",
        title: "Article Review & Approval Workflow",
        badge: "Core Workflow",
        summary: "Inspect submitted Google Docs, grant APPROVED status, or send structured REDO feedback.",
        quickLink: { href: "/articles", label: "Open Review Queue" },
        steps: [
          {
            title: "1. Open Submitted Article (COMPLETED)",
            detail:
              "When any writer under you marks an article COMPLETED, you receive a real-time notification and it appears in your Overview Review Queue and /articles.",
          },
          {
            title: "2. Inspect Document & Submit Review",
            detail:
              "Open the Article Link, verify quality, and choose Approve (sets status to APPROVED and records an ArticleReview) or Request Revision / REDO (requires clear suggestion notes for the writer).",
          },
          {
            title: "3. Multi-Team Lead Collaboration",
            detail:
              "If a writer is assigned to multiple Team Leads, all assigned TLs receive submission alerts and can review/approve. TL commission on a resulting sale is credited to the approving TL.",
          },
        ],
      },
      {
        id: "tl-special-approval",
        title: "Special Approvals, Flagging & Opening Articles to Team",
        summary: "Control edits on already-approved content and dispatch unassigned products.",
        steps: [
          {
            title: "Approve or Reject Special Approval Requests",
            detail:
              "When a writer cannot complete an IN_PROGRESS article and requests Special Approval, approving moves the article to PENDING (still assigned to that writer so they can continue anytime). When a writer requests permission to edit an APPROVED article, approving unlocks it back to IN_PROGRESS.",
          },
          {
            title: "Flag Approved Article for Update",
            detail:
              "On any APPROVED article, use Flag for Update with instructions to require a writer update.",
          },
          {
            title: "Open to Team",
            detail:
              "You can assign a PENDING product to a specific writer or use Open to Team to notify all writers assigned to you so the first available writer can claim it.",
          },
        ],
      },
      {
        id: "tl-squad-tracking",
        title: "Team Velocity, Work Calendar & Reports",
        summary: "Monitor squad productivity and inspect per-writer output.",
        quickLink: { href: "/team-members", label: "View Team Members" },
        steps: [
          {
            title: "Team Members Dashboard (/team-members)",
            detail:
              "Shows every writer assigned to you, what they are currently drafting in real time, total completed articles, average writing time, and articles per day/week.",
          },
          {
            title: "Inspect Writer Work Calendars (/calendar)",
            detail:
              "Use the user selector dropdown at the top of Work Calendar to switch into any of your assigned writers' calendars.",
          },
        ],
      },
    ],
  },

  PRODUCT_RESEARCHER: {
    key: "PRODUCT_RESEARCHER",
    label: "Product Researcher",
    tagline: "Discover high-demand opportunities in Trendmap, check duplicates, and populate the product pipeline.",
    overview:
      "As a Product Researcher, you find winning offers, evaluate competitor demand, avoid catalog duplication, and add well-documented products into the Product Research hub or directly into target publishing sites.",
    icon: Compass,
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800",
    accentBg: "from-amber-500/10 via-yellow-500/5 to-transparent border-amber-200/70 dark:border-amber-800/50",
    accessiblePages: [
      { label: "Overview", href: "/", note: "Research Hub metrics, recent discoveries, and site distribution." },
      { label: "Products from Trendmap", href: "/trendmap-products", note: "Analyze synced/added opportunities by demand level (HIGH/MODERATE/LOW) and push to catalog." },
      { label: "Products", href: "/products", note: "Add products manually or via bulk import, inspect Research Hub items, and check duplicates." },
      { label: "Work Calendar", href: "/calendar", note: "Track your daily researched product additions in AD & BS views." },
      { label: "Notifications & Notice Board", href: "/notices", note: "Stay aligned with team announcements and priorities." },
    ],
    dailyChecklist: [
      "Review new entries in Products from Trendmap (/trendmap-products) sorted by Demand Score.",
      "Run duplicate checks against existing catalog products before pushing new opportunities.",
      "Ensure every added product includes accurate Name, Product Type (Ecom/Nutra), Trend Link, Preview Link, and Remarks.",
    ],
    sections: [
      {
        id: "researcher-trendmap",
        title: "Trendmap Opportunity Review & Catalog Push",
        badge: "Core Workflow",
        summary: "Evaluate competitor opportunities and convert non-duplicate winners into catalog products.",
        quickLink: { href: "/trendmap-products", label: "Open Trendmap" },
        steps: [
          {
            title: "1. Filter & Search Opportunities",
            detail:
              "Search by product name, competitor domain, category, or URL (powered by Elasticsearch / Fuse.js). Filter by Demand Level (HIGH ≥ 60, MODERATE 25–59, LOW) or Pending vs Added.",
          },
          {
            title: "2. Duplicate & Cross-Reference Check",
            detail:
              "Trendmap automatically flags items that already exist in the catalog or share similar names. Use Preview / Check Duplicate before creating duplicates.",
          },
          {
            title: "3. Push to Catalog (/products)",
            detail:
              "Click Add to Catalog to pre-fill the Add Product modal with the Trend Link, Preview Link, Category, and Demand metadata.",
          },
        ],
      },
      {
        id: "researcher-adding",
        title: "Adding Products & Research Hub vs Target Sites",
        summary: "Keep product specs accurate so Writers and Linkers can act without follow-up questions.",
        quickLink: { href: "/products", label: "Open Products" },
        steps: [
          {
            title: "Required Metadata",
            detail:
              "Specify Product Name, Product Type (Ecom / Nutra), Target Country (GEO), Trend Level & Trend Link, Preview Link, and any helpful Remarks.",
          },
          {
            title: "Site Assignment",
            detail:
              "Add to Product Research Hub for Linker/Admin distribution, or assign directly to specific target publishing websites (optionally auto-creating PENDING writer articles).",
          },
        ],
      },
    ],
  },

  ADMIN: {
    key: "ADMIN",
    label: "Admin",
    tagline: "Full operational management of users, sites, team leads, products, articles, links, and reports.",
    overview:
      "As an Admin, you manage day-to-day operations across all teams (Product Researchers, Writers, Team Leads, and Linkers). You approve new users, configure multi-site permissions and multi-Team-Lead assignments, publish Notice Board announcements, audit History, and oversee every pipeline stage.",
    icon: Shield,
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800",
    accentBg: "from-indigo-500/10 via-blue-500/5 to-transparent border-indigo-200/70 dark:border-indigo-800/50",
    accessiblePages: [
      { label: "Overview", href: "/", note: "Organization-wide KPIs, pipeline counts, and activity telemetry." },
      { label: "Users", href: "/users", note: "Approve OAuth signups, set roles, per-site partial permissions, and multiple TLs per writer." },
      { label: "Team Members", href: "/team-members", note: "Monitor all writers across all Team Leads." },
      { label: "Products & Trendmap", href: "/products", note: "Manage full product catalog, imports, and cross-site distribution." },
      { label: "Articles & Link Logs", href: "/articles", note: "Override/review any article or link configuration across all sites." },
      { label: "Sites & Affiliates", href: "/sites", note: "Add/edit sites, assign Product Types (Ecom/Nutra), and track affiliate stats." },
      { label: "History, Reports & Notices", href: "/history", note: "Inspect full audit logs, export reports, and publish role-targeted notices." },
    ],
    dailyChecklist: [
      "Check Users (/users) for pending OAuth signups awaiting role activation and site access.",
      "Review Notice Board (/notices) and publish team-wide or role-targeted operational updates.",
      "Monitor Flagged/Dead Links (/links?status=ISSUE) and stalled REDO/COMPLETED queues.",
    ],
    sections: [
      {
        id: "admin-users",
        title: "User Management, Multi-Site Roles & Multiple Team Leads",
        badge: "Administration",
        summary: "Configure user roles, site-level permissions, and multi-TL assignments cleanly.",
        quickLink: { href: "/users", label: "Manage Users" },
        steps: [
          {
            title: "1. Approve Pending Google OAuth Users",
            detail:
              "New team members signing in with @fishtailinfosolutions.com Google accounts start as unapproved GUESTs. Open /users, click Edit or Role, assign their primary role, and grant approved login access.",
          },
          {
            title: "2. Site Access & Per-Site Multi-Roles",
            detail:
              "For non-global roles, select assigned websites and optionally assign multiple roles per site (e.g., Writer + Linker on one site, Team Lead on another). Users with multiple roles can switch active workspaces from the Sidebar.",
          },
          {
            title: "3. Assign Multiple Team Leads to a Writer",
            detail:
              "In Add/Edit User or the TL quick modal on a Writer card, select one or more Team Leads. All selected Team Leads get calendar access, notifications, and review/approval rights for that writer.",
          },
          {
            title: "4. Link Log Access & Left Company Toggle",
            detail:
              "Use Link Log Access to allow specific Writers to view /links. Mark departed staff as Left Company (revokes login and diverts pending commissions to the Party Fund) instead of deleting historical records.",
          },
        ],
      },
      {
        id: "admin-operations",
        title: "Sites, Affiliates, Audit History & Notice Board",
        summary: "Keep site categories, network rules, and audit trails organized.",
        quickLink: { href: "/history", label: "Open Audit History" },
        steps: [
          {
            title: "Sites & Product Types (/sites)",
            detail:
              "Create sites with domain URLs and assign Product Types (Ecom / Nutra) plus site-level country-specific link rules.",
          },
          {
            title: "Audit History (/history)",
            detail:
              "Trace every article submission, TL review/redo, link log creation, and issue resolution chronologically.",
          },
          {
            title: "Notice Board (/notices)",
            detail:
              "Create announcements targeted to All Users or specific roles with priority badges (URGENT, IMPORTANT, ANNOUNCEMENT) and track read acknowledgments.",
          },
        ],
      },
      {
        id: "admin-search",
        title: "Search Engine (Elasticsearch + Fuse.js + Phonic Search)",
        summary: "Fast indexed & Double-Metaphone phonic search across 17k+ products, articles, links, and Trendmap records.",
        steps: [
          {
            title: "How Search Works",
            detail:
              "Server-paginated pages (Products, Articles, Link Logs, Trendmap) query Elasticsearch (with Double-Metaphone phonic indexing) when running and fall back to MySQL + Double-Metaphone phonic lookup if offline, while client lists & dropdowns use Fuse.js fuzzy + phonic matching.",
          },
          {
            title: "Triggering Full Reindex",
            detail:
              "Admins and Super Admins can run `pnpm es:reindex` on the server or POST to `/api/search/reindex` to sync all existing database rows into Elasticsearch.",
          },
        ],
      },
    ],
  },

  SUPER_ADMIN: {
    key: "SUPER_ADMIN",
    label: "Super Admin",
    tagline: "Unrestricted control over Admin accounts, Commissions, Backups, Password Gate, & Bulk Sheet Imports.",
    overview:
      "As Super Admin, you have complete platform authority—including everything in Admin plus creating/managing Admin accounts, recording commission sales, configuring payout tiers & the Commission Password gate, managing automated Google Drive database backups/restores, and running Merged Sheet bulk imports.",
    icon: ShieldCheck,
    badgeClass: "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800",
    accentBg: "from-purple-500/10 via-fuchsia-500/5 to-transparent border-purple-200/70 dark:border-purple-800/50",
    accessiblePages: [
      { label: "Commissions Ledger", href: "/commissions", note: "Record First Sales, Resales, Redirect Sales, and track Party Fund transfers." },
      { label: "Commission Settings", href: "/commission-settings", note: "Configure NUTRA/ECOM payout tiers (Fixed USD or Percentage split)." },
      { label: "User Commissions", href: "/user-commissions", note: "Pay out pending commissions per user or review earnings." },
      { label: "Google Drive & Backups", href: "/settings?tab=backup", note: "Connect Google Drive, monitor hourly/daily backups, or restore snapshots." },
      { label: "Commissions Password", href: "/settings?tab=commission-password", note: "Set or rotate the password gate protecting Commissions pages." },
      { label: "Import Merged Sheet", href: "/settings?tab=import-sheet", note: "Bulk import 31-column Excel sheets with chunking & Skip Already Imported mode." },
      { label: "All Admin Pages", href: "/users", note: "Full access to Users, Sites, Affiliates, Products, Articles, Link Logs, History, Reports." },
    ],
    dailyChecklist: [
      "Verify automated hourly/daily Google Drive backups in Settings → Google Drive & Backups.",
      "Record new product conversions in Commissions (/commissions) and process user payouts.",
      "Manage Admin promotions/demotions safely in Users (/users)—at least 1 Super Admin must remain active.",
    ],
    sections: [
      {
        id: "sa-commissions",
        title: "Commissions, Payout Tiers & Password Gate",
        badge: "Super Admin Exclusive",
        summary: "Manage end-to-end commission recording, rate splits, departed user diversion, and payouts.",
        quickLink: { href: "/commissions", label: "Open Commissions" },
        steps: [
          {
            title: "1. Configure Tier Rates (/commission-settings)",
            detail:
              "Define splits for NUTRA and ECOM across FIRST_SALE and RESALE (supporting Fixed amounts or Percentages across Writer, Linker, Team Lead, SEO, Bonus Pool, and Party Fund).",
          },
          {
            title: "2. Record Sales (/commissions)",
            detail:
              "Select a product with an assigned article writer. The first recorded sale is automatically FIRST_SALE and subsequent ones become RESALE (or select REDIRECT for +50% Linker redirect bonus). If the writer has multiple TLs, TL commission goes to the approving TL (or primary TL).",
          },
          {
            title: "3. Departed User Diversion & Commission Password",
            detail:
              "If a writer/linker/TL has Left Company or Commission-to-Party-Fund enabled, their share routes to the Office Party Fund automatically. Manage the password lock under Settings → Commissions Password.",
          },
        ],
      },
      {
        id: "sa-backups",
        title: "Google Drive Backups & One-Click Restore",
        badge: "Super Admin Exclusive",
        summary: "Automated hourly/daily MySQL snapshots synced locally and to Google Drive.",
        quickLink: { href: "/settings?tab=backup", label: "Open Backup Settings" },
        steps: [
          {
            title: "Connect Google Drive & Monitor Schedules",
            detail:
              "Authorize your Google Drive account in Settings → Google Drive & Backups to automatically upload database snapshots.",
          },
          {
            title: "Manual Backup & Safe Restore",
            detail:
              "Run an immediate backup anytime, search snapshots cleanly, or trigger Restore (the system takes an automatic pre-restore safety snapshot before reverting).",
          },
        ],
      },
      {
        id: "sa-import-sheet",
        title: "Merged Sheet Bulk Importer (Settings → Import Merged Sheet)",
        badge: "Super Admin Exclusive",
        summary: "Import multi-tab Google Sheets / Excel workbooks cleanly with resume & duplicate skipping.",
        quickLink: { href: "/settings?tab=import-sheet", label: "Open Sheet Importer" },
        steps: [
          {
            title: "1. Upload Excel/CSV & Preview Tabs",
            detail:
              "Supports all 31 columns (Product Name, Linker Name, Writer Name, Article Link, Bridge Page Link → Buy Now, Affiliate Link + country-specific Article/Affiliate columns, Added Date, Publish Date leaving NA empty, etc.).",
          },
          {
            title: "2. Skip Already Imported (Remaining Only)",
            detail:
              "The preview compares sheet rows against the database (by Site + Product Name) and lets you filter/import Remaining Only in 30-row chunks with automatic retry.",
          },
        ],
      },
    ],
  },

  GUEST: {
    key: "GUEST",
    label: "Guest / Pending",
    tagline: "Read-only limited portal while awaiting administrator role & site assignment.",
    overview:
      "Accounts signing in via Google OAuth for the first time are placed in GUEST / Pending status until a Super Admin or Admin assigns an active team role (Writer, Linker, Team Lead, or Product Researcher) and website permissions.",
    icon: Eye,
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    accentBg: "from-slate-500/10 via-slate-500/5 to-transparent border-slate-200 dark:border-slate-800",
    accessiblePages: [
      { label: "Products (Limited)", href: "/products", note: "View product catalog where permitted." },
      { label: "Commissions List", href: "/commissions", note: "View general commission structures (if unlocked)." },
      { label: "Settings", href: "/settings", note: "Update display avatar, theme, and review this User Manual." },
    ],
    dailyChecklist: [
      "Ensure you signed in with your official @fishtailinfosolutions.com Google account.",
      "Notify an Admin or Super Admin to activate your role, websites, and Team Lead assignment.",
      "Once approved, refresh the page to unlock your full workspace sidebar.",
    ],
    sections: [
      {
        id: "guest-activation",
        title: "Account Activation & Access Levels",
        badge: "Onboarding",
        summary: "How pending accounts transition to active team roles.",
        steps: [
          {
            title: "1. Pending Approval Gate",
            detail:
              "If your account is unapproved, login redirects to /auth/pending until an Admin approves access in /users.",
          },
          {
            title: "2. Role & Website Permissions",
            detail:
              "Once an Admin assigns your role (Writer, Linker, Team Lead, or Product Researcher) and grants Site Access, your full dashboard and sidebar links become active immediately.",
          },
        ],
      },
    ],
  },
};

export default function UserManualTab() {
  const { data: session } = useSession();

  const userActiveRole = useMemo<RoleKey>(() => {
    const active = getActiveWorkspace(session?.user?.role, (session?.user as any)?.roles).toUpperCase();
    return (ROLE_ORDER.includes(active as RoleKey) ? active : "WRITER") as RoleKey;
  }, [session?.user?.role, session?.user]);

  const isGlobalViewer = userActiveRole === "SUPER_ADMIN" || userActiveRole === "ADMIN";
  const assignedRolesSet = useMemo(() => {
    const set = new Set<RoleKey>([userActiveRole]);
    const rawRole = session?.user?.role?.toUpperCase() as RoleKey | undefined;
    if (rawRole && ROLE_ORDER.includes(rawRole)) set.add(rawRole);
    const rawList: string[] = (session?.user as any)?.roles || [];
    rawList.forEach((r) => {
      const upper = r?.toUpperCase() as RoleKey;
      if (ROLE_ORDER.includes(upper)) set.add(upper);
    });
    return set;
  }, [session?.user, userActiveRole]);

  const [selectedRole, setSelectedRole] = useState<RoleKey>(userActiveRole);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [showAllRoles, setShowAllRoles] = useState(false);

  useEffect(() => {
    setSelectedRole(userActiveRole);
  }, [userActiveRole]);

  const activeManual = ROLE_MANUALS[selectedRole] || ROLE_MANUALS.WRITER;
  const ActiveRoleIcon = activeManual.icon;

  // Determine which role pills to display in role selector
  const visibleRoles = useMemo(() => {
    if (isGlobalViewer || showAllRoles) return ROLE_ORDER;
    const own = ROLE_ORDER.filter((r) => assignedRolesSet.has(r));
    return own.length > 0 ? own : [userActiveRole];
  }, [isGlobalViewer, showAllRoles, assignedRolesSet, userActiveRole]);

  const isSearching = Boolean(searchQuery.trim());

  const matchesManualQuery = (fields: (string | null | undefined)[], query: string): boolean => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return true;
    const clean = fields.filter((f): f is string => Boolean(f && f.trim()));
    if (clean.length === 0) return false;
    const joined = clean.join(" ").toLowerCase();
    if (joined.includes(trimmed)) return true;
    const tokens = trimmed.split(/\s+/).filter(Boolean);
    if (tokens.length > 1 && tokens.every((t) => joined.includes(t))) return true;
    return fuzzyMatchAny(clean, query);
  };

  // Filter manual sections, pages, checklist, pipeline stages, and status tables
  const sectionMatchesQuery = (sec: ManualSection, roleLabel: string, query: string) =>
    matchesManualQuery(
      [
        roleLabel,
        sec.title,
        sec.summary,
        sec.badge,
        sec.quickLink?.label,
        sec.quickLink?.href,
        ...sec.steps.flatMap((s) => [s.title, s.detail]),
        ...(sec.tips || []),
      ],
      query
    );

  const filteredSections = useMemo(() => {
    if (!searchQuery.trim()) return activeManual.sections;
    return activeManual.sections.filter((sec) =>
      sectionMatchesQuery(sec, activeManual.label, searchQuery)
    );
  }, [activeManual.sections, activeManual.label, searchQuery]);

  const otherRoleSectionMatches = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const results: Array<{ role: RoleManualData; section: ManualSection }> = [];
    for (const rKey of ROLE_ORDER) {
      if (rKey === selectedRole) continue;
      const roleData = ROLE_MANUALS[rKey];
      if (!roleData) continue;
      for (const sec of roleData.sections) {
        if (sectionMatchesQuery(sec, roleData.label, searchQuery)) {
          results.push({ role: roleData, section: sec });
        }
      }
    }
    return results;
  }, [selectedRole, searchQuery]);

  const filteredAccessiblePages = useMemo(() => {
    if (!searchQuery.trim()) return activeManual.accessiblePages;
    return activeManual.accessiblePages.filter((pg) =>
      matchesManualQuery([pg.label, pg.href, pg.note], searchQuery)
    );
  }, [activeManual.accessiblePages, searchQuery]);

  const filteredChecklist = useMemo(() => {
    if (!searchQuery.trim()) return activeManual.dailyChecklist;
    return activeManual.dailyChecklist.filter((item) =>
      matchesManualQuery([item], searchQuery)
    );
  }, [activeManual.dailyChecklist, searchQuery]);

  const filteredPipelineStages = useMemo(() => {
    if (!searchQuery.trim()) return PIPELINE_STAGES;
    return PIPELINE_STAGES.filter((stage) =>
      matchesManualQuery([stage.step, stage.title, stage.owner, stage.desc], searchQuery)
    );
  }, [searchQuery]);

  const filteredArticleStatuses = useMemo(() => {
    if (!searchQuery.trim()) return ARTICLE_STATUS_DOCS;
    return ARTICLE_STATUS_DOCS.filter((s) =>
      matchesManualQuery([s.status, s.meaning], searchQuery)
    );
  }, [searchQuery]);

  const filteredLinkStatuses = useMemo(() => {
    if (!searchQuery.trim()) return LINK_STATUS_DOCS;
    return LINK_STATUS_DOCS.filter((s) =>
      matchesManualQuery([s.status, s.meaning], searchQuery)
    );
  }, [searchQuery]);

  const matchesOverview = useMemo(() => {
    if (!searchQuery.trim()) return true;
    return (
      matchesManualQuery([activeManual.label, activeManual.tagline, activeManual.overview], searchQuery) ||
      filteredAccessiblePages.length > 0
    );
  }, [activeManual.label, activeManual.tagline, activeManual.overview, filteredAccessiblePages.length, searchQuery]);

  const matchesShortcuts = useMemo(() => {
    if (!searchQuery.trim()) return true;
    return matchesManualQuery(
      [
        "Smart Search Elasticsearch Fuse.js Ctrl+K Win+K Cmd+K Esc",
        "Workspace Role Switcher Sidebar multi-role",
        "Quick Navigation Preferences Ctrl+P Cmd+P Settings Dark Light theme alert sounds",
      ],
      searchQuery
    );
  }, [searchQuery]);

  const totalSearchMatches =
    filteredSections.length +
    otherRoleSectionMatches.length +
    filteredAccessiblePages.length +
    filteredChecklist.length +
    filteredPipelineStages.length +
    filteredArticleStatuses.length +
    filteredLinkStatuses.length +
    (matchesShortcuts && isSearching ? 1 : 0);

  const toggleSection = (id: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? true),
    }));
  };

  const renderSectionCard = (
    sec: ManualSection,
    opts?: { keyPrefix?: string; roleMeta?: RoleManualData }
  ) => {
    const key = opts?.keyPrefix ? `${opts.keyPrefix}-${sec.id}` : sec.id;
    const isOpen = isSearching ? true : (expandedSections[sec.id] ?? true);
    const RoleIcon = opts?.roleMeta?.icon;
    return (
      <div
        key={key}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 shadow-xs overflow-hidden"
      >
        <div
          onClick={() => toggleSection(sec.id)}
          className="p-4 sm:p-5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition select-none"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {opts?.roleMeta && RoleIcon && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedRole(opts.roleMeta!.key);
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border cursor-pointer hover:opacity-85 transition ${opts.roleMeta.badgeClass}`}
                  title={`Switch to ${opts.roleMeta.label} Guide`}
                >
                  <RoleIcon className="w-3 h-3" />
                  <span>{opts.roleMeta.label}</span>
                </button>
              )}
              <h4 className="text-sm sm:text-base font-extrabold text-[#4A4A4A] dark:text-white">
                {sec.title}
              </h4>
              {sec.badge && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-[#6D8196]/15 text-[#3D4F61] dark:text-sky-300 border border-[#6D8196]/25">
                  {sec.badge}
                </span>
              )}
            </div>
            <p className="text-xs text-[#737373] dark:text-slate-400">{sec.summary}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {sec.quickLink && (
              <Link
                href={sec.quickLink.href}
                onClick={(e) => e.stopPropagation()}
                className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#6D8196]/10 hover:bg-[#6D8196]/20 text-[#3D4F61] dark:text-sky-300 text-xs font-bold transition"
              >
                <span>{sec.quickLink.label}</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            )}
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
              {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </div>
          </div>
        </div>

        {isOpen && (
          <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              {sec.steps.map((st, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-1"
                >
                  <h5 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                    {st.title}
                  </h5>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {st.detail}
                  </p>
                </div>
              ))}
            </div>

            {sec.tips && sec.tips.length > 0 && (
              <div className="p-3.5 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-900/50 space-y-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-300 block">
                  Helpful Tips
                </span>
                <ul className="space-y-1 text-xs text-blue-800 dark:text-blue-200">
                  {sec.tips.map((tip, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* ─── TOP HEADER + ROLE SELECTOR + MANUAL SEARCH ─────────────────── */}
      <div className={`bg-gradient-to-br ${activeManual.accentBg} bg-white dark:bg-slate-900 rounded-2xl border p-5 sm:p-6 shadow-xs space-y-5`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#6D8196]/15 dark:bg-[#6D8196]/30 text-[#3D4F61] dark:text-sky-300 border border-[#6D8196]/25 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-[#4A4A4A] dark:text-white tracking-tight">
                  Article Flow User Manual
                </h2>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${activeManual.badgeClass}`}>
                  <ActiveRoleIcon className="w-3 h-3" />
                  {activeManual.label} Guide
                </span>
                {selectedRole === userActiveRole && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                    Your Active Role
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-[#737373] dark:text-slate-400 font-medium">
                {activeManual.tagline}
              </p>
            </div>
          </div>

          <div className="w-full lg:w-72 shrink-0">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search manual, workflow, status..."
              className="relative"
              inputClassName="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6D8196]/30"
            />
          </div>
        </div>

        {/* Role Manual Switcher Pills */}
        <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mr-1">
              Role Guide:
            </span>
            {visibleRoles.map((rKey) => {
              const meta = ROLE_MANUALS[rKey];
              const RIcon = meta.icon;
              const isSelected = selectedRole === rKey;
              const isOwn = rKey === userActiveRole;
              return (
                <button
                  key={rKey}
                  type="button"
                  onClick={() => setSelectedRole(rKey)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    isSelected
                      ? "bg-[#6D8196] text-white border-[#6D8196] shadow-2xs"
                      : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#6D8196]"
                  }`}
                >
                  <RIcon className="w-3.5 h-3.5" />
                  <span>{meta.label}</span>
                  {isOwn && (
                    <span
                      className={`text-[9px] px-1 rounded font-extrabold uppercase ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      }`}
                    >
                      You
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {!isGlobalViewer && (
            <button
              type="button"
              onClick={() => setShowAllRoles((v) => !v)}
              className="text-[11px] font-bold text-[#6D8196] dark:text-sky-400 hover:underline cursor-pointer"
            >
              {showAllRoles ? "Show only my role" : "Browse all team role guides"}
            </button>
          )}
        </div>
      </div>

      {/* ─── SEARCH RESULTS BANNER (SHOWN ABOVE THE FOLD WHEN SEARCHING) ── */}
      {isSearching && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#6D8196]/35 dark:border-sky-800/60 px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-extrabold text-[#4A4A4A] dark:text-white">
              Search results for &ldquo;{searchQuery.trim()}&rdquo;:
            </span>
            <span className="px-2 py-0.5 rounded-full font-bold bg-[#6D8196]/15 text-[#3D4F61] dark:text-sky-300">
              {filteredSections.length} in {activeManual.label}
            </span>
            {otherRoleSectionMatches.length > 0 && (
              <span className="px-2 py-0.5 rounded-full font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                {otherRoleSectionMatches.length} in other roles
              </span>
            )}
            {(filteredArticleStatuses.length + filteredLinkStatuses.length) > 0 && (
              <span className="px-2 py-0.5 rounded-full font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                {filteredArticleStatuses.length + filteredLinkStatuses.length} statuses
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="text-xs font-bold text-[#6D8196] dark:text-sky-400 hover:underline cursor-pointer"
          >
            Clear Search
          </button>
        </div>
      )}

      {isSearching && totalSearchMatches === 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
            No manual sections, statuses, or workflows match &ldquo;{searchQuery.trim()}&rdquo;.
          </p>
          <p className="text-xs text-slate-400">
            Try keywords like &ldquo;pending&rdquo;, &ldquo;writer&rdquo;, &ldquo;link&rdquo;, &ldquo;commission&rdquo;, &ldquo;backup&rdquo;, or &ldquo;redo&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="mt-2 inline-flex items-center px-3.5 py-1.5 rounded-xl bg-[#6D8196] text-white text-xs font-bold hover:bg-[#5A6D81] transition cursor-pointer"
          >
            Clear Search
          </button>
        </div>
      )}

      {/* ─── DETAILED ROLE WORKFLOW SECTIONS (PRIORITIZED FIRST WHEN SEARCHING) */}
      {(!isSearching || filteredSections.length > 0 || otherRoleSectionMatches.length > 0) && (
        <div className="space-y-4">
          {(!isSearching || filteredSections.length > 0) && (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#4A4A4A] dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#6D8196]" />
                  <span>Step-by-Step Functions & Workflows ({activeManual.label})</span>
                </h3>
                {isSearching && (
                  <span className="text-xs font-semibold text-slate-500">
                    {filteredSections.length} matching guide section{filteredSections.length !== 1 ? "s" : ""}
                  </span>
                )}
              </div>

              {filteredSections.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    No guide sections match &ldquo;{searchQuery}&rdquo; in {activeManual.label}.
                  </p>
                </div>
              ) : (
                filteredSections.map((sec) => renderSectionCard(sec))
              )}
            </>
          )}

          {isSearching && otherRoleSectionMatches.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#4A4A4A] dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <Users className="w-4 h-4 text-indigo-500" />
                  <span>Matching Guides in Other Roles</span>
                </h3>
                <span className="text-xs font-semibold text-slate-500">
                  {otherRoleSectionMatches.length} match{otherRoleSectionMatches.length !== 1 ? "es" : ""}
                </span>
              </div>
              <div className="space-y-3">
                {otherRoleSectionMatches.map(({ role, section }) =>
                  renderSectionCard(section, { keyPrefix: role.key, roleMeta: role })
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── ROLE OVERVIEW & DAILY CHECKLIST ───────────────────────────── */}
      {(!isSearching || matchesOverview || filteredChecklist.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {(!isSearching || matchesOverview) && (
            <div className={`${!isSearching || filteredChecklist.length > 0 ? "lg:col-span-2" : "lg:col-span-3"} bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4`}>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#6D8196]" />
                <h3 className="text-sm font-bold text-[#4A4A4A] dark:text-white uppercase tracking-wider">
                  Role Responsibilities & Access
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-[#5A5A5A] dark:text-slate-300 leading-relaxed">
                {activeManual.overview}
              </p>

              {filteredAccessiblePages.length > 0 && (
                <div className="pt-2">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-2.5">
                    Pages Available for {activeManual.label}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {filteredAccessiblePages.map((pg) => (
                      <Link
                        key={pg.href + pg.label}
                        href={pg.href}
                        className="p-3 rounded-xl bg-[#FAF9F5] dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 hover:border-[#6D8196] transition group flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-[#6D8196] dark:group-hover:text-sky-400 block">
                            {pg.label}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug block mt-0.5">
                            {pg.note}
                          </span>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#6D8196] shrink-0 mt-0.5" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Daily Checklist */}
          {(!isSearching || filteredChecklist.length > 0) && (
            <div className={`${!isSearching || matchesOverview ? "" : "lg:col-span-3"} bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4`}>
              <div className="flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-[#4A4A4A] dark:text-white uppercase tracking-wider">
                  Daily Quick Checklist
                </h3>
              </div>
              <ul className="space-y-2.5">
                {filteredChecklist.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed"
                  >
                    <span className="w-5 h-5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-[10px] font-extrabold shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* ─── END-TO-END WORKFLOW PIPELINE ──────────────────────────────── */}
      {(!isSearching || filteredPipelineStages.length > 0) && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Workflow className="w-4 h-4 text-[#6D8196]" />
              <h3 className="text-sm font-bold text-[#4A4A4A] dark:text-white uppercase tracking-wider">
                End-to-End Platform Workflow
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-slate-400">
              Stages involving <strong className="text-[#6D8196] dark:text-sky-400">{activeManual.label}</strong> are highlighted
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {filteredPipelineStages.map((stage, idx) => {
              const isRoleInvolved = stage.roles.includes(selectedRole);
              return (
                <div
                  key={stage.step}
                  className={`relative p-3.5 rounded-2xl border transition flex flex-col justify-between gap-2 ${
                    isRoleInvolved
                      ? `${stage.color} ring-2 ring-[#6D8196]/25 shadow-2xs`
                      : "bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 text-slate-500 dark:text-slate-400 opacity-75"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <span className="text-[10px] font-black uppercase tracking-widest opacity-75">
                        Stage {stage.step}
                      </span>
                      {isRoleInvolved && (
                        <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded bg-white/70 dark:bg-slate-900/70 uppercase">
                          Active
                        </span>
                      )}
                    </div>
                    <h4 className="text-xs font-extrabold leading-snug">{stage.title}</h4>
                    <p className="text-[11px] opacity-85 mt-1 leading-relaxed">{stage.desc}</p>
                  </div>
                  <div className="pt-2 border-t border-current/10 flex items-center justify-between text-[10px] font-bold">
                    <span className="truncate">{stage.owner}</span>
                    {idx < filteredPipelineStages.length - 1 && (
                      <ArrowRight className="w-3 h-3 hidden md:block shrink-0 opacity-60" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── STATUS REFERENCE TABLES ───────────────────────────────────── */}
      {(!isSearching || filteredArticleStatuses.length > 0 || filteredLinkStatuses.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {(!isSearching || filteredArticleStatuses.length > 0) && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#6D8196]" />
                <h3 className="text-sm font-bold text-[#4A4A4A] dark:text-white uppercase tracking-wider">
                  Article Status Reference
                </h3>
              </div>
              <div className="space-y-2">
                {filteredArticleStatuses.map((item) => (
                  <div
                    key={item.status}
                    className="p-2.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 flex items-start gap-3"
                  >
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 mt-0.5 ${item.color}`}
                    >
                      {item.status}
                    </span>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.meaning}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(!isSearching || filteredLinkStatuses.length > 0) && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-[#4A4A4A] dark:text-white uppercase tracking-wider">
                  Link Status Reference
                </h3>
              </div>
              <div className="space-y-2">
                {filteredLinkStatuses.map((item) => (
                  <div
                    key={item.status}
                    className="p-2.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 flex items-start gap-3"
                  >
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 mt-0.5 ${item.color}`}
                    >
                      {item.status}
                    </span>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.meaning}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── PLATFORM ESSENTIALS, SEARCH & KEYBOARD SHORTCUTS ──────────── */}
      {matchesShortcuts && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-[#CBCBCB]/60 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[#6D8196]" />
            <h3 className="text-sm font-bold text-[#4A4A4A] dark:text-white uppercase tracking-wider">
              Search, Workspace Switching & Shortcuts
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-1">
              <span className="font-extrabold text-slate-800 dark:text-slate-100 block">
                Smart Search (Elasticsearch + Fuse.js)
              </span>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Short queries (1–4 chars) match prefixes/acronyms precisely; 5+ char queries support fuzzy typo tolerance. Press <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-mono text-[10px]">Ctrl + K</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-mono text-[10px]">Win + K</kbd> (<kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-mono text-[10px]">⌘ + K</kbd>) to jump directly to any search box, and <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-mono text-[10px]">Esc</kbd> inside any search box to clear it.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-1">
              <span className="font-extrabold text-slate-800 dark:text-slate-100 block">
                Workspace Role Switcher
              </span>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                If an Admin granted you site-specific roles (e.g., Writer on one site and Linker on another), switch active views anytime using the workspace switcher in the Sidebar.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#FAF9F5] dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 space-y-1">
              <span className="font-extrabold text-slate-800 dark:text-slate-100 block">
                Quick Navigation & Preferences
              </span>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Press <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-mono text-[10px]">Ctrl + P</kbd> / <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-mono text-[10px]">Cmd + P</kbd> to jump to Settings. Customize Dark/Light theme, alert sounds, and landing page across tabs above.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
