"use client";

import React from "react";
import { Lock } from "lucide-react";

interface AdminSecurityTabProps {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  isChangingPassword: boolean;
  setCurrentPassword: (val: string) => void;
  setNewPassword: (val: string) => void;
  setConfirmPassword: (val: string) => void;
  onChangePassword: (e: React.FormEvent) => void;
}

export default function AdminSecurityTab({
  currentPassword,
  newPassword,
  confirmPassword,
  isChangingPassword,
  setCurrentPassword,
  setNewPassword,
  setConfirmPassword,
  onChangePassword,
}: AdminSecurityTabProps) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-white">Bảo Mật Tài Khoản Quản Trị</h2>
        <p className="text-xs text-white/50">Thay đổi mật khẩu đăng nhập của tài khoản admin.</p>
      </div>

      <form onSubmit={onChangePassword} className="max-w-md space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-white/80 block">Mật khẩu hiện tại</label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Nhập mật khẩu cũ..."
            required
            className="w-full bg-black/60 border border-white/15 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-brand-green"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-white/80 block">Mật khẩu mới</label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Nhập mật khẩu mới (ít nhất 6 ký tự)..."
            required
            className="w-full bg-black/60 border border-white/15 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-brand-green"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-white/80 block">Xác nhận mật khẩu mới</label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Nhập lại mật khẩu mới..."
            required
            className="w-full bg-black/60 border border-white/15 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-brand-green"
          />
        </div>

        <button
          type="submit"
          disabled={isChangingPassword}
          className="px-6 py-3 rounded-xl bg-brand-green hover:bg-brand-green-hover text-black font-black text-xs flex items-center gap-2 shadow-[0_0_20px_rgba(34,197,94,0.3)] transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
        >
          <Lock className="w-4 h-4" />
          <span>{isChangingPassword ? "Đang xử lý..." : "Cập Nhật Mật Khẩu"}</span>
        </button>
      </form>
    </div>
  );
}
