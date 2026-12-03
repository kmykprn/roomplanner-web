import { describe, expect, it } from 'vitest';
import { lengthFromInput } from '@/core/scaleLine';

/**
 * 寸法の画面の長さの欄に入れた文字を、線の長さ（m）に直す（core/scaleLine.ts）。
 * 入れられるのは 5〜2000 cm。それ以外は「長さを入れていない」（null）にして、その線は計算に使わない
 */

describe('長さの欄の文字を m に直す', () => {
  it('cm の数を m に直す', () => {
    expect(lengthFromInput('120')).toBeCloseTo(1.2, 10);
  });

  it('小数も受け付ける', () => {
    expect(lengthFromInput('85.5')).toBeCloseTo(0.855, 10);
  });

  it('前後の空白は無視する', () => {
    expect(lengthFromInput(' 120 ')).toBeCloseTo(1.2, 10);
  });

  it('下限の 5 cm と上限の 2000 cm は受け付ける', () => {
    expect(lengthFromInput('5')).toBeCloseTo(0.05, 10);
    expect(lengthFromInput('2000')).toBeCloseTo(20, 10);
  });

  it('5 cm より短い・2000 cm より長いと null', () => {
    expect(lengthFromInput('4.9')).toBeNull();
    expect(lengthFromInput('2000.1')).toBeNull();
    expect(lengthFromInput('0')).toBeNull();
    expect(lengthFromInput('-120')).toBeNull();
  });

  it('空・空白だけ・数でないと null', () => {
    expect(lengthFromInput('')).toBeNull();
    expect(lengthFromInput('   ')).toBeNull();
    expect(lengthFromInput('abc')).toBeNull();
    expect(lengthFromInput('Infinity')).toBeNull();
  });
});
