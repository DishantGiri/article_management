/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect, useRef, useMemo } from "react";
import { LayoutGrid, Package, FileText, Link as LinkIcon, Users, Globe, BarChart2, Bell, Settings, Clock, Menu, X, Calendar as CalendarIcon, Sun, Moon, Monitor, Megaphone, Coins, ReceiptText, PenLine, Link2, Tag, Compass, ChevronLeft, ChevronRight, MessageSquare } from "lucide-react";
import { useSession, signOut } from "next-auth/react";
import { useTheme } from "@/context/ThemeContext";
import { useChat } from "@/context/ChatContext";
import { ArchedNotificationCard } from "./ArchedNotificationCard";
import { isUserTargeted } from "@/lib/noticeUtils";
import { getNotificationTargetUrl } from "@/lib/notificationRouting";
import { getActiveWorkspace, setActiveWorkspace } from "@/lib/workspace";
import BrandLogo from "./BrandLogo";

type Role = "SUPER_ADMIN" | "ADMIN" | "LINKER" | "WRITER" | "TEAM_LEAD" | "PRODUCT_RESEARCHER" | "GUEST";

const MOCK_USERS = [
  { id: 5, name: "Super Admin", role: "SUPER_ADMIN" as Role, email: "superadmin@articlemgmt.com" },
  { id: 1, name: "Admin User", role: "ADMIN" as Role, email: "admin@articlemgmt.com" },
  { id: 2, name: "John Linker", role: "LINKER" as Role, email: "linker@articlemgmt.com" },
  { id: 3, name: "Jane Writer", role: "WRITER" as Role, email: "writer@articlemgmt.com" },
  { id: 4, name: "Team Lead", role: "TEAM_LEAD" as Role, email: "lead@articlemgmt.com" },
];

const ROLE_COLORS: Record<Role, string> = {
  SUPER_ADMIN: "bg-zinc-950 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] border border-zinc-900 dark:border-[#2A313B]",
  ADMIN: "bg-zinc-800 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] border border-zinc-700 dark:border-[#2A313B]",
  LINKER: "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700",
  WRITER: "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700",
  TEAM_LEAD: "bg-zinc-200 text-zinc-900 dark:bg-zinc-700 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-600",
  PRODUCT_RESEARCHER: "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200 border border-amber-300 dark:border-amber-700",
  GUEST: "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700",
};

interface NavItem {
  href: string;
  label: string;
  icon: any;
  roles: Role[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Overview",
    roles: ["SUPER_ADMIN", "ADMIN", "LINKER", "WRITER", "TEAM_LEAD", "PRODUCT_RESEARCHER"],
    icon: LayoutGrid,
  },
  {
    href: "/calendar",
    label: "Work Calendar",
    roles: ["SUPER_ADMIN", "ADMIN", "LINKER", "WRITER", "TEAM_LEAD", "PRODUCT_RESEARCHER"],
    icon: CalendarIcon,
  },
  {
    href: "/products",
    label: "Products",
    roles: ["SUPER_ADMIN", "ADMIN", "LINKER", "WRITER", "TEAM_LEAD", "PRODUCT_RESEARCHER", "GUEST"],
    icon: Package,
  },
  {
    href: "/trendmap-products",
    label: "Products from Trendmap",
    roles: ["SUPER_ADMIN", "ADMIN", "LINKER", "PRODUCT_RESEARCHER"],
    icon: Compass,
  },

  {
    href: "/articles",
    label: "Articles",
    roles: ["SUPER_ADMIN", "ADMIN", "WRITER", "TEAM_LEAD"],
    icon: FileText,
  },
  {
    href: "/links",
    label: "Link Logs",
    roles: ["SUPER_ADMIN", "ADMIN", "LINKER", "TEAM_LEAD"],
    icon: LinkIcon,
  },
  {
    href: "/sites",
    label: "Sites",
    roles: ["SUPER_ADMIN", "ADMIN", "LINKER"],
    icon: Globe,
  },
  {
    href: "/affiliates",
    label: "Affiliates",
    roles: ["SUPER_ADMIN", "ADMIN", "LINKER"],
    icon: Tag,
  },
  {
    href: "/reports",
    label: "Work Report",
    roles: ["SUPER_ADMIN", "ADMIN", "TEAM_LEAD", "WRITER", "LINKER"],
    icon: BarChart2,
  },
  {
    href: "/history",
    label: "History",
    roles: ["SUPER_ADMIN", "ADMIN"],
    icon: Clock,
  },
  {
    href: "/team-members",
    label: "Team Members",
    roles: ["SUPER_ADMIN", "ADMIN", "TEAM_LEAD"],
    icon: Users,
  },
  {
    href: "/users",
    label: "Users",
    roles: ["SUPER_ADMIN", "ADMIN"],
    icon: Users,
  },
  {
    href: "/messages",
    label: "Messages",
    roles: ["SUPER_ADMIN", "ADMIN", "LINKER", "WRITER", "TEAM_LEAD", "PRODUCT_RESEARCHER", "GUEST"],
    icon: MessageSquare,
  },
  {
    href: "/notifications",
    label: "Notifications",
    roles: ["SUPER_ADMIN", "ADMIN", "LINKER", "WRITER", "TEAM_LEAD", "PRODUCT_RESEARCHER"],
    icon: Bell,
  },
  {
    href: "/notices",
    label: "Notice Board",
    roles: ["SUPER_ADMIN", "ADMIN", "LINKER", "WRITER", "TEAM_LEAD", "PRODUCT_RESEARCHER"],
    icon: Megaphone,
  },
  {
    href: "/commissions",
    label: "Commissions",
    roles: ["SUPER_ADMIN", "GUEST"],
    icon: ReceiptText,
  },
  {
    href: "/user-commissions",
    label: "User Commissions",
    roles: ["SUPER_ADMIN", "ADMIN", "TEAM_LEAD", "LINKER", "WRITER"],
    icon: Users,
  },
  {
    href: "/commission-settings",
    label: "Commission Settings",
    roles: ["SUPER_ADMIN"],
    icon: Coins,
  },
  {
    href: "/settings",
    label: "Settings",
    roles: ["SUPER_ADMIN", "ADMIN", "LINKER", "WRITER", "TEAM_LEAD", "PRODUCT_RESEARCHER"],
    icon: Settings,
  },
];

