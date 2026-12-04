import { NextRequest, NextResponse } from "next/server";
import { verifyAndResetPasswordPersistent } from "@/lib/user-store";
import { createUserSessionToken, USER_COOKIE_NAME } from "@/lib/user-token";
import { createSessionToken, ADMIN_COOKIE_NAME } from "@/lib/admin-auth";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { checkAttemptLockout, clearAttemptLockout, recordFailedAttempt } from "@/lib/auth-rate-limit";

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, otp, newPassword, turnstileToken } = body;

    const clientIp =
      request.headers.get("cf-connecting-ip") ||
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      undefined;
    const cfCheck = await verifyTurnstileToken(turnstileToken, clientIp);
    if (!cfCheck.success) {
      return NextResponse.json(
        { success: false, error: cfCheck.error || "Xác thực bảo vệ Cloudflare không thành công." },
        { status: 403 }
      );
    }

    if (!email || !otp || !newPassword) {
      return NextResponse.json(
        { success: false, error: "Vui lòng nhập đầy đủ Email, mã OTP và Mật khẩu mới." },
        { status: 400 }
      );
    }

    if (typeof newPassword !== "string" || newPassword.length < 6) {
      return NextResponse.json(
        { success: false, error: "Mật khẩu mới phải có ít nhất 6 ký tự." },
        { status: 400 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    const lockKey = `verify_reset:${normalizedEmail}`;
    const lockout = await checkAttemptLockout(lockKey);

    if (lockout.locked) {
      return NextResponse.json(
        {
          success: false,
          error: `Bạn đã nhập sai mã OTP quá 5 lần. Vui lòng chờ ${lockout.waitMinutes} phút hoặc yêu cầu mã OTP mới.`,
        },
        { status: 429 }
      );
    }

    const result = await verifyAndResetPasswordPersistent(normalizedEmail, otp.trim(), newPassword);

    if (!result.success || !result.user) {
      const attempt = await recordFailedAttempt(lockKey, MAX_ATTEMPTS, LOCKOUT_MS);
      const errorMsg =
        attempt.remaining > 0
          ? `${result.error || "Mã OTP không hợp lệ."} (Còn ${attempt.remaining} lần thử)`
          : `Bạn đã nhập sai mã OTP quá 5 lần. Tài khoản tạm khóa thử lại trong 15 phút.`;

      return NextResponse.json({ success: false, error: errorMsg }, { status: 400 });
    }

    await clearAttemptLockout(lockKey);

    const user = result.user;
    const isSuperAdmin = user.role === "superadmin" || user.role === "admin";

    // Auto issue user session token
    const sessionToken = await createUserSessionToken(user.id, user.email, {
      name: user.name,
      avatar: user.avatar,
      role: user.role || "user",
      isVerified: user.isVerified,
    });

    const response = NextResponse.json({
      success: true,
      message: "Đặt lại mật khẩu thành công! Đang tự động đăng nhập...",
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatar: user.avatar,
        role: user.role || "user",
        isVerified: user.isVerified,
        createdAt: user.createdAt,
        favorites: user.favorites || [],
        history: user.history || [],
      },
    });

    // Set user session cookie (1 year duration)
    response.cookies.set({
      name: USER_COOKIE_NAME,
      value: sessionToken,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 365 * 24 * 60 * 60,
    });

    // If admin, also issue admin cookie
    if (isSuperAdmin) {
      const adminToken = await createSessionToken(user.email);
      response.cookies.set({
        name: ADMIN_COOKIE_NAME,
        value: adminToken,
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      });
    }

    return response;
  } catch (err: any) {
    console.error("[FORGOT_PASSWORD_VERIFY_RESET_ERROR]:", err);
    return NextResponse.json(
      { success: false, error: "Đã có lỗi hệ thống xảy ra. Vui lòng thử lại sau." },
      { status: 500 }
    );
  }
}
