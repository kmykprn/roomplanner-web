/**
 * 線の端を動かす間の拡大鏡（components/photo/scaleLoupe.ts）の計算。画面には触らない。
 *
 *   loupeSource   … 端のまわりの、写真のどの範囲（写真の画素）を写すか
 *   clipToImage   … その範囲のうち写真の中にある部分と、拡大鏡のどこに描くか
 *   loupePosition … 拡大鏡を指のどこに置くか
 */

import { visibleSize, type PhotoPoint, type PhotoView } from '@/core/photoView';

/** 四角い範囲 */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Size {
  width: number;
  height: number;
}

/**
 * 端を真ん中にして、拡大鏡に写す写真の範囲（写真の画素）。
 * 拡大鏡の直径を倍率で割った大きさ（画面の px）が、今の見え方で写真のどれだけに当たるかを出す。
 * 写真に寄っているほど狭い範囲を写す（いつも「今見えている大きさの zoom 倍」になる）
 */
export function loupeSource(options: {
  end: PhotoPoint;
  view: PhotoView;
  /** 写真を写しているキャンバスの大きさ（CSS px） */
  canvas: Size;
  /** 写真の画素数 */
  image: Size;
  /** 拡大鏡の直径（CSS px） */
  diameter: number;
  /** 今見えている大きさの何倍にするか */
  zoom: number;
}): Rect {
  const { end, view, canvas, image, diameter, zoom } = options;
  const visible = visibleSize(view);
  // 画面で (diameter / zoom) px の範囲が、写真の割合でどれだけか → 写真の画素に直す
  const width = ((diameter / zoom) * visible.width * image.width) / canvas.width;
  const height = ((diameter / zoom) * visible.height * image.height) / canvas.height;
  return { x: end.x * image.width - width / 2, y: end.y * image.height - height / 2, width, height };
}

/**
 * 写す範囲のうち写真の中にある部分（source）と、それを拡大鏡（diameter 四方）のどこに描くか（dest）。
 * 写真の外を描かせると何も描かない端末があるので、自分で切り落とす。全部外なら null
 */
export function clipToImage(source: Rect, image: Size, diameter: number): { source: Rect; dest: Rect } | null {
  const left = Math.max(0, source.x);
  const top = Math.max(0, source.y);
  const right = Math.min(image.width, source.x + source.width);
  const bottom = Math.min(image.height, source.y + source.height);
  if (right <= left || bottom <= top) return null;
  const scaleX = diameter / source.width;
  const scaleY = diameter / source.height;
  return {
    source: { x: left, y: top, width: right - left, height: bottom - top },
    dest: {
      x: (left - source.x) * scaleX,
      y: (top - source.y) * scaleY,
      width: (right - left) * scaleX,
      height: (bottom - top) * scaleY,
    },
  };
}

/**
 * 拡大鏡の左上の位置（container の中の CSS px）。
 * 指の真上に gap だけ離して置く（指で隠れないように）。上にはみ出すなら指の下に置く。左右は container の中に収める
 */
export function loupePosition(
  finger: { x: number; y: number },
  container: Size,
  diameter: number,
  gap: number
): { left: number; top: number } {
  const above = finger.y - gap - diameter;
  const top = above >= 0 ? above : finger.y + gap;
  const left = Math.min(Math.max(finger.x - diameter / 2, 0), Math.max(container.width - diameter, 0));
  return { left, top };
}
