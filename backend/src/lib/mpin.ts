import crypto from "node:crypto";

/**
 * Validates YONO-style 6-digit MPIN strength:
 * - Must be exactly 6 digits
 * - Rejects all-identical digits (e.g. 111111)
 * - Rejects sequential ascending/descending runs (e.g. 123456, 654321)
 * - Rejects repeated 2-digit or 3-digit patterns (e.g. 121212, 123123, 112233)
 * - Rejects 4+ digit substrings of the user's phone number
 */
export function validateMpinStrength(pin: string, phone?: string | null): { valid: boolean; reason?: string } {
  const clean = String(pin || "").trim();
  if (!/^\d{6}$/.test(clean)) {
    return { valid: false, reason: "MPIN must be exactly 6 digits." };
  }

  // All digits identical (e.g. 000000, 111111)
  if (/^(\d)\1{5}$/.test(clean)) {
    return { valid: false, reason: "MPIN cannot have all identical digits." };
  }

  // Repeated 2-digit or 3-digit cycles (e.g. 121212, 123123) or 3 pairs (112233)
  if (/^(\d{2})\1{2}$/.test(clean) || /^(\d{3})\1$/.test(clean) || /^(\d)\1(\d)\2(\d)\3$/.test(clean)) {
    return { valid: false, reason: "MPIN cannot use simple repeated patterns." };
  }

  // Sequential ascending or descending (mod 10 / standard digits)
  let isAsc = true;
  let isDesc = true;
  for (let i = 1; i < clean.length; i++) {
    const prev = Number(clean[i - 1]);
    const curr = Number(clean[i]);
    if (curr !== prev + 1) isAsc = false;
    if (curr !== prev - 1) isDesc = false;
  }
  if (isAsc || isDesc) {
    return { valid: false, reason: "MPIN cannot be a sequential number like 123456 or 654321." };
  }

  // Phone number overlap check
  if (phone) {
    const digits = phone.replace(/\D/g, "").slice(-10);
    for (let i = 0; i <= digits.length - 4; i++) {
      const sub = digits.slice(i, i + 4);
      if (clean.includes(sub)) {
        return { valid: false, reason: "MPIN cannot contain digits from your phone number." };
      }
    }
  }

  return { valid: true };
}

/**
 * Hashes a 6-digit MPIN with a unique 16-byte random salt via scrypt,
 * so identical PINs chosen by different riders produce completely different hashes.
 */
export function hashMpin(pin: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(pin, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyMpin(pin: string, storedHash: string): boolean {
  const parts = String(storedHash || "").split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = crypto.scryptSync(pin, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}
