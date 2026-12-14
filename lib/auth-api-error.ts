export function getAuthApiError(status: number, action: string): string {
  if (status === 403) {
    return `Cloudflare đang từ chối yêu cầu ${action} (403). Vui lòng thử lại sau hoặc liên hệ quản trị viên.`;
  }

  if (status === 429) {
    return `Bạn đang gửi yêu cầu ${action} quá nhanh. Vui lòng chờ một chút rồi thử lại.`;
  }

  if (status >= 500) {
    return `Máy chủ gặp lỗi khi ${action}. Vui lòng thử lại sau.`;
  }

  return `Yêu cầu ${action} thất bại (HTTP ${status}). Vui lòng thử lại.`;
}
