/**
 * Bangladesh phone number validation & normalization.
 * Valid prefixes: 013, 014, 015, 016, 017, 018, 019
 */
export const BD_PHONE_REGEX = /^(?:\+?880|0)?1[3-9]\d{8}$/;

export function isValidBdPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s-]/g, "");
  return BD_PHONE_REGEX.test(cleaned);
}

export function formatBdPhone(phone: string): string {
  const cleaned = phone.replace(/[\s-]/g, "");
  if (!BD_PHONE_REGEX.test(cleaned)) return phone;
  // If starts with +880
  if (cleaned.startsWith("+880")) return cleaned;
  // If starts with 880
  if (cleaned.startsWith("880")) return `+${cleaned}`;
  // If starts with 0
  if (cleaned.startsWith("0")) return `+88${cleaned}`;
  return `+880${cleaned}`;
}
