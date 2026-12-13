"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { AnimatedHeaderBellIcon } from "@/components/ui/animated-header-icons";
import { useUserAuth } from "@/context/user-auth-context";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { fetchAnnouncementShared } from "@/lib/announcement-client";

const NotificationOverlay = dynamic(() => import("./notification-overlay"), {
  ssr: false,
});

export interface MovieReportItem {
  id: string;
  movieSlug: string;
  movieName: string;
  episodeName?: string;
  serverName?: string;
  issueType: string;
  description?: string;
  status: "pending" | "resolved";
  createdAt: number;
  userId?: string;
  userEmail?: string;
  userName?: string;
  resolvedAt?: number;
}

export interface SystemNotificationItem {
  id: string;
  title: string;
  content: string;
  type: "info" | "warning" | "success" | "update";
  link?: string;
  createdAt: number;
  author?: string;
}

const DEFAULT_FALLBACK_NOTIFICATIONS: SystemNotificationItem[] = [
  {
    id: "sys_update_v2026_release",
    title: "Bản cập nhật mới đã phát hành",
    content:
      "Bản cập nhật mới đã phát hành với giao diện mới và cải thiện server tốc độ cao, mượt mà hơn. Chúc mọi người xem phim vui vẻ. Thân chào!",
    type: "update",
    createdAt: 1793545700000,
    author: "Ban Quản Trị",
  },
  {
    id: "sys_feature_report_2026",
    title: "Tính năng Báo lỗi tập phim",
    content:
      "Nếu bạn gặp sự cố khi xem phim (video đứng hình, mất tiếng, lệch sub), hãy bấm nút 'Báo lỗi tập' để đội ngũ kỹ thuật khắc phục ngay nhé.",
    type: "info",
    createdAt: 1791495899231,
    author: "Ban Quản Trị",
  },
  {
    id: "sys_welcome_2026",
    title: "Chào mừng bạn ghé thăm!",
    content:
      "Chúc bạn có những giây phút xem phim thư giãn tuyệt vời với hơn 50.000+ tựa phim bom tấn và tập mới cập nhật liên tục hoàn toàn miễn phí.",
    type: "success",
    createdAt: 1791341099231,
    author: "Ban Quản Trị",
  },
];

let sharedReportCache: { userId: string; data: any; ts: number } | null = null;
let sharedReportInflight: Promise<any> | null = null;

async function fetchReportsShared(userId: string, force = false): Promise<any> {
  const now = Date.now();
  if (!force && sharedReportCache && sharedReportCache.userId === userId && now - sharedReportCache.ts < 30_000) {
    return sharedReportCache.data;
  }
  if (!force && sharedReportInflight) {
    return sharedReportInflight;
  }
  sharedReportInflight = fetch("/api/report", {
    method: "GET",
    signal: AbortSignal.timeout(6000),
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.success) {
        sharedReportCache = { userId, data, ts: Date.now() };
      }
      return data;
    })
    .catch(() => null)
    .finally(() => {
      sharedReportInflight = null;
    });
  return sharedReportInflight;
}

