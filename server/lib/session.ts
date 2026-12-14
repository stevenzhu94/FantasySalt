// Sealed tokens: JSON encrypted with AES-GCM under a key derived from SESSION_SECRET.
// The browser stores them but can't read or forge them; only this server can open them.

const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(text: string): Uint8Array {
  const s = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function key(secret: string) {
  if (secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  const raw = await crypto.subtle.digest("SHA-256", enc.encode(secret));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/**
 * `kind` is sealed in with the data, so a token made for one purpose (say, the short-lived
 * login state) can never be passed off as another (a session).
 */
export async function seal(kind: string, data: object, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = enc.encode(JSON.stringify({ ...data, kind, at: Date.now() }));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(secret), plain));
  const out = new Uint8Array(iv.length + cipher.length);
  out.set(iv);
  out.set(cipher, iv.length);
  return b64url(out);
}

/** Opens a sealed token, or returns null if it's forged, corrupted, the wrong kind, or too old. */
export async function unseal<T extends object>(kind: string, token: string, secret: string, maxAgeMs: number): Promise<T | null> {
  try {
    const bytes = fromB64url(token);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, await key(secret), bytes.slice(12));
    const data = JSON.parse(dec.decode(plain));
    if (data?.kind !== kind || typeof data.at !== "number" || Date.now() - data.at > maxAgeMs) return null;
    return data as T;
  } catch {
    return null;
  }
}
