import { BadRequestException } from '@nestjs/common';

/** Canonical Iranian Sheba with ISO 13616 check digits. */
export function normalizeIranIban(raw: string): string {
  const iban = raw.replace(/\s/g, '').toUpperCase()
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
  if (/^IR\d{24}$/.test(iban)) {
    const checkDigits = iban.slice(2, 4);
    if (checkDigits >= '02' && checkDigits <= '98' && BigInt(`${iban.slice(4)}1827${checkDigits}`) % 97n === 1n) return iban;
  }
  throw new BadRequestException('شماره شبای ایران معتبر نیست.');
}