export default function NotificationBell({ className }: { className?: string }) {
  const { user, openAuthModal } = useUserAuth();
  const userId = user?.id || "";
  const userRole = user?.role || "";
  const [isOpen, setIsOpen] = useState(false);

  const [systemNotifs, setSystemNotifs] = useState<SystemNotificationItem[]>(
    DEFAULT_FALLBACK_NOTIFICATIONS
  );
  const [announcementBanner, setAnnouncementBanner] = useState<{
    enabled: boolean;
    text: string;
    link?: string;
    type?: string;
  } | null>(null);

  const [reports, setReports] = useState<MovieReportItem[]>([]);
  const [pendingReportsCount, setPendingReportsCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [readSystemIds, setReadSystemIds] = useState<string[]>([]);

  const isSuperAdmin = Boolean(
    user && (user.role === "admin" || user.role === "superadmin")
  );

  useEffect(() => {
    try {
      const cached = localStorage.getItem("hiphim_cached_system_notifs");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSystemNotifs(parsed);
        }
      }
      const stored = localStorage.getItem("hiphim_read_notif_ids_v2");
      if (stored) {
        setReadSystemIds(JSON.parse(stored));
      }
    } catch {}
  }, []);

  const markAllSystemAsRead = useCallback(() => {
    const allIds = [
      ...systemNotifs.map((n) => n.id),
      announcementBanner?.text ? `banner_${announcementBanner.text.slice(0, 15)}` : "",
    ].filter(Boolean);

    setReadSystemIds((prev) => {
      const next = Array.from(new Set([...prev, ...allIds]));
      try {
        localStorage.setItem("hiphim_read_notif_ids_v2", JSON.stringify(next));
      } catch {}
      return next;
    });
    toast.success("Đã đánh dấu tất cả thông báo là đã đọc.");
  }, [systemNotifs, announcementBanner]);

  const fetchSystemNotifications = useCallback(async () => {
    try {
      const data = await fetchAnnouncementShared();
      if (data?.success) {
        if (Array.isArray(data.notifications)) {
          setSystemNotifs(data.notifications);
          try {
            localStorage.setItem(
              "hiphim_cached_system_notifs",
              JSON.stringify(data.notifications)
            );
          } catch {}
        }
        if (data.announcement) {
          setAnnouncementBanner(data.announcement);
        }
      }
    } catch {}
  }, []);

  const fetchReports = useCallback(
    async (isSilent = false, force = false) => {
      if (!userId) {
        setReports([]);
        setPendingReportsCount(0);
        return;
      }

      if (!isSilent) setIsLoading(true);
      try {
        const data = await fetchReportsShared(userId, force);
        if (data?.success && Array.isArray(data.reports)) {
          setReports(data.reports);
          if (data.isAdmin) {
            setPendingReportsCount(
              typeof data.pendingCount === "number"
                ? data.pendingCount
                : data.reports.filter((r: MovieReportItem) => r.status === "pending").length
            );
          } else {
            const resolvedCount = data.reports.filter(
              (r: MovieReportItem) => r.status === "resolved"
            ).length;
            setPendingReportsCount(resolvedCount);
          }
        }
      } catch {
      } finally {
        if (!isSilent) setIsLoading(false);
      }
    },
    [userId, userRole]
  );

  const lastRefreshRef = useRef<number>(0);

  const refreshAll = useCallback(
    async (isSilent = false) => {
      lastRefreshRef.current = Date.now();
      if (!isSilent) setIsLoading(true);
      await Promise.all([fetchSystemNotifications(), fetchReports(true)]);
      if (!isSilent) setIsLoading(false);
    },
    [fetchSystemNotifications, fetchReports]
  );

  // Defer initial background fetch until idle so it never blocks LCP or initial hydration TBT
  useEffect(() => {
    let idleId: any = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerInitial = () => {
      refreshAll(true);
    };

    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      idleId = (window as any).requestIdleCallback(triggerInitial, { timeout: 2200 });
    } else {
      fallbackTimer = setTimeout(triggerInitial, 800);
    }

    const handleVis = () => {
      if (document.visibilityState === "visible") {
        const now = Date.now();
        if (now - lastRefreshRef.current >= 900_000) {
          refreshAll(true);
        }
      }
    };
    document.addEventListener("visibilitychange", handleVis);

    const interval = setInterval(() => {
      refreshAll(true);
    }, 900000);

    return () => {
      if (idleId !== null && typeof window !== "undefined") {
        (window as any).cancelIdleCallback?.(idleId);
      }
      if (fallbackTimer) clearTimeout(fallbackTimer);
      document.removeEventListener("visibilitychange", handleVis);
      clearInterval(interval);
    };
  }, [refreshAll]);

  useEffect(() => {
    const handleReportCreated = (e: any) => {
      const newReport: MovieReportItem = e.detail;
      if (!newReport) return;

      setReports((prev) => [newReport, ...prev.filter((r) => r.id !== newReport.id)]);

      if (isSuperAdmin) {
        setPendingReportsCount((c) => c + 1);
        toast.info("🔔 Báo lỗi tập mới vừa được gửi", {
          description: `${newReport.movieName} ${newReport.episodeName ? `(${newReport.episodeName})` : ""}`,
        });
      }
    };

    const handleReportStatusChanged = (e: any) => {
      const { id, status } = e.detail || {};
      if (!id || !status) return;

      setReports((prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, status, resolvedAt: status === "resolved" ? Date.now() : undefined } : r
        )
      );

      if (isSuperAdmin) {
        setPendingReportsCount((prev) =>
          Math.max(0, status === "resolved" ? prev - 1 : prev + 1)
        );
      }
    };

    const handleSystemNotifCreated = (e: any) => {
      const newNotif: SystemNotificationItem = e.detail;
      if (!newNotif) return;
      setSystemNotifs((prev) => [newNotif, ...prev.filter((n) => n.id !== newNotif.id)]);
      toast.info(`📢 Thông báo mới: ${newNotif.title}`);
    };

    window.addEventListener("report-created", handleReportCreated);
    window.addEventListener("report-status-changed", handleReportStatusChanged);
    window.addEventListener("system-notification-created", handleSystemNotifCreated);

    return () => {
      window.removeEventListener("report-created", handleReportCreated);
      window.removeEventListener("report-status-changed", handleReportStatusChanged);
      window.removeEventListener("system-notification-created", handleSystemNotifCreated);
    };
  }, [isSuperAdmin]);

  const handleMarkResolved = async (reportId: string, currentStatus: "pending" | "resolved") => {
    const newStatus = currentStatus === "pending" ? "resolved" : "pending";
    try {
      setUpdatingId(reportId);
      let res = await fetch("/api/report", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: reportId, status: newStatus }),
      });

      if (res.status === 405 || !res.ok) {
        const fallbackRes = await fetch("/api/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "update_status", id: reportId, status: newStatus }),
        });
        if (fallbackRes.ok) {
          res = fallbackRes;
        }
      }

      const data = await res.json().catch(() => null);
      if (data && data.success) {
        setReports((prev) =>
          prev.map((r) =>
            r.id === reportId
              ? { ...r, status: newStatus, resolvedAt: newStatus === "resolved" ? Date.now() : undefined }
              : r
          )
        );

        if (newStatus === "resolved") {
          setPendingReportsCount((prev) => Math.max(0, prev - 1));
          toast.success("Đã đánh dấu tập phim này đã sửa xong!");
        } else {
          setPendingReportsCount((prev) => prev + 1);
          toast.info("Đã chuyển lại sang chờ xử lý.");
        }

        window.dispatchEvent(
          new CustomEvent("report-status-changed", {
            detail: { id: reportId, status: newStatus },
          })
        );
      } else {
        toast.error((data && data.error) || "Không thể cập nhật trạng thái.");
      }
    } catch {
      toast.error("Có lỗi xảy ra khi cập nhật.");
    } finally {
      setUpdatingId(null);
    }
  };

  const unreadSystemCount = systemNotifs.filter((n) => !readSystemIds.includes(n.id)).length;
  const isBannerUnread =
    announcementBanner?.enabled &&
    Boolean(announcementBanner.text) &&
    !readSystemIds.includes(`banner_${announcementBanner.text.slice(0, 15)}`);

  const totalSystemUnread = unreadSystemCount + (isBannerUnread ? 1 : 0);
  const totalSystemCount =
    systemNotifs.length + (announcementBanner?.enabled && announcementBanner.text ? 1 : 0);
  const userResolvedCount = user
    ? reports.filter((r) => r.status === "resolved").length
    : 0;

  const hasUnread = isSuperAdmin
    ? pendingReportsCount > 0
    : totalSystemUnread > 0 || userResolvedCount > 0;

  const badgeCount = isSuperAdmin
    ? pendingReportsCount > 0
      ? pendingReportsCount
      : totalSystemCount
    : totalSystemUnread > 0
      ? totalSystemUnread + userResolvedCount
      : totalSystemCount > 0
        ? totalSystemCount + userResolvedCount
        : 0;

  const [isBumping, setIsBumping] = useState(false);
  const prevBadgeCountRef = useRef(badgeCount);

  useEffect(() => {
    if (prevBadgeCountRef.current !== badgeCount) {
      prevBadgeCountRef.current = badgeCount;
      setIsBumping(true);
      const timer = setTimeout(() => setIsBumping(false), 500);
      return () => clearTimeout(timer);
    }
  }, [badgeCount]);

  const handleClose = useCallback(() => setIsOpen(false), []);

  return (
    <div className={cn("relative shrink-0 pointer-events-auto", className)}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          "relative flex items-center justify-center sm:justify-start gap-2 h-9 sm:h-9.5 w-9 sm:w-auto px-0 sm:px-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-brand-green/50 text-white transition-all duration-200 group cursor-pointer active:scale-95 shadow-sm select-none",
          isOpen && "border-brand-green bg-brand-green/15 text-brand-green shadow-[0_0_15px_rgba(32,214,107,0.25)]"
        )}
        aria-label="Thông báo hệ thống và báo lỗi tập"
        title="Thông báo"
      >
        <div className="relative shrink-0 flex items-center justify-center">
          <AnimatedHeaderBellIcon
            size={18}
            hasUnread={badgeCount > 0 && hasUnread}
            isOpen={isOpen}
          />

          {badgeCount > 0 && (
            <span
              className={cn(
                "absolute -top-1 -right-1.5 w-4.5 h-4.5 rounded-full pointer-events-none animate-notif-radar",
                isSuperAdmin && pendingReportsCount > 0 ? "bg-amber-400" : "bg-brand-green"
              )}
            />
          )}

          {badgeCount > 0 && (
            <span
              className={cn(
                "absolute -top-1.5 -right-2 min-w-[17px] h-4 px-1 rounded-full flex items-center justify-center font-mono font-black text-[9.5px] leading-none select-none z-10 transition-all duration-300 pointer-events-none shrink-0",
                "ring-2 ring-[#0B100E] shadow-sm",
                isSuperAdmin && pendingReportsCount > 0
                  ? "bg-gradient-to-tr from-amber-500 via-rose-500 to-red-500 text-white shadow-[0_0_10px_rgba(244,63,94,0.7)] border border-white/40"
                  : "bg-brand-green text-black shadow-[0_0_8px_rgba(32,214,107,0.8)]",
                isBumping && "scale-110"
              )}
            >
              {badgeCount > 99 ? "99+" : badgeCount}
            </span>
          )}
        </div>

        <span className="hidden sm:inline-block text-[12.5px] font-bold text-white/90 group-hover:text-white transition-colors tracking-tight pl-0.5">
          Thông Báo
        </span>
      </button>

      {isOpen && (
        <NotificationOverlay
          onClose={handleClose}
          user={user}
          openAuthModal={openAuthModal}
          isSuperAdmin={isSuperAdmin}
          systemNotifs={systemNotifs}
          announcementBanner={announcementBanner}
          reports={reports}
          pendingReportsCount={pendingReportsCount}
          readSystemIds={readSystemIds}
          hasUnread={hasUnread}
          badgeCount={badgeCount}
          isLoading={isLoading}
          updatingId={updatingId}
          onMarkAllRead={markAllSystemAsRead}
          onRefresh={() => refreshAll(false)}
          onMarkResolved={handleMarkResolved}
        />
      )}
    </div>
  );
}
