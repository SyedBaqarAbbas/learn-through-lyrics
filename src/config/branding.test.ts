import { describe, it, expect } from 'vitest';
import { PRODUCT_NAME, PRODUCT_FULL_NAME, PRODUCT_TAGLINE } from './branding';

describe('Branding Configuration', () => {
  it('defines correct product name constants', () => {
    expect(PRODUCT_NAME).toBe('LTL');
    expect(PRODUCT_FULL_NAME).toBe('Learning Through Lyrics');
    expect(PRODUCT_TAGLINE).toBe('Learn languages through the videos you love.');
  });
});
