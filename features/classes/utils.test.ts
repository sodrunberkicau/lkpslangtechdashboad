import { describe, expect, it } from 'vitest';
import {
  buildSessionMaterialSlots,
  countUploadedSessionMaterials,
  isValidHttpUrl,
  normalizeSessionMaterials,
} from './utils';

describe('class session materials utils', () => {
  it('validates http and https URLs only', () => {
    expect(isValidHttpUrl('https://drive.google.com/file/d/123')).toBe(true);
    expect(isValidHttpUrl('http://example.com/materi.pdf')).toBe(true);
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isValidHttpUrl('not-a-url')).toBe(false);
    expect(isValidHttpUrl('')).toBe(false);
  });

  it('normalizes, deduplicates, sorts, and filters session materials', () => {
    const result = normalizeSessionMaterials(
      [
        { sessionNumber: 3, title: '  Sesi 3 ', materialUrl: ' https://example.com/3 ' },
        { sessionNumber: 1, title: '', materialUrl: 'https://example.com/1' },
        { sessionNumber: 2, title: '', materialUrl: '' },
        { sessionNumber: 1, title: 'Updated 1', materialUrl: 'https://example.com/1-v2' },
        { sessionNumber: 5, title: 'Out of range', materialUrl: 'https://example.com/5' },
      ],
      4,
    );

    expect(result).toEqual([
      { sessionNumber: 1, title: 'Updated 1', materialUrl: 'https://example.com/1-v2' },
      { sessionNumber: 3, title: 'Sesi 3', materialUrl: 'https://example.com/3' },
    ]);
  });

  it('builds slots matching totalSessions and counts uploaded links', () => {
    const slots = buildSessionMaterialSlots(3, [
      { sessionNumber: 2, title: 'Grammar', materialUrl: 'https://example.com/2' },
    ]);

    expect(slots).toEqual([
      { sessionNumber: 1, title: '', materialUrl: '' },
      { sessionNumber: 2, title: 'Grammar', materialUrl: 'https://example.com/2' },
      { sessionNumber: 3, title: '', materialUrl: '' },
    ]);

    expect(
      countUploadedSessionMaterials({
        totalSessions: 3,
        sessionMaterials: [
          { sessionNumber: 1, title: 'Only title', materialUrl: '' },
          { sessionNumber: 2, title: 'Grammar', materialUrl: 'https://example.com/2' },
        ],
      }),
    ).toBe(1);
  });
});
