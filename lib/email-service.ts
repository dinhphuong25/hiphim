// Ensure Uint8Array.prototype.toBase64 is polyfilled for workerd runtime (worker-mailer dependency)
if (typeof Uint8Array !== "undefined" && typeof (Uint8Array.prototype as any).toBase64 !== "function") {
  Object.defineProperty(Uint8Array.prototype, "toBase64", {
    value: function () {
      let binary = "";
      const len = this.byteLength;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(this[i]);
      }
      return btoa(binary);
    },
    writable: true,
    configurable: true,
  });
}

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

async function getSmtpCredentials(): Promise<{ user: string; pass: string }> {
  let user = (
    process.env.GMAIL_USER ||
    process.env.SMTP_USER ||
    (globalThis as any)?.__ENV__?.GMAIL_USER ||
    ""
  ).trim();

  let pass = (
    process.env.GMAIL_APP_PASSWORD ||
    process.env.SMTP_PASS ||
    (globalThis as any)?.__ENV__?.GMAIL_APP_PASSWORD ||
    ""
  ).replace(/\s+/g, "").trim();

  if (!user || !pass) {
    try {
      const { getCloudflareContext } = await import("@opennextjs/cloudflare");
      const ctx = await getCloudflareContext({ async: true });
      const env = ctx?.env as Record<string, string> | undefined;
      if (env) {
        if (!user && env.GMAIL_USER) user = env.GMAIL_USER.trim();
        if (!pass && env.GMAIL_APP_PASSWORD) pass = env.GMAIL_APP_PASSWORD.replace(/\s+/g, "").trim();
      }
    } catch {}
  }

  return { user, pass };
}

async function resolveResendApiKey(): Promise<string> {
  const key = getResendApiKey();
  if (key) return key;
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const ctx = await getCloudflareContext({ async: true });
    const env = ctx?.env as Record<string, string> | undefined;
    return env?.RESEND_API_KEY?.trim() || "";
  } catch {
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
  const emailFrom = getEmailFrom();

  // 1. Try Resend REST API (if valid)
  if (resendApiKey) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [toEmail],
          subject,
          html: htmlContent,
          text: textContent,
        }),
      });

      if (response.ok) {
        const resJson = (await response.json().catch(() => ({}))) as { id?: string };
        console.log(`[RESEND SUCCESS] Sent email to ${toEmail}, id: ${resJson.id}`);
        return { success: true, devMode: false };
      }
    } catch (err) {
      console.warn("[RESEND WARN] Request failed, switching to SMTP:", err);
    }
  }

  const { user: gmailUser, pass: gmailPass } = await getSmtpCredentials();

  // 2. Try worker-mailer (Cloudflare native TCP sockets on port 465 / 587)
  if (gmailUser && gmailPass) {
    const workerMailerConfigs = [
      { port: 465, secure: true, startTls: false },
      { port: 587, secure: false, startTls: true },
    ];

    for (const cfg of workerMailerConfigs) {
      try {
        const { WorkerMailer } = await import("worker-mailer");
        const mailer = await WorkerMailer.connect({
          host: "smtp.gmail.com",
          port: cfg.port,
          secure: cfg.secure,
          startTls: cfg.startTls,
          credentials: {
            username: gmailUser,
            password: gmailPass,
          },
          authType: ["login", "plain"],
          socketTimeoutMs: 15000,
          responseTimeoutMs: 15000,
        });

        await mailer.send({
          from: { name: "Hi Phim", email: gmailUser },
          to: toEmail,
          subject,
          html: htmlContent,
          text: textContent,
        });

        await mailer.close().catch(() => {});
        console.log(`[WORKER-MAILER SUCCESS] Sent email to ${toEmail} via port ${cfg.port}`);
        return { success: true, devMode: false };
      } catch (wmErr: any) {
        console.warn(`[WORKER-MAILER WARN] Port ${cfg.port} failed:`, wmErr?.message || wmErr);
      }
    }
  }

  // 3. Fallback to standard Nodemailer (Node.js runtime / Vercel / dev)
  if (gmailUser && gmailPass) {
    try {
      const nodemailer = await import("nodemailer");
      for (const smtpConfig of [
        { port: 465, secure: true },
        { port: 587, secure: false },
      ]) {
        try {
          const transporter = nodemailer.createTransport({
            host: "smtp.gmail.com",
            port: smtpConfig.port,
            secure: smtpConfig.secure,
            requireTLS: !smtpConfig.secure,
            auth: { user: gmailUser, pass: gmailPass },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 15000,
          });

          const info = await transporter.sendMail({
            from: `"Hi Phim" <${gmailUser}>`,
            replyTo: gmailUser,
            to: toEmail,
            subject,
            text: textContent,
            html: htmlContent,
          });

          console.log(`[SMTP SUCCESS] OTP email sent to ${toEmail} via port ${smtpConfig.port}: ${info.messageId}`);
          return { success: true, devMode: false };
        } catch {}
      }
    } catch (smtpErr) {
      console.warn("[SMTP ERROR] Nodemailer unavailable or failed:", smtpErr);
    }
  }

  // 4. Fallback dev mode in local environment
  if (process.env.NODE_ENV !== "production") {
    console.log(`[HI PHIM EMAIL OTP DEV MODE] To: ${toEmail}; OTP: ${otp}`);
    return { success: true, devMode: true, devCode: otp };
  }

  return {
    success: false,
    error: "Không thể gửi email OTP lúc này. Vui lòng kiểm tra lại địa chỉ email hoặc thử lại sau.",
  };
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
