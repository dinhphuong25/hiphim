import { NextResponse } from "next/server";
import { findUserByEmailPersistent, hashPassword, savePendingRegistrationPersistent } from "@/lib/user-store";
import { sendOtpEmail } from "@/lib/email-service";
import {
  createPendingRegistrationToken,
  generateSecureOtp,
  hashOtp,
  PENDING_REGISTRATION_COOKIE_NAME,
} from "@/lib/user-token";
import { verifyTurnstileToken } from "@/lib/turnstile";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password, name, turnstileToken } = body;

    // Enforce Cloudflare Turnstile when TURNSTILE_SECRET_KEY is configured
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

    const normalizedEmail = (email || "").trim().toLowerCase();

    if (!normalizedEmail || !normalizedEmail.endsWith("@gmail.com")) {
      return NextResponse.json(
        { success: false, error: "Hệ thống chỉ chấp nhận địa chỉ email có đuôi @gmail.com" },
        { status: 400 }
      );
    }

    const localPart = normalizedEmail.replace("@gmail.com", "").trim();
    if (!localPart || localPart.length < 3) {
      return NextResponse.json(
        { success: false, error: "Địa chỉ Gmail không hợp lệ (tên tài khoản quá ngắn)" },
        { status: 400 }
      );
    }

    if (!password || password.length < 6) {
      return NextResponse.json({ success: false, error: "Mật khẩu phải có ít nhất 6 ký tự" }, { status: 400 });
    }

    // Check existing
    const existing = await findUserByEmailPersistent(normalizedEmail);
    if (existing) {
      return NextResponse.json(
        { success: false, error: "Email này đã được đăng ký tài khoản. Vui lòng đăng nhập." },
        { status: 409 }
      );
    }

    // Generate cryptographically secure 6-digit OTP and store only its HMAC hash
    const otp = generateSecureOtp(6);
    const otpHash = await hashOtp(normalizedEmail, otp);
    const passwordHash = await hashPassword(password);
    const displayName = typeof name === "string" && name.trim()
      ? name.trim().replace(/\s+/g, " ")
      : normalizedEmail.split("@")[0];

    await savePendingRegistrationPersistent(normalizedEmail, passwordHash, displayName, otpHash);

    // Send email with plaintext OTP (never stored in cookies or DB)
    const emailResult = await sendOtpEmail(normalizedEmail, otp, displayName);

    if (!emailResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: emailResult.error || "Không thể gửi email OTP. Vui lòng kiểm tra lại địa chỉ email.",
        },
        { status: 500 }
      );
    }

    const pendingToken = await createPendingRegistrationToken({
      email: normalizedEmail,
      passwordHash,
      name: displayName,
      otp: otpHash,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    const isDev = process.env.NODE_ENV !== "production";
    const response = NextResponse.json({
      success: true,
      message: `Mã OTP kích hoạt đã được gửi đến ${normalizedEmail}`,
      ...(isDev && emailResult.devMode ? { devMode: true, devCode: emailResult.devCode } : {}),
    });
    response.cookies.set({
      name: PENDING_REGISTRATION_COOKIE_NAME,
      value: pendingToken,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 600,
      path: "/",
    });
    return response;
  } catch (err: any) {
    console.error("Register error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Đã xảy ra lỗi khi tạo tài khoản" },
      { status: 500 }
    );
  }
}
