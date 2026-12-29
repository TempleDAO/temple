import { describe, expect, it } from 'vitest';
import { fromDecimal, ZERO } from 'utils/amount';
import { formatTemple } from './utils';

describe('formatTemple', () => {
  it('shortens large amounts and shows nothing as 0', () => {
    expect(formatTemple(fromDecimal('11071.2'))).toBe('11.0712K');
    expect(formatTemple(ZERO)).toBe('0');
  });
});
