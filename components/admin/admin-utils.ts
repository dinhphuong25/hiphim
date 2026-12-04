export function formatRelativeTime(dateString?: string | number): string {
  if (!dateString) return "Chưa có dữ liệu";
  const date = typeof dateString === "number" ? dateString : new Date(dateString).getTime();
  if (isNaN(date)) return "Chưa có dữ liệu";
  const now = Date.now();
  const diffSec = Math.max(0, Math.floor((now - date) / 1000));

  if (diffSec < 60) return "Vừa xong";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays} ngày trước`;
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths} tháng trước`;
  return `${Math.floor(diffDays / 365)} năm trước`;
}

export function formatDurationSeconds(sec: number): string {
  if (!sec || isNaN(sec)) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function formatBanRemaining(bannedUntil?: number): string {
  if (!bannedUntil || bannedUntil <= Date.now()) return "Hết hạn";
  const diffSec = Math.floor((bannedUntil - Date.now()) / 1000);
  const d = Math.floor(diffSec / 86400);
  const h = Math.floor((diffSec % 86400) / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  if (d > 0) return `${d} ngày ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m} phút`;
}
