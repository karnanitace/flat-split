/**
 * SEPA payment QR codes, known in Germany as GiroCode or Fotoüberweisung.
 * Builds the text a banking app reads, following the EPC069-12 standard.
 */

/** Passes the IBAN checksum but has no real bank behind it, so no money can reach anyone. */
export const SAMPLE_IBAN = 'DE79000000001234567890';

const MAX_PAYLOAD_BYTES = 331;
const MAX_HOLDER_LENGTH = 70;
const MAX_PURPOSE_LENGTH = 140;
const MIN_AMOUNT = 0.01;
const MAX_AMOUNT = 999999999.99;

// The QR format only drops the BIC inside the EEA, so other SEPA countries can't be used.
const EEA_IBAN_LENGTHS: Record<string, number> = {
  AT: 20, BE: 16, BG: 22, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24, FI: 18,
  FR: 27, GR: 27, HR: 21, HU: 28, IE: 22, IS: 26, IT: 27, LI: 21, LT: 20, LU: 20,
  LV: 21, MT: 31, NL: 18, NO: 15, PL: 28, PT: 25, RO: 24, SE: 24, SI: 19, SK: 24,
};

const GERMAN_LETTERS: Record<string, string> = {
  ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss',
};

export function normalizeIban(value: string): string {
  return value.replace(/[\s-]/g, '').toUpperCase();
}

export function formatIban(iban: string): string {
  return normalizeIban(iban).replace(/(.{4})(?=.)/g, '$1 ');
}

function ibanChecksumValid(iban: string): boolean {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    // Letters count as two digits: A = 10 ... Z = 35
    for (const digit of parseInt(char, 36).toString()) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }
  return remainder === 1;
}

/** Takes a normalized IBAN and returns what's wrong with it, or null if it's usable. */
export function ibanError(iban: string): string | null {
  if (!iban) return 'Enter your IBAN';
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]+$/.test(iban)) return 'That doesn’t look like an IBAN';

  const expectedLength = EEA_IBAN_LENGTHS[iban.slice(0, 2)];
  if (!expectedLength) return 'Photo payment only works with IBANs from EEA countries';
  if (iban.length !== expectedLength) {
    return `An IBAN from ${iban.slice(0, 2)} has ${expectedLength} characters, this one has ${iban.length}`;
  }
  if (!ibanChecksumValid(iban)) return 'This IBAN isn’t valid. Check it for a mistyped character.';
  return null;
}

/** Removes line breaks and other control characters, which would corrupt the QR fields. */
export function normalizeAccountHolder(value: string): string {
  return value.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();
}

export function accountHolderError(name: string): string | null {
  if (!name) return 'Enter the name on your bank account';
  if (!/\p{L}/u.test(name)) return 'Enter the name on your bank account';
  if (Array.from(name).length > MAX_HOLDER_LENGTH) {
    return `Use ${MAX_HOLDER_LENGTH} characters or fewer`;
  }
  return null;
}

/** Reduces text to the SEPA character set, which every bank accepts. */
function toSepaText(value: string): string {
  return value
    .replace(/[äöüÄÖÜß]/g, (letter) => GERMAN_LETTERS[letter])
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9/\-?:().,'+ ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildPurpose(recipientName: string, groupName: string): string {
  const recipient = toSepaText(recipientName);
  const group = toSepaText(groupName);
  const base = recipient ? `Settle bills with ${recipient}` : 'Settle bills';
  return (group ? `${base} - ${group}` : base).slice(0, MAX_PURPOSE_LENGTH).trim();
}

export type PaymentQrResult = { payload: string; error: null } | { payload: null; error: string };

export function buildPaymentQr(payment: {
  accountHolder: string;
  iban: string;
  amount: number;
  purpose: string;
}): PaymentQrResult {
  const holder = normalizeAccountHolder(payment.accountHolder);
  const iban = normalizeIban(payment.iban);

  if (accountHolderError(holder) || ibanError(iban)) {
    return { payload: null, error: 'These bank details aren’t valid, so no QR code can be made.' };
  }

  const amount = Math.round(payment.amount * 100) / 100;
  if (!Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
    return { payload: null, error: 'A QR code can’t be made for this amount.' };
  }

  const lines = [
    'BCD',
    '002', // Version 2: the BIC is optional
    '1', // UTF-8
    'SCT', // SEPA credit transfer
    '', // BIC
    holder,
    iban,
    `EUR${amount.toFixed(2)}`,
    '', // Purpose code
    '', // Structured reference, can't be combined with the text below
  ];

  // Purpose text is ASCII after toSepaText, so one character is one byte.
  const usedBytes = new TextEncoder().encode(lines.join('\n') + '\n').length;
  if (usedBytes > MAX_PAYLOAD_BYTES) {
    return { payload: null, error: 'The account holder name is too long for a QR code.' };
  }

  const purpose = toSepaText(payment.purpose)
    .slice(0, Math.min(MAX_PURPOSE_LENGTH, MAX_PAYLOAD_BYTES - usedBytes))
    .trim();

  return { payload: [...lines, purpose].join('\n'), error: null };
}
