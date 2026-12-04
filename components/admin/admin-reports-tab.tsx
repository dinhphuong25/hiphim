"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Zap,
  SlidersHorizontal,
  CheckCheck,
  Trash2,
  Activity,
  RefreshCw,
  Save,
  CheckCircle2,
  ExternalLink,
  Check,
} from "lucide-react";
import { formatRelativeTime } from "./admin-utils";

export interface AutoRepairConfigState {
  enabled: boolean;
  autoResolveReports: boolean;
  ignoreDatacenterFalseAlarm: boolean;
  notifyOnFix: boolean;
}

interface AdminReportsTabProps {
  reportsList: any[];
  reportFilter: "all" | "pending" | "resolved";
  setReportFilter: (filter: "all" | "pending" | "resolved") => void;
  isLoadingReports: boolean;
  isAutoRepairing: boolean;
  isResolvingAll: boolean;
  isClearingResolved: boolean;
  isScanningHealth: boolean;
  showAutoRepairCard: boolean;
  setShowAutoRepairCard: (val: boolean) => void;
  autoRepairConfig: AutoRepairConfigState;
  setAutoRepairConfig: React.Dispatch<React.SetStateAction<AutoRepairConfigState>>;
  isSavingAutoRepair: boolean;
  onRunAutoRepair: () => void;
  onResolveAllReports: () => void;
  onClearResolvedReports: () => void;
  onTriggerHealthCheck: () => void;
  onFetchReports: () => void;
  onSaveAutoRepairConfig: () => void;
  onToggleReportStatus: (id: string, currentStatus: "pending" | "resolved") => void | Promise<void>;
  onDeleteReport: (id: string) => void;
}

