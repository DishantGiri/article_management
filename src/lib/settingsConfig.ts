export type SettingsTabId =
  | "profile"
  | "appearance"
  | "chat-appearance"
  | "notifications"
  | "workspace"
  | "security"
  | "manual"
  | "backup"
  | "commission-password"
  | "import-sheet";

export type SettingsGroupId = "personal" | "workspace" | "administration";

export interface SettingsSectionDef {
  id: SettingsTabId;
  group: SettingsGroupId;
  label: string;
  description: string;
  keywords: string[];
  superAdminOnly?: boolean;
}

export const SETTINGS_GROUPS: { id: SettingsGroupId; label: string }[] = [
  { id: "personal", label: "Personal" },
  { id: "workspace", label: "Workspace" },
  { id: "administration", label: "Administration" },
];

export const SETTINGS_SECTIONS: SettingsSectionDef[] = [
  {
    id: "profile",
    group: "personal",
    label: "Profile & identity",
    description: "Manage your display name, profile photo, and account access details.",
    keywords: [
      "profile",
      "identity",
      "name",
      "display name",
      "email",
      "avatar",
      "photo",
      "role",
      "permissions",
      "account",
    ],
  },
  {
    id: "appearance",
    group: "personal",
    label: "Appearance",
    description: "Choose light, dark, or system theme preferences across ArticleFlow.",
    keywords: ["appearance", "theme", "dark", "light", "system", "contrast", "mode"],
  },
  {
    id: "chat-appearance",
    group: "personal",
    label: "Chat appearance",
    description: "Personalize your private chat wallpapers, colors, and linked devices.",
    keywords: [
      "chat",
      "wallpaper",
      "wallpapers",
      "background",
      "bubble",
      "linked devices",
      "devices",
      "encryption",
      "photos",
    ],
  },
  {
    id: "notifications",
    group: "personal",
    label: "Notifications",
    description: "Control sound chimes, live toast banners, desktop alerts, and event types.",
    keywords: [
      "notifications",
      "sound",
      "chime",
      "volume",
      "toast",
      "banner",
      "desktop",
      "push",
      "alerts",
    ],
  },
  {
    id: "workspace",
    group: "workspace",
    label: "Workspace & display",
    description: "Configure your start page, table density, and live polling interval.",
    keywords: [
      "workspace",
      "display",
      "start page",
      "landing",
      "density",
      "cozy",
      "compact",
      "refresh",
      "polling",
    ],
  },
  {
    id: "security",
    group: "workspace",
    label: "Security",
    description: "Inspect your active authentication provider, connection state, and session.",
    keywords: ["security", "session", "sign out", "logout", "oauth", "google", "device", "jwt"],
  },
  {
    id: "manual",
    group: "workspace",
    label: "User manual",
    description: "Browse role-specific workflows, shortcuts, and step-by-step guides.",
    keywords: ["manual", "guide", "help", "documentation", "shortcuts", "workflow", "roles"],
  },
  {
    id: "backup",
    group: "administration",
    label: "Drive & backups",
    description: "Manage Google Drive sync, automated schedules, snapshots, and restores.",
    keywords: [
      "backup",
      "backups",
      "drive",
      "google drive",
      "restore",
      "snapshot",
      "schedule",
      "hourly",
      "daily",
    ],
    superAdminOnly: true,
  },
  {
    id: "commission-password",
    group: "administration",
    label: "Commissions password",
    description: "Protect User Commissions and Commission Settings with an admin gate.",
    keywords: ["commission", "commissions", "password", "lock", "gate", "protection"],
    superAdminOnly: true,
  },
  {
    id: "import-sheet",
    group: "administration",
    label: "Sheet import",
    description: "Import merged product spreadsheets or update missing linker assignments.",
    keywords: [
      "import",
      "sheet",
      "excel",
      "xlsx",
      "csv",
      "merged",
      "missing linkers",
      "workbook",
    ],
    superAdminOnly: true,
  },
];

