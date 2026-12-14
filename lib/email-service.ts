const DEFAULT_SENDER = process.env.EMAIL_FROM || "Hi Phim <notification@hiphim.one>";
const DEFAULT_APP_URL = "https://hiphim.one";

function getPublicAppUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    (globalThis as any)?.__ENV__?.NEXT_PUBLIC_APP_URL ||
    DEFAULT_APP_URL
  ).replace(/\/+$/, "");
}

function getBrandLogoUrl(): string {
  return `${getPublicAppUrl()}/favicon.png`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getResendApiKey(): string {
  return (
    process.env.RESEND_API_KEY ||
    (globalThis as { __ENV__?: Record<string, string> }).__ENV__?.RESEND_API_KEY ||
    ""
  ).trim();
}

export function getEmailFrom(): string {
  return (
    process.env.EMAIL_FROM ||
    (globalThis as any)?.__ENV__?.EMAIL_FROM ||
    DEFAULT_SENDER
  ).trim();
}

export interface SendOtpResult {
  success: boolean;
  devMode?: boolean;
  devCode?: string;
  error?: string;
}

export function generateOtpEmailHtml(otp: string, userName?: string): string {
  const name = escapeHtml(userName?.trim() || "bạn");
  const digits = (otp || "").trim().slice(0, 6).split("");

  const digitCells = digits
    .map(
      (d) => `
      <td style="padding: 0 4px;" align="center">
        <div style="width: 44px; height: 56px; line-height: 56px; background: #151a17; border: 1px solid rgba(34, 197, 94, 0.35); border-radius: 12px; color: #22c55e; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, sans-serif; font-size: 30px; font-weight: 800; text-align: center; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);">
          ${d}
        </div>
      </td>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="dark">
  <meta name="supported-color-schemes" content="dark">
  <title>Mã kích hoạt Hi Phim</title>
</head>
<body style="margin: 0; padding: 40px 12px; background-color: #060807; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  <!-- Preview text -->
  <div style="display: none; max-height: 0px; overflow: hidden; mso-hide: all;">
    Mã xác thực Hi Phim: ${otp}
  </div>

  <table width="100%" border="0" cellpadding="0" cellspacing="0" role="presentation">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellpadding="0" cellspacing="0" role="presentation" style="max-width: 420px; background-color: #0e1210; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 20px; overflow: hidden; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.8);">
          <tr>
            <td style="padding: 36px 28px; text-align: center;">
              
              <!-- Brand Logo -->
              <div style="display: inline-block; margin-bottom: 20px;">
                <img src="${getBrandLogoUrl()}" width="72" height="72" alt="Hi Phim" style="display: block; width: 72px; height: 72px; border: 0; margin: 0 auto;" />
              </div>

              <!-- Title -->
              <h1 style="margin: 0 0 8px; color: #ffffff; font-size: 19px; font-weight: 700; letter-spacing: -0.3px;">
                Mã xác thực tài khoản
              </h1>
              <p style="margin: 0 0 28px; color: #9ca3af; font-size: 14px; line-height: 1.5;">
                Chào <strong style="color: #f3f4f6;">${name}</strong>, nhập mã sau để tiếp tục:
              </p>

              <!-- 6 Sleek Digit Cards -->
              <table align="center" border="0" cellpadding="0" cellspacing="0" role="presentation" style="margin: 0 auto;">
                <tr>
                  ${digitCells}
                </tr>
              </table>

              <!-- Tiny expiration hint -->
              <p style="margin: 24px 0 0; color: #6b7280; font-size: 12px; font-weight: 500;">
                Mã có hiệu lực trong 10 phút
              </p>

            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Sends a 6-digit activation OTP email through Resend API (Edge native) with fallback.
 */
export function generatePasswordResetEmailHtml(otp: string, userName?: string): string {
  const name = escapeHtml(userName?.trim() || "bạn");
  const digits = (otp || "").trim().slice(0, 6).split("");

  const digitCells = digits
    .map(
      (d) => `
      <td style="padding: 0 4px;" align="center">
        <div style="width: 44px; height: 56px; line-height: 56px; background: #151a17; border: 1px solid rgba(34, 197, 94, 0.35); border-radius: 12px; color: #22c55e; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, sans-serif; font-size: 30px; font-weight: 800; text-align: center; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);">
          ${d}
        </div>
      </td>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="dark">
  <meta name="supported-color-schemes" content="dark">
  <title>Mã đặt lại mật khẩu Hi Phim</title>
</head>
<body style="margin: 0; padding: 40px 12px; background-color: #060807; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  <!-- Preview text -->
  <div style="display: none; max-height: 0px; overflow: hidden; mso-hide: all;">
    Mã đặt lại mật khẩu Hi Phim: ${otp}
  </div>

  <table width="100%" border="0" cellpadding="0" cellspacing="0" role="presentation">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellpadding="0" cellspacing="0" role="presentation" style="max-width: 420px; background-color: #0e1210; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 20px; overflow: hidden; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.8);">
          <tr>
            <td style="padding: 36px 28px; text-align: center;">
              
              <!-- Brand Logo -->
              <div style="display: inline-block; margin-bottom: 20px;">
                <img src="${getBrandLogoUrl()}" width="72" height="72" alt="Hi Phim" style="display: block; width: 72px; height: 72px; border: 0; margin: 0 auto;" />
              </div>

              <!-- Title -->
              <h1 style="margin: 0 0 8px; color: #ffffff; font-size: 19px; font-weight: 700; letter-spacing: -0.3px;">
                Đặt Lại Mật Khẩu
              </h1>
              <p style="margin: 0 0 28px; color: #9ca3af; font-size: 14px; line-height: 1.5;">
                Chào <strong style="color: #f3f4f6;">${name}</strong>, nhập mã sau để xác nhận đặt lại mật khẩu mới:
              </p>

              <!-- 6 Sleek Digit Cards -->
              <table align="center" border="0" cellpadding="0" cellspacing="0" role="presentation" style="margin: 0 auto;">
                <tr>
                  ${digitCells}
                </tr>
              </table>

              <!-- Expiration hint -->
              <p style="margin: 24px 0 0; color: #9ca3af; font-size: 12px; font-weight: 500;">
                Mã có hiệu lực trong <strong style="color: #22c55e;">5 phút</strong>. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.
              </p>

            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function resolveResendApiKey(): Promise<string> {
  const key = getResendApiKey();
  if (key) return key;
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const ctx = await getCloudflareContext({ async: true });
    const env = ctx?.env as Record<string, string> | undefined;
    return env?.RESEND_API_KEY?.trim() || "";
  } catch (error) {
    if (process.env.NODE_ENV === "production") {
      console.error("[RESEND CONFIG] Could not read Cloudflare Worker secrets:", error);
    }
    return "";
  }
}

async function sendEmailTransport(
  toEmail: string,
  subject: string,
  htmlContent: string,
  textContent: string,
  otp: string
): Promise<SendOtpResult> {
  const resendApiKey = await resolveResendApiKey();
  if (!resendApiKey) {
    if (process.env.NODE_ENV !== "production") {
      console.log(`[HI PHIM EMAIL OTP DEV MODE] To: ${toEmail}; OTP: ${otp}`);
      return { success: true, devMode: true, devCode: otp };
    }

    console.error("[RESEND CONFIG] RESEND_API_KEY is missing from the Worker environment.");
    return {
      success: false,
      error: "Hệ thống chưa cấu hình gửi email. Vui lòng liên hệ quản trị viên.",
    };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: getEmailFrom(),
        to: [toEmail],
        subject,
        html: htmlContent,
        text: textContent,
      }),
    });

    if (!response.ok) {
      const providerError = (await response.json().catch(() => null)) as
        | { message?: string; name?: string }
        | null;
      console.error("[RESEND ERROR] Email request rejected:", {
        status: response.status,
        name: providerError?.name,
        message: providerError?.message,
      });

      let error = "Không thể gửi mã OTP lúc này. Vui lòng thử lại sau.";
      if (response.status === 401 || response.status === 403) {
        error = "Dịch vụ gửi email chưa được cấu hình đúng. Vui lòng liên hệ quản trị viên.";
      } else if (response.status === 422) {
        error = "Địa chỉ email gửi hoặc nhận chưa được Resend chấp nhận. Vui lòng kiểm tra cấu hình email.";
      } else if (response.status === 429) {
        error = "Hệ thống đang gửi quá nhiều mã OTP. Vui lòng chờ một chút rồi thử lại.";
      }

      return {
        success: false,
        error,
      };
    }

    return { success: true, devMode: false };
  } catch (error) {
    console.error("[RESEND ERROR] Email request failed:", error);
    return {
      success: false,
      error: "Không thể kết nối dịch vụ email. Vui lòng thử lại sau.",
    };
  }
}
export async function sendPasswordResetOtpEmail(toEmail: string, otp: string, userName?: string): Promise<SendOtpResult> {
  const subject = `[Hi Phim] Mã xác thực đặt lại mật khẩu: ${otp}`;
  const textContent = `Xin chào ${userName || "bạn"},\n\nMã xác thực đặt lại mật khẩu Hi Phim của bạn là: ${otp}\n\nMã có hiệu lực trong 5 phút. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.\n\nTrân trọng,\nĐội ngũ Hi Phim\nhttps://hiphim.one`;
  const htmlContent = generatePasswordResetEmailHtml(otp, userName);
  return sendEmailTransport(toEmail, subject, htmlContent, textContent, otp);
}

export async function sendOtpEmail(toEmail: string, otp: string, userName?: string): Promise<SendOtpResult> {
  const subject = `[Hi Phim] Mã xác thực kích hoạt tài khoản của bạn: ${otp}`;
  const textContent = `Xin chào ${userName || "bạn"},\n\nMã xác thực kích hoạt tài khoản Hi Phim của bạn là: ${otp}\n\nMã có hiệu lực trong 10 phút. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.\n\nTrân trọng,\nĐội ngũ Hi Phim\nhttps://hiphim.one`;
  const htmlContent = generateOtpEmailHtml(otp, userName);
  return sendEmailTransport(toEmail, subject, htmlContent, textContent, otp);
}
