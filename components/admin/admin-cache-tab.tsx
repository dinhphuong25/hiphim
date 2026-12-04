"use client";

import React from "react";
import { RefreshCw, CheckCircle2, Clock } from "lucide-react";

interface AdminCacheTabProps {
  isSyncing: boolean;
  syncResult: {
    message?: string;
    executionTimeMs?: number;
    freshMoviesFound?: number;
    revalidatedPaths?: string[];
  } | null;
  onTriggerSync: () => void;
}

export default function AdminCacheTab({
  isSyncing,
  syncResult,
  onTriggerSync,
}: AdminCacheTabProps) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-white">Quản Lý Bộ Nhớ Đệm & Cập Nhật Tự Động</h2>
        <p className="text-xs text-white/50">
          Làm mới bộ nhớ đệm tĩnh Next.js ISR và đồng bộ dữ liệu phim mới nhất trên Cloudflare Edge.
        </p>
      </div>

      {/* Sync Trigger Card */}
      <div className="p-6 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-extrabold text-white">Kích Hoạt Làm Mới Cache Tức Thì</h3>
            <p className="text-xs text-white/50">
              Hệ thống sẽ làm mới cache của Trang chủ, Trang Phim mới và danh mục bằng phiên quản trị đã xác thực.
            </p>
          </div>

          <button
            onClick={onTriggerSync}
            disabled={isSyncing}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-brand-green hover:bg-brand-green-hover text-black font-black text-xs shadow-[0_0_20px_rgba(34,197,94,0.3)] transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`} />
            <span>{isSyncing ? "Đang đồng bộ..." : "Xóa & Làm Mới Cache Ngay"}</span>
          </button>
        </div>

        {/* Sync Result Output */}
        {syncResult && (
          <div className="p-4 rounded-xl bg-black/60 border border-white/10 text-xs font-mono space-y-2 animate-in fade-in">
            <div className="flex items-center gap-2 text-brand-green font-bold">
              <CheckCircle2 className="w-4 h-4" />
              <span>{syncResult.message}</span>
            </div>
            <p className="text-white/60">Thời gian thực thi: {syncResult.executionTimeMs}ms</p>
            {syncResult.freshMoviesFound !== undefined && (
              <p className="text-white/60">Số phim mới tìm thấy: {syncResult.freshMoviesFound}</p>
            )}
            <p className="text-white/60">Các trang đã revalidate: {syncResult.revalidatedPaths?.join(", ")}</p>
          </div>
        )}
      </div>

      {/* Cron Schedule Guide */}
      <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-white/70">
          <Clock className="w-4 h-4 text-brand-green" />
          <span>Cơ chế bảo vệ API làm mới cache</span>
        </div>
        <p className="text-xs text-white/50 leading-relaxed">
          Endpoint <code className="text-brand-green">/api/cron/auto-update</code> chỉ chấp nhận phiên đăng nhập Quản Trị hoặc khóa bảo mật <code className="text-brand-green">CRON_SECRET</code> được cấu hình qua Cloudflare Secrets.
        </p>
      </div>
    </div>
  );
}
