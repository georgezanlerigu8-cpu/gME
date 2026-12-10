import { describe, it, expect } from 'vitest';
import { TYRE_SIZES, tyreSizeFor } from './tyreSizes';

describe('tyre sizes', () => {
  it('lists common 700c hybrid sizes with standard wheel circumferences', () => {
    expect(TYRE_SIZES.map((t) => [t.label, t.etrto, t.circumferenceM])).toEqual([
      ['700×35c', '35-622', 2.168],
      ['700×38c', '38-622', 2.18],
      ['700×40c', '40-622', 2.2],
      ['700×42c', '42-622', 2.224],
      ['700×45c', '45-622', 2.242],
    ]);
  });

  it('finds the size for a circumference, or null for a custom one', () => {
    expect(tyreSizeFor(2.2)?.label).toBe('700×40c');
    expect(tyreSizeFor(2.15)).toBeNull();
  });
});