export const PRESET_AVATARS = [
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80",
];

export const ROLE_DESCRIPTIONS: Record<string, string> = {
  SUPER_ADMIN:
    "Complete unrestricted access across user administration, site configurations, backups, and all workflows.",
  ADMIN:
    "Full system administration, product pipeline oversight, user assignments, and team management.",
  TEAM_LEAD:
    "Supervises assigned writers, reviews articles, provides feedback, and oversees quality workflows.",
  LINKER:
    "Manages bridge pages, product links, affiliate verification, and link operations.",
  WRITER:
    "Authors original content, addresses reviewer feedback, and manages assigned articles.",
  PRODUCT_RESEARCHER:
    "Discovers trending products, verifies duplicates, and prepares product entries for publishing sites.",
};

export interface StartPageOption {
  id: string;
  label: string;
  desc: string;
  allowedRoles: string[] | "ALL";
}

export const START_PAGE_OPTIONS: StartPageOption[] = [
  {
    id: "/",
    label: "Main Dashboard",
    desc: "Overview & analytics",
    allowedRoles: "ALL",
  },
  {
    id: "/articles",
    label: "Article Studio",
    desc: "Writing & review queue",
    allowedRoles: ["SUPER_ADMIN", "ADMIN", "TEAM_LEAD", "WRITER"],
  },
  {
    id: "/products",
    label: "Product Catalog",
    desc: "Pipeline register",
    allowedRoles: ["SUPER_ADMIN", "ADMIN", "TEAM_LEAD", "LINKER", "PRODUCT_RESEARCHER"],
  },
  {
    id: "/links",
    label: "Link Operations",
    desc: "Bridge & affiliate links",
    allowedRoles: ["SUPER_ADMIN", "ADMIN", "LINKER"],
  },
  {
    id: "/reports",
    label: "Work Reports",
    desc: "Periodic logs & exports",
    allowedRoles: "ALL",
  },
  {
    id: "/calendar",
    label: "Work Calendar",
    desc: "Daily work history",
    allowedRoles: "ALL",
  },
];

export function getAuthorizedSections(role?: string | null): SettingsSectionDef[] {
  const isSuperAdmin = (role || "").toUpperCase() === "SUPER_ADMIN";
  return SETTINGS_SECTIONS.filter((s) => !s.superAdminOnly || isSuperAdmin);
}

export function filterSettingsSections(
  sections: SettingsSectionDef[],
  query: string
): SettingsSectionDef[] {
  const q = query.trim().toLowerCase();
  if (!q) return sections;
  return sections.filter(
    (s) =>
      s.label.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      s.keywords.some((k) => k.toLowerCase().includes(q))
  );
}

export function resolveTabFromParam(
  rawTab: string | null | undefined,
  role?: string | null
): SettingsTabId {
  if (!rawTab) return "profile";
  const normalized = rawTab.trim().toLowerCase();
  const mapped: SettingsTabId | null =
    normalized === "user-manual" || normalized === "manual"
      ? "manual"
      : normalized === "chat-appearance"
        ? "chat-appearance"
        : normalized === "appearance"
          ? "appearance"
          : normalized === "notifications"
            ? "notifications"
            : normalized === "workspace"
              ? "workspace"
              : normalized === "security"
                ? "security"
                : normalized === "backup"
                  ? "backup"
                  : normalized === "commission-password"
                    ? "commission-password"
                    : normalized === "import-sheet"
                      ? "import-sheet"
                      : normalized === "profile"
                        ? "profile"
                        : null;

  if (!mapped) return "profile";
  const authorized = getAuthorizedSections(role);
  return authorized.some((s) => s.id === mapped) ? mapped : "profile";
}

export function getAuthorizedStartPages(role?: string | null): StartPageOption[] {
  const norm = (role || "").toUpperCase();
  return START_PAGE_OPTIONS.filter(
    (opt) => opt.allowedRoles === "ALL" || opt.allowedRoles.includes(norm)
  );
}