interface SidebarProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export default function Sidebar({ isCollapsed = false, onToggleCollapse }: SidebarProps = {}) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, status, update } = useSession();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const { totalUnread: chatUnreadCount, activeConversationId: activeChatConvId } = useChat();
  const hideMobileHeaderForChat = Boolean(pathname?.startsWith("/messages")) && Boolean(activeChatConvId);
  const [unreadCount, setUnreadCount] = useState(0);
  const [trendmapPendingCount, setTrendmapPendingCount] = useState(0);
  const [showSwitcher, setShowSwitcher] = useState(false);
  const [toast, setToast] = useState<{
    id?: number;
    title?: string;
    message: string;
    type?: string;
    category?: string;
    createdAt?: string | Date;
  } | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  // Close mobile drawer on route change
  useEffect(() => {
    setIsMobileOpen(false);
  }, [pathname]);

  // Close mobile drawer on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMobileOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (isMobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isMobileOpen]);

  const [profileOverride, setProfileOverride] = useState<{ name?: string; image?: string | null }>({});

  useEffect(() => {
    const handleProfileUpdate = (e: any) => {
      if (e.detail) {
        setProfileOverride((prev) => ({
          ...prev,
          ...(e.detail.name !== undefined ? { name: e.detail.name } : {}),
          ...(e.detail.image !== undefined ? { image: e.detail.image } : {}),
        }));
      }
    };
    window.addEventListener("user-profile-updated", handleProfileUpdate);
    return () => {
      window.removeEventListener("user-profile-updated", handleProfileUpdate);
    };
  }, []);

  const currentUser = session?.user
    ? {
      id: session.user.id,
      name: profileOverride.name ?? session.user.name ?? "User",
      email: session.user.email || "",
      role: (session.user.role || (session.user as any)?.roles?.[0] || null) as Role | null,
      image: profileOverride.image !== undefined ? profileOverride.image : (session.user.image || null),
    }
    : null;

  useEffect(() => {
    setIsMounted(true);
    if (!session?.user?.id) return;

    const userId = session.user.id;
    const audioObj = new Audio("/mixkit-software-interface-back-2575.wav");
    audioObj.preload = "none";

    // Fetch initial unread count
    fetch(`/api/notifications?userId=${userId}`)
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setUnreadCount(data.filter((n: any) => !n.isRead).length);
        }
      })
      .catch((err) => console.error("Failed to fetch initial notification count:", err));

    const unlockAudio = () => {
      audioObj.play()
        .then(() => {
          audioObj.pause();
          audioObj.currentTime = 0;
          window.removeEventListener("click", unlockAudio);
          window.removeEventListener("keydown", unlockAudio);
        })
        .catch(() => { });
    };
    window.addEventListener("click", unlockAudio);
    window.addEventListener("keydown", unlockAudio);

    let isSubscribed = true;
    let ws: WebSocket | null = null;
    let reconnectTimeout: NodeJS.Timeout | null = null;

    const connectWs = () => {
      if (!isSubscribed) return;
      try {
        const wsProtocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const wsHost = window.location.host;
        ws = new WebSocket(`${wsProtocol}//${wsHost}/ws`);

        ws.onopen = () => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "register", userId }));
          }
        };

        ws.onmessage = (event) => {
          try {
            const notif = JSON.parse(event.data);
            const isSelf = Boolean(notif.senderId && userId && String(notif.senderId) === String(userId));

            // If notice published, check if targeted to this user's role
            if (notif.type === "NOTICE_PUBLISHED") {
              const targetRolesRaw = notif.data?.targetRoles || notif.data?.targetRole || "ALL";
              const userRole = session?.user?.role;
              if (!isUserTargeted(targetRolesRaw, userRole)) {
                return;
              }
            }

            // Always dispatch real-time events first so NoticePopupModal and NoticeBoardPage update immediately without window reload
            if (notif.type === "NOTICE_PUBLISHED") {
              window.dispatchEvent(new CustomEvent("notice-published", { detail: notif }));
            }
            window.dispatchEvent(new CustomEvent("live-notification", { detail: notif }));

            // Skip sound and toast alerts for self-triggered non-notice actions
            if (isSelf && notif.type !== "NOTICE_PUBLISHED") {
              return;
            }

            // Notification preferences
            const soundEnabled = typeof window !== "undefined" ? localStorage.getItem("notif_sound_enabled") !== "false" : true;
            const toastEnabled = typeof window !== "undefined" ? localStorage.getItem("notif_toast_enabled") !== "false" : true;
            const soundVolStr = typeof window !== "undefined" ? localStorage.getItem("notif_sound_volume") : null;
            const soundVolume = soundVolStr !== null ? parseFloat(soundVolStr) : 0.8;
            const desktopEnabled = typeof window !== "undefined" ? localStorage.getItem("notif_desktop_enabled") === "true" : false;

            // Only alert if notification is not silent and has an active message
            if (!notif.silent && notif.message) {
              // Notices have their own dedicated center modal (NoticePopupModal),
              // so avoid showing a duplicate bottom-right toast card for NOTICE_PUBLISHED.
              if (toastEnabled && notif.type !== "NOTICE_PUBLISHED") {
                setToast({
                  id: notif.id,
                  message: notif.message,
                  type: notif.type,
                  category: notif.category || notif.data?.category,
                  createdAt: notif.createdAt,
                });
                setUnreadCount((prev) => prev + 1);
              }

              if (soundEnabled) {
                audioObj.volume = Math.max(0, Math.min(1, isNaN(soundVolume) ? 0.8 : soundVolume));
                audioObj.currentTime = 0;
                audioObj.play().catch(() => { });
              }

              if (desktopEnabled && typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
                try {
                  new Notification("Daily Work Report", {
                    body: notif.message,
                    icon: "/icon-192.png",
                    badge: "/icon-192.png",
                  });
                } catch (e) {
                  // Ignore notification construct errors on restricted environments
                }
              }
            }
          } catch (err) {
            console.error("Failed to parse live notification", err);
          }
        };

        ws.onclose = () => {
          if (isSubscribed) {
            reconnectTimeout = setTimeout(connectWs, 5000);
          }
        };

        ws.onerror = () => {
          // Handled gracefully by onclose
        };
      } catch (e) {
        if (isSubscribed) {
          reconnectTimeout = setTimeout(connectWs, 5000);
        }
      }
    };

    connectWs();

    return () => {
      isSubscribed = false;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (ws) ws.close();
      window.removeEventListener("click", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
    };
  }, [session?.user?.id]);

  useEffect(() => {
    if (!session?.user?.id) return;
    const userId = session.user.id;

    const refreshCount = () => {
      fetch(`/api/notifications?userId=${userId}`)
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data)) {
            setUnreadCount(data.filter((n: any) => !n.isRead).length);
          }
        })
        .catch((err) => console.error("Failed to fetch notification count:", err));
    };

    const refreshTrendmapCount = () => {
      fetch("/api/trendmap-products?limit=1&status=PENDING")
        .then((r) => r.json())
        .then((data) => {
          if (data?.counts?.pending !== undefined) {
            setTrendmapPendingCount(data.counts.pending);
          }
        })
        .catch(() => {});
    };

    refreshTrendmapCount();

    window.addEventListener("notifications-marked-read", refreshCount);
    window.addEventListener("notifications-updated", refreshCount);
    window.addEventListener("trendmap-updated", refreshTrendmapCount);

    return () => {
      window.removeEventListener("notifications-marked-read", refreshCount);
      window.removeEventListener("notifications-updated", refreshCount);
      window.removeEventListener("trendmap-updated", refreshTrendmapCount);
    };
  }, [session?.user?.id]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  const handleToastAction = async () => {
    if (!toast) return;

    if (toast.id) {
      try {
        await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notificationId: toast.id }),
        });
        setUnreadCount((prev) => Math.max(0, prev - 1));
        window.dispatchEvent(new CustomEvent("notifications-updated"));
      } catch (e) {
        console.error("Failed to mark notification as read", e);
      }
    }

    setToast(null);

    const userRole = session?.user?.role || "WRITER";
    const targetUrl = getNotificationTargetUrl(toast, userRole);
    router.push(targetUrl);
  };

  const userRole = (currentUser?.role || session?.user?.role || "").toUpperCase();
  const rawRoles: string[] = (session?.user as any)?.roles || [];
  const sessionRoles = useMemo(() => {
    const list = [...rawRoles, userRole].filter(Boolean).map((r) => r.toUpperCase());
    return Array.from(new Set(list));
  }, [rawRoles, userRole]);

  const [currentWorkspaceRole, setCurrentWorkspaceRole] = useState<string>(() =>
    getActiveWorkspace(userRole, sessionRoles)
  );

  const hasInitializedWorkspace = useRef(false);

  useEffect(() => {
    if (session?.user) {
      const uRole = (session.user.role || "").toUpperCase();
      const sRoles: string[] = (session.user as any)?.roles || (uRole ? [uRole] : []);
      const distinctRoles = Array.from(new Set([uRole, ...sRoles].filter(Boolean).map((r) => r.toUpperCase())));
      if (distinctRoles.length > 0) {
        document.cookie = `user_roles=${distinctRoles.join(",")}; path=/; max-age=31536000; SameSite=Lax`;
      }
      const active = getActiveWorkspace(uRole, distinctRoles);
      if (!hasInitializedWorkspace.current) {
        hasInitializedWorkspace.current = true;
        setCurrentWorkspaceRole(active);
        localStorage.setItem("active_workspace_role", active);
        document.cookie = `active_workspace_role=${active}; path=/; max-age=31536000; SameSite=Lax`;
      } else if (!distinctRoles.includes(currentWorkspaceRole)) {
        setCurrentWorkspaceRole(active);
        localStorage.setItem("active_workspace_role", active);
        document.cookie = `active_workspace_role=${active}; path=/; max-age=31536000; SameSite=Lax`;
        window.dispatchEvent(new CustomEvent("workspace-changed", { detail: { role: active } }));
      }
    }
  }, [session?.user, currentWorkspaceRole]);

  // If session shows no role, poll user profile once in case admin just approved/assigned role
  useEffect(() => {
    if (session?.user?.id && !session.user.role && rawRoles.length === 0) {
      fetch(`/api/users/${session.user.id}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((fresh) => {
          if (fresh && (fresh.role || (fresh.siteAccess && fresh.siteAccess.length > 0))) {
            update();
          }
        })
        .catch(() => {});
    }
  }, [session?.user?.id, session?.user?.role, rawRoles.length, update]);

  useEffect(() => {
    const handleWorkspaceChanged = (e: any) => {
      if (e.detail?.role && e.detail.role !== currentWorkspaceRole) {
        setCurrentWorkspaceRole(e.detail.role);
      }
    };
    window.addEventListener("workspace-changed", handleWorkspaceChanged);
    return () => window.removeEventListener("workspace-changed", handleWorkspaceChanged);
  }, [currentWorkspaceRole]);

  const handleSwitchWorkspace = (newRole: string) => {
    const upperRole = newRole.toUpperCase();
    if (upperRole === currentWorkspaceRole) return;

    // 1. Immediately update UI state on click
    setCurrentWorkspaceRole(upperRole);

    // 2. Persist in storage/cookies and broadcast
    setActiveWorkspace(upperRole, sessionRoles);
    window.dispatchEvent(new CustomEvent("workspaceRoleChanged", { detail: { role: upperRole } }));
    window.dispatchEvent(new CustomEvent("workspace-changed", { detail: { role: upperRole } }));

    // 3. Route check
    const allowed = NAV_ITEMS.some((item) => {
      if (item.href === "/" && pathname === "/") return true;
      if (pathname.startsWith(item.href) && item.href !== "/") {
        return item.roles.some((r) => r.toUpperCase() === upperRole);
      }
      return false;
    });

    if (!allowed && pathname !== "/") {
      router.push("/");
    }
  };

  const effectiveWorkspace = currentWorkspaceRole || userRole || "WRITER";

  const visibleNavItems = effectiveWorkspace
    ? NAV_ITEMS.filter((item) => {
      if (item.href === "/trendmap-products" && sessionRoles.includes("PRODUCT_RESEARCHER")) {
        return true;
      }
      return item.roles.some((r) => r.toUpperCase() === effectiveWorkspace.toUpperCase());
    })
    : [];

  const activeHref = visibleNavItems.reduce((best, item) => {
    if (item.href === "/products" && (pathname === "/product-types" || pathname.startsWith("/product-types/"))) {
      return item.href;
    }
    if (pathname.startsWith(item.href) && item.href.length > best.length) {
      if (item.href === "/" && pathname !== "/") return best;
      return item.href;
    }
    return best;
  }, "");

  const isActive = (href: string) => href === activeHref;
  return (
    <>
      {/* Mobile Top Header (hidden during full-screen mobile chat conversation) */}
      {!hideMobileHeaderForChat && (
      <header className="lg:hidden fixed top-0 left-0 right-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-[#CBCBCB]/40 dark:border-slate-700 px-3 sm:px-4 flex items-center justify-between gap-2 shadow-xs" suppressHydrationWarning>
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            onClick={() => setIsMobileOpen(true)}
            className="p-2 -ml-1 rounded-lg text-[#4A4A4A] dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-[#FAF9F5] dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Link href="/" className="flex items-center min-w-0">
            <BrandLogo className="h-10 w-auto max-w-full" />
          </Link>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="p-2 rounded-lg text-[#4A4A4A] dark:text-slate-200 hover:bg-[#FAF9F5] dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title={`Switch to ${resolvedTheme === "dark" ? "Light" : "Dark"} mode`}
            aria-label={`Switch to ${resolvedTheme === "dark" ? "Light" : "Dark"} mode`}
          >
            {resolvedTheme === "dark" ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
          </button>
          <Link href="/notifications" className="relative p-2 rounded-lg text-[#4A4A4A] dark:text-slate-200 hover:bg-[#FAF9F5] dark:hover:bg-slate-800 transition-colors" aria-label="Notifications">
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 bg-rose-500 text-white font-bold text-[9px] min-w-[14px] h-[14px] px-1 rounded-full flex items-center justify-center animate-pulse">
                {unreadCount}
              </span>
            )}
          </Link>
          {currentUser && (
            <div className="w-7 h-7 rounded-full bg-[#6D8196]/15 dark:bg-slate-800 text-[#3D4F61] dark:text-slate-200 flex items-center justify-center text-xs font-bold border border-[#6D8196]/30 dark:border-slate-700 shrink-0">
              {currentUser.name.charAt(0)}
            </div>
          )}
        </div>
      </header>
      )}

      {/* Mobile Drawer Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-40 lg:hidden animate-fadeIn"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Drawer */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 ${
          isCollapsed ? "w-[min(16rem,85vw)] lg:w-20" : "w-[min(16rem,85vw)] lg:w-64"
        } bg-white dark:bg-slate-900 flex flex-col border-r border-[#CBCBCB]/50 dark:border-slate-800 shadow-xs transition-all duration-300 ease-in-out lg:z-40 lg:translate-x-0 ${
          isMobileOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full lg:translate-x-0"
        }`}
        suppressHydrationWarning
      >
        {/* Desktop Collapse / Expand Toggle Button */}
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:flex items-center justify-center absolute -right-3 top-7 z-50 w-6 h-6 rounded-full bg-white dark:bg-slate-800 border border-[#CBCBCB]/80 dark:border-slate-700 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-50 dark:hover:bg-slate-700 shadow-sm transition-all cursor-pointer"
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
        )}

        {/* Logo Header */}
        <div
          className={`border-b border-[#CBCBCB]/40 dark:border-slate-800 flex items-center justify-between gap-2 transition-all ${
            isCollapsed ? "px-4 lg:px-2 py-2 lg:py-3.5 lg:justify-center" : "px-4 py-2"
          }`}
          suppressHydrationWarning
        >
          <Link
            href="/"
            className={`flex items-center min-w-0 group cursor-pointer ${
              isCollapsed ? "flex-1 lg:flex-initial lg:justify-center" : "flex-1"
            }`}
            title="Article Flow"
            suppressHydrationWarning
          >
            {isCollapsed ? (
              <>
                <div className="lg:hidden min-w-0">
                  <BrandLogo className="h-16 w-auto max-w-full group-hover:scale-[1.02] transition-transform" />
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icon-192.png"
                  alt="Article Flow"
                  className="hidden lg:block w-9 h-9 rounded-xl object-contain shrink-0 mx-auto group-hover:scale-105 transition-transform select-none"
                />
              </>
            ) : (
              <BrandLogo className="h-16 w-auto max-w-full group-hover:scale-[1.02] transition-transform" />
            )}
          </Link>
          {/* Mobile close button */}
          <button
            onClick={() => setIsMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Multi-Role Workspace Selector in Sidebar */}
        {sessionRoles.length > 1 && !sessionRoles.includes("SUPER_ADMIN") && !sessionRoles.includes("ADMIN") && (
          <div className={`pt-3 pb-2 border-b border-zinc-100 dark:border-zinc-800 ${isCollapsed ? "px-4 lg:px-2" : "px-4"}`}>
            <div className="p-2 bg-zinc-50 dark:bg-zinc-900/60 rounded-xl border border-zinc-200/60 dark:border-zinc-800">
              <div className={`flex items-center justify-between text-[10px] font-bold text-zinc-400 uppercase tracking-wider mb-1.5 px-0.5 ${isCollapsed ? "lg:hidden" : ""}`}>
                <span>Active Workspace</span>
              </div>
              <div className={`grid grid-cols-2 gap-1 ${isCollapsed ? "lg:grid-cols-1" : ""}`}>
                {sessionRoles.includes("TEAM_LEAD") && (
                  <button
                    type="button"
                    onClick={() => handleSwitchWorkspace("TEAM_LEAD")}
                    className={`px-1.5 py-1.5 rounded-lg text-[10px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                      effectiveWorkspace === "TEAM_LEAD"
                        ? "bg-zinc-950 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] shadow-2xs border border-zinc-950 dark:border-[#2A313B]"
                        : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                    }`}
                    title="Switch to Team Lead Workspace"
                  >
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span className={isCollapsed ? "lg:hidden" : ""}>TL</span>
                  </button>
                )}
                {sessionRoles.includes("WRITER") && (
                  <button
                    type="button"
                    onClick={() => handleSwitchWorkspace("WRITER")}
                    className={`px-1.5 py-1.5 rounded-lg text-[10px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                      effectiveWorkspace === "WRITER"
                        ? "bg-zinc-950 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] shadow-2xs border border-zinc-950 dark:border-[#2A313B]"
                        : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                    }`}
                    title="Switch to Writer Workspace"
                  >
                    <PenLine className="w-3.5 h-3.5 shrink-0" />
                    <span className={isCollapsed ? "lg:hidden" : ""}>Writer</span>
                  </button>
                )}
                {sessionRoles.includes("LINKER") && (
                  <button
                    type="button"
                    onClick={() => handleSwitchWorkspace("LINKER")}
                    className={`px-1.5 py-1.5 rounded-lg text-[10px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                      effectiveWorkspace === "LINKER"
                        ? "bg-zinc-950 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] shadow-2xs border border-zinc-950 dark:border-[#2A313B]"
                        : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                    }`}
                    title="Switch to Linker Workspace"
                  >
                    <Link2 className="w-3.5 h-3.5 shrink-0" />
                    <span className={isCollapsed ? "lg:hidden" : ""}>Linker</span>
                  </button>
                )}
                {sessionRoles.includes("PRODUCT_RESEARCHER") && (
                  <button
                    type="button"
                    onClick={() => handleSwitchWorkspace("PRODUCT_RESEARCHER")}
                    className={`px-1.5 py-1.5 rounded-lg text-[10px] font-bold transition flex items-center justify-center gap-1 cursor-pointer ${
                      effectiveWorkspace === "PRODUCT_RESEARCHER"
                        ? "bg-zinc-950 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] shadow-2xs border border-zinc-950 dark:border-[#2A313B]"
                        : "text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                    }`}
                    title="Switch to Product Researcher Workspace"
                  >
                    <Compass className="w-3.5 h-3.5 shrink-0" />
                    <span className={isCollapsed ? "lg:hidden" : ""}>PR</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Navigation */}
        <nav className={`flex-1 py-5 space-y-1 overflow-y-auto ${isCollapsed ? "lg:px-0 pr-1 lg:pr-0" : "pr-1"}`}>
          {effectiveWorkspace === "GUEST" && (
            <div className={`mx-3 mb-3 p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs ${isCollapsed ? "lg:hidden" : ""}`}>
              <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300 mb-1">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Pending Approval</span>
              </div>
              <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-snug">
                Guest view mode. You can view the Product List and Commission List while waiting for admin activation.
              </p>
            </div>
          )}

          {status === "loading" || !isMounted ? (
            <div className="space-y-2 px-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-9 bg-zinc-100 dark:bg-zinc-800/60 rounded-xl animate-pulse" />
              ))}
            </div>
          ) : visibleNavItems.length > 0 ? (
            visibleNavItems.map((item) => {
              const active = isActive(item.href);
              const displayLabel =
                item.href === "/commissions" && effectiveWorkspace === "GUEST"
                  ? "Commission List"
                  : item.label;
              const badgeCount =
                item.label === "Notifications"
                  ? unreadCount
                  : item.label === "Messages"
                  ? chatUnreadCount
                  : item.label === "Products from Trendmap"
                  ? trendmapPendingCount
                  : 0;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  title={displayLabel}
                  aria-label={displayLabel}
                  onClick={() => setIsMobileOpen(false)}
                  className={`flex items-center gap-3 mx-3 px-3.5 py-2.5 text-sm transition-all duration-200 group rounded-xl relative ${
                    isCollapsed ? "lg:justify-center lg:mx-2.5 lg:px-2" : ""
                  } ${
                    active
                      ? "bg-zinc-950 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] dark:border dark:border-[#2A313B] font-semibold shadow-2xs"
                      : "text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 dark:text-[#A3ACB8] dark:hover:text-[#F3F5F7] dark:hover:bg-[#1C222B] font-medium"
                  }`}
                >
                  <span
                    className={`relative shrink-0 ${
                      active
                        ? "text-white dark:text-[#8EAAC4]"
                        : "text-zinc-400 group-hover:text-zinc-950 dark:text-[#77818E] dark:group-hover:text-[#F3F5F7] transition-colors"
                    }`}
                  >
                    <item.icon className="w-4 h-4" strokeWidth={active ? 2.5 : 2} />
                    {isCollapsed && badgeCount > 0 && (
                      <span
                        className={`hidden lg:flex absolute -top-1.5 -right-2 font-bold text-[8px] px-1 rounded-full items-center justify-center min-w-[14px] h-[14px] shadow-xs ${
                          item.label === "Notifications" || item.label === "Messages"
                            ? "bg-rose-500 text-white"
                            : "bg-blue-600 text-white"
                        }`}
                      >
                        {badgeCount > 99 ? "99+" : badgeCount}
                      </span>
                    )}
                  </span>
                  <div className={`flex-1 flex items-center justify-between min-w-0 ${isCollapsed ? "lg:hidden" : ""}`}>
                    <span className="truncate">{displayLabel}</span>
                    {item.label === "Notifications" && unreadCount > 0 && (
                      <span className="bg-zinc-950 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] dark:border dark:border-[#2A313B] font-bold text-[9px] px-1.5 py-0.5 rounded-full flex items-center justify-center min-w-[16px] h-[16px] shadow-sm mr-2">
                        {unreadCount}
                      </span>
                    )}
                    {item.label === "Messages" && chatUnreadCount > 0 && (
                      <span className="bg-rose-500 text-white font-bold text-[9px] px-1.5 py-0.5 rounded-full flex items-center justify-center min-w-[16px] h-[16px] shadow-sm mr-2">
                        {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
                      </span>
                    )}
                    {item.label === "Products from Trendmap" && trendmapPendingCount > 0 && (
                      <span className="bg-blue-600 text-white dark:bg-blue-500 font-bold text-[9px] px-1.5 py-0.5 rounded-full flex items-center justify-center min-w-[16px] h-[16px] shadow-sm mr-2">
                        {trendmapPendingCount}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })
          ) : (
            <div className={`px-6 py-4 text-xs text-zinc-400 dark:text-zinc-500 ${isCollapsed ? "lg:hidden" : ""}`}>
              No navigation items available for this role.
            </div>
          )}
        </nav>

        {/* Quick Theme Switcher */}
        <div
          className={`px-3.5 py-2.5 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs ${
            isCollapsed ? "lg:justify-center lg:px-2" : ""
          }`}
          suppressHydrationWarning
        >
          <span className={`text-[11px] font-bold text-zinc-500 flex items-center gap-1.5 ${isCollapsed ? "lg:hidden" : ""}`}>
            {resolvedTheme === "dark" ? <Moon className="w-3.5 h-3.5 text-zinc-300" /> : <Sun className="w-3.5 h-3.5 text-zinc-700" />}
            <span>Theme</span>
          </span>
          {isCollapsed && (
            <button
              type="button"
              onClick={() => setTheme(theme === "light" ? "dark" : theme === "dark" ? "system" : "light")}
              className="hidden lg:flex p-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition cursor-pointer"
              title={`Theme: ${theme || "system"} (Click to cycle)`}
              aria-label="Toggle theme"
            >
              {theme === "light" ? (
                <Sun className="w-4 h-4" />
              ) : theme === "dark" ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Monitor className="w-4 h-4" />
              )}
            </button>
          )}
          <div className={`flex items-center bg-zinc-100 dark:bg-zinc-900 p-0.5 rounded-lg border border-zinc-200 dark:border-zinc-800 ${isCollapsed ? "lg:hidden" : ""}`}>
            <button
              onClick={() => setTheme("light")}
              className={`p-1.5 rounded-md transition cursor-pointer ${theme === "light"
                  ? "bg-zinc-950 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] dark:border dark:border-[#2A313B] shadow-xs"
                  : "text-zinc-400 hover:text-zinc-900 dark:text-[#77818E] dark:hover:text-[#F3F5F7]"
                }`}
              title="Light theme"
            >
              <Sun className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setTheme("dark")}
              className={`p-1.5 rounded-md transition cursor-pointer ${theme === "dark"
                  ? "bg-zinc-950 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] dark:border dark:border-[#2A313B] shadow-xs"
                  : "text-zinc-400 hover:text-zinc-900 dark:text-[#77818E] dark:hover:text-[#F3F5F7]"
                }`}
              title="Dark theme"
            >
              <Moon className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setTheme("system")}
              className={`p-1.5 rounded-md transition cursor-pointer ${theme === "system"
                  ? "bg-zinc-950 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] dark:border dark:border-[#2A313B] shadow-xs"
                  : "text-zinc-400 hover:text-zinc-900 dark:text-[#77818E] dark:hover:text-[#F3F5F7]"
                }`}
              title="System theme"
            >
              <Monitor className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* User Switcher (mock auth) */}
        <div
          className={`px-3 py-4 border-t border-zinc-100 dark:border-zinc-800 relative bg-zinc-50/50 dark:bg-zinc-900/50 ${
            isCollapsed ? "lg:px-2" : ""
          }`}
          suppressHydrationWarning
        >
          {isMounted && status !== "loading" && currentUser ? (
            <>
              <button
                onClick={() => setShowSwitcher(!showSwitcher)}
                title={`${currentUser.name} (${effectiveWorkspace.replace(/_/g, " ")})`}
                className={`w-full flex items-center gap-3 p-2.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-850 border border-zinc-200 dark:border-zinc-800 shadow-sm transition-all cursor-pointer ${
                  isCollapsed ? "lg:justify-center lg:p-2" : ""
                }`}
              >
                <div className="w-8 h-8 rounded-full bg-zinc-900 text-white dark:bg-[#1C222B] dark:text-[#F3F5F7] flex items-center justify-center text-xs font-bold flex-shrink-0 border border-zinc-200 dark:border-[#2A313B] overflow-hidden">
                  {currentUser.image ? (
                    <img src={currentUser.image} alt={currentUser.name} className="w-full h-full object-cover" />
                  ) : (
                    <span>{currentUser.name.charAt(0)}</span>
                  )}
                </div>
                <div className={`flex-1 text-left min-w-0 ${isCollapsed ? "lg:hidden" : ""}`}>
                  <p className="text-zinc-900 dark:text-zinc-100 text-xs font-bold truncate">{currentUser.name}</p>
                  {sessionRoles.length > 1 ? (
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="text-[10px] font-bold text-zinc-600 dark:text-zinc-400">
                        {effectiveWorkspace === "TEAM_LEAD"
                          ? "TL Workspace"
                          : effectiveWorkspace === "LINKER"
                          ? "Linker Workspace"
                          : effectiveWorkspace === "PRODUCT_RESEARCHER"
                          ? "PR Workspace"
                          : effectiveWorkspace === "ADMIN"
                          ? "Admin Workspace"
                          : effectiveWorkspace === "SUPER_ADMIN"
                          ? "Super Admin"
                          : "Writer Workspace"}
                      </span>
                    </div>
                  ) : (currentUser.role || sessionRoles[0] || userRole) ? (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block mt-0.5 ${ROLE_COLORS[((currentUser.role || sessionRoles[0] || userRole) as Role)] || "bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200"}`}>
                      {(currentUser.role || sessionRoles[0] || userRole).replace("_", " ")}
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-zinc-400 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 px-2 py-0.5 rounded-full inline-block mt-0.5">
                      No Role Assigned
                    </span>
                  )}
                </div>
                <svg className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${showSwitcher ? "rotate-180" : ""} ${isCollapsed ? "lg:hidden" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {showSwitcher && (
                <div
                  className={`absolute bottom-full left-3 right-3 mb-2 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden z-50 p-1.5 space-y-1 ${
                    isCollapsed ? "lg:left-full lg:right-auto lg:bottom-2 lg:mb-0 lg:ml-3 lg:w-64" : ""
                  }`}
                >
                  {/* Dev role switcher */}
                  {process.env.NODE_ENV === "development" && (
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-700 mb-1 text-left">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Dev: Switch Role</p>
                      <div className="grid grid-cols-2 gap-1">
                        {(["SUPER_ADMIN", "ADMIN", "TEAM_LEAD", "LINKER", "WRITER", "PRODUCT_RESEARCHER"] as const).map((r) => (
                          <button
                            key={r}
                            onClick={async () => {
                              try {
                                const res = await fetch("/api/dev/switch-role", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ userId: currentUser.id, role: r }),
                                });
                                if (res.ok) {
                                  setActiveWorkspace(r, [r]);
                                  await update({ role: r });
                                  window.location.href = "/";
                                }
                              } catch (err) {
                                console.error("Failed to switch role:", err);
                              }
                            }}
                            className={`px-2 py-1 text-[9px] font-bold rounded text-center transition cursor-pointer border ${currentUser.role === r
                                ? "bg-slate-900 dark:bg-[#6D8196] border-slate-900 dark:border-[#6D8196] text-white"
                                : "bg-slate-50 dark:bg-slate-700/50 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                              }`}
                          >
                            {r.replace("_", " ")}
                          </button>
                        ))}
                        <button
                          onClick={async () => {
                            try {
                              const res = await fetch("/api/dev/switch-role", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ userId: currentUser.id, role: null }),
                              });
                              if (res.ok) {
                                localStorage.removeItem("active_workspace_role");
                                document.cookie = "active_workspace_role=; path=/; max-age=0; SameSite=Lax";
                                document.cookie = "user_roles=; path=/; max-age=0; SameSite=Lax";
                                await update({ role: null });
                                window.dispatchEvent(new CustomEvent("workspace-changed", { detail: { role: null } }));
                                window.location.href = "/";
                              }
                            } catch (err) {
                              console.error("Failed to switch role:", err);
                            }
                          }}
                          className={`col-span-2 px-2 py-1 text-[9px] font-bold rounded text-center transition cursor-pointer border ${currentUser.role === null
                              ? "bg-slate-900 dark:bg-[#6D8196] border-slate-900 dark:border-[#6D8196] text-white"
                              : "bg-slate-50 dark:bg-slate-700/50 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                            }`}
                        >
                          No Role (Null)
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    onClick={() => signOut({ callbackUrl: "/auth/signin" })}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg text-slate-700 dark:text-slate-200 font-semibold text-xs transition cursor-pointer"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                    Sign Out
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="w-full h-[62px] p-2.5 rounded-xl bg-slate-100/50 animate-pulse border border-slate-200/50" suppressHydrationWarning />
          )}
        </div>
      </aside>

      {/* Real-time compact notification banner */}
      {toast && (
        <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:bottom-5 sm:right-5 z-[99999] animate-fadeIn max-w-[calc(100vw-2rem)] sm:max-w-[380px] mx-auto sm:mx-0 w-auto flex justify-end">
          <ArchedNotificationCard
            category={toast.category}
            type={toast.type}
            count={unreadCount || 1}
            title={toast.title}
            message={toast.message}
            createdAt={toast.createdAt}
            actionLabel="View Details"
            onAction={handleToastAction}
            onClose={() => setToast(null)}
          />
        </div>
      )}
    </>
  );
}
