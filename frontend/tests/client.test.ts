import { describe, expect, it } from 'vitest';
import { resolveMediaUrl } from '../src/api/client';

describe('Frontend media URL helper', () => {
  it('returns null when path is null', () => {
    expect(resolveMediaUrl(null)).toBeNull();
  });

  it('appends download=1 when download flag is true', () => {
    expect(resolveMediaUrl('/api/media/videos/123.mp4', true)).toContain('?download=1');
  });
});