export default function AdminReportsTab({
  reportsList,
  reportFilter,
  setReportFilter,
  isLoadingReports,
  isAutoRepairing,
  isResolvingAll,
  isClearingResolved,
  isScanningHealth,
  showAutoRepairCard,
  setShowAutoRepairCard,
  autoRepairConfig,
  setAutoRepairConfig,
  isSavingAutoRepair,
  onRunAutoRepair,
  onResolveAllReports,
  onClearResolvedReports,
  onTriggerHealthCheck,
  onFetchReports,
  onSaveAutoRepairConfig,
  onToggleReportStatus,
  onDeleteReport,
}: AdminReportsTabProps) {
  const filteredReports = reportsList.filter((r) =>
    reportFilter === "all" ? true : r.status === reportFilter
  );
  const pendingCount = reportsList.filter((r) => r.status === "pending").length;
  const resolvedCount = reportsList.filter((r) => r.status === "resolved").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-xl bg-[#11161A] border border-white/[0.08]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Quản Lý Báo Lỗi Phim</h2>
            <p className="text-xs text-zinc-400">
              Theo dõi và xử lý các sự cố đường truyền, mất tiếng, sai tập do khán giả báo cáo
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            onClick={onRunAutoRepair}
            disabled={isAutoRepairing || pendingCount === 0}
            className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-500/25 via-brand-green/30 to-amber-500/25 hover:from-emerald-500/35 hover:to-amber-500/35 text-white border border-brand-green/50 hover:border-brand-green text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all shadow-[0_0_15px_rgba(32,214,107,0.25)] active:scale-95 disabled:opacity-50"
            title="Tự động kiểm tra nguồn dự phòng và sửa toàn bộ các báo cáo phim đang chờ xử lý"
          >
            <Zap className={`w-3.5 h-3.5 text-amber-300 ${isAutoRepairing ? "animate-spin" : ""}`} />
            <span>{isAutoRepairing ? "Đang tự động sửa..." : "⚡ Tự Động Sửa Tất Cả"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAutoRepairCard(!showAutoRepairCard)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 ${
              showAutoRepairCard
                ? "bg-amber-400/20 text-amber-300 border-amber-400/50 shadow-[0_0_12px_rgba(251,191,36,0.2)]"
                : "bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 hover:text-white border-white/[0.08]"
            }`}
            title="Cấu hình chế độ tự động sửa & khôi phục luồng phát"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
            <span>Cấu Hình Tự Động Sửa</span>
          </button>

          {pendingCount > 0 && (
            <button
              type="button"
              onClick={onResolveAllReports}
              disabled={isResolvingAll}
              className="px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-emerald-500/15 text-white/80 hover:text-emerald-300 border border-white/[0.08] hover:border-emerald-500/30 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
            >
              <CheckCheck className={`w-3.5 h-3.5 text-emerald-400 ${isResolvingAll ? "animate-spin" : ""}`} />
              <span>Đánh dấu tất cả đã sửa</span>
            </button>
          )}

          {resolvedCount > 0 && (
            <button
              type="button"
              onClick={onClearResolvedReports}
              disabled={isClearingResolved}
              className="px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-rose-500/15 text-white/80 hover:text-rose-300 border border-white/[0.08] hover:border-rose-500/30 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
            >
              <Trash2 className={`w-3.5 h-3.5 text-rose-400 ${isClearingResolved ? "animate-spin" : ""}`} />
              <span>Dọn dẹp đã sửa</span>
            </button>
          )}

          <button
            type="button"
            onClick={onTriggerHealthCheck}
            disabled={isScanningHealth}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all shadow-sm active:scale-95 disabled:opacity-50"
          >
            <Activity className={`w-3.5 h-3.5 ${isScanningHealth ? "animate-spin text-amber-400" : ""}`} />
            <span>{isScanningHealth ? "Đang quét server..." : "🤖 Quét Tự Động Kiểm Tra Link"}</span>
          </button>

          <button
            type="button"
            onClick={onFetchReports}
            disabled={isLoadingReports}
            className="px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 hover:text-white border border-white/[0.08] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingReports ? "animate-spin" : ""}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {showAutoRepairCard && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-emerald-950/40 via-[#0e1611] to-black border border-emerald-500/30 shadow-[0_8px_30px_rgba(0,0,0,0.5),0_0_20px_rgba(34,197,94,0.1)] space-y-4 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <span>Cấu Hình Tự Động Sửa & Khôi Phục Luồng Phát</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono">
                    Auto-Repair v2.0
                  </span>
                </h3>
                <p className="text-xs text-white/50">
                  Tự động tìm kiếm nguồn phát dự phòng (PhimAPI, NguonC, KKPhim) và khôi phục khi có sự cố
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSaveAutoRepairConfig}
              disabled={isSavingAutoRepair}
              className="self-start sm:self-auto px-4 py-2 rounded-xl bg-brand-green hover:bg-brand-green-hover text-black font-bold text-xs flex items-center gap-2 shadow-[0_0_15px_rgba(32,214,107,0.3)] transition-all cursor-pointer active:scale-95 disabled:opacity-50"
            >
              <Save className={`w-3.5 h-3.5 ${isSavingAutoRepair ? "animate-spin" : ""}`} />
              <span>{isSavingAutoRepair ? "Đang lưu..." : "Lưu Cấu Hình"}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div
              onClick={() => setAutoRepairConfig((prev) => ({ ...prev, enabled: !prev.enabled }))}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 select-none ${
                autoRepairConfig.enabled
                  ? "bg-emerald-500/10 border-emerald-500/40 shadow-[0_0_15px_rgba(34,197,94,0.1)]"
                  : "bg-white/[0.02] border-white/10 opacity-70"
              }`}
            >
              <input
                type="checkbox"
                checked={autoRepairConfig.enabled}
                onChange={() => {}}
                className="mt-1 h-4 w-4 rounded accent-brand-green cursor-pointer shrink-0"
              />
              <div>
                <p className="text-xs font-bold text-white">Bật Chế Độ Tự Động Sửa</p>
                <p className="text-[11px] text-white/50 leading-relaxed mt-0.5">
                  Hệ thống tự động kích hoạt dò tìm nguồn thay thế khi phát hiện lỗi link die hoặc khi người dùng báo sự cố.
                </p>
              </div>
            </div>

            <div
              onClick={() =>
                setAutoRepairConfig((prev) => ({ ...prev, autoResolveReports: !prev.autoResolveReports }))
              }
              className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 select-none ${
                autoRepairConfig.autoResolveReports
                  ? "bg-amber-500/10 border-amber-500/40 shadow-[0_0_15px_rgba(251,191,36,0.1)]"
                  : "bg-white/[0.02] border-white/10 opacity-70"
              }`}
            >
              <input
                type="checkbox"
                checked={autoRepairConfig.autoResolveReports}
                onChange={() => {}}
                className="mt-1 h-4 w-4 rounded accent-amber-400 cursor-pointer shrink-0"
              />
              <div>
                <p className="text-xs font-bold text-white">Tự Động Đánh Dấu Đã Sửa</p>
                <p className="text-[11px] text-white/50 leading-relaxed mt-0.5">
                  Khi đã xác minh có máy chủ dự phòng hoạt động, báo cáo được tự động chuyển thành &quot;Đã sửa&quot; mà không cần bấm thủ công.
                </p>
              </div>
            </div>

            <div
              onClick={() =>
                setAutoRepairConfig((prev) => ({
                  ...prev,
                  ignoreDatacenterFalseAlarm: !prev.ignoreDatacenterFalseAlarm,
                }))
              }
              className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 select-none ${
                autoRepairConfig.ignoreDatacenterFalseAlarm
                  ? "bg-sky-500/10 border-sky-500/40 shadow-[0_0_15px_rgba(56,189,248,0.1)]"
                  : "bg-white/[0.02] border-white/10 opacity-70"
              }`}
            >
              <input
                type="checkbox"
                checked={autoRepairConfig.ignoreDatacenterFalseAlarm}
                onChange={() => {}}
                className="mt-1 h-4 w-4 rounded accent-sky-400 cursor-pointer shrink-0"
              />
              <div>
                <p className="text-xs font-bold text-white">Lọc Báo Động Ảo (Smart CDN Filter)</p>
                <p className="text-[11px] text-white/50 leading-relaxed mt-0.5">
                  Tự động phân biệt trường hợp CDN chặn IP Datacenter Cloudflare nhưng người xem ở trình duyệt vẫn xem tốt để tránh báo lỗi nhầm.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-1.5">
        {(
          [
            { id: "all", label: "Tất cả", count: reportsList.length },
            { id: "pending", label: "Chờ xử lý", count: pendingCount },
            { id: "resolved", label: "Đã sửa", count: resolvedCount },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setReportFilter(tab.id)}
            className={`px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
              reportFilter === tab.id
                ? "bg-white/[0.08] text-white border border-white/[0.12]"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03] border border-transparent"
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${
                reportFilter === tab.id ? "bg-white/[0.08] text-zinc-300" : "bg-white/[0.04] text-zinc-500"
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {filteredReports.length === 0 ? (
        <div className="p-10 text-center rounded-2xl bg-white/[0.02] border border-white/10">
          <CheckCircle2 className="w-10 h-10 text-brand-green mx-auto mb-2 opacity-80" />
          <p className="text-sm font-bold text-white">Tuyệt vời! Không có báo cáo lỗi nào trong mục này.</p>
          <p className="text-xs text-white/50 mt-1">Toàn bộ các tập phim đều đang phát ổn định.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredReports.map((report) => {
            const isPending = report.status === "pending";
            return (
              <div
                key={report.id}
                className={`p-4 sm:p-5 rounded-2xl border transition-all ${
                  isPending
                    ? "bg-[#14100c] border-amber-500/25 shadow-[0_0_20px_rgba(245,158,11,0.05)]"
                    : "bg-white/[0.02] border-white/10 opacity-75"
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                          isPending
                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                            : "bg-brand-green/20 text-brand-green border border-brand-green/30"
                        }`}
                      >
                        {isPending ? "Chờ xử lý" : "Đã khắc phục"}
                      </span>
                      <span className="text-xs font-mono text-white/40">{formatRelativeTime(report.createdAt)}</span>
                      {report.serverName && (
                        <span className="text-[11px] text-white/60 bg-white/5 px-2 py-0.5 rounded border border-white/10">
                          Máy chủ: {report.serverName}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <h4 className="text-sm sm:text-base font-bold text-white truncate">{report.movieName}</h4>
                      {report.episodeName && (
                        <span className="text-xs font-bold text-brand-green bg-brand-green/10 px-2 py-0.5 rounded-md border border-brand-green/20 shrink-0">
                          {report.episodeName}
                        </span>
                      )}
                    </div>

                    {(report.userName || report.userEmail) && (
                      <div className="flex items-center gap-1.5 text-xs text-white/70">
                        <span className="font-semibold text-emerald-400">Tài khoản báo:</span>
                        <span className="font-medium text-white">{report.userName || "Người dùng"}</span>
                        {report.userEmail && (
                          <span className="text-white/40 font-mono text-[11px]">({report.userEmail})</span>
                        )}
                      </div>
                    )}

                    <div className="flex items-start gap-2 pt-1 text-xs">
                      <span className="font-semibold text-amber-400 shrink-0">Sự cố:</span>
                      <span className="text-white/90 font-medium">{report.issueType}</span>
                    </div>

                    {report.description && (
                      <p className="text-xs text-white/60 italic bg-black/40 p-2.5 rounded-xl border border-white/5 mt-1">
                        &ldquo;{report.description}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-start md:self-center">
                    <Link
                      href={`/watch?slug=${encodeURIComponent(report.movieSlug)}`}
                      target="_blank"
                      className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-brand-green" />
                      <span>Mở xem thử</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => onToggleReportStatus(report.id, report.status)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 ${
                        isPending
                          ? "bg-brand-green hover:bg-brand-green-hover text-black shadow-[0_0_15px_rgba(34,197,94,0.3)]"
                          : "bg-white/10 hover:bg-white/15 text-white"
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isPending ? "Đánh dấu đã sửa" : "Đổi sang chờ xử lý"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteReport(report.id)}
                      className="p-2 rounded-xl bg-white/5 hover:bg-red-500/20 text-white/50 hover:text-red-400 border border-white/10 hover:border-red-500/30 transition-colors cursor-pointer"
                      title="Xóa báo cáo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
