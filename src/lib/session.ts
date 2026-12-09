import "server-only";
import {
  createHmac,
  createPublicKey,
  randomBytes,
  randomUUID,
  timingSafeEqual,
  verify,
} from "node:crypto";
import { cookies } from "next/headers";
import { PublicKey } from "@solana/web3.js";

/**
 * Lightweight sessions without passwords.
 *
 * - Every visitor gets an HMAC-signed cookie owner id "anon:<uuid>".
 * - Connecting a Solana wallet and signing a one-time login message upgrades
 *   the owner to "wallet:<pubkey>", so watchlists, rules and reports follow
 *   the wallet across devices. Signing a message is NOT a transaction and
 *   cannot move funds; TIDAL never requests seed phrases or private keys.
 */

const COOKIE = "tidal_session";
const NONCE_COOKIE = "tidal_nonce";

function secret(): string {
  const s = process.env.TIDAL_SESSION_SECRET?.trim();
  if (s && s.length >= 32) return s;
  // Development fallback: random per process (sessions reset on restart).
  const g = globalThis as unknown as { __tidalDevSecret?: string };
  g.__tidalDevSecret ??= randomBytes(32).toString("hex");
  return g.__tidalDevSecret;
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

function pack(owner: string) {
  const v = Buffer.from(owner).toString("base64url");
  return `${v}.${sign(v)}`;
}

function unpack(raw: string | undefined): string | null {
  if (!raw) return null;
  const [v, sig] = raw.split(".");
  if (!v || !sig) return null;
  const expected = Buffer.from(sign(v));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !timingSafeEqual(expected, got))
    return null;
  return Buffer.from(v, "base64url").toString();
}

const cookieOpts = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};

/** Current owner id (read-only; use in Server Components). */
export async function readOwner(): Promise<string | null> {
  return unpack((await cookies()).get(COOKIE)?.value);
}

/** Current owner id, creating an anonymous session if needed (Route Handlers / Server Actions only). */
export async function getOwner(): Promise<string> {
  const jar = await cookies();
  const existing = unpack(jar.get(COOKIE)?.value);
  if (existing) return existing;
  const owner = `anon:${randomUUID()}`;
  jar.set(COOKIE, pack(owner), cookieOpts);
  return owner;
}

export function walletOf(owner: string | null): string | null {
  return owner?.startsWith("wallet:") ? owner.slice(7) : null;
}

// ------------------------------------------------------------- wallet login
export function loginMessage(address: string, nonce: string) {
  return [
    "TIDAL — sign in with your Solana wallet",
    "",
    "This signature proves you control this address so TIDAL can attach your",
    "watchlists and saved reports to it. It is NOT a transaction and cannot",
    "move funds or grant any permissions.",
    "",
    `Address: ${address}`,
    `Nonce: ${nonce}`,
  ].join("\n");
}

export async function issueNonce(address: string) {
  const nonce = randomBytes(16).toString("hex");
  const jar = await cookies();
  jar.set(NONCE_COOKIE, pack(`${address}|${nonce}|${Date.now()}`), {
    ...cookieOpts,
    maxAge: 300,
  });
  return { nonce, message: loginMessage(address, nonce) };
}

/** Ed25519 SPKI DER prefix for a raw 32-byte public key. */
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

export function verifySolanaSignature(
  address: string,
  message: string,
  signatureBase64: string,
): boolean {
  try {
    const pub = new PublicKey(address).toBytes();
    const key = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(pub)]),
      format: "der",
      type: "spki",
    });
    return verify(
      null,
      Buffer.from(message, "utf8"),
      key,
      Buffer.from(signatureBase64, "base64"),
    );
  } catch {
    return false;
  }
}

export async function completeWalletLogin(
  address: string,
  signatureBase64: string,
): Promise<{ ok: true; owner: string } | { ok: false; error: string }> {
  const jar = await cookies();
  const raw = unpack(jar.get(NONCE_COOKIE)?.value);
  if (!raw)
    return { ok: false, error: "Login request expired. Please try again." };
  const [addr, nonce, ts] = raw.split("|");
  if (addr !== address || Date.now() - Number(ts) > 5 * 60_000)
    return { ok: false, error: "Login request expired. Please try again." };
  if (
    !verifySolanaSignature(
      address,
      loginMessage(address, nonce),
      signatureBase64,
    )
  )
    return { ok: false, error: "Signature could not be verified." };
  const owner = `wallet:${address}`;
  jar.set(COOKIE, pack(owner), cookieOpts);
  jar.delete(NONCE_COOKIE);
  return { ok: true, owner };
}

export async function logoutWallet() {
  const jar = await cookies();
  const owner = `anon:${randomUUID()}`;
  jar.set(COOKIE, pack(owner), cookieOpts);
  return owner;
}
