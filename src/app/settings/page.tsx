/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useSession, signOut } from "next-auth/react";
import { formatShortId } from "@/lib/utils";
import {
  User,
  Mail,
  Bell,
  Volume2,
  VolumeX,
  Volume1,
  Shield,
  Sliders,
  Palette,
  Megaphone,
  CheckCircle2,
  Save,
  RefreshCw,
  Play,
  Lock,
  Monitor,
  Globe,
  Radio,
  FileText,
  Link2,
  Package,
  LogOut,
  Info,
  Sun,
  Moon,
  Cloud,
  Key,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  MessageSquare,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { showAppNotification } from "@/lib/browserNotification";
import CustomSelect from "@/components/CustomSelect";
import LoadingScreen from "@/components/LoadingScreen";
import { useTheme } from "@/context/ThemeContext";
import GoogleDriveBackupSettings from "@/components/GoogleDriveBackupSettings";
import CommissionPasswordSettings from "@/components/CommissionPasswordSettings";
import MergedSheetImportSettings from "@/components/MergedSheetImportSettings";
import MissingLinkerImportSettings from "@/components/MissingLinkerImportSettings";
import UserManualTab from "@/components/UserManualTab";
import ChatAppearancePanel from "@/components/chat/ChatAppearancePanel";
import { validateUserName, filterNameInput, handleNameKeyDown } from "@/lib/user-validation";

const ROLE_COLORS: Record<string, string> = {
  SUPER_ADMIN: "bg-purple-100 text-purple-800 border-purple-200",
  ADMIN: "bg-indigo-100 text-indigo-800 border-indigo-200",
  TEAM_LEAD: "bg-sky-100 text-sky-800 border-sky-200",
  LINKER: "bg-emerald-100 text-emerald-800 border-emerald-200",
  WRITER: "bg-amber-100 text-amber-800 border-amber-200",
};

const ROLE_DESCRIPTIONS: Record<string, string> = {
  SUPER_ADMIN: "Complete unrestricted access across user administration, site configurations, and all workflows.",
  ADMIN: "Full system administration, product pipeline oversight, user assignments, and team management.",
  TEAM_LEAD: "Supervises assigned writers, reviews articles, provides feedback, and oversees quality workflows.",
  LINKER: "Manages bridge pages, product links, affiliate verification, and link operations.",
  WRITER: "Authors original content, addresses reviewer feedback, and manages assigned articles.",
};

const PRESET_AVATARS = [
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150&auto=format&fit=crop&q=80",
  "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80",
];

export default function SettingsPage() {
  const { data: session, update } = useSession();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<"profile" | "appearance" | "chat-appearance" | "notifications" | "workspace" | "security" | "manual" | "backup" | "commission-password" | "import-sheet">("profile");
  const [importSubTab, setImportSubTab] = useState<"merged" | "missing-linkers">("merged");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search);
      if (p.get("tab") === "backup") {
        setActiveTab("backup");
      } else if (p.get("tab") === "commission-password") {
        setActiveTab("commission-password");
      } else if (p.get("tab") === "import-sheet") {
        setActiveTab("import-sheet");
      } else if (p.get("tab") === "manual" || p.get("tab") === "user-manual") {
        setActiveTab("manual");
      } else if (p.get("tab") === "chat-appearance") {
        setActiveTab("chat-appearance");
      }

      const handleSwitchTab = (e: Event) => {
        const nextTab = (e as CustomEvent).detail;
        if (nextTab === "import-sheet") {
          setActiveTab("import-sheet");
        }
      };
      window.addEventListener("settings:switch-tab", handleSwitchTab);
      return () => window.removeEventListener("settings:switch-tab", handleSwitchTab);
    }
  }, []);

  useEffect(() => {
    if (
      session &&
      session.user?.role !== "SUPER_ADMIN" &&
      (activeTab === "backup" || activeTab === "commission-password" || activeTab === "import-sheet")
    ) {
      setActiveTab("profile");
    }
  }, [session, activeTab]);

  // Horizontal scroll navigation for tabs
  const tabsScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkTabScroll = useCallback(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 4);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
  }, []);

  const scrollTabs = (direction: "left" | "right") => {
    if (tabsScrollRef.current) {
      const scrollAmount = 260;
      tabsScrollRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
      setTimeout(checkTabScroll, 280);
    }
  };

  useEffect(() => {
    checkTabScroll();
    const handleResize = () => checkTabScroll();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [checkTabScroll]);

  // Auto scroll active tab into view if needed
  useEffect(() => {
    const el = tabsScrollRef.current;
    if (el) {
      const activeEl = el.querySelector<HTMLElement>('[data-active="true"]');
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
      }
      setTimeout(checkTabScroll, 200);
    }
  }, [activeTab, checkTabScroll]);

  // User Profile
  const [userData, setUserData] = useState<any>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Notification Preferences
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundVolume, setSoundVolume] = useState(80); // 0 - 100
  const [toastEnabled, setToastEnabled] = useState(true);
  const [desktopEnabled, setDesktopEnabled] = useState(false);
  const [desktopPermission, setDesktopPermission] = useState<NotificationPermission>("default");
  const [notifArticleStatus, setNotifArticleStatus] = useState(true);
  const [notifLinkIssues, setNotifLinkIssues] = useState(true);
  const [notifProductAdded, setNotifProductAdded] = useState(true);
  const [notifAnnouncements, setNotifAnnouncements] = useState(true);

  // Workspace Preferences
  const [defaultLandingPage, setDefaultLandingPage] = useState("/");
  const [tableDensity, setTableDensity] = useState<"cozy" | "compact">("cozy");
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<string>("30");

  // Testing sound audio object
  const [isPlayingTestSound, setIsPlayingTestSound] = useState(false);

  // Track initial values to prevent redundant saves and false success notifications
  const [initialProfile, setInitialProfile] = useState<{ name: string; image: string }>({ name: "", image: "" });
  const [initialNotifs, setInitialNotifs] = useState<{
    soundEnabled: boolean;
    soundVolume: number;
    toastEnabled: boolean;
    desktopEnabled: boolean;
    notifArticleStatus: boolean;
    notifLinkIssues: boolean;
    notifProductAdded: boolean;
    notifAnnouncements: boolean;
  } | null>(null);
  const [initialWorkspace, setInitialWorkspace] = useState<{
    defaultLandingPage: string;
    tableDensity: "cozy" | "compact";
    autoRefreshInterval: string;
  } | null>(null);

  // Change detection
  const hasProfileChanges =
    name.trim() !== initialProfile.name.trim() ||
    (imageUrl.trim() || "") !== (initialProfile.image.trim() || "");

  const hasNotifChanges = initialNotifs ? (
    soundEnabled !== initialNotifs.soundEnabled ||
    soundVolume !== initialNotifs.soundVolume ||
    toastEnabled !== initialNotifs.toastEnabled ||
    desktopEnabled !== initialNotifs.desktopEnabled ||
    notifArticleStatus !== initialNotifs.notifArticleStatus ||
    notifLinkIssues !== initialNotifs.notifLinkIssues ||
    notifProductAdded !== initialNotifs.notifProductAdded ||
    notifAnnouncements !== initialNotifs.notifAnnouncements
  ) : false;

  const hasWorkspaceChanges = initialWorkspace ? (
    defaultLandingPage !== initialWorkspace.defaultLandingPage ||
    tableDensity !== initialWorkspace.tableDensity ||
    autoRefreshInterval !== initialWorkspace.autoRefreshInterval
  ) : false;

  // Load preferences from localStorage and database
  useEffect(() => {
    if (typeof window !== "undefined") {
      const sEnabled = localStorage.getItem("notif_sound_enabled") !== "false";
      const vol = localStorage.getItem("notif_sound_volume");
      const sVol = vol !== null ? Math.round(parseFloat(vol) * 100) : 80;
      const tEnabled = localStorage.getItem("notif_toast_enabled") !== "false";
      const dEnabled = localStorage.getItem("notif_desktop_enabled") === "true";
      const nArticles = localStorage.getItem("notif_sub_articles") !== "false";
      const nLinks = localStorage.getItem("notif_sub_links") !== "false";
      const nProducts = localStorage.getItem("notif_sub_products") !== "false";
      const nAnnounce = localStorage.getItem("notif_sub_broadcasts") !== "false";

      setSoundEnabled(sEnabled);
      setSoundVolume(sVol);
      setToastEnabled(tEnabled);
      setDesktopEnabled(dEnabled);
      setNotifArticleStatus(nArticles);
      setNotifLinkIssues(nLinks);
      setNotifProductAdded(nProducts);
      setNotifAnnouncements(nAnnounce);
      setInitialNotifs({
        soundEnabled: sEnabled,
        soundVolume: sVol,
        toastEnabled: tEnabled,
        desktopEnabled: dEnabled,
        notifArticleStatus: nArticles,
        notifLinkIssues: nLinks,
        notifProductAdded: nProducts,
        notifAnnouncements: nAnnounce,
      });

      const dLanding = localStorage.getItem("pref_default_landing") || "/";
      const tDensity = ((localStorage.getItem("pref_table_density") as any) || "cozy") as "cozy" | "compact";
      const aRefresh = localStorage.getItem("pref_auto_refresh") || "30";

      setDefaultLandingPage(dLanding);
      setTableDensity(tDensity);
      setAutoRefreshInterval(aRefresh);
      setInitialWorkspace({
        defaultLandingPage: dLanding,
        tableDensity: tDensity,
        autoRefreshInterval: aRefresh,
      });

      if ("Notification" in window) {
        setDesktopPermission(Notification.permission);
      }
    }
  }, []);

  // Fetch current user data
  useEffect(() => {
    const fetchProfile = async () => {
      if (!session?.user?.id) return;
      try {
        setLoading(true);
        const res = await fetch(`/api/users/${session.user.id}`);
        if (res.ok) {
          const user = await res.json();
          setUserData(user);
          const loadedName = user.name || session.user.name || "";
          const loadedEmail = user.email || session.user.email || "";
          const loadedImage = user.image || "";
          setName(loadedName);
          setEmail(loadedEmail);
          setImageUrl(loadedImage);
          setInitialProfile({
            name: loadedName,
            image: loadedImage,
          });
        } else if (session.user) {
          const fallbackName = session.user.name || "";
          const fallbackEmail = session.user.email || "";
          setName(fallbackName);
          setEmail(fallbackEmail);
          setInitialProfile({
            name: fallbackName,
            image: "",
          });
        }
      } catch (err) {
        console.error("Failed to load user profile", err);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [session?.user?.id]);

  // Handle Profile Save
  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!session?.user?.id) return;

    if (!hasProfileChanges) {
      toast.error("No changes made.");
      return;
    }

    const trimmedName = name.trim();
    const nameValidation = validateUserName(trimmedName);
    if (!nameValidation.isValid) {
      toast.error(nameValidation.error || "Please enter a valid display name.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/users/${session.user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          image: imageUrl.trim() || null,
        }),
      });

      if (res.ok) {
        const updatedUser = await res.json().catch(() => null);
        const savedName = updatedUser?.name || name.trim();
        const savedImage = updatedUser?.image !== undefined ? (updatedUser.image || "") : imageUrl.trim();
        setName(savedName);
        setImageUrl(savedImage);
        setInitialProfile({
          name: savedName,
          image: savedImage,
        });

        // 1. Dispatch custom event for instantaneous UI update across Sidebar and TopHeader
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("user-profile-updated", {
              detail: { name: savedName, image: savedImage || null },
            })
          );
        }

        // 2. Trigger NextAuth session refresh
        try {
          if (update) {
            await update({ name: savedName, image: savedImage || null });
          }
        } catch (updateErr) {
          console.error("Session update error:", updateErr);
        }

        toast.success("Profile changes saved successfully!");
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to update profile.");
      }
    } catch (err: any) {
      toast.error(err.message || "An unexpected error occurred.");
    } finally {
      setSaving(false);
    }
  };

  // Handle Notification Settings Save
  const handleSaveNotifications = () => {
    if (!hasNotifChanges) {
      toast.error("No changes made.");
      return;
    }
    if (typeof window !== "undefined") {
      localStorage.setItem("notif_sound_enabled", soundEnabled ? "true" : "false");
      localStorage.setItem("notif_sound_volume", (soundVolume / 100).toFixed(2));
      localStorage.setItem("notif_toast_enabled", toastEnabled ? "true" : "false");
      localStorage.setItem("notif_desktop_enabled", desktopEnabled ? "true" : "false");
      localStorage.setItem("notif_sub_articles", notifArticleStatus ? "true" : "false");
      localStorage.setItem("notif_sub_links", notifLinkIssues ? "true" : "false");
      localStorage.setItem("notif_sub_products", notifProductAdded ? "true" : "false");
      localStorage.setItem("notif_sub_broadcasts", notifAnnouncements ? "true" : "false");
    }
    setInitialNotifs({
      soundEnabled,
      soundVolume,
      toastEnabled,
      desktopEnabled,
      notifArticleStatus,
      notifLinkIssues,
      notifProductAdded,
      notifAnnouncements,
    });
    toast.success("Notification preferences saved!");
  };

  // Handle Workspace Preferences Save
  const handleSaveWorkspace = () => {
    if (!hasWorkspaceChanges) {
      toast.error("No changes made.");
      return;
    }
    if (typeof window !== "undefined") {
      localStorage.setItem("pref_default_landing", defaultLandingPage);
      localStorage.setItem("pref_table_density", tableDensity);
      localStorage.setItem("pref_auto_refresh", autoRefreshInterval);
    }
    setInitialWorkspace({
      defaultLandingPage,
      tableDensity,
      autoRefreshInterval,
    });
    toast.success("Workspace preferences updated!");
  };

  // Handle Top Save Preferences Action
  const handleSavePreferences = () => {
    if (activeTab === "profile") {
      handleSaveProfile();
    } else if (activeTab === "appearance") {
      toast.error("No changes made.");
    } else if (activeTab === "notifications") {
      handleSaveNotifications();
    } else if (activeTab === "workspace") {
      handleSaveWorkspace();
    } else {
      toast.error("No changes made.");
    }
  };

  // Play Test Notification Sound
  const playTestSound = () => {
    if (!soundEnabled) {
      toast.error("Sound alerts are currently disabled. Toggle them on to test sound.");
      return;
    }
    setIsPlayingTestSound(true);
    try {
      const audio = new Audio("/mixkit-software-interface-back-2575.wav");
      audio.volume = Math.max(0, Math.min(1, soundVolume / 100));
      audio.currentTime = 0;
      audio
        .play()
        .then(() => {
          setTimeout(() => setIsPlayingTestSound(false), 800);
        })
        .catch((e) => {
          console.warn("Test audio play blocked:", e);
          setIsPlayingTestSound(false);
        });
    } catch (err) {
      setIsPlayingTestSound(false);
    }
  };

  // Trigger Demo Toast
  const triggerDemoToast = () => {
    toast.custom((t) => (
      <div
        className={`${
          t.visible ? "animate-enter" : "animate-leave"
        } max-w-md w-full bg-white shadow-lg rounded-2xl pointer-events-auto flex ring-1 ring-black/5 p-4 border border-[#CBCBCB]/60`}
      >
        <div className="flex-1 w-0 flex items-center">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600 font-bold shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div className="ml-3 flex-1 min-w-0">
            <p className="text-xs font-bold text-[#4A4A4A]">Live Notification Sample</p>
            <p className="mt-0.5 text-xs text-[#737373] truncate">
              New article assigned for TBR Supplement 1 by Sujata
            </p>
          </div>
        </div>
        <div className="flex border-l border-gray-200 pl-3 ml-3">
          <button
            onClick={() => toast.dismiss(t.id)}
            className="text-xs font-bold text-[#6D8196] hover:text-[#5A6D81] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      </div>
    ));
  };

  // Request Desktop Notification Permission
  const requestDesktopPermission = async () => {
    if (!("Notification" in window)) {
      toast.error("Desktop notifications are not supported by this browser.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setDesktopPermission(permission);
      if (permission === "granted") {
        setDesktopEnabled(true);
        localStorage.setItem("notif_desktop_enabled", "true");
        showAppNotification("Notifications Enabled!", {
          body: "You will now receive desktop alerts for important work events.",
          url: "/notifications",
        });
        toast.success("Desktop notifications enabled!");
      } else {
        setDesktopEnabled(false);
        localStorage.setItem("notif_desktop_enabled", "false");
        toast.error("Notification permission was denied in your browser.");
      }
    } catch (err) {
      console.error(err);
    }
  };

  if (loading) {
    return <LoadingScreen />;
  }

  const role = userData?.role || session?.user?.role || "WRITER";
  const userInitials = name
    ? name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .substring(0, 2)
        .toUpperCase()
    : "U";

  const hasUnsavedChanges =
    (activeTab === "profile" && hasProfileChanges) ||
    (activeTab === "notifications" && hasNotifChanges) ||
    (activeTab === "workspace" && hasWorkspaceChanges);

  const settingsTabs = [
    { id: "profile", label: "Profile & Identity", icon: User },
    { id: "appearance", label: "Appearance", icon: Palette, badge: resolvedTheme === "dark" ? "Dark" : "Light" },
    { id: "chat-appearance", label: "Chat Appearance", icon: MessageSquare, badge: "Wallpapers" },
    { id: "notifications", label: "Notifications", icon: Bell, badge: soundEnabled ? "Active" : "Muted" },
    { id: "workspace", label: "Workspace & Display", icon: Sliders },
    { id: "security", label: "Security", icon: Shield },
    { id: "manual", label: "User Manual", icon: BookOpen, badge: "Guide" },
    ...(session?.user?.role === "SUPER_ADMIN"
      ? [
          { id: "backup", label: "Google Drive & Backups", icon: Cloud, badge: "Admin" },
          { id: "commission-password", label: "Commissions Password", icon: Key, badge: "Admin" },
          { id: "import-sheet", label: "Import Merged Sheet", icon: FileSpreadsheet, badge: "Admin" },
        ]
      : []),
  ];

  return (
    <div className="p-3 sm:p-6 lg:p-8 max-w-[1400px] mx-auto min-h-screen bg-[#FAF9F5] dark:bg-[#0B0D10] text-[#4A4A4A] dark:text-[#F3F5F7]" suppressHydrationWarning>
      {/* ─── COMPACT PROFILE SUMMARY HEADER ───────────────────────────── */}
      <div className="bg-white dark:bg-[#15191F] border border-[#CBCBCB]/70 dark:border-[#2A313B] rounded-2xl p-4 sm:p-5 shadow-2xs mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative shrink-0">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-slate-100 dark:bg-[#1C222B] border border-slate-200 dark:border-[#2A313B] flex items-center justify-center text-base sm:text-lg font-bold text-[#4A4A4A] dark:text-[#F3F5F7] overflow-hidden">
                {imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imageUrl} alt={name} className="w-full h-full object-cover" />
                ) : (
                  <span>{userInitials}</span>
                )}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white dark:border-[#15191F]" title="Online" />
            </div>

            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-bold text-[#4A4A4A] dark:text-[#F3F5F7] tracking-tight truncate">{name || "User"}</h1>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${ROLE_COLORS[role] || "bg-slate-100 text-slate-700"}`}>
                  {role.replace("_", " ")}
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-[#35C98A] bg-emerald-50 dark:bg-[#1C222B] px-2 py-0.5 rounded-full border border-emerald-200 dark:border-[#2A313B]">
                  <CheckCircle2 className="w-3 h-3" /> Active
                </span>
              </div>
              <p className="text-xs text-[#737373] dark:text-[#77818E] font-medium flex items-center gap-1.5 truncate">
                <Mail className="w-3.5 h-3.5 shrink-0 text-[#6D8196] dark:text-[#8EAAC4]" />
                <span className="truncate">{email || "No email"}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-stretch sm:self-auto">
            {hasUnsavedChanges && (
              <span className="text-[11px] font-semibold text-amber-600 dark:text-[#F4B740] whitespace-nowrap">
                Unsaved changes
              </span>
            )}
            <button
              onClick={handleSavePreferences}
              disabled={saving}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#6D8196] hover:bg-[#5A6D81] dark:bg-[#8EAAC4] dark:hover:bg-[#A7BED3] disabled:opacity-50 text-white dark:text-[#0B0D10] rounded-xl text-xs font-semibold shadow-2xs transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B7CFF]/60"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? "Saving..." : "Save Preferences"}</span>
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Horizontal Tab Bar */}
        <div className="flex lg:hidden items-center gap-1.5 mt-4 pt-4 border-t border-[#CBCBCB]/40 dark:border-[#2A313B]">
          <button
            type="button"
            onClick={() => scrollTabs("left")}
            disabled={!canScrollLeft}
            aria-label="Scroll tabs left"
            className="w-8 h-8 rounded-xl bg-white dark:bg-[#1C222B] border border-[#CBCBCB]/70 dark:border-[#2A313B] text-[#4A4A4A] dark:text-[#F3F5F7] flex items-center justify-center shrink-0 transition cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            ref={tabsScrollRef}
            onScroll={checkTabScroll}
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth flex-1 py-0.5"
          >
            {settingsTabs.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  data-active={isActive ? "true" : "false"}
                  onClick={() => setActiveTab(t.id as any)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap cursor-pointer shrink-0 ${
                    isActive
                      ? "bg-[#6D8196] dark:bg-[#1C222B] text-white dark:text-[#F3F5F7] dark:border dark:border-[#2A313B]"
                      : "text-[#737373] dark:text-[#A3ACB8] hover:bg-slate-100 dark:hover:bg-[#1C222B]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => scrollTabs("right")}
            disabled={!canScrollRight}
            aria-label="Scroll tabs right"
            className="w-8 h-8 rounded-xl bg-white dark:bg-[#1C222B] border border-[#CBCBCB]/70 dark:border-[#2A313B] text-[#4A4A4A] dark:text-[#F3F5F7] flex items-center justify-center shrink-0 transition cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ─── RESPONSIVE SETTINGS SHELL: VERTICAL MENU + CONTENT ───────── */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 items-start">
        <aside className="hidden lg:block sticky top-6 bg-white dark:bg-[#15191F] border border-[#CBCBCB]/70 dark:border-[#2A313B] rounded-2xl p-2 space-y-1 shadow-2xs">
          {settingsTabs.map((t) => {
            const Icon = t.icon;
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as any)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B7CFF]/60 ${
                  isActive
                    ? "bg-[#6D8196]/12 dark:bg-[#1C222B] text-[#3D4F61] dark:text-[#F3F5F7] border border-[#6D8196]/25 dark:border-[#2A313B]"
                    : "text-[#737373] dark:text-[#A3ACB8] hover:bg-slate-50 dark:hover:bg-[#1C222B]/60 hover:text-[#4A4A4A] dark:hover:text-[#F3F5F7] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-[#6D8196] dark:text-[#8EAAC4]" : "text-slate-400 dark:text-[#77818E]"}`} />
                  <span className="truncate">{t.label}</span>
                </span>
                {t.badge && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-[#101318] text-slate-500 dark:text-[#77818E] shrink-0">
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        <div className="min-w-0">

      {/* ─── TAB 1: PROFILE & IDENTITY ─────────────────────────────────── */}
      {activeTab === "profile" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fadeIn">
          {/* Main Profile Form */}
          <div className="lg:col-span-2 bg-white rounded-3xl border border-[#CBCBCB]/70 p-5 sm:p-7 shadow-xs space-y-6">
            <div>
              <h2 className="text-base font-bold text-[#4A4A4A]">Personal Information</h2>
              <p className="text-xs text-[#737373] font-medium mt-0.5">
                Update your display name and personalize your public profile avatar
              </p>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-5">
              {/* Full Name */}
              <div>
                <label className="block text-xs font-bold text-[#4A4A4A] uppercase tracking-wider mb-2">
                  Display Name
                </label>
                <input
                  type="text"
                  value={name}
                  onKeyDown={handleNameKeyDown}
                  onChange={(e) => setName(filterNameInput(e.target.value))}
                  className="w-full px-4 py-2.5 bg-white border border-[#CBCBCB] rounded-xl text-sm font-semibold text-[#4A4A4A] focus:outline-none focus:border-[#6D8196] focus:ring-2 focus:ring-[#6D8196]/20 transition shadow-2xs"
                  placeholder="Enter your full name"
                  required
                />
                <p className="text-[11px] text-slate-400 dark:text-zinc-500 mt-1.5">
                  Only letters, spaces, hyphens, and apostrophes are allowed (no numbers or symbols). Updating will reflect consistently across notifications, activity logs, and your profile.
                </p>
              </div>

              {/* Email Address (Read-Only) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-[#4A4A4A] uppercase tracking-wider flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Login Email (Read-Only)</span>
                  </label>
                  <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Google OAuth Verified
                  </span>
                </div>
                <div className="relative">
                  <input
                    type="email"
                    value={email}
                    readOnly
                    disabled
                    className="w-full px-4 py-2.5 bg-[#FAF9F5] border border-[#CBCBCB] rounded-xl text-sm font-semibold text-slate-500 focus:outline-none cursor-not-allowed select-none"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Login email is permanently linked to your company Google account (@fishtailinfosolutions.com) and cannot be changed.
                </p>
              </div>

              {/* Avatar Selector */}
              <div>
                <label className="block text-xs font-bold text-[#4A4A4A] uppercase tracking-wider mb-2">
                  Choose Profile Avatar
                </label>
                <div className="flex items-center gap-3 overflow-x-auto pb-2 no-scrollbar">
                  {PRESET_AVATARS.map((avatar, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setImageUrl(avatar)}
                      className={`w-12 h-12 rounded-xl overflow-hidden border-2 transition shrink-0 cursor-pointer ${
                        imageUrl === avatar ? "border-[#6D8196] ring-2 ring-[#6D8196]/30 scale-105" : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={avatar} alt="Preset avatar" className="w-full h-full object-cover" />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setImageUrl("")}
                    className={`px-3 h-12 rounded-xl border-2 text-xs font-bold transition shrink-0 cursor-pointer flex items-center gap-1.5 ${
                      !imageUrl ? "border-[#6D8196] bg-[#6D8196]/10 text-[#3D4F61]" : "border-slate-200 text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    Initials Avatar
                  </button>
                </div>
                <div className="mt-3">
                  <input
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="Or paste custom image URL (https://...)"
                    className="w-full px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#CBCBCB] bg-[#FAF9F5] text-[#4A4A4A] focus:outline-none focus:bg-white focus:border-[#6D8196]"
                  />
                </div>
              </div>

              {/* Submit Button */}
              <div className="pt-3 border-t border-[#CBCBCB]/40 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-[#6D8196] hover:bg-[#5A6D81] disabled:opacity-50 text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition flex items-center gap-2 cursor-pointer"
                >
                  {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Save Profile</span>
                </button>
              </div>
            </form>
          </div>

          {/* Right Sidebar: Role & Permissions Card */}
          <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-[#CBCBCB]/70 p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold">
                  <Shield className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#4A4A4A]">Role & Permissions</h3>
                  <p className="text-[11px] text-[#737373]">Assigned security privileges</p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#FAF9F5] border border-[#CBCBCB]/60 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#4A4A4A]">Current Role</span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${ROLE_COLORS[role] || "bg-slate-100"}`}>
                    {role.replace("_", " ")}
                  </span>
                </div>
                <p className="text-xs text-[#737373] leading-relaxed font-medium">
                  {ROLE_DESCRIPTIONS[role] || "Standard operational permissions."}
                </p>
              </div>

              {/* Site Access (If Writer or TL) */}
              {userData?.siteAccess && userData.siteAccess.length > 0 && (
                <div className="space-y-2 pt-2">
                  <span className="text-xs font-bold text-[#4A4A4A] block">Assigned Web Domains:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {userData.siteAccess.map((sa: any) => (
                      <span
                        key={sa.site.id}
                        className="px-2.5 py-1 text-xs font-semibold bg-white border border-[#CBCBCB] text-[#4A4A4A] rounded-lg shadow-2xs flex items-center gap-1"
                      >
                        <Globe className="w-3 h-3 text-[#6D8196]" />
                        {sa.site.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Account Metadata Card */}
            <div className="bg-white rounded-3xl border border-[#CBCBCB]/70 p-5 sm:p-6 shadow-xs space-y-3">
              <h3 className="text-xs font-bold text-[#737373] uppercase tracking-wider">Account Information</h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500 font-medium">User ID</span>
                  <span title={String(session?.user?.id || "")} className="font-bold font-mono text-slate-800">{formatShortId(session?.user?.id || 1)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100">
                  <span className="text-slate-500 font-medium">Account Status</span>
                  <span className="font-bold text-emerald-600">Active / Approved</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500 font-medium">System Environment</span>
                  <span className="font-bold text-slate-800">Production v1.0</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB: APPEARANCE & THEME (LIGHT & DARK MODE) ─────────────── */}
      {activeTab === "appearance" && (
        <div className="space-y-6 animate-fadeIn">
          {/* Main Theme Switcher Card */}
          <div className="bg-white rounded-3xl border border-[#CBCBCB]/70 p-5 sm:p-7 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-[#CBCBCB]/40">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Palette className="w-5 h-5 text-[#6D8196]" />
                  <h2 className="text-base font-bold text-[#4A4A4A]">Interface Appearance</h2>
                </div>
                <p className="text-xs text-[#737373] font-medium">
                  Customize the theme, color palette, and visual contrast across ArticleMgmt
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200/80 text-xs font-bold text-slate-700">
                <span className={`w-2 h-2 rounded-full ${resolvedTheme === "dark" ? "bg-sky-400" : "bg-amber-400"} animate-pulse`} />
                <span>Current: {resolvedTheme === "dark" ? "Dark Mode" : "Light Mode"}</span>
              </div>
            </div>

            {/* 3 Theme Options Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Option 1: Light Mode */}
              <div
                onClick={() => {
                  setTheme("light");
                  toast.success("Switched to Light Mode!");
                }}
                className={`group relative p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between space-y-4 ${
                  theme === "light"
                    ? "border-[#6D8196] bg-[#6D8196]/5 shadow-sm ring-4 ring-[#6D8196]/10"
                    : "border-[#CBCBCB]/60 bg-white hover:border-[#6D8196]/60 hover:bg-slate-50/50"
                }`}
              >
                <div className="space-y-3">
                  {/* Visual UI Preview */}
                  <div className="h-28 rounded-xl bg-[#FAF9F5] border border-slate-200 p-2.5 flex flex-col justify-between overflow-hidden shadow-2xs">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-400" />
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                      </div>
                      <div className="w-12 h-2 bg-slate-200 rounded" />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 my-1">
                      <div className="bg-white p-1.5 rounded border border-slate-200 shadow-2xs space-y-1">
                        <div className="w-6 h-1.5 bg-[#6D8196] rounded" />
                        <div className="w-8 h-1 bg-slate-200 rounded" />
                      </div>
                      <div className="bg-white p-1.5 rounded border border-slate-200 shadow-2xs space-y-1">
                        <div className="w-5 h-1.5 bg-emerald-500 rounded" />
                        <div className="w-7 h-1 bg-slate-200 rounded" />
                      </div>
                      <div className="bg-white p-1.5 rounded border border-slate-200 shadow-2xs space-y-1">
                        <div className="w-7 h-1.5 bg-blue-500 rounded" />
                        <div className="w-6 h-1 bg-slate-200 rounded" />
                      </div>
                    </div>
                    <div className="h-2 bg-slate-200/70 rounded w-2/3" />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Sun className="w-4 h-4 text-amber-500" />
                        <h3 className="font-bold text-sm text-[#4A4A4A]">Light Mode</h3>
                      </div>
                      {theme === "light" && (
                        <CheckCircle2 className="w-4 h-4 text-[#6D8196]" />
                      )}
                    </div>
                    <p className="text-xs text-[#737373] mt-1 leading-relaxed">
                      Clean daylight aesthetic with warm parchment background and high readability.
                    </p>
                  </div>
                </div>
              </div>

              {/* Option 2: Dark Mode */}
              <div
                onClick={() => {
                  setTheme("dark");
                  toast.success("Switched to Dark Mode!");
                }}
                className={`group relative p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between space-y-4 ${
                  theme === "dark"
                    ? "border-[#6D8196] bg-[#6D8196]/10 shadow-sm ring-4 ring-[#6D8196]/10"
                    : "border-[#CBCBCB]/60 bg-white hover:border-[#6D8196]/60 hover:bg-slate-50/50"
                }`}
              >
                <div className="space-y-3">
                  {/* Visual UI Preview */}
                  <div className="h-28 rounded-xl bg-[#0f172a] border border-slate-700 p-2.5 flex flex-col justify-between overflow-hidden shadow-2xs">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      </div>
                      <div className="w-12 h-2 bg-slate-700 rounded" />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 my-1">
                      <div className="bg-[#1e293b] p-1.5 rounded border border-slate-700 space-y-1">
                        <div className="w-6 h-1.5 bg-[#6D8196] rounded" />
                        <div className="w-8 h-1 bg-slate-600 rounded" />
                      </div>
                      <div className="bg-[#1e293b] p-1.5 rounded border border-slate-700 space-y-1">
                        <div className="w-5 h-1.5 bg-emerald-500 rounded" />
                        <div className="w-7 h-1 bg-slate-600 rounded" />
                      </div>
                      <div className="bg-[#1e293b] p-1.5 rounded border border-slate-700 space-y-1">
                        <div className="w-7 h-1.5 bg-blue-500 rounded" />
                        <div className="w-6 h-1 bg-slate-600 rounded" />
                      </div>
                    </div>
                    <div className="h-2 bg-slate-800 rounded w-2/3" />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Moon className="w-4 h-4 text-sky-400" />
                        <h3 className="font-bold text-sm text-[#4A4A4A]">Dark Mode</h3>
                      </div>
                      {theme === "dark" && (
                        <CheckCircle2 className="w-4 h-4 text-[#6D8196]" />
                      )}
                    </div>
                    <p className="text-xs text-[#737373] mt-1 leading-relaxed">
                      Sleek slate-900 palette for reduced eye strain and enhanced focus in low light.
                    </p>
                  </div>
                </div>
              </div>

              {/* Option 3: System Match */}
              <div
                onClick={() => {
                  setTheme("system");
                  toast.success("Synchronized with System Theme!");
                }}
                className={`group relative p-5 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between space-y-4 ${
                  theme === "system"
                    ? "border-[#6D8196] bg-[#6D8196]/5 shadow-sm ring-4 ring-[#6D8196]/10"
                    : "border-[#CBCBCB]/60 bg-white hover:border-[#6D8196]/60 hover:bg-slate-50/50"
                }`}
              >
                <div className="space-y-3">
                  {/* Visual UI Preview (Split Light/Dark) */}
                  <div className="h-28 rounded-xl border border-slate-300 p-0 flex overflow-hidden shadow-2xs">
                    <div className="w-1/2 bg-[#FAF9F5] p-2.5 flex flex-col justify-between border-r border-slate-200">
                      <div className="w-8 h-2 bg-slate-200 rounded" />
                      <div className="bg-white p-1 rounded border border-slate-200 space-y-1">
                        <div className="w-4 h-1 bg-[#6D8196] rounded" />
                      </div>
                      <div className="h-1.5 bg-slate-200 rounded w-3/4" />
                    </div>
                    <div className="w-1/2 bg-[#0f172a] p-2.5 flex flex-col justify-between">
                      <div className="w-8 h-2 bg-slate-700 rounded ml-auto" />
                      <div className="bg-[#1e293b] p-1 rounded border border-slate-700 space-y-1">
                        <div className="w-4 h-1 bg-[#6D8196] rounded" />
                      </div>
                      <div className="h-1.5 bg-slate-800 rounded w-3/4 ml-auto" />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Monitor className="w-4 h-4 text-indigo-500" />
                        <h3 className="font-bold text-sm text-[#4A4A4A]">System Default</h3>
                      </div>
                      {theme === "system" && (
                        <CheckCircle2 className="w-4 h-4 text-[#6D8196]" />
                      )}
                    </div>
                    <p className="text-xs text-[#737373] mt-1 leading-relaxed">
                      Automatically syncs with your operating system (macOS, Windows, or Linux) preferences.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Design & Contrast Standards Info Box */}
            <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 flex items-start gap-3.5">
              <div className="w-8 h-8 rounded-xl bg-[#6D8196]/15 text-[#6D8196] flex items-center justify-center shrink-0">
                <Info className="w-4 h-4" />
              </div>
              <div className="space-y-1 text-xs">
                <p className="font-bold text-[#4A4A4A]">Clean, Natural Color Philosophy</p>
                <p className="text-[#737373] leading-relaxed">
                  Both modes use industry-standard Slate neutrals with optimal WCAG AA contrast. The theme automatically persists across all pages, modals, and workspaces.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB: CHAT APPEARANCE & WALLPAPERS ────────────────────────────── */}
      {activeTab === "chat-appearance" && (
        <div className="max-w-3xl animate-fadeIn">
          <ChatAppearancePanel conversationId={null} embedded={true} />
        </div>
      )}

      {/* ─── TAB 2: NOTIFICATION CENTER (REQUESTED FEATURE) ─────────────── */}
      {activeTab === "notifications" && (
        <div className="space-y-6 animate-fadeIn">
          {/* Audio Chime & Volume Controls */}
          <div className="bg-white rounded-3xl border border-[#CBCBCB]/70 p-5 sm:p-7 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#CBCBCB]/40">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shrink-0 mt-0.5">
                  <Volume2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#4A4A4A]">Sound Alerts & Audio Chimes</h2>
                  <p className="text-xs text-[#737373] font-medium mt-0.5">
                    Play a sound notification whenever you receive article feedback, link updates, or task assignments
                  </p>
                </div>
              </div>

              {/* Master Sound Toggle */}
              <div className="flex items-center gap-3 self-end sm:self-auto">
                <span className="text-xs font-extrabold uppercase text-[#737373]">
                  {soundEnabled ? "Sound ON" : "Sound OFF"}
                </span>
                <button
                  type="button"
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    soundEnabled ? "bg-emerald-500" : "bg-slate-300"
                  }`}
                  role="switch"
                  aria-checked={soundEnabled}
                >
                  <span
                    className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                      soundEnabled ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Volume Slider & Test Button */}
            {soundEnabled && (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF9F5] border border-[#CBCBCB]/60 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {soundVolume === 0 ? (
                        <VolumeX className="w-4 h-4 text-slate-400" />
                      ) : soundVolume < 50 ? (
                        <Volume1 className="w-4 h-4 text-[#6D8196]" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-[#6D8196]" />
                      )}
                      <span className="text-xs font-bold text-[#4A4A4A]">Alert Chime Volume: {soundVolume}%</span>
                    </div>
                    <p className="text-[11px] text-[#737373]">
                      Adjust how loud the audio notification rings on this workstation
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={playTestSound}
                    disabled={isPlayingTestSound}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#CBCBCB] hover:border-[#6D8196] text-xs font-bold text-[#4A4A4A] shadow-2xs transition hover:bg-slate-50 cursor-pointer shrink-0"
                  >
                    <Play className={`w-3.5 h-3.5 text-[#6D8196] ${isPlayingTestSound ? "animate-spin" : ""}`} />
                    <span>{isPlayingTestSound ? "Playing..." : "Test Audio Chime"}</span>
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={soundVolume}
                    onChange={(e) => setSoundVolume(parseInt(e.target.value))}
                    className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-[#6D8196]"
                  />
                  <Volume2 className="w-4 h-4 text-slate-600 shrink-0" />
                </div>
              </div>
            )}
          </div>

          {/* Screen Toast Popups & Desktop Alerts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Live Toast Card */}
            <div className="bg-white rounded-3xl border border-[#CBCBCB]/70 p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                      <Radio className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-bold text-[#4A4A4A]">Live Toast Banners</h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => setToastEnabled(!toastEnabled)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      toastEnabled ? "bg-emerald-500" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        toastEnabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
                <p className="text-xs text-[#737373] leading-relaxed">
                  Displays interactive real-time floating banners in the upper corner when active tasks or decisions update.
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-400">
                  {toastEnabled ? "Toasts Enabled" : "Toasts Disabled"}
                </span>
                <button
                  type="button"
                  onClick={triggerDemoToast}
                  className="px-3 py-1.5 bg-[#FAF9F5] hover:bg-slate-100 border border-[#CBCBCB]/60 text-[#4A4A4A] rounded-lg text-xs font-bold transition cursor-pointer"
                >
                  Preview Toast Banner
                </button>
              </div>
            </div>

            {/* Desktop Push Alerts Card */}
            <div className="bg-white rounded-3xl border border-[#CBCBCB]/70 p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center font-bold">
                      <Monitor className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-bold text-[#4A4A4A]">Desktop Push Alerts</h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (!desktopEnabled && desktopPermission !== "granted") {
                        requestDesktopPermission();
                      } else {
                        setDesktopEnabled(!desktopEnabled);
                      }
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      desktopEnabled ? "bg-emerald-500" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        desktopEnabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
                <p className="text-xs text-[#737373] leading-relaxed">
                  Receive native OS alerts even if your browser tab is minimized or running in the background.
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span
                  className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${
                    desktopPermission === "granted"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-700 border-amber-200"
                  }`}
                >
                  Permission: {desktopPermission}
                </span>

                {desktopPermission !== "granted" && (
                  <button
                    type="button"
                    onClick={requestDesktopPermission}
                    className="px-3 py-1.5 bg-[#6D8196] hover:bg-[#5A6D81] text-white rounded-lg text-xs font-bold transition cursor-pointer"
                  >
                    Grant Access
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Granular Activity Subscriptions */}
          <div className="bg-white rounded-3xl border border-[#CBCBCB]/70 p-5 sm:p-7 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-[#4A4A4A]">Granular Notification Events</h3>
              <p className="text-xs text-[#737373] font-medium mt-0.5">
                Choose which specific events trigger live notifications and alerts
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
              {[
                {
                  id: "articles",
                  title: "Article Pipeline Events",
                  desc: "Submissions, reviews, approvals, and redo requests",
                  icon: FileText,
                  checked: notifArticleStatus,
                  setter: setNotifArticleStatus,
                },
                {
                  id: "links",
                  title: "Link Operations & Issues",
                  desc: "Link additions, bridge updates, and issue reports",
                  icon: Link2,
                  checked: notifLinkIssues,
                  setter: setNotifLinkIssues,
                },
                {
                  id: "products",
                  title: "New Product Registrations",
                  desc: "Alerts when products are registered across sites",
                  icon: Package,
                  checked: notifProductAdded,
                  setter: setNotifProductAdded,
                },
                {
                  id: "broadcasts",
                  title: "Announcements & Broadcasts",
                  desc: "Real-time administrative notices and team updates",
                  icon: Megaphone,
                  checked: notifAnnouncements,
                  setter: setNotifAnnouncements,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <label
                    key={item.id}
                    className="flex items-start gap-3.5 p-4 rounded-2xl border border-[#CBCBCB]/60 bg-[#FAF9F5]/60 hover:bg-[#FAF9F5] transition cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.setter(e.target.checked)}
                      className="w-4 h-4 rounded mt-0.5 accent-[#6D8196] cursor-pointer"
                    />
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 text-[#6D8196]" />
                        <span className="text-xs font-bold text-[#4A4A4A]">{item.title}</span>
                      </div>
                      <p className="text-[11px] text-[#737373] leading-normal">{item.desc}</p>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="pt-4 border-t border-[#CBCBCB]/40 flex justify-end">
              <button
                type="button"
                onClick={handleSaveNotifications}
                className="px-5 py-2.5 bg-[#6D8196] hover:bg-[#5A6D81] text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Notification Settings</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 3: WORKSPACE & DISPLAY ────────────────────────────────── */}
      {activeTab === "workspace" && (
        <div className="bg-white rounded-3xl border border-[#CBCBCB]/70 p-5 sm:p-7 shadow-xs space-y-6 animate-fadeIn">
          <div>
            <h2 className="text-base font-bold text-[#4A4A4A]">Workspace & Interface Preferences</h2>
            <p className="text-xs text-[#737373] font-medium mt-0.5">
              Customize your default start screen, table layout density, and refresh behaviors
            </p>
          </div>

          <div className="space-y-5">
            {/* Default Landing Page */}
            <div>
              <label className="block text-xs font-bold text-[#4A4A4A] uppercase tracking-wider mb-2">
                Default Landing Screen on Login
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[
                  { id: "/", label: "Main Dashboard", desc: "Overview & Analytics" },
                  { id: "/articles", label: "Article Studio", desc: "Writing queue" },
                  { id: "/products", label: "Product Catalog", desc: "Pipeline register" },
                  { id: "/links", label: "Link Operations", desc: "Bridge links" },
                  { id: "/reports", label: "Work Reports", desc: "Periodic logs" },
                  { id: "/calendar", label: "Work Calendar", desc: "Daily history" },
                ].map((dest) => (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => setDefaultLandingPage(dest.id)}
                    className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                      defaultLandingPage === dest.id
                        ? "border-[#6D8196] bg-[#6D8196]/10 shadow-2xs"
                        : "border-[#CBCBCB]/60 bg-[#FAF9F5] hover:bg-slate-100"
                    }`}
                  >
                    <span className="text-xs font-bold text-[#4A4A4A] block">{dest.label}</span>
                    <span className="text-[11px] text-[#737373]">{dest.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Table Display Density */}
            <div>
              <label className="block text-xs font-bold text-[#4A4A4A] uppercase tracking-wider mb-2">
                Table Row Density
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg">
                <button
                  type="button"
                  onClick={() => setTableDensity("cozy")}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between ${
                    tableDensity === "cozy"
                      ? "border-[#6D8196] bg-[#6D8196]/10"
                      : "border-[#CBCBCB]/60 bg-[#FAF9F5]"
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold text-[#4A4A4A] block">Cozy (Default)</span>
                    <span className="text-[11px] text-[#737373]">Comfortable spacing and padded cells</span>
                  </div>
                  {tableDensity === "cozy" && <CheckCircle2 className="w-4 h-4 text-[#6D8196]" />}
                </button>

                <button
                  type="button"
                  onClick={() => setTableDensity("compact")}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between ${
                    tableDensity === "compact"
                      ? "border-[#6D8196] bg-[#6D8196]/10"
                      : "border-[#CBCBCB]/60 bg-[#FAF9F5]"
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold text-[#4A4A4A] block">Compact</span>
                    <span className="text-[11px] text-[#737373]">High density with reduced padding</span>
                  </div>
                  {tableDensity === "compact" && <CheckCircle2 className="w-4 h-4 text-[#6D8196]" />}
                </button>
              </div>
            </div>

            {/* Auto Refresh */}
            <div>
              <label className="block text-xs font-bold text-[#4A4A4A] uppercase tracking-wider mb-2">
                Live Data Polling Interval
              </label>
              <CustomSelect
                value={autoRefreshInterval}
                onChange={(val) => setAutoRefreshInterval(val)}
                options={[
                  { value: "15", label: "Every 15 seconds (High activity)" },
                  { value: "30", label: "Every 30 seconds (Standard default)" },
                  { value: "60", label: "Every 1 minute (Low network usage)" },
                  { value: "manual", label: "Manual refresh only" },
                ]}
                className="max-w-xs"
                triggerClassName="px-4 py-2.5 rounded-xl border border-[#CBCBCB] bg-white text-xs font-bold text-[#4A4A4A] hover:border-[#6D8196] shadow-2xs cursor-pointer"
                portal={true}
              />
            </div>

            <div className="pt-4 border-t border-[#CBCBCB]/40 flex justify-end">
              <button
                type="button"
                onClick={handleSaveWorkspace}
                className="px-5 py-2.5 bg-[#6D8196] hover:bg-[#5A6D81] text-white rounded-xl text-xs sm:text-sm font-bold shadow-xs transition flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Workspace Preferences</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 4: SECURITY & ACTIVE SESSION ──────────────────────────── */}
      {activeTab === "security" && (
        <div className="space-y-6 animate-fadeIn">
          {/* Active Session & Device Information */}
          <div className="bg-white rounded-3xl border border-[#CBCBCB]/70 p-5 sm:p-7 shadow-xs space-y-5">
            <div>
              <h2 className="text-base font-bold text-[#4A4A4A]">Active Authentication & Sessions</h2>
              <p className="text-xs text-[#737373] font-medium mt-0.5">
                Current connection details, session tokens, and security authentications
              </p>
            </div>

            <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF9F5] border border-[#CBCBCB]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#4A4A4A]">Google OAuth 2.0 Single Sign-On</span>
                    <span className="px-2 py-0.2 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full">
                      Verified
                    </span>
                  </div>
                  <p className="text-xs text-[#737373] font-medium mt-0.5">
                    Authenticated with Google Identity Services. Passwords and credentials managed externally.
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="text-xs font-bold text-[#4A4A4A] block">256-bit SSL / TLS</span>
                <span className="text-[11px] text-emerald-600 font-semibold">Encrypted Traffic</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-1.5">
                <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px] block">Current Device</span>
                <div className="flex items-center gap-2 text-slate-800 font-bold">
                  <Monitor className="w-4 h-4 text-[#6D8196]" />
                  <span>Desktop Workstation</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Protocol: {typeof window !== "undefined" ? window.location.protocol.replace(":", "") : "HTTPS"}
                </p>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 bg-white space-y-1.5">
                <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px] block">Session Status</span>
                <div className="flex items-center gap-2 text-slate-800 font-bold">
                  <Shield className="w-4 h-4 text-emerald-600" />
                  <span>JWT Token Active</span>
                </div>
                <p className="text-[11px] text-slate-500">Auto-refreshed with rolling cookie expiration</p>
              </div>
            </div>

            {/* Sign Out Action */}
            <div className="pt-4 border-t border-[#CBCBCB]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[#737373]">
                <Info className="w-4 h-4 text-[#6D8196] shrink-0" />
                <span>Signing out will terminate your current browser token and disconnect real-time notifications.</span>
              </div>

              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/auth/signin" })}
                className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out of Account</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB: USER MANUAL (ROLE-BASED GUIDE) ────────────────────────── */}
      {activeTab === "manual" && (
        <div className="animate-fadeIn">
          <UserManualTab />
        </div>
      )}

      {/* ─── TAB 6: GOOGLE DRIVE & BACKUPS (SUPER ADMIN) ────────────────── */}
      {activeTab === "backup" && session?.user?.role === "SUPER_ADMIN" && (
        <div className="animate-fadeIn">
          <GoogleDriveBackupSettings />
        </div>
      )}

      {/* ─── TAB 7: COMMISSIONS PASSWORD (SUPER ADMIN) ────────────────── */}
      {activeTab === "commission-password" && session?.user?.role === "SUPER_ADMIN" && (
        <div className="animate-fadeIn">
          <CommissionPasswordSettings />
        </div>
      )}

      {/* ─── TAB 8: IMPORT MERGED SHEET (SUPER ADMIN) ────────────────── */}
      {activeTab === "import-sheet" && session?.user?.role === "SUPER_ADMIN" && (
        <div className="animate-fadeIn space-y-5">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B]">
            <button
              type="button"
              onClick={() => setImportSubTab("merged")}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                importSubTab === "merged"
                  ? "bg-slate-900 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] shadow-xs"
                  : "text-slate-500 dark:text-[#A3ACB8] hover:text-slate-900 dark:hover:text-[#F3F5F7]"
              }`}
            >
              Merged Sheet Import
            </button>
            <button
              type="button"
              onClick={() => setImportSubTab("missing-linkers")}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                importSubTab === "missing-linkers"
                  ? "bg-slate-900 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] shadow-xs"
                  : "text-slate-500 dark:text-[#A3ACB8] hover:text-slate-900 dark:hover:text-[#F3F5F7]"
              }`}
            >
              Import Missing Linkers
            </button>
          </div>
          {importSubTab === "merged" ? (
            <MergedSheetImportSettings />
          ) : (
            <MissingLinkerImportSettings />
          )}
        </div>
      )}
        </div>
      </div>
    </div>
  );
}
