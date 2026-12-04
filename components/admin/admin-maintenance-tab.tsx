"use client";

import React from "react";
import Link from "next/link";
import { Wrench, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import type { SiteConfig } from "@/lib/site-config";

interface AdminMaintenanceTabProps {
  config: SiteConfig;
  setConfig: React.Dispatch<React.SetStateAction<SiteConfig | null>>;
  onSaveConfig: (override?: Partial<SiteConfig>) => Promise<void>;
}

export default function AdminMaintenanceTab({
  config,
  setConfig,
  onSaveConfig,
}: AdminMaintenanceTabProps) {
  const toggleMaintenance = async (newEnabled: boolean) => {
    const updated: SiteConfig = {
      ...config,
      maintenance: { ...config.maintenance, enabled: newEnabled },
    };
    setConfig(updated);
    await onSaveConfig(updated);
    if (newEnabled) {
      toast.success("Đã BẬT bảo trì hệ thống! Toàn bộ khách truy cập sẽ được chuyển sang /maintenance.");
    } else {
      toast.success("Đã TẮT bảo trì! Website đã mở lại hoạt động bình thường.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-white">Quản Lý Chế Độ Bảo Trì</h2>
        <p className="text-xs text-white/50">
          Khi kích hoạt, toàn bộ người dùng sẽ được chuyển hướng sang trang bảo trì chuyên nghiệp với mã HTTP 503 (chuẩn SEO an toàn).
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6 rounded-3xl bg-[#0D1510]/80 border border-white/10 backdrop-blur-xl shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-base font-extrabold text-white">Chế độ Bảo Trì Toàn Trang</span>
            {config.maintenance.enabled ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                ĐANG KÍCH HOẠT
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                ĐANG TẮT (WEB HOẠT ĐỘNG)
              </span>
            )}
          </div>
          <p className="text-xs text-white/60 leading-relaxed max-w-xl">
            Khi BẬT: Toàn bộ khán giả truy cập website sẽ được chuyển hướng trực tiếp sang trang <code className="text-emerald-400 font-mono">/maintenance</code>. Quản trị viên vẫn truy cập được bình thường.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => toggleMaintenance(!config.maintenance.enabled)}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black transition-all cursor-pointer shadow-lg active:scale-95 flex items-center gap-2 ${
              config.maintenance.enabled
                ? "bg-amber-400 hover:bg-amber-300 text-black shadow-amber-400/20"
                : "bg-emerald-500 hover:bg-emerald-400 text-black shadow-emerald-500/20"
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>{config.maintenance.enabled ? "TẮT BẢO TRÌ NGAY" : "BẬT BẢO TRÌ NGAY"}</span>
          </button>

          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={config.maintenance.enabled}
              onChange={(e) => toggleMaintenance(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-12 h-6 bg-white/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500" />
          </label>
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-bold text-white/80 block">Thông điệp bảo trì hiển thị với khán giả</label>
        <textarea
          rows={3}
          value={config.maintenance.reason}
          onChange={(e) =>
            setConfig({
              ...config,
              maintenance: { ...config.maintenance, reason: e.target.value },
            })
          }
          placeholder="Hi Phim đang tiến hành nâng cấp cụm máy chủ và tối ưu hóa hệ thống..."
          className="w-full bg-[#080E0B] border border-white/15 focus:border-emerald-500 rounded-2xl p-4 text-xs text-white placeholder:text-white/30 focus:outline-none transition-colors"
        />
      </div>

      <div className="pt-2 border-t border-white/10 flex items-center justify-between flex-wrap gap-2 text-xs">
        <Link
          href="/maintenance"
          target="_blank"
          className="inline-flex items-center gap-1.5 font-bold text-emerald-400 hover:text-emerald-300 hover:underline"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Xem giao diện trang bảo trì (/maintenance)</span>
        </Link>
        <span className="text-white/40">
          Trạng thái hiện tại:{" "}
          <strong className={config.maintenance.enabled ? "text-amber-400" : "text-emerald-400"}>
            {config.maintenance.enabled ? "Đang Khóa Web" : "Mở Bình Thường"}
          </strong>
        </span>
      </div>
    </div>
  );
}
