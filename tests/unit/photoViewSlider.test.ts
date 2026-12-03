import { afterEach, describe, expect, it } from 'vitest';
import { maxScale, scaleToSlider, setPhotoFrame, sliderToScale } from '@/core/photoView';

/**
 * 拡大・縮小のバーの位置（0〜1000）と倍率の換算（core/photoView.ts）。
 * 倍率の下限（写真全体が画面に入る倍率）〜上限（4 倍）を、バーの左端〜右端に掛け算で対応させる
 */

/** 画面より横長の写真で、倍率 1 のとき写真の幅の半分だけが見えていることにする（倍率の下限が 0.5 になる） */
function useHalfWidthFrame(): void {
  setPhotoFrame(0.5, 1);
}

afterEach(() => setPhotoFrame(1, 1));

describe('バーの位置と倍率の換算', () => {
  it('バーの左端（0）は倍率の下限、右端（1000）は 4 倍になる', () => {
    useHalfWidthFrame();
    expect(sliderToScale(0)).toBeCloseTo(0.5, 10);
    expect(sliderToScale(1000)).toBeCloseTo(maxScale(), 10);
    expect(maxScale()).toBe(4);
  });

  it('バーの真ん中（500）は、下限と 4 倍を掛け算で半分ずつに分けた倍率になる（下限 0.5 なら √2 倍）', () => {
    useHalfWidthFrame();
    expect(sliderToScale(500)).toBeCloseTo(Math.SQRT2, 10);
  });

  it.each([0.5, 0.8, 1, 1.7, 3.2, 4])('倍率 %s をバーの位置にして、それを倍率に戻すと、ほぼ元の倍率になる', (scale) => {
    useHalfWidthFrame();
    // バーの位置は整数に丸めるので、1 目盛りぶん（倍率の 0.21%）までずれてよい
    expect(sliderToScale(scaleToSlider(scale)) / scale).toBeCloseTo(1, 2);
  });

  it('下限より小さい倍率はバーの左端、4 倍より大きい倍率は右端になる', () => {
    useHalfWidthFrame();
    expect(scaleToSlider(0.2)).toBe(0);
    expect(scaleToSlider(9)).toBe(1000);
  });
});
