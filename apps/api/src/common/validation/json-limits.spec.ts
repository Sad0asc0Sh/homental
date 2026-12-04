import { fitsJsonLimits } from './json-limits';

describe('structured JSON limits', () => {
  const limits = { depth: 2, nodes: 5, entries: 3 };

  it('accepts a document at the inclusive depth and node limits', () => {
    expect(fitsJsonLimits({ left: [1, 2], right: true }, limits)).toBe(true);
  });

  it('rejects documents that exceed the total node budget across small collections', () => {
    expect(fitsJsonLimits({ left: [1, 2], right: [3] }, limits)).toBe(false);
  });

  it('applies the entry limit to objects as well as arrays', () => {
    expect(fitsJsonLimits({ a: 1, b: 2, c: 3, d: 4 }, limits)).toBe(false);
    expect(fitsJsonLimits([1, 2, 3, 4], limits)).toBe(false);
  });
});
