"use client";

import React from "react";
import { DollarSign, Activity, RefreshCw, ExternalLink, Shield, Info, Save } from "lucide-react";
import { toast } from "sonner";
import type { SiteConfig } from "@/lib/site-config";
import type { AdsAnalyticsSummary } from "@/lib/ads-analytics";

interface AdminAdsTabProps {
  config: SiteConfig;
  setConfig: React.Dispatch<React.SetStateAction<SiteConfig | null>>;
  adsAnalytics: AdsAnalyticsSummary | null;
  isLoadingAdsAnalytics: boolean;
  isSaving: boolean;
  onFetchAdsAnalytics: () => void;
  onToggleAdOption: (key: keyof NonNullable<SiteConfig["ads"]>, val: boolean, label: string) => Promise<void>;
  onSaveConfig: (override?: Partial<SiteConfig>) => Promise<void>;
}

export default function AdminAdsTab({
  config,
  setConfig,
  adsAnalytics,
  isLoadingAdsAnalytics,
  isSaving,
  onFetchAdsAnalytics,
  onToggleAdOption,
  onSaveConfig,
}: AdminAdsTabProps) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
          <DollarSign className="w-6 h-6 text-brand-green" />
          Quản Lý Hệ Thống Quảng Cáo & Khiên Che Video
        </h2>
        <p className="text-xs text-white/50 mt-1">
          Cấu hình toàn diện hệ thống: Popup, Catfish, Video TVC và Khiên che quảng cáo bài bạc từ nguồn phát gốc. Các nút bật/tắt sẽ tự động lưu và áp dụng ngay lập tức.
        </p>
      </div>

      {/* ADS ANALYTICS & CTR */}
      <div className="p-5 rounded-2xl bg-gradient-to-br from-white/[0.04] to-black/60 border border-white/10 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/5 pb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              Thống Kê Lượt Xem & Click Quảng Cáo (Ads Analytics & CTR)
            </h3>
            <p className="text-[11px] text-white/50 mt-0.5">
              Theo dõi hiệu quả chuyển đổi và tương tác thực tế của khán giả với từng vị trí quảng cáo
            </p>
          </div>
          <button
            type="button"
            onClick={onFetchAdsAnalytics}
            disabled={isLoadingAdsAnalytics}
            className="px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/10 text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAdsAnalytics ? "animate-spin" : ""}`} />
            <span>Làm mới số liệu</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { title: "Hôm Nay", ctrLabel: "CTR Chuyển đổi:", data: adsAnalytics?.today },
            { title: "7 Ngày Qua", ctrLabel: "CTR Chuyển đổi:", data: adsAnalytics?.last7Days },
            { title: "Toàn Thời Gian", ctrLabel: "CTR Trung bình:", data: adsAnalytics?.allTime },
          ].map((card) => (
            <div key={card.title} className="p-4 rounded-xl bg-black/40 border border-white/10 space-y-1">
              <span className="text-[11px] text-white/50 block font-medium">{card.title}</span>
              <div className="flex items-baseline justify-between">
                <div className="text-lg font-black text-white font-mono">
                  {(card.data?.impressions || 0).toLocaleString()} <span className="text-xs font-normal text-white/40">views</span>
                </div>
                <span className="text-xs font-bold text-emerald-400 font-mono">
                  {card.data?.clicks || 0} clicks
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-white/60 pt-1 border-t border-white/5">
                <span>{card.ctrLabel}</span>
                <span className="font-bold text-amber-400 font-mono">{card.data?.ctr || 0}%</span>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          {[
            { label: "1. Popup Giữa Màn Hình", accent: "text-amber-400", border: "border-amber-400/20", data: adsAnalytics?.placements?.popup },
            { label: "2. Catfish Chân Trang", accent: "text-emerald-400", border: "border-emerald-400/20", data: adsAnalytics?.placements?.catfish },
            { label: "3. TVC Video Đầu Phim", accent: "text-rose-400", border: "border-rose-400/20", data: adsAnalytics?.placements?.tvc },
          ].map((item) => (
            <div key={item.label} className={`p-3 rounded-xl bg-white/[0.02] border ${item.border} flex items-center justify-between`}>
              <div>
                <span className={`text-[10px] uppercase font-bold ${item.accent} block tracking-wider`}>{item.label}</span>
                <span className="text-xs font-extrabold text-white font-mono mt-0.5 block">
                  {(item.data?.impressions || 0).toLocaleString()} views / {item.data?.clicks || 0} clicks
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-white/40 block">CTR</span>
                <span className={`text-xs font-black ${item.accent} font-mono`}>{item.data?.ctr || 0}%</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Master Toggle */}
      <div className="flex items-center justify-between p-5 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-xl shadow-lg">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-white block">Kích hoạt Hệ Thống Quảng Cáo</span>
            <span
              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                config?.ads?.enabled === true
                  ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                  : "bg-red-500/10 text-red-400 border-red-500/20"
              }`}
            >
              {config?.ads?.enabled === true ? "ĐANG BẬT" : "ĐÃ TẮT TOÀN BỘ"}
            </span>
          </div>
          <span className="text-xs text-white/40 block">
            Bật hoặc tắt toàn bộ quảng cáo trên website (Popup, Catfish, TVC). Khi tắt, website hoàn toàn sạch quảng cáo tài trợ.
          </span>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(config?.ads?.enabled)}
            onChange={(e) => onToggleAdOption("enabled", e.target.checked, "Hệ Thống Quảng Cáo")}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-white/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-green" />
        </label>
      </div>

      {/* Target URL */}
      <div className="space-y-2 p-5 rounded-2xl bg-white/[0.02] border border-white/10">
        <label className="text-xs font-bold text-white/80 block uppercase tracking-wider">
          Đường Dẫn Đích Khi Nhấp Quảng Cáo (Target URL)
        </label>
        <p className="text-[11px] text-white/40">
          Khi người dùng bấm vào banner Popup hoặc Catfish, liên kết này sẽ được mở ở tab mới.
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            value={config?.ads?.targetUrl || ""}
            onChange={(e) => setConfig({ ...config, ads: { ...(config.ads || {}), targetUrl: e.target.value } })}
            placeholder="https://..."
            className="flex-1 bg-black/60 border border-white/15 rounded-xl px-4 py-2.5 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-brand-green font-mono"
          />
          {config?.ads?.targetUrl && (
            <a
              href={config.ads.targetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 hover:text-white border border-white/10 flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Thử Link</span>
            </a>
          )}
        </div>
      </div>

      {/* 5 Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* 1. POPUP */}
        <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400 block">1. Popup</span>
                <h4 className="text-sm font-bold text-white">Giữa Màn Hình</h4>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(config?.ads?.showPopup)}
                  onChange={(e) => onToggleAdOption("showPopup", e.target.checked, "Popup Giữa Màn Hình")}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-white/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-400" />
              </label>
            </div>
            <p className="text-[11px] text-white/40 leading-relaxed">
              Modal popup nổi lên giữa màn hình khi người dùng truy cập web, có nền mờ và nút tắt tròn X. Tự động lưu khi gạt nút.
            </p>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-white/60 block">Đường dẫn ảnh</label>
              <input
                type="text"
                value={config?.ads?.popupImage || ""}
                onChange={(e) => setConfig({ ...config, ads: { ...(config.ads || {}), popupImage: e.target.value } })}
                placeholder="/ads/popup.jpg"
                className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-brand-green font-mono"
              />
            </div>
          </div>
          {config?.ads?.popupImage && (
            <div className="pt-2 border-t border-white/5">
              <span className="text-[10px] text-white/40 block mb-1.5 font-bold">Xem trước:</span>
              <div className="rounded-xl overflow-hidden border border-white/15 bg-black/40 p-1 max-h-[160px] flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={config.ads.popupImage}
                  alt="Popup preview"
                  className="max-h-[150px] w-auto object-contain rounded-lg"
                />
              </div>
            </div>
          )}
        </div>

        {/* 2. CATFISH */}
        <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400 block">2. Catfish</span>
                <h4 className="text-sm font-bold text-white">Chân Trang (Sticky Bottom)</h4>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(config?.ads?.showBottomBanner)}
                  onChange={(e) => onToggleAdOption("showBottomBanner", e.target.checked, "Catfish Chân Trang")}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-white/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-green" />
              </label>
            </div>
            <p className="text-[11px] text-white/40 leading-relaxed">
              Banner dính cố định ở đáy màn hình khi cuộn trang, có nút tắt QC x góc phải. Tự động lưu khi gạt nút.
            </p>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-white/60 block">Đường dẫn ảnh động / banner</label>
              <input
                type="text"
                value={config?.ads?.bottomBannerImage || ""}
                onChange={(e) =>
                  setConfig({ ...config, ads: { ...(config.ads || {}), bottomBannerImage: e.target.value } })
                }
                placeholder="/ads/banner-bottom.gif"
                className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-brand-green font-mono"
              />
            </div>
          </div>
          {config?.ads?.bottomBannerImage && (
            <div className="pt-2 border-t border-white/5">
              <span className="text-[10px] text-white/40 block mb-1.5 font-bold">Xem trước:</span>
              <div className="rounded-xl overflow-hidden border border-white/15 bg-black/40 p-1 max-h-[160px] flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={config.ads.bottomBannerImage}
                  alt="Catfish preview"
                  className="max-h-[85px] w-auto object-contain rounded-lg"
                />
              </div>
            </div>
          )}
        </div>

        {/* 3. TVC VIDEO */}
        <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-rose-400 block">3. TVC Video</span>
                <h4 className="text-sm font-bold text-white">Đầu Trình Phát Video</h4>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(config?.ads?.tvcEnabled)}
                  onChange={(e) => onToggleAdOption("tvcEnabled", e.target.checked, "TVC Video")}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-white/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-rose-500" />
              </label>
            </div>
            <p className="text-[11px] text-white/40 leading-relaxed">
              Phát video TVC tài trợ trước khi vào phim chính, đếm ngược cho phép người dùng bỏ qua sau X giây.
            </p>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-white/60 block">Đường dẫn video TVC (.mp4)</label>
              <input
                type="text"
                value={config?.ads?.tvcVideoUrl || ""}
                onChange={(e) => setConfig({ ...config, ads: { ...(config.ads || {}), tvcVideoUrl: e.target.value } })}
                placeholder="https://.../tvc.mp4"
                className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-brand-green font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-white/60 block">Bỏ qua sau (giây)</label>
              <input
                type="number"
                min={0}
                max={60}
                value={config?.ads?.tvcSkipAfterSeconds ?? 5}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    ads: { ...(config.ads || {}), tvcSkipAfterSeconds: Number(e.target.value) },
                  })
                }
                className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-brand-green font-mono"
              />
            </div>
          </div>
          {config?.ads?.tvcVideoUrl && (
            <div className="pt-2 border-t border-white/5">
              <span className="text-[10px] text-white/40 block mb-1.5 font-bold">Xem trước TVC:</span>
              <div className="rounded-xl overflow-hidden border border-white/15 bg-black/40 p-1 max-h-[160px] flex items-center justify-center">
                <video
                  src={config.ads.tvcVideoUrl}
                  muted
                  playsInline
                  controls
                  className="max-h-[120px] w-auto object-contain rounded-lg"
                />
              </div>
            </div>
          )}
        </div>

        {/* 4. AD SHIELD */}
        <div className="p-5 rounded-2xl bg-white/[0.02] border border-brand-green/20 space-y-4 flex flex-col justify-between shadow-[0_0_20px_rgba(34,197,94,0.05)]">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-brand-green flex items-center gap-1">
                  <Shield className="w-3 h-3" />
                  4. Khiên Che Video
                </span>
                <h4 className="text-sm font-bold text-white">Che QC Nguồn Phát (Ad Shield)</h4>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={config?.ads?.adShieldEnabled ?? false}
                  onChange={(e) => onToggleAdOption("adShieldEnabled", e.target.checked, "Khiên Che Quảng Cáo Video")}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-white/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-green" />
              </label>
            </div>
            <p className="text-[11px] text-white/40 leading-relaxed">
              Tự động phát hiện và che dải banner/watermark cờ bạc mép trên của video phát từ nguồn gốc (như 9922.com). Không che khi hết quảng cáo. Tự động lưu khi gạt nút.
            </p>
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-white/60 block">Chế độ che mặc định</label>
              <select
                value={config?.ads?.adShieldMode || "auto"}
                onChange={async (e) => {
                  const mode = e.target.value as "auto" | "always";
                  const updated: SiteConfig = {
                    ...config,
                    ads: { ...(config.ads || {}), adShieldMode: mode },
                  };
                  setConfig(updated);
                  await onSaveConfig(updated);
                  toast.success(`Đã lưu chế độ khiên: ${mode === "auto" ? "Tự động nhận diện" : "Luôn che mép trên"}`);
                }}
                className="w-full bg-black/60 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-green"
              >
                <option value="auto">Tự động (Chỉ che khi phát hiện quảng cáo)</option>
                <option value="always">Luôn che (Cố định dải mờ mép trên 17%)</option>
              </select>
            </div>
          </div>
          <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px]">
            <span className="text-white/40">Trạng thái:</span>
            <span
              className={`font-bold px-2 py-0.5 rounded-full text-[10px] ${
                config?.ads?.adShieldEnabled
                  ? "bg-brand-green/20 text-brand-green border border-brand-green/30"
                  : "bg-white/5 text-white/40 border border-white/10"
              }`}
            >
              {config?.ads?.adShieldEnabled ? "Đang Bật Che QC" : "Đang Tắt (Xem gốc)"}
            </span>
          </div>
        </div>

        {/* 5. DISCLAIMER */}
        <div className="p-5 rounded-2xl bg-white/[0.02] border border-cyan-500/20 space-y-4 flex flex-col justify-between shadow-[0_0_20px_rgba(6,182,212,0.05)]">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1">
                  <Info className="w-3 h-3" />
                  5. Lưu Ý Miễn Trừ
                </span>
                <h4 className="text-sm font-bold text-white">Đầu Máy Chủ Phát (Trang Xem)</h4>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(config?.ads?.adDisclaimerEnabled)}
                  onChange={(e) =>
                    onToggleAdOption("adDisclaimerEnabled", e.target.checked, "Dòng Lưu Ý Miễn Trừ Quảng Cáo")
                  }
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-white/20 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-cyan-500" />
              </label>
            </div>
            <p className="text-[11px] text-white/40 leading-relaxed">
              Hiển thị dòng chữ lưu ý minh bạch ở đầu danh sách máy chủ phát bên phải trang xem phim để người xem biết quảng cáo chèn từ nguồn cung cấp phim.
            </p>
            <div className="p-3 rounded-xl bg-black/40 border border-white/10 text-[11px] text-white/60 leading-relaxed italic text-justify">
              &quot;Lưu ý: Quảng cáo trong video được chèn từ nguồn cung cấp phim. Hi Phim không quản lý và không chịu trách nhiệm về nội dung quảng cáo. Đội ngũ đã cố gắng gỡ bỏ quảng cáo, nếu vẫn còn mong mọi người thông cảm.&quot;
            </div>
          </div>
          <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px]">
            <span className="text-white/40">Trạng thái:</span>
            <span
              className={`font-bold px-2 py-0.5 rounded-full text-[10px] ${
                config?.ads?.adDisclaimerEnabled
                  ? "bg-cyan-500/20 text-cyan-400 border border-cyan-500/30"
                  : "bg-white/5 text-white/40 border border-white/10"
              }`}
            >
              {config?.ads?.adDisclaimerEnabled ? "Đang Hiện Lưu Ý" : "Đang Ẩn"}
            </span>
          </div>
        </div>
      </div>

      <div className="flex justify-end pt-4">
        <button
          type="button"
          onClick={() => onSaveConfig()}
          disabled={isSaving}
          className="px-6 py-3 rounded-2xl bg-brand-green hover:bg-brand-green-hover text-black font-extrabold text-xs flex items-center gap-2 cursor-pointer shadow-[0_0_20px_rgba(32,214,107,0.4)] active:scale-95 transition-all disabled:opacity-50"
        >
          <Save className={`w-4 h-4 ${isSaving ? "animate-spin" : ""}`} />
          <span>{isSaving ? "Đang lưu..." : "Lưu Cấu Hình Quảng Cáo"}</span>
        </button>
      </div>
    </div>
  );
}
