import { describe, expect, it } from 'vitest';
import { clipToImage, loupePosition, loupeSource } from '@/core/loupeGeometry';

/** 拡大鏡の計算（core/loupeGeometry.ts） */

describe('拡大鏡に写す写真の範囲', () => {
  // 写真 1600×1200 の全体（倍率 1）が、800×600 のキャンバスに写っている。画面 1px = 写真 2px
  const base = {
    view: { scale: 1, centerX: 0.5, centerY: 0.5 },
    canvas: { width: 800, height: 600 },
    image: { width: 1600, height: 1200 },
    diameter: 120,
    zoom: 2.5,
  };

  it('端を真ん中にして、拡大鏡の直径 ÷ 倍率ぶんの画面の範囲を、写真の画素で返す', () => {
    // 画面で 120 / 2.5 = 48px 四方 → 写真で 96px 四方
    expect(loupeSource({ ...base, end: { x: 0.5, y: 0.5 } })).toEqual({ x: 752, y: 552, width: 96, height: 96 });
  });

  it('写真に寄っていると、そのぶん写真の狭い範囲を写す', () => {
    // 倍率 2 なら画面 1px = 写真 1px → 48px 四方
    const source = loupeSource({ ...base, view: { scale: 2, centerX: 0.5, centerY: 0.5 }, end: { x: 0.5, y: 0.5 } });
    expect(source.width).toBeCloseTo(48, 6);
    expect(source.height).toBeCloseTo(48, 6);
  });
});

describe('写真の外を切り落とす', () => {
  const image = { width: 1600, height: 1200 };

  it('写真の中に収まっていれば、そのまま拡大鏡いっぱいに描く', () => {
    expect(clipToImage({ x: 100, y: 100, width: 96, height: 96 }, image, 120)).toEqual({
      source: { x: 100, y: 100, width: 96, height: 96 },
      dest: { x: 0, y: 0, width: 120, height: 120 },
    });
  });

  it('左上がはみ出していれば、写真の中の部分だけを、拡大鏡の右下寄りに描く', () => {
    expect(clipToImage({ x: -48, y: -24, width: 96, height: 96 }, image, 120)).toEqual({
      source: { x: 0, y: 0, width: 48, height: 72 },
      dest: { x: 60, y: 30, width: 60, height: 90 },
    });
  });

  it('右下がはみ出していれば、写真の中の部分だけを描く', () => {
    expect(clipToImage({ x: 1552, y: 1152, width: 96, height: 96 }, image, 120)).toEqual({
      source: { x: 1552, y: 1152, width: 48, height: 48 },
      dest: { x: 0, y: 0, width: 60, height: 60 },
    });
  });

  it('全部はみ出していれば、描くものは無い', () => {
    expect(clipToImage({ x: 1700, y: 0, width: 96, height: 96 }, image, 120)).toBeNull();
  });
});

describe('拡大鏡を置く位置', () => {
  const container = { width: 390, height: 600 };

  it('指の真上に、指から 40px 離して置く', () => {
    expect(loupePosition({ x: 200, y: 300 }, container, 120, 40)).toEqual({ left: 140, top: 140 });
  });

  it('上にはみ出すなら、指の下に置く', () => {
    expect(loupePosition({ x: 200, y: 100 }, container, 120, 40)).toEqual({ left: 140, top: 140 });
  });

  it('左右は画面の中に収める', () => {
    expect(loupePosition({ x: 10, y: 300 }, container, 120, 40).left).toBe(0);
    expect(loupePosition({ x: 385, y: 300 }, container, 120, 40).left).toBe(270);
  });
});
