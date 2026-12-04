import { NextRequest, NextResponse } from "next/server";
import { findUserByEmailPersistent, savePasswordResetOtpPersistent } from "@/lib/user-store";
import { sendPasswordResetOtpEmail } from "@/lib/email-service";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { generateSecureOtp, hashOtp } from "@/lib/user-token";
import { checkCooldown, setCooldown } from "@/lib/auth-rate-limit";

const RESET_COOLDOWN_MS = 60_000;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, turnstileToken } = body;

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
        { success: false, error: "Vui lòng nhập địa chỉ Gmail hợp lệ (@gmail.com)" },
        { status: 400 }
      );
    }

    // Check if account exists
    const user = await findUserByEmailPersistent(normalizedEmail);
    if (!user) {
      return NextResponse.json(
        { success: false, error: "Email này chưa được đăng ký tài khoản trên Hi Phim." },
        { status: 404 }
      );
    }

    if (user.isLocked) {
      return NextResponse.json(
        {
          success: false,
          error: `Tài khoản này đã bị khóa do: "${user.banReason || "Vi phạm quy chế"}". Vui lòng liên hệ Admin.`,
        },
        { status: 403 }
      );
    }

    // Check 60-second persistent cooldown
    const cooldownKey = `forgot_otp:${normalizedEmail}`;
    const cooldown = await checkCooldown(cooldownKey);
    if (!cooldown.allowed) {
      return NextResponse.json(
        { success: false, error: `Vui lòng đợi ${cooldown.waitSeconds} giây trước khi yêu cầu mã mới.` },
        { status: 429 }
      );
    }

    // Generate cryptographically secure 6-digit OTP and store only HMAC hash
    const otp = generateSecureOtp(6);
    const otpHash = await hashOtp(normalizedEmail, otp);

    await savePasswordResetOtpPersistent(normalizedEmail, otpHash);
    await setCooldown(cooldownKey, RESET_COOLDOWN_MS);

    // Send email
    const emailResult = await sendPasswordResetOtpEmail(normalizedEmail, otp, user.name);
    if (!emailResult.success) {
      return NextResponse.json(
        { success: false, error: emailResult.error || "Lỗi khi gửi email xác thực. Vui lòng thử lại sau." },
        { status: 500 }
      );
    }

    const isDev = process.env.NODE_ENV !== "production";
    return NextResponse.json({
      success: true,
      message: `Mã OTP xác thực đã được gửi tới ${normalizedEmail}. Vui lòng kiểm tra hộp thư đến hoặc mục Spam.`,
      ...(isDev && emailResult.devCode ? { devCode: emailResult.devCode } : {}),
    });
  } catch (err: any) {
    console.error("[FORGOT_PASSWORD_SEND_OTP_ERROR]:", err);
    return NextResponse.json(
      { success: false, error: "Đã có lỗi hệ thống xảy ra. Vui lòng thử lại sau." },
      { status: 500 }
    );
  }
}
