import { describe, expect, it } from 'vitest';
import { amountToIndianWords } from './rupeesWords';

describe('amountToIndianWords', () => {
  it('formats zero and whole Indian rupee amounts with Lakh/Crore grouping', () => {
    expect(amountToIndianWords(0)).toBe('Rupees Zero Only');
    expect(amountToIndianWords(2000)).toBe('Rupees Two Thousand Only');
    expect(amountToIndianWords(3150)).toBe('Rupees Three Thousand One Hundred Fifty Only');
    expect(amountToIndianWords(125400)).toBe(
      'Rupees One Lakh Twenty Five Thousand Four Hundred Only',
    );
  });

  it('handles paise cleanly', () => {
    expect(amountToIndianWords(1425.5)).toBe(
      'Rupees One Thousand Four Hundred Twenty Five and Fifty Paise Only',
    );
  });
});

