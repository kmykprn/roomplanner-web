import { afterEach, describe, expect, it } from 'vitest';
import { createScaleLoupe, LOUPE_DIAMETER } from '@/components/photo/scaleLoupe';

/**
 * 線の端を動かす間の拡大鏡（components/photo/scaleLoupe.ts）。
 * 言われた位置に出す・隠すだけ。中身の絵（写真の一部と十字）は画素の描画なので、画面のテスト（Playwright）で確かめる
 */

const image = document.createElement('canvas');
const shown = { left: 30, top: 50, image, imageSize: { width: 1600, height: 1200 }, source: { x: 0, y: 0, width: 96, height: 96 }, direction: { x: 1, y: 0 } };

afterEach(() => document.body.replaceChildren());

describe('拡大鏡', () => {
  it('作った直後は隠れていて、指の操作を通し、読み上げない', () => {
    const loupe = createScaleLoupe();
    expect(loupe.element.hidden).toBe(true);
    expect(loupe.element.getAttribute('aria-hidden')).toBe('true');
    expect(loupe.element.classList.contains('scale-loupe')).toBe(true);
  });

  it('「出して」と命じると、言われた位置に、決まった大きさで出る', () => {
    const loupe = createScaleLoupe();
    loupe.show(shown);
    expect(loupe.element.hidden).toBe(false);
    expect(loupe.element.style.left).toBe('30px');
    expect(loupe.element.style.top).toBe('50px');
    expect(loupe.element.style.width).toBe(`${LOUPE_DIAMETER}px`);
    expect(loupe.element.style.height).toBe(`${LOUPE_DIAMETER}px`);
  });

  it('動かすたびに命じると、位置が変わる', () => {
    const loupe = createScaleLoupe();
    loupe.show(shown);
    loupe.show({ ...shown, left: 80, top: 10 });
    expect(loupe.element.style.left).toBe('80px');
    expect(loupe.element.style.top).toBe('10px');
  });

  it('「隠して」と命じると消える', () => {
    const loupe = createScaleLoupe();
    loupe.show(shown);
    loupe.hide();
    expect(loupe.element.hidden).toBe(true);
  });
});
