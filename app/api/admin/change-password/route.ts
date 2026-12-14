import { NextRequest, NextResponse } from "next/server";
import {
  isAuthorizedAdminRequest,
  checkAdminCredentials,
  updateAdminPassword,
  SUPER_ADMIN_EMAIL,
} from "@/lib/admin-auth";

export async function POST(req: NextRequest) {
  try {
    if (!(await isAuthorizedAdminRequest(req))) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Nội dung yêu cầu phải là JSON hợp lệ." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: "Dữ liệu yêu cầu không hợp lệ." },
        { status: 400 }
      );
    }

    const { username, currentPassword, newPassword } = body as {
      username?: unknown;
      currentPassword?: unknown;
      newPassword?: unknown;
    };

    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      !currentPassword ||
      !newPassword
    ) {
      return NextResponse.json(
        { success: false, error: "Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới!" },
        { status: 400 }
      );
    }

    if (currentPassword.length > 256 || newPassword.length > 256) {
      return NextResponse.json(
        { success: false, error: "Mật khẩu không được vượt quá 256 ký tự." },
        { status: 400 }
      );
    }

    if (newPassword.length < 6) {
      return NextResponse.json(
        { success: false, error: "Mật khẩu mới phải có ít nhất 6 ký tự!" },
        { status: 400 }
      );
    }

    if (username !== undefined && typeof username !== "string") {
      return NextResponse.json(
        { success: false, error: "Tên tài khoản không hợp lệ." },
        { status: 400 }
      );
    }
    const normalizedUsername =
      typeof username === "string" && username.trim() ? username.trim() : SUPER_ADMIN_EMAIL;

    // Verify current credentials
    const isCurrentValid = await checkAdminCredentials(normalizedUsername, currentPassword);
    if (!isCurrentValid) {
      return NextResponse.json(
        { success: false, error: "Mật khẩu hiện tại không chính xác!" },
        { status: 400 }
      );
    }

    const updated = await updateAdminPassword(newPassword, normalizedUsername);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Không thể lưu mật khẩu mới vào hệ thống!" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Đổi mật khẩu quản trị viên thành công!",
    });
  } catch (err) {
    console.error("Change password error:", err);
    return NextResponse.json(
      { success: false, error: "Không thể đổi mật khẩu lúc này." },
      { status: 500 }
    );
  }
}
