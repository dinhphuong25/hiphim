export const ADMIN_COOKIE_NAME = "hiphim_admin_session";
const SESSION_MAX_AGE_SECONDS = 86400 * 7; // 7 days
const DEV_FALLBACK_ADMIN_SECRET = "dev_only_local_admin_secret_do_not_use_in_prod";

function getAdminSecret(): string {
  const envSecret =
    process.env.ADMIN_JWT_SECRET?.trim() ||
    (globalThis as { __ENV__?: Record<string, string> }).__ENV__?.ADMIN_JWT_SECRET?.trim();
  if (envSecret) return envSecret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("ADMIN_JWT_SECRET environment variable is required in production");
  }
  return DEV_FALLBACK_ADMIN_SECRET;
}

/**
 * Constant-time string comparison to prevent timing side-channel attacks.
 */
export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Creates an HMAC signed session token using Web Crypto API.
 * 100% compatible with Node.js and Next.js Edge Middleware.
 */
export async function createSessionToken(username: string): Promise<string> {
  const secret = getAdminSecret();
  const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const payload = `${username}:${expiresAt}`;
  const signature = await generateHmac(payload, secret);
  return `${payload}:${signature}`;
}

/**
 * Verifies an HMAC signed session token using Web Crypto API.
 * 100% compatible with Node.js and Next.js Edge Middleware.
 */
export async function verifySessionToken(token: string | null | undefined): Promise<boolean> {
  if (!token || token.length > 512) return false;
  let secret: string;
  try {
    secret = getAdminSecret();
  } catch {
    return false;
  }

  const parts = token.split(":");
  if (parts.length !== 3) return false;

  const [username, expiresAtStr, signature] = parts;
  const expiresAt = Number(expiresAtStr);
  if (isNaN(expiresAt) || Date.now() > expiresAt) {
    return false;
  }

  const payload = `${username}:${expiresAtStr}`;
  const expectedSig = await generateHmac(payload, secret);
  return timingSafeEqualStr(signature, expectedSig);
}

async function generateHmac(data: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  const hashArray = Array.from(new Uint8Array(sigBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}
