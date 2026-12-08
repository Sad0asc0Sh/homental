import { normalizeIranIban } from './iran-iban.util';

const iban = 'IR700120000000000000000000';

describe('Iranian Sheba validation', () => {
  it('normalizes whitespace, case, and Persian or Arabic-Indic digits before checking the checksum', () => {
    expect(normalizeIranIban('ir۷۰ ۰١٢۰ 0000 0000 0000 0000 00')).toBe(iban);
  });

  it.each([iban.replace(/0$/, '1'), iban.slice(0, -1), iban.replace('IR', 'DE'), iban.replace('IR70', 'IR00')])(
    'rejects malformed or invalid Sheba %s', (invalid) => expect(() => normalizeIranIban(invalid)).toThrow(),
  );
});
