export const USER_COOKIE_NAME = "hiphim_user_session";
export const PENDING_REGISTRATION_COOKIE_NAME = "hiphim_pending_registration";
const SESSION_MAX_AGE_SECONDS = 86400 * 30; // 30 days session
const DEV_FALLBACK_USER_SECRET = "dev_only_local_user_secret_do_not_use_in_prod";
const OTP_HASH_PREFIX = "hmac:";

function getUserSecret(): string {
  const envSecret =
    process.env.USER_JWT_SECRET?.trim() ||
    (globalThis as { __ENV__?: Record<string, string> }).__ENV__?.USER_JWT_SECRET?.trim();
  if (envSecret) return envSecret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("USER_JWT_SECRET environment variable is required in production");
  }
  return DEV_FALLBACK_USER_SECRET;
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
 * Cryptographically secure numeric OTP generator using rejection sampling (zero modulo bias).
 */
export function generateSecureOtp(digits = 6): string {
  const min = Math.pow(10, digits - 1);
  const range = Math.pow(10, digits) - min; // 900000 for 6 digits
  const maxValid = Math.floor(0x100000000 / range) * range;
  const buf = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= maxValid);
  return String(min + (value % range));
}

/**
 * Computes an HMAC-SHA256 hash of an OTP bound to the normalized email.
 */
export async function hashOtp(email: string, otp: string): Promise<string> {
  const secret = getUserSecret();
  const normalized = email.trim().toLowerCase();
  const mac = await generateHmac(`otp:${normalized}:${otp.trim()}`, secret);
  return `${OTP_HASH_PREFIX}${mac}`;
}

/**
 * Verifies a user-supplied OTP against a stored HMAC hash (or legacy plaintext OTP during transition).
 */
export async function verifyOtpValue(
  email: string,
  providedOtp: string,
  storedOtpOrHash: string
): Promise<boolean> {
  const cleanProvided = providedOtp.trim();
  if (!cleanProvided || !storedOtpOrHash) return false;

  if (storedOtpOrHash.startsWith(OTP_HASH_PREFIX)) {
    const computed = await hashOtp(email, cleanProvided);
    return timingSafeEqualStr(computed, storedOtpOrHash);
  }

  return timingSafeEqualStr(cleanProvided, storedOtpOrHash.trim());
}

export interface UserSessionPayload {
  userId: string;
  email: string;
  expiresAt: number;
  name?: string;
  avatar?: string;
  role?: string;
  isVerified?: boolean;
}

export interface PendingRegistrationPayload {
  email: string;
  passwordHash: string;
  name: string;
  otp: string; // Stored strictly as HMAC hash ("hmac:...")
  expiresAt: number;
}

async function deriveAesKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.digest("SHA-256", enc.encode(`hiphim-aes:${secret}`));
  return crypto.subtle.importKey("raw", keyMaterial, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

/**
 * Encrypts the pending registration payload using AES-256-GCM so neither OTP hash nor passwordHash
 * is readable in HTTP Set-Cookie headers.
 */
export async function createPendingRegistrationToken(payload: PendingRegistrationPayload): Promise<string> {
  const secret = getUserSecret();
  const aesKey = await deriveAesKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuffer = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, plaintext);
  return `v2enc.${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(cipherBuffer))}`;
}

export async function verifyPendingRegistrationToken(
  token: string | null | undefined
): Promise<PendingRegistrationPayload | null> {
  if (!token || token.length > 4096) return null;

  let secret: string;
  try {
    secret = getUserSecret();
  } catch {
    return null;
  }

  if (!token.startsWith("v2enc.")) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const iv = base64UrlToBytes(parts[1]);
    const ciphertext = base64UrlToBytes(parts[2]);
    if (iv.byteLength !== 12) return null;

    const aesKey = await deriveAesKey(secret);
    const plainBuffer = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: new Uint8Array(iv) },
      aesKey,
      new Uint8Array(ciphertext)
    );
    const payload = JSON.parse(new TextDecoder().decode(plainBuffer)) as PendingRegistrationPayload;

    if (!payload.email || !payload.passwordHash || !payload.otp || Date.now() > payload.expiresAt) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/**
 * Creates an HMAC signed session token using Web Crypto API.
 * 100% compatible with Node.js and Next.js Edge Middleware.
 */
export async function createUserSessionToken(
  userId: string,
  email: string,
  profile?: Pick<UserSessionPayload, "name" | "avatar" | "role" | "isVerified">
): Promise<string> {
  const secret = getUserSecret();
  const expiresAt = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const payload: UserSessionPayload = { userId, email, expiresAt, ...profile };
  const encodedPayload = encodeBase64Url(JSON.stringify(payload));
  const signature = await generateHmac(encodedPayload, secret);
  return `v2.${encodedPayload}.${signature}`;
}

/**
 * Verifies an HMAC signed session token using Web Crypto API.
 */
export async function verifyUserSessionToken(token: string | null | undefined): Promise<UserSessionPayload | null> {
  if (!token || token.length > 2048) return null;

  let secret: string;
  try {
    secret = getUserSecret();
  } catch {
    return null;
  }

  if (token.startsWith("v2.")) {
    const [, encodedPayload, signature] = token.split(".");
    if (!encodedPayload || !signature) return null;
    const expectedSignature = await generateHmac(encodedPayload, secret);
    if (!timingSafeEqualStr(signature, expectedSignature)) return null;

    try {
      const payload = JSON.parse(decodeBase64Url(encodedPayload)) as UserSessionPayload;
      if (!payload.userId || !payload.email || !payload.expiresAt || Date.now() > payload.expiresAt) {
        return null;
      }
      return payload;
    } catch {
      return null;
    }
  }

  const parts = token.split(":");
  if (parts.length !== 4) return null;

  const [userId, email, expiresAtStr, signature] = parts;
  const expiresAt = Number(expiresAtStr);
  if (isNaN(expiresAt) || Date.now() > expiresAt) {
    return null;
  }

  const payload = `${userId}:${email}:${expiresAtStr}`;
  const expectedSig = await generateHmac(payload, secret);
  if (!timingSafeEqualStr(signature, expectedSig)) {
    return null;
  }

  return { userId, email, expiresAt };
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

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodeBase64Url(value: string): string {
  return bytesToBase64Url(new TextEncoder().encode(value));
}

function decodeBase64Url(value: string): string {
  return new TextDecoder().decode(base64UrlToBytes(value));
}
