"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  Check,
  Loader2,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  X,
  User,
  Shield,
  Megaphone,
  Sparkles,
  LogIn,
  Play,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { MovieReportItem, SystemNotificationItem } from "./notification-bell";
import type { UserProfile } from "@/context/user-auth-context";

function formatRelativeTime(timestamp: number) {
  if (!timestamp) return "";
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 60) return "Vừa xong";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} ngày trước`;
  return new Date(timestamp).toLocaleDateString("vi-VN");
}

interface NotificationOverlayProps {
  onClose: () => void;
  user: UserProfile | null;
  openAuthModal: (mode?: "login" | "register" | "otp", email?: string) => void;
  isSuperAdmin: boolean;
  systemNotifs: SystemNotificationItem[];
  announcementBanner: {
    enabled: boolean;
    text: string;
    link?: string;
    type?: string;
  } | null;
  reports: MovieReportItem[];
  pendingReportsCount: number;
  readSystemIds: string[];
  hasUnread: boolean;
  badgeCount: number;
  isLoading: boolean;
  updatingId: string | null;
  onMarkAllRead: () => void;
  onRefresh: () => void;
  onMarkResolved: (reportId: string, currentStatus: "pending" | "resolved") => void;
}

export default function NotificationOverlay({
  onClose,
  user,
  openAuthModal,
  isSuperAdmin,
  systemNotifs,
  announcementBanner,
  reports,
  pendingReportsCount,
  readSystemIds,
  hasUnread,
  badgeCount,
  isLoading,
  updatingId,
  onMarkAllRead,
  onRefresh,
  onMarkResolved,
}: NotificationOverlayProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [mainTab, setMainTab] = useState<"system" | "reports">("system");
  const [adminReportSubTab, setAdminReportSubTab] = useState<"pending" | "all">("pending");
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;

    html.style.overflow = "hidden";
    body.style.overflow = "hidden";

    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 60);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      clearTimeout(timer);
    };
  }, [onClose]);

  const displayedReports = isSuperAdmin
    ? adminReportSubTab === "pending"
      ? reports.filter((r) => r.status === "pending")
      : reports
    : reports;

  const filteredSystemNotifs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return systemNotifs;
    return systemNotifs.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        (n.author && n.author.toLowerCase().includes(q))
    );
  }, [systemNotifs, searchQuery]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return displayedReports;
    return displayedReports.filter(
      (r) =>
        r.movieName.toLowerCase().includes(q) ||
        (r.episodeName && r.episodeName.toLowerCase().includes(q)) ||
        (r.issueType && r.issueType.toLowerCase().includes(q)) ||
        (r.serverName && r.serverName.toLowerCase().includes(q)) ||
        (r.userName && r.userName.toLowerCase().includes(q)) ||
        (r.userEmail && r.userEmail.toLowerCase().includes(q)) ||
        (r.description && r.description.toLowerCase().includes(q))
    );
  }, [displayedReports, searchQuery]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[150] overflow-y-auto bg-[#050807] overscroll-contain shadow-none modal-scroll custom-scrollbar select-none animate-in fade-in duration-200">
      <div className="min-h-full flex flex-col">
        <div className="sticky top-0 z-40 bg-[#050807]/95 backdrop-blur-md border-b border-white/5 shadow-[0_4px_25px_rgba(0,0,0,0.8)]">
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-3 sm:pb-4">
            <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-white/10 focus-within:border-white/20 transition-colors relative">
              <div className="flex items-center gap-2.5 sm:gap-4 flex-1 mr-2 sm:mr-4">
                <Bell className="w-5 h-5 sm:w-7 sm:h-7 text-brand-green shrink-0 animate-pulse" />
                <input
                  ref={searchInputRef}
                  type="text"
                  aria-label="Tìm kiếm thông báo, tin tức, phim báo lỗi"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm kiếm thông báo, tin tức, phim báo lỗi..."
                  className="w-full bg-transparent text-lg sm:text-2xl md:text-3xl font-bold text-white placeholder:text-white/30 focus:outline-none font-sans tracking-wide"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="p-1 rounded-full text-white/40 hover:text-white transition-colors cursor-pointer"
                    aria-label="Xóa tìm kiếm"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                {isLoading && (
                  <Loader2 className="w-5 h-5 sm:w-6 sm:h-6 text-brand-green animate-spin shrink-0" />
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng thông báo"
                className="p-2 sm:p-3 rounded-full bg-white/5 hover:bg-white/15 text-white/70 hover:text-white border border-white/10 transition-all shrink-0 active:scale-95 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-white/50 mt-2.5 sm:mt-3 px-1">
              <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
                <div className="flex items-center gap-1.5 bg-white/5 px-2.5 py-1 rounded-full border border-white/5 text-[11px] font-semibold text-white/80">
                  <span
                    className={cn(
                      "w-2 h-2 rounded-full",
                      hasUnread ? "bg-brand-green animate-ping" : "bg-white/30"
                    )}
                  />
                  <span>{hasUnread ? `${badgeCount} cập nhật mới` : "Tất cả đã đọc"}</span>
                </div>

                {hasUnread && !isSuperAdmin && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-[11px] sm:text-xs font-bold text-brand-green hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Đánh dấu đã đọc tất cả</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={isLoading}
                  className="text-[11px] sm:text-xs text-white/60 hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
                  title="Tải lại thông báo"
                >
                  <RefreshCw className={cn("w-3 h-3", isLoading && "animate-spin text-brand-green")} />
                  <span className="hidden xs:inline">Làm mới</span>
                </button>
              </div>

              <div className="flex items-center gap-1 bg-black/40 p-1 rounded-xl border border-white/5 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setMainTab("system")}
                  className={cn(
                    "py-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer",
                    mainTab === "system"
                      ? "bg-brand-green text-black shadow-[0_0_12px_rgba(32,214,107,0.3)]"
                      : "text-white/60 hover:text-white hover:bg-white/5"
                  )}
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>Từ Admin ({systemNotifs.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMainTab("reports")}
                  className={cn(
                    "py-1.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer",
                    mainTab === "reports"
                      ? "bg-brand-green text-black shadow-[0_0_12px_rgba(32,214,107,0.3)]"
                      : "text-white/60 hover:text-white hover:bg-white/5"
                  )}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Báo Lỗi Tập</span>
                  {pendingReportsCount > 0 && (
                    <span
                      className={cn(
                        "text-[10px] px-1.5 py-0.2 rounded-full font-mono font-black",
                        mainTab === "reports" ? "bg-black/30 text-black" : "bg-amber-400 text-black"
                      )}
                    >
                      {pendingReportsCount}
                    </span>
                  )}
                </button>

                {isSuperAdmin && (
                  <Link
                    href="/admin?tab=announcement"
                    onClick={onClose}
                    className="hidden md:flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:text-amber-200 bg-amber-400/10 border border-amber-400/20 px-2.5 py-1.5 rounded-lg transition-colors ml-1"
                  >
                    <Shield className="w-3 h-3" />
                    <span>Quản Trị</span>
                  </Link>
                )}
              </div>
            </div>

            {isSuperAdmin && mainTab === "reports" && (
              <div className="flex items-center gap-2 pt-3 px-1 text-xs">
                <span className="text-white/40 text-[11px]">Trạng thái:</span>
                <button
                  type="button"
                  onClick={() => setAdminReportSubTab("pending")}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer",
                    adminReportSubTab === "pending"
                      ? "bg-amber-400/20 text-amber-300 border border-amber-400/35"
                      : "bg-white/5 text-white/50 hover:text-white"
                  )}
                >
                  Chờ sửa ({reports.filter((r) => r.status === "pending").length})
                </button>
                <button
                  type="button"
                  onClick={() => setAdminReportSubTab("all")}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer",
                    adminReportSubTab === "all"
                      ? "bg-brand-green/20 text-brand-green border border-brand-green/35"
                      : "bg-white/5 text-white/50 hover:text-white"
                  )}
                >
                  Tất cả báo cáo ({reports.length})
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex-1">
          {mainTab === "system" && (
            <div className="space-y-6">
              {announcementBanner?.enabled && Boolean(announcementBanner.text) && (
                <div className="p-4 sm:p-6 rounded-2xl bg-gradient-to-r from-emerald-950/80 via-[#0e1913] to-[#070d0a] border border-brand-green/40 shadow-[0_0_30px_rgba(32,214,107,0.15)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div className="p-2.5 rounded-xl bg-brand-green/20 text-brand-green border border-brand-green/30 shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-brand-green text-black">
                          Ghim Nổi Bật
                        </span>
                        <span className="text-xs font-semibold text-white/50">Thông điệp từ Ban Quản Trị</span>
                      </div>
                      <p className="text-sm sm:text-base font-bold text-white mt-1.5 leading-snug">
                        {announcementBanner.text}
                      </p>
                    </div>
                  </div>
                  {announcementBanner.link && (
                    <Link
                      href={announcementBanner.link}
                      onClick={onClose}
                      className="px-4 py-2 rounded-xl bg-brand-green hover:bg-brand-green-hover text-black font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shadow-[0_0_15px_rgba(32,214,107,0.3)] active:scale-95 transition-all shrink-0"
                    >
                      <span>Xem ngay</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              )}

              {filteredSystemNotifs.length === 0 ? (
                <div className="py-16 text-center text-white/50 flex flex-col items-center justify-center gap-3">
                  <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center text-white/30 mb-1">
                    <Megaphone className="w-8 h-8" />
                  </div>
                  <h4 className="text-sm sm:text-base font-bold text-white/80">
                    {searchQuery ? "Không tìm thấy thông báo nào phù hợp" : "Chưa có thông báo mới"}
                  </h4>
                  <p className="text-xs text-white/40 max-w-sm leading-relaxed">
                    {searchQuery
                      ? "Thử tìm kiếm với từ khóa khác hoặc xóa bộ lọc."
                      : "Khi có thông báo bảo trì, cập nhật tính năng hoặc sự kiện mới, ban quản trị sẽ thông báo tại đây."}
                  </p>
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="mt-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-all cursor-pointer"
                    >
                      Xóa bộ lọc tìm kiếm
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                  {filteredSystemNotifs.map((item, index) => {
                    const isUnread = !readSystemIds.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          "group relative flex flex-col justify-between rounded-2xl p-5 sm:p-6 bg-[#0c1310] border transition-all duration-200 shadow-md",
                          isUnread
                            ? "border-brand-green/40 hover:border-brand-green shadow-[0_0_20px_rgba(32,214,107,0.08)] bg-gradient-to-br from-[#0e1713] to-[#0c1310]"
                            : "border-white/10 hover:border-brand-green/60 hover:bg-[#0f1814]"
                        )}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-3">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-brand-green/15 border border-brand-green/35 text-[11px] font-mono font-black text-brand-green shadow-[0_0_10px_rgba(32,214,107,0.2)] shrink-0">
                                #{String(index + 1).padStart(2, "0")}
                              </span>

                              <span
                                className={cn(
                                  "text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1 font-mono",
                                  item.type === "update"
                                    ? "bg-brand-green/20 text-brand-green border border-brand-green/40 shadow-[0_0_10px_rgba(32,214,107,0.25)]"
                                    : item.type === "success"
                                    ? "bg-brand-green/15 text-brand-green border border-brand-green/30"
                                    : item.type === "warning"
                                    ? "bg-amber-400/15 text-amber-300 border border-amber-400/30"
                                    : "bg-blue-400/15 text-blue-300 border border-blue-400/30"
                                )}
                              >
                                {item.type === "update"
                                  ? "Cập Nhật"
                                  : item.type === "success"
                                  ? "Chào Mừng"
                                  : item.type === "warning"
                                  ? "Cảnh Báo"
                                  : "Hệ Thống"}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {isUnread && (
                                <span className="w-2 h-2 rounded-full bg-brand-green animate-ping" title="Chưa đọc" />
                              )}
                              <span className="text-[11px] font-mono text-white/40 flex items-center gap-1">
                                <Clock className="w-3 h-3 text-white/30" />
                                {formatRelativeTime(item.createdAt)}
                              </span>
                            </div>
                          </div>

                          <h4 className="text-base sm:text-lg font-bold text-white group-hover:text-brand-green transition-colors leading-snug">
                            {item.title}
                          </h4>

                          <p className="text-xs sm:text-[13px] text-white/70 leading-relaxed mt-2.5">
                            {item.content}
                          </p>
                        </div>

                        <div className="pt-4 mt-5 border-t border-white/5 flex items-center justify-between gap-2 text-xs">
                          <span className="text-[11px] text-white/40 flex items-center gap-1">
                            <Shield className="w-3.5 h-3.5 text-brand-green/70" />
                            {item.author || "Ban Quản Trị"}
                          </span>

                          {item.link ? (
                            <Link
                              href={item.link}
                              onClick={onClose}
                              className="inline-flex items-center gap-1 text-xs font-bold text-brand-green hover:underline group-hover:translate-x-0.5 transition-transform"
                            >
                              <span>Xem chi tiết</span>
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          ) : (
                            <span className="text-[10px] text-white/30 font-mono">Hi Phim Official</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {mainTab === "reports" && (
            <div className="space-y-6">
              {!user ? (
                <div className="max-w-md mx-auto py-12 px-6 text-center text-white/70 flex flex-col items-center justify-center gap-4 bg-[#0c1310] border border-white/10 rounded-2xl shadow-xl">
                  <div className="w-14 h-14 rounded-2xl bg-brand-green/10 border border-brand-green/30 flex items-center justify-center text-brand-green">
                    <User className="w-7 h-7" />
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-white mb-1.5">Theo dõi báo lỗi theo tài khoản</h4>
                    <p className="text-xs text-white/50 leading-relaxed">
                      Đăng nhập để xem tiến độ và nhận thông báo khi Ban Quản Trị đã khắc phục xong tập phim bạn đã báo lỗi.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      openAuthModal("login");
                    }}
                    className="px-6 py-2.5 rounded-xl bg-brand-green hover:bg-brand-green-hover text-black font-extrabold text-xs flex items-center gap-2 cursor-pointer shadow-[0_0_15px_rgba(32,214,107,0.3)] active:scale-95 transition-all"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Đăng Nhập Ngay</span>
                  </button>
                </div>
              ) : filteredReports.length === 0 ? (
                <div className="py-16 text-center text-white/50 flex flex-col items-center justify-center gap-3">
                  <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center text-white/30 mb-1">
                    <CheckCircle2 className="w-8 h-8 text-brand-green/70" />
                  </div>
                  <h4 className="text-sm sm:text-base font-bold text-white/80">
                    {searchQuery
                      ? "Không tìm thấy báo cáo lỗi phù hợp"
                      : isSuperAdmin
                      ? adminReportSubTab === "pending"
                        ? "Tuyệt vời! Không còn tập nào đang chờ sửa"
                        : "Chưa có báo cáo lỗi nào trong hệ thống"
                      : "Bạn chưa gửi báo lỗi tập phim nào"}
                  </h4>
                  <p className="text-xs text-white/40 max-w-sm leading-relaxed">
                    {searchQuery
                      ? "Thử tìm kiếm với tên phim hoặc tập khác."
                      : isSuperAdmin
                      ? "Hệ thống sẽ cập nhật tự động ngay khi có khán giả gửi báo lỗi tập mới."
                      : "Khi xem phim nếu phát hiện lỗi, hãy bấm nút 'Báo lỗi tập' để admin xử lý ngay nhé."}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                  {filteredReports.map((report, index) => {
                    const isPending = report.status === "pending";
                    return (
                      <div
                        key={report.id}
                        className={cn(
                          "group relative flex flex-col justify-between rounded-2xl p-5 sm:p-6 bg-[#0c1310] border transition-all duration-200 shadow-md",
                          isPending
                            ? "border-amber-400/30 hover:border-amber-400/60 bg-gradient-to-br from-[#14120a] to-[#0c1310]"
                            : "border-white/10 hover:border-brand-green/60 opacity-90 hover:opacity-100"
                        )}
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/35 text-[11px] font-mono font-black text-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.15)] shrink-0">
                                #{String(index + 1).padStart(2, "0")}
                              </span>

                              <span
                                className={cn(
                                  "text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1 font-mono",
                                  isPending
                                    ? "bg-amber-400/15 text-amber-300 border border-amber-400/30"
                                    : "bg-brand-green/15 text-brand-green border border-brand-green/30"
                                )}
                              >
                                {isPending ? (
                                  <>
                                    <Clock className="w-3 h-3" />
                                    Chờ xử lý
                                  </>
                                ) : (
                                  <>
                                    <Check className="w-3 h-3" />
                                    Đã sửa xong
                                  </>
                                )}
                              </span>

                              {report.serverName && (
                                <span className="text-[10px] text-white/50 bg-white/5 px-2 py-0.5 rounded border border-white/5 font-mono">
                                  {report.serverName}
                                </span>
                              )}
                            </div>

                            <span className="text-[11px] font-mono text-white/40 flex items-center gap-1">
                              <Clock className="w-3 h-3 text-white/30" />
                              {formatRelativeTime(report.createdAt)}
                            </span>
                          </div>

                          <div>
                            <div className="flex items-baseline gap-2">
                              <h4 className="text-base font-bold text-white group-hover:text-brand-green transition-colors line-clamp-1">
                                {report.movieName}
                              </h4>
                              {report.episodeName && (
                                <span className="text-xs font-black text-brand-green bg-brand-green/10 border border-brand-green/30 px-2 py-0.5 rounded shrink-0">
                                  {report.episodeName}
                                </span>
                              )}
                            </div>

                            {(report.userName || report.userEmail) && (
                              <div className="flex items-center gap-1.5 text-xs text-white/50 mt-1">
                                <User className="w-3.5 h-3.5 text-brand-green shrink-0" />
                                <span className="font-medium text-white/70 truncate">
                                  {report.userName || report.userEmail?.split("@")[0]}
                                </span>
                                {report.userEmail && (
                                  <span className="text-white/40 font-mono text-[10px] truncate">
                                    ({report.userEmail})
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="p-3 rounded-xl bg-[#080d0a] border border-white/5 text-xs space-y-1">
                            <div className="flex items-center gap-1.5 font-bold text-amber-400">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{report.issueType}</span>
                            </div>
                            {report.description && (
                              <p className="text-white/70 italic leading-relaxed text-[11.5px] line-clamp-3">
                                &ldquo;{report.description}&rdquo;
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="pt-3 mt-4 border-t border-white/5 flex items-center justify-between gap-2">
                          <Link
                            href={`/watch?slug=${encodeURIComponent(report.movieSlug)}`}
                            onClick={onClose}
                            className="py-1.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-white/90 hover:text-white border border-white/10 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 text-brand-green fill-current" />
                            <span>Xem tập</span>
                          </Link>

                          {isSuperAdmin ? (
                            <button
                              type="button"
                              onClick={() => onMarkResolved(report.id, report.status)}
                              disabled={updatingId === report.id}
                              className={cn(
                                "py-1.5 px-3.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 shadow-md",
                                isPending
                                  ? "bg-brand-green hover:bg-brand-green-hover text-black shadow-[0_0_15px_rgba(32,214,107,0.35)]"
                                  : "bg-white/10 hover:bg-white/15 text-white"
                              )}
                            >
                              {updatingId === report.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>{isPending ? "Đã sửa" : "Mở lại"}</span>
                            </button>
                          ) : !isPending ? (
                            <span className="text-xs font-semibold text-brand-green flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Đã sửa xong</span>
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-amber-300/80 flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              <span>Đang xử lý</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
