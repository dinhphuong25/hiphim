/**
 * Cloudflare Turnstile Verification Helper
 * Verifies Turnstile tokens server-side with Cloudflare Siteverify API.
 */

function getTurnstileSecret(): string | undefined {
  return (
    process.env.TURNSTILE_SECRET_KEY?.trim() ||
    (globalThis as { __ENV__?: Record<string, string> }).__ENV__?.TURNSTILE_SECRET_KEY?.trim() ||
    undefined
  );
}

export async function verifyTurnstileToken(
  token: string | null | undefined,
  remoteIp?: string
): Promise<{ success: boolean; error?: string }> {
  const secretKey = getTurnstileSecret();

  // If Turnstile is not configured in the environment, skip enforcement cleanly
  if (!secretKey) {
    return { success: true };
  }

  if (!token || typeof token !== "string" || !token.trim() || token.trim() === "bypass_adblock") {
    return {
      success: false,
      error: "Vui lòng hoàn tất xác thực chống bot Cloudflare Turnstile.",
    };
  }

  try {
    const formData = new URLSearchParams();
    formData.append("secret", secretKey);
    formData.append("response", token.trim());
    if (remoteIp && remoteIp !== "unknown" && remoteIp !== "127.0.0.1") {
      formData.append("remoteip", remoteIp);
    }

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: formData.toString(),
    });

    if (!res.ok) {
      console.warn("[TURNSTILE] Siteverify returned non-OK status:", res.status);
      return {
        success: false,
        error: "Không thể xác thực Cloudflare Turnstile lúc này. Vui lòng thử lại.",
      };
    }

    const outcome = (await res.json()) as {
      success: boolean;
      "error-codes"?: string[];
    };

    if (outcome.success) {
      return { success: true };
    }

    console.warn("[TURNSTILE] Verification rejected:", outcome["error-codes"]);
    return {
      success: false,
      error: "Xác thực bảo vệ Cloudflare không thành công. Vui lòng thử lại.",
    };
  } catch (err) {
    console.error("[TURNSTILE] Error verifying token:", err);
    return {
      success: false,
      error: "Lỗi kết nối tới dịch vụ xác thực Cloudflare Turnstile.",
    };
  }
}
