"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useSession } from "next-auth/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Bell,
  BookOpen,
  ChevronRight,
  Cloud,
  FileSpreadsheet,
  Key,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  Sliders,
  Sun,
  User,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useTheme } from "@/context/ThemeContext";
import { showAppNotification } from "@/lib/browserNotification";
import { validateUserName } from "@/lib/user-validation";
import {
  SETTINGS_GROUPS,
  SettingsTabId,
  filterSettingsSections,
  getAuthorizedSections,
  resolveTabFromParam,
} from "@/lib/settingsConfig";
import LoadingScreen from "@/components/LoadingScreen";
import ProfileSection, {
  ProfileUserSiteAccess,
} from "@/components/settings/ProfileSection";
import AppearanceSection from "@/components/settings/AppearanceSection";
import NotificationsSection from "@/components/settings/NotificationsSection";
import WorkspaceSection from "@/components/settings/WorkspaceSection";
import SecuritySection from "@/components/settings/SecuritySection";

function SectionSkeleton() {
  return (
    <div className="bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl p-6 space-y-4 animate-pulse">
      <div className="h-5 w-48 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="h-4 w-2/3 rounded bg-slate-100 dark:bg-slate-800/70" />
      <div className="h-28 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
    </div>
  );
}

const ChatAppearancePanel = dynamic(
  () => import("@/components/chat/ChatAppearancePanel"),
  { loading: () => <SectionSkeleton />, ssr: false }
);
const UserManualTab = dynamic(() => import("@/components/UserManualTab"), {
  loading: () => <SectionSkeleton />,
  ssr: false,
});
const GoogleDriveBackupSettings = dynamic(
  () => import("@/components/GoogleDriveBackupSettings"),
  { loading: () => <SectionSkeleton />, ssr: false }
);
const CommissionPasswordSettings = dynamic(
  () => import("@/components/CommissionPasswordSettings"),
  { loading: () => <SectionSkeleton />, ssr: false }
);
const MergedSheetImportSettings = dynamic(
  () => import("@/components/MergedSheetImportSettings"),
  { loading: () => <SectionSkeleton />, ssr: false }
);
const MissingLinkerImportSettings = dynamic(
  () => import("@/components/MissingLinkerImportSettings"),
  { loading: () => <SectionSkeleton />, ssr: false }
);

function SectionIcon({
  id,
  className,
}: {
  id: SettingsTabId;
  className?: string;
}) {
  switch (id) {
    case "profile":
      return <User className={className} />;
    case "appearance":
      return <Palette className={className} />;
    case "chat-appearance":
      return <MessageSquare className={className} />;
    case "notifications":
      return <Bell className={className} />;
    case "workspace":
      return <Sliders className={className} />;
    case "security":
      return <Shield className={className} />;
    case "manual":
      return <BookOpen className={className} />;
    case "backup":
      return <Cloud className={className} />;
    case "commission-password":
      return <Key className={className} />;
    case "import-sheet":
      return <FileSpreadsheet className={className} />;
  }
}

interface NotifSnapshot {
  soundEnabled: boolean;
  soundVolume: number;
  toastEnabled: boolean;
  desktopEnabled: boolean;
  notifArticleStatus: boolean;
  notifLinkIssues: boolean;
  notifProductAdded: boolean;
  notifAnnouncements: boolean;
}

interface WorkspaceSnapshot {
  defaultLandingPage: string;
  tableDensity: "cozy" | "compact";
  autoRefreshInterval: string;
}

function readInitialNotifs(): NotifSnapshot {
  if (typeof window === "undefined") {
    return {
      soundEnabled: true,
      soundVolume: 80,
      toastEnabled: true,
      desktopEnabled: false,
      notifArticleStatus: true,
      notifLinkIssues: true,
      notifProductAdded: true,
      notifAnnouncements: true,
    };
  }
  const vol = localStorage.getItem("notif_sound_volume");
  return {
    soundEnabled: localStorage.getItem("notif_sound_enabled") !== "false",
    soundVolume: vol !== null ? Math.round(parseFloat(vol) * 100) : 80,
    toastEnabled: localStorage.getItem("notif_toast_enabled") !== "false",
    desktopEnabled: localStorage.getItem("notif_desktop_enabled") === "true",
    notifArticleStatus: localStorage.getItem("notif_sub_articles") !== "false",
    notifLinkIssues: localStorage.getItem("notif_sub_links") !== "false",
    notifProductAdded: localStorage.getItem("notif_sub_products") !== "false",
    notifAnnouncements: localStorage.getItem("notif_sub_broadcasts") !== "false",
  };
}

