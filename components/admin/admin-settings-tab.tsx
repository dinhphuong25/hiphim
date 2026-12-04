"use client";

import React from "react";
import { Play } from "lucide-react";
import type { SiteConfig } from "@/lib/site-config";

interface AdminSettingsTabProps {
  config: SiteConfig;
  setConfig: React.Dispatch<React.SetStateAction<SiteConfig | null>>;
}

export default function AdminSettingsTab({ config, setConfig }: AdminSettingsTabProps) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-white">Cấu Hình Chung & SEO</h2>
        <p className="text-xs text-white/50">Cài đặt thông tin thương hiệu, mạng xã hội và trình phát video.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-white/80 block">Tên website</label>
          <input
            type="text"
            value={config.siteName}
            onChange={(e) => setConfig({ ...config, siteName: e.target.value })}
            className="w-full bg-black/60 border border-white/15 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-brand-green"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-white/80 block">Kênh Telegram hỗ trợ</label>
          <input
            type="text"
            value={config.contactTelegram || ""}
            onChange={(e) => setConfig({ ...config, contactTelegram: e.target.value })}
            placeholder="https://t.me/..."
            className="w-full bg-black/60 border border-white/15 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-brand-green"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-bold text-white/80 block">Mô tả SEO (Meta Description)</label>
        <textarea
          rows={2}
          value={config.siteDescription}
          onChange={(e) => setConfig({ ...config, siteDescription: e.target.value })}
          className="w-full bg-black/60 border border-white/15 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-brand-green"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-bold text-white/80 block">Dòng chữ chân trang (Footer Text)</label>
        <input
          type="text"
          value={config.customFooterText || ""}
          onChange={(e) => setConfig({ ...config, customFooterText: e.target.value })}
          className="w-full bg-black/60 border border-white/15 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-brand-green"
        />
      </div>

      <div className="pt-4 border-t border-white/10 space-y-4">
        <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
          <Play className="w-4 h-4 text-brand-green" />
          <span>Cài đặt Trình Phát Video Mặc Định</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-white/80 block">Chế độ phát mặc định</label>
            <select
              value={config.player.defaultMode}
              onChange={(e) =>
                setConfig({
                  ...config,
                  player: { ...config.player, defaultMode: e.target.value as "m3u8" | "embed" },
                })
              }
              className="w-full bg-black/60 border border-white/15 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-brand-green"
            >
              <option value="m3u8">Trình phát HLS M3U8 (Tùy biến cao cấp, 60fps)</option>
              <option value="embed">Trình phát Embed (Nhúng trực tiếp từ server)</option>
            </select>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-black/40 border border-white/10">
            <span className="text-xs font-bold text-white">Tự động phát khi tải trang</span>
            <input
              type="checkbox"
              checked={config.player.autoplay}
              onChange={(e) =>
                setConfig({
                  ...config,
                  player: { ...config.player, autoplay: e.target.checked },
                })
              }
              className="w-4 h-4 accent-brand-green cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
