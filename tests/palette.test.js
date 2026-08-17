import { describe, it, expect } from './runner.js';
import { PALETTE, C } from '../src/gfx/palette.js';

function cssVarName(key) {
  return `--c-${key.toLowerCase().replace(/_/g, '-')}`;
}

describe('palette: JS и CSS синхронизированы', () => {
  const rootStyle = getComputedStyle(document.documentElement);

  for (const [key, index] of Object.entries(C)) {
    it(`${key} (индекс ${index}) совпадает с ${cssVarName(key)}`, () => {
      const cssValue = rootStyle.getPropertyValue(cssVarName(key)).trim().toLowerCase();
      expect(cssValue).toBe(PALETTE[index].toLowerCase());
    });
  }

  it('PALETTE содержит ровно 32 цвета', () => {
    expect(PALETTE).toHaveLength(32);
  });
});