function readInitialWorkspace(): WorkspaceSnapshot {
  if (typeof window === "undefined") {
    return {
      defaultLandingPage: "/",
      tableDensity: "cozy",
      autoRefreshInterval: "30",
    };
  }
  const rawDensity = localStorage.getItem("pref_table_density");
  return {
    defaultLandingPage: localStorage.getItem("pref_default_landing") || "/",
    tableDensity: rawDensity === "compact" ? "compact" : "cozy",
    autoRefreshInterval: localStorage.getItem("pref_auto_refresh") || "30",
  };
}

export default function SettingsPage() {
  const { data: session, update } = useSession();
  const { resolvedTheme, toggleTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();

  const userRole = session?.user?.role || "WRITER";
  const authorizedSections = useMemo(
    () => getAuthorizedSections(userRole),
    [userRole]
  );

  const [activeTab, setActiveTab] = useState<SettingsTabId>(() => {
    if (typeof window === "undefined") return "profile";
    const p = new URLSearchParams(window.location.search);
    return resolveTabFromParam(p.get("tab"), undefined);
  });
  const [importSubTab, setImportSubTab] = useState<"merged" | "missing-linkers">("merged");
  const [navSearch, setNavSearch] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const navSearchRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Enforce permission boundary when session role loads
  const effectiveTab = authorizedSections.some((s) => s.id === activeTab)
    ? activeTab
    : "profile";

  const selectTab = useCallback((next: SettingsTabId) => {
    setActiveTab(next);
    setMobileNavOpen(false);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.replaceState(null, "", url.toString());
    }
  }, []);

  // Reconcile initial URL tab once session role is known
  const [roleReconciled, setRoleReconciled] = useState(false);
  if (session?.user?.role && !roleReconciled) {
    setRoleReconciled(true);
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search);
      const resolved = resolveTabFromParam(p.get("tab"), session.user.role);
      if (resolved !== activeTab) {
        setActiveTab(resolved);
      }
    }
  }

  useEffect(() => {
    const handleSwitchTab = (e: Event) => {
      const nextTab = (e as CustomEvent).detail;
      if (typeof nextTab === "string") {
        const resolved = resolveTabFromParam(nextTab, session?.user?.role);
        selectTab(resolved);
      }
    };
    window.addEventListener("settings:switch-tab", handleSwitchTab);
    return () => window.removeEventListener("settings:switch-tab", handleSwitchTab);
  }, [session?.user?.role, selectTab]);

  // Slash (/) focuses "Find a setting" outside text entry; Escape closes mobile drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "/" && !isEditing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        navSearchRef.current?.focus();
        return;
      }

      if (e.key === "Escape" && mobileNavOpen) {
        e.preventDefault();
        setMobileNavOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileNavOpen]);

  // ── Profile State ──
  const [loading, setLoading] = useState(true);
  const [userMeta, setUserMeta] = useState<{
    role?: string;
    isApproved?: boolean;
    siteAccess?: ProfileUserSiteAccess[];
    googlePhotoUrl?: string | null;
  }>({});
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [initialProfile, setInitialProfile] = useState({ name: "", image: "" });
  const [nameError, setNameError] = useState<string | null>(null);

  // ── Notification State ──
  const [notifs, setNotifs] = useState<NotifSnapshot>(readInitialNotifs);
  const [initialNotifs, setInitialNotifs] = useState<NotifSnapshot>(readInitialNotifs);
  const [desktopPermission, setDesktopPermission] = useState<
    NotificationPermission | "unavailable"
  >(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unavailable";
    return Notification.permission;
  });

  // ── Workspace State ──
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>(readInitialWorkspace);
  const [initialWorkspace, setInitialWorkspace] =
    useState<WorkspaceSnapshot>(readInitialWorkspace);

  const [saving, setSaving] = useState(false);

  // Fetch user profile from API
  useEffect(() => {
    if (!session?.user?.id) return;
    let cancelled = false;

    fetch(`/api/users/${session.user.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((user) => {
        if (cancelled) return;
        if (user) {
          const loadedName = user.name || session.user?.name || "";
          const loadedEmail = user.email || session.user?.email || "";
          const loadedImage = user.image || "";
          setName(loadedName);
          setEmail(loadedEmail);
          setImageUrl(loadedImage);
          setInitialProfile({ name: loadedName, image: loadedImage });
          setUserMeta({
            role: user.role,
            isApproved: user.isApproved !== false,
            siteAccess: Array.isArray(user.siteAccess) ? user.siteAccess : [],
            googlePhotoUrl: session.user?.image || null,
          });
        } else {
          const fallbackName = session.user?.name || "";
          const fallbackEmail = session.user?.email || "";
          setName(fallbackName);
          setEmail(fallbackEmail);
          setInitialProfile({ name: fallbackName, image: "" });
        }
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.user?.id, session?.user?.name, session?.user?.email, session?.user?.image]);

  // Dirty flags
  const hasProfileChanges =
    name.trim() !== initialProfile.name.trim() ||
    (imageUrl.trim() || "") !== (initialProfile.image.trim() || "");

  const hasNotifChanges =
    notifs.soundEnabled !== initialNotifs.soundEnabled ||
    notifs.soundVolume !== initialNotifs.soundVolume ||
    notifs.toastEnabled !== initialNotifs.toastEnabled ||
    notifs.desktopEnabled !== initialNotifs.desktopEnabled ||
    notifs.notifArticleStatus !== initialNotifs.notifArticleStatus ||
    notifs.notifLinkIssues !== initialNotifs.notifLinkIssues ||
    notifs.notifProductAdded !== initialNotifs.notifProductAdded ||
    notifs.notifAnnouncements !== initialNotifs.notifAnnouncements;

  const hasWorkspaceChanges =
    workspace.defaultLandingPage !== initialWorkspace.defaultLandingPage ||
    workspace.tableDensity !== initialWorkspace.tableDensity ||
    workspace.autoRefreshInterval !== initialWorkspace.autoRefreshInterval;

  const dirtySections = useMemo(() => {
    const list: string[] = [];
    if (hasProfileChanges) list.push("Profile & identity");
    if (hasNotifChanges) list.push("Notifications");
    if (hasWorkspaceChanges) list.push("Workspace & display");
    return list;
  }, [hasProfileChanges, hasNotifChanges, hasWorkspaceChanges]);

  // Warn before closing tab with unsaved changes
  useEffect(() => {
    if (dirtySections.length === 0) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirtySections.length]);

  const handleDiscardAll = () => {
    setName(initialProfile.name);
    setImageUrl(initialProfile.image);
    setNameError(null);
    setNotifs(initialNotifs);
    setWorkspace(initialWorkspace);
    toast.success("Unsaved changes discarded");
  };

  const handleSaveAll = async () => {
    if (saving || dirtySections.length === 0) return;

    // Validate Profile first if dirty
    if (hasProfileChanges) {
      const trimmedName = name.trim();
      const validation = validateUserName(trimmedName);
      if (!validation.isValid) {
        const msg = validation.error || "Please enter a valid display name.";
        setNameError(msg);
        if (effectiveTab !== "profile") {
          selectTab("profile");
        }
        requestAnimationFrame(() => {
          nameInputRef.current?.focus();
        });
        toast.error(msg);
        return;
      }
      setNameError(null);
    }

    setSaving(true);
    const savedLabels: string[] = [];
    const failedLabels: string[] = [];

    // 1. Save Profile (server-persisted)
    if (hasProfileChanges && session?.user?.id) {
      try {
        const res = await fetch(`/api/users/${session.user.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            image: imageUrl.trim() || null,
          }),
        });
        if (res.ok) {
          const updatedUser = await res.json().catch(() => null);
          const savedName = updatedUser?.name || name.trim();
          const savedImage =
            updatedUser?.image !== undefined
              ? updatedUser.image || ""
              : imageUrl.trim();
          setName(savedName);
          setImageUrl(savedImage);
          setInitialProfile({ name: savedName, image: savedImage });
          window.dispatchEvent(
            new CustomEvent("user-profile-updated", {
              detail: { name: savedName, image: savedImage || null },
            })
          );
          if (update) {
            await update({ name: savedName, image: savedImage || null }).catch(() => {});
          }
          savedLabels.push("Profile & identity");
        } else {
          failedLabels.push("Profile & identity");
        }
      } catch {
        failedLabels.push("Profile & identity");
      }
    }

    // 2. Save Notifications (localStorage)
    if (hasNotifChanges) {
      try {
        localStorage.setItem("notif_sound_enabled", notifs.soundEnabled ? "true" : "false");
        localStorage.setItem("notif_sound_volume", (notifs.soundVolume / 100).toFixed(2));
        localStorage.setItem("notif_toast_enabled", notifs.toastEnabled ? "true" : "false");
        localStorage.setItem("notif_desktop_enabled", notifs.desktopEnabled ? "true" : "false");
        localStorage.setItem("notif_sub_articles", notifs.notifArticleStatus ? "true" : "false");
        localStorage.setItem("notif_sub_links", notifs.notifLinkIssues ? "true" : "false");
        localStorage.setItem("notif_sub_products", notifs.notifProductAdded ? "true" : "false");
        localStorage.setItem("notif_sub_broadcasts", notifs.notifAnnouncements ? "true" : "false");
        setInitialNotifs(notifs);
        savedLabels.push("Notifications");
      } catch {
        failedLabels.push("Notifications");
      }
    }

    // 3. Save Workspace (localStorage)
    if (hasWorkspaceChanges) {
      try {
        localStorage.setItem("pref_default_landing", workspace.defaultLandingPage);
        localStorage.setItem("pref_table_density", workspace.tableDensity);
        localStorage.setItem("pref_auto_refresh", workspace.autoRefreshInterval);
        setInitialWorkspace(workspace);
        savedLabels.push("Workspace & display");
      } catch {
        failedLabels.push("Workspace & display");
      }
    }

    setSaving(false);

    if (failedLabels.length > 0 && savedLabels.length > 0) {
      toast.error(`Saved ${savedLabels.join(", ")}, but failed to save ${failedLabels.join(", ")}.`);
    } else if (failedLabels.length > 0) {
      toast.error(`Failed to save ${failedLabels.join(", ")}. Please retry.`);
    } else if (savedLabels.length > 0) {
      toast.success(`Saved ${savedLabels.join(", ")}`);
    }
  };

  const requestDesktopPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setDesktopPermission("unavailable");
      toast.error("Desktop notifications are unavailable in this browser.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setDesktopPermission(permission);
      if (permission === "granted") {
        setNotifs((prev) => ({ ...prev, desktopEnabled: true }));
        localStorage.setItem("notif_desktop_enabled", "true");
        showAppNotification("Notifications Enabled", {
          body: "You will now receive desktop alerts for important events.",
          url: "/notifications",
        });
        toast.success("Desktop notifications allowed");
      } else {
        setNotifs((prev) => ({ ...prev, desktopEnabled: false }));
        localStorage.setItem("notif_desktop_enabled", "false");
        toast.error("Browser notification permission was not granted.");
      }
    } catch {
      toast.error("Unable to request browser permission.");
    }
  };

  const filteredSections = useMemo(
    () => filterSettingsSections(authorizedSections, navSearch),
    [authorizedSections, navSearch]
  );

  const activeSectionMeta =
    authorizedSections.find((s) => s.id === effectiveTab) || authorizedSections[0];

  const effectiveRole = userMeta.role || userRole;
  const initials = name
    ? name
        .split(/\s+/)
        .filter(Boolean)
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "U";

  if (loading) {
    return <LoadingScreen />;
  }

  const renderNavContent = () => (
    <div className="flex flex-col h-full">
      {/* Find a setting */}
      <div className="p-3 border-b border-[#E0E4EF] dark:border-[#31384C]">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="w-3.5 h-3.5 text-[#5B657D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            ref={navSearchRef}
            type="text"
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && filteredSections.length > 0) {
                e.preventDefault();
                selectTab(filteredSections[0].id);
              } else if (e.key === "Escape") {
                e.preventDefault();
                if (navSearch) {
                  setNavSearch("");
                } else if (mobileNavOpen) {
                  setMobileNavOpen(false);
                }
              }
            }}
            aria-label="Find a setting"
            placeholder="Find a setting…"
            className="w-full h-9 pl-8 pr-8 text-xs rounded-xl bg-[#F6F7FB] dark:bg-[#10121B] border border-[#E0E4EF] dark:border-[#31384C] text-[#171C31] dark:text-[#F3F4FC] placeholder:text-[#5B657D] focus:outline-none focus:border-[#4E54D8] focus:ring-2 focus:ring-[#4E54D8]/20"
          />
          {navSearch ? (
            <button
              type="button"
              onClick={() => setNavSearch("")}
              aria-label="Clear settings search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#5B657D] hover:text-[#171C31] dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold text-[#5B657D] bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
              /
            </kbd>
          )}
        </div>
      </div>

      {/* Grouped Navigation */}
      <nav
        aria-label="Settings sections"
        className="flex-1 overflow-y-auto p-3 space-y-5"
      >
        {filteredSections.length === 0 ? (
          <div className="px-3 py-6 text-center space-y-2">
            <p className="text-xs text-[#5B657D] dark:text-slate-400">
              No settings match &ldquo;{navSearch}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => setNavSearch("")}
              className="text-xs font-semibold text-[#4E54D8] dark:text-indigo-400 cursor-pointer"
            >
              Clear search
            </button>
          </div>
        ) : (
          SETTINGS_GROUPS.map((grp) => {
            const items = filteredSections.filter((s) => s.group === grp.id);
            if (items.length === 0) return null;
            return (
              <div key={grp.id} className="space-y-1">
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#5B657D] dark:text-slate-400">
                  {grp.label}
                </div>
                {items.map((item) => {
                  const active = effectiveTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTab(item.id)}
                      aria-current={active ? "page" : undefined}
                      className={`w-full min-h-[40px] px-2.5 py-2 rounded-xl text-[13px] font-medium flex items-center gap-2.5 text-left transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4E54D8] ${
                        active
                          ? "bg-[#4E54D8] text-white shadow-xs font-semibold"
                          : "text-[#171C31] dark:text-[#F3F4FC] hover:bg-[#F6F7FB] dark:hover:bg-[#10121B]/70"
                      }`}
                    >
                      <SectionIcon
                        id={item.id}
                        className={`w-[18px] h-[18px] shrink-0 ${
                          active ? "text-white" : "text-[#5B657D] dark:text-slate-400"
                        }`}
                      />
                      <span className="flex-1 leading-snug">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            );
          })
        )}
      </nav>

      {/* Compact Account Footer */}
      <div className="p-3 border-t border-[#E0E4EF] dark:border-[#31384C] flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-[#F6F7FB] dark:bg-[#10121B] border border-[#E0E4EF] dark:border-[#31384C] flex items-center justify-center text-xs font-bold overflow-hidden shrink-0">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <span>{initials}</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC] truncate">
            {name || "User"}
          </div>
          <div className="text-[11px] text-[#5B657D] dark:text-slate-400 truncate">
            {effectiveRole.replace(/_/g, " ")}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen bg-[#F6F7FB] dark:bg-[#10121B] text-[#171C31] dark:text-[#F3F4FC]"
      suppressHydrationWarning
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-5 sm:py-7">
        <div className="grid grid-cols-1 lg:grid-cols-[272px_minmax(0,1fr)] gap-6 items-start">
          {/* Desktop Secondary Navigation Column */}
          <aside className="hidden lg:block sticky top-6 bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl shadow-2xs max-h-[calc(100dvh-3rem)] overflow-hidden">
            {renderNavContent()}
          </aside>

          {/* Main Reading Column */}
          <main className="min-w-0 max-w-[936px] w-full mx-auto space-y-6 pb-24">
            {/* Slim Breadcrumb Header + Theme Shortcut */}
            <header className="flex items-center justify-between gap-3 pb-4 border-b border-[#E0E4EF] dark:border-[#31384C]">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  aria-label="Open settings menu"
                  className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] flex items-center justify-center text-[#171C31] dark:text-[#F3F4FC] cursor-pointer shrink-0"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="flex items-center gap-1.5 text-xs sm:text-sm text-[#5B657D] dark:text-slate-400 min-w-0">
                  <span className="font-medium">Settings</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-semibold text-[#171C31] dark:text-[#F3F4FC] truncate">
                    {activeSectionMeta?.label}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
                className="min-h-[40px] px-3 rounded-xl bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC] inline-flex items-center gap-2 hover:border-[#4E54D8] transition cursor-pointer shrink-0"
              >
                {resolvedTheme === "dark" ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-[#4E54D8]" />
                )}
                <span className="hidden sm:inline">
                  {resolvedTheme === "dark" ? "Light mode" : "Dark mode"}
                </span>
              </button>
            </header>

            {/* Section Title & Description */}
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-[30px] font-bold tracking-tight text-[#171C31] dark:text-[#F3F4FC]">
                {activeSectionMeta?.label}
              </h1>
              <p className="text-sm sm:text-[15px] text-[#5B657D] dark:text-slate-400">
                {activeSectionMeta?.description}
              </p>
            </div>

            {/* Active Section Content with Smooth 6px Transition */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={effectiveTab}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{
                  duration: prefersReducedMotion ? 0 : 0.2,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                {effectiveTab === "profile" && (
                  <ProfileSection
                    name={name}
                    email={email}
                    imageUrl={imageUrl}
                    googlePhotoUrl={userMeta.googlePhotoUrl}
                    lastSavedImage={initialProfile.image}
                    role={effectiveRole}
                    userId={session?.user?.id}
                    isApproved={userMeta.isApproved}
                    siteAccess={userMeta.siteAccess}
                    nameError={nameError}
                    nameInputRef={nameInputRef}
                    onChangeName={(next) => {
                      setName(next);
                      if (nameError) setNameError(null);
                    }}
                    onChangeImage={setImageUrl}
                  />
                )}

                {effectiveTab === "appearance" && <AppearanceSection />}

                {effectiveTab === "chat-appearance" && (
                  <div className="bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl p-4 sm:p-6 shadow-2xs">
                    <ChatAppearancePanel conversationId={null} embedded={true} />
                  </div>
                )}

                {effectiveTab === "notifications" && (
                  <NotificationsSection
                    soundEnabled={notifs.soundEnabled}
                    soundVolume={notifs.soundVolume}
                    toastEnabled={notifs.toastEnabled}
                    desktopEnabled={notifs.desktopEnabled}
                    desktopPermission={desktopPermission}
                    notifArticleStatus={notifs.notifArticleStatus}
                    notifLinkIssues={notifs.notifLinkIssues}
                    notifProductAdded={notifs.notifProductAdded}
                    notifAnnouncements={notifs.notifAnnouncements}
                    onChangeSoundEnabled={(v) =>
                      setNotifs((p) => ({ ...p, soundEnabled: v }))
                    }
                    onChangeSoundVolume={(v) =>
                      setNotifs((p) => ({ ...p, soundVolume: v }))
                    }
                    onChangeToastEnabled={(v) =>
                      setNotifs((p) => ({ ...p, toastEnabled: v }))
                    }
                    onChangeDesktopEnabled={(v) =>
                      setNotifs((p) => ({ ...p, desktopEnabled: v }))
                    }
                    onRequestDesktopPermission={requestDesktopPermission}
                    onChangeArticleStatus={(v) =>
                      setNotifs((p) => ({ ...p, notifArticleStatus: v }))
                    }
                    onChangeLinkIssues={(v) =>
                      setNotifs((p) => ({ ...p, notifLinkIssues: v }))
                    }
                    onChangeProductAdded={(v) =>
                      setNotifs((p) => ({ ...p, notifProductAdded: v }))
                    }
                    onChangeAnnouncements={(v) =>
                      setNotifs((p) => ({ ...p, notifAnnouncements: v }))
                    }
                  />
                )}

                {effectiveTab === "workspace" && (
                  <WorkspaceSection
                    role={effectiveRole}
                    defaultLandingPage={workspace.defaultLandingPage}
                    tableDensity={workspace.tableDensity}
                    autoRefreshInterval={workspace.autoRefreshInterval}
                    onChangeLandingPage={(v) =>
                      setWorkspace((p) => ({ ...p, defaultLandingPage: v }))
                    }
                    onChangeTableDensity={(v) =>
                      setWorkspace((p) => ({ ...p, tableDensity: v }))
                    }
                    onChangeAutoRefresh={(v) =>
                      setWorkspace((p) => ({ ...p, autoRefreshInterval: v }))
                    }
                  />
                )}

                {effectiveTab === "security" && <SecuritySection email={email} />}

                {effectiveTab === "manual" && <UserManualTab />}

                {effectiveTab === "backup" && userRole === "SUPER_ADMIN" && (
                  <GoogleDriveBackupSettings />
                )}

                {effectiveTab === "commission-password" &&
                  userRole === "SUPER_ADMIN" && <CommissionPasswordSettings />}

                {effectiveTab === "import-sheet" && userRole === "SUPER_ADMIN" && (
                  <div className="space-y-5">
                    <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C]">
                      <button
                        type="button"
                        onClick={() => setImportSubTab("merged")}
                        className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${
                          importSubTab === "merged"
                            ? "bg-[#4E54D8] text-white shadow-xs"
                            : "text-[#5B657D] dark:text-slate-400 hover:text-[#171C31] dark:hover:text-white"
                        }`}
                      >
                        Merged sheet
                      </button>
                      <button
                        type="button"
                        onClick={() => setImportSubTab("missing-linkers")}
                        className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${
                          importSubTab === "missing-linkers"
                            ? "bg-[#4E54D8] text-white shadow-xs"
                            : "text-[#5B657D] dark:text-slate-400 hover:text-[#171C31] dark:hover:text-white"
                        }`}
                      >
                        Import missing linkers
                      </button>
                    </div>
                    {importSubTab === "merged" ? (
                      <MergedSheetImportSettings />
                    ) : (
                      <MissingLinkerImportSettings />
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>

      {/* Mobile Searchable Settings Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-[9980] lg:hidden flex">
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 bg-[#0B1120]/55 backdrop-blur-[4px]"
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Settings navigation"
              initial={prefersReducedMotion ? { opacity: 0 } : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { x: "-100%" }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.26,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="relative z-10 w-[280px] max-w-[85vw] h-full bg-white dark:bg-[#191D2A] border-r border-[#E0E4EF] dark:border-[#31384C] shadow-2xl flex flex-col"
            >
              <div className="px-4 py-3 border-b border-[#E0E4EF] dark:border-[#31384C] flex items-center justify-between">
                <span className="text-sm font-bold text-[#171C31] dark:text-[#F3F4FC]">
                  Settings
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close settings menu"
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#5B657D] hover:text-[#171C31] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 min-h-0">{renderNavContent()}</div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Sticky Change Bar (slides up 8px only when edits exist) */}
      <AnimatePresence>
        {dirtySections.length > 0 && (
          <motion.div
            key="settings-sticky-save-bar"
            role="region"
            aria-label="Unsaved changes"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
            className="fixed bottom-4 left-4 right-4 lg:left-[calc(272px+2rem)] z-[9970] max-w-[936px] mx-auto pb-[env(safe-area-inset-bottom)]"
          >
            <div className="bg-white/95 dark:bg-[#191D2A]/95 backdrop-blur-md border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl px-4 py-3 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                <div className="text-xs sm:text-sm min-w-0">
                  <span className="font-semibold text-[#171C31] dark:text-[#F3F4FC]">
                    Unsaved changes
                  </span>
                  <span className="text-[#5B657D] dark:text-slate-400 ml-1.5 truncate">
                    ({dirtySections.join(", ")})
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDiscardAll}
                  disabled={saving}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[#E0E4EF] dark:border-[#31384C] bg-[#F6F7FB] dark:bg-[#10121B] text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC] hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Discard
                </button>
                <button
                  type="button"
                  onClick={handleSaveAll}
                  disabled={saving}
                  className="min-h-[40px] px-4 rounded-xl bg-[#4E54D8] hover:bg-[#3F45C4] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{saving ? "Saving…" : "Save changes"}</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
