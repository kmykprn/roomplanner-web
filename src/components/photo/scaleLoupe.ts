/**
 * 線の端を動かす間の拡大鏡。指で端を隠してしまい、物の角にぴったり合わせにくいため（iPhone の文字選択と同じ形）。
 *
 * 丸く切った小さなキャンバスに、端のまわりの写真を拡大して描き、真ん中に端と同じ十字と点、
 * 線のもう一方の端の向きに線を描く。写真の外は灰色。
 *
 * 見た目だけを受け持つ。どこに出すか・写真のどの範囲を写すかは呼ぶ側（main.ts）が
 * core/loupeGeometry.ts で決める。指の操作は通す（押せない）
 */

import { CROSS_ARM, drawEndMark, LINE_COLOR } from '@/components/photo/scaleLineOverlay';
import { clipToImage, type Rect } from '@/core/loupeGeometry';

/** 拡大鏡の直径（CSS px） */
export const LOUPE_DIAMETER = 120;
/** 今見えている大きさの何倍にするか */
export const LOUPE_ZOOM = 2.5;
/** 指から拡大鏡までの間（CSS px） */
export const LOUPE_GAP = 40;
/** 写真の外を塗る色 */
const OUTSIDE_COLOR = '#888888';

export interface LoupeContent {
  /** 拡大鏡の左上（置き場所の中の CSS px） */
  left: number;
  top: number;
  /** 写真の画像 */
  image: CanvasImageSource;
  /** 写真の画素数 */
  imageSize: { width: number; height: number };
  /** 写す範囲（写真の画素）。真ん中が端 */
  source: Rect;
  /** 画面での、端からもう一方の端への向き（長さ 1） */
  direction: { x: number; y: number };
}

export interface ScaleLoupe {
  element: HTMLCanvasElement;
  show(content: LoupeContent): void;
  hide(): void;
}

/** 作った直後は隠れている */
export function createScaleLoupe(): ScaleLoupe {
  const canvas = document.createElement('canvas');
  canvas.className = 'scale-loupe';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.width = `${LOUPE_DIAMETER}px`;
  canvas.style.height = `${LOUPE_DIAMETER}px`;
  canvas.hidden = true;

  function draw({ image, imageSize, source, direction }: LoupeContent): void {
    const context = canvas.getContext('2d');
    if (!context) return;
    // 画素数は端末に合わせる（合わせないと拡大した写真がぼやける）
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    const size = Math.round(LOUPE_DIAMETER * ratio);
    if (canvas.width !== size) {
      canvas.width = size;
      canvas.height = size;
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, LOUPE_DIAMETER, LOUPE_DIAMETER);
    context.save();
    context.beginPath();
    context.arc(LOUPE_DIAMETER / 2, LOUPE_DIAMETER / 2, LOUPE_DIAMETER / 2, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = OUTSIDE_COLOR;
    context.fillRect(0, 0, LOUPE_DIAMETER, LOUPE_DIAMETER);
    const clipped = clipToImage(source, imageSize, LOUPE_DIAMETER);
    if (clipped) {
      const { source: from, dest: to } = clipped;
      context.drawImage(image, from.x, from.y, from.width, from.height, to.x, to.y, to.width, to.height);
    }

    // 線は、真ん中の十字の腕の先から、もう一方の端の向きへ拡大鏡の縁まで
    const center = { x: LOUPE_DIAMETER / 2, y: LOUPE_DIAMETER / 2 };
    context.lineCap = 'butt';
    context.beginPath();
    context.moveTo(center.x + direction.x * CROSS_ARM, center.y + direction.y * CROSS_ARM);
    context.lineTo(center.x + direction.x * LOUPE_DIAMETER, center.y + direction.y * LOUPE_DIAMETER);
    context.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    context.lineWidth = 6;
    context.stroke();
    context.strokeStyle = LINE_COLOR;
    context.lineWidth = 3;
    context.stroke();
    drawEndMark(context, center);
    context.restore();
  }

  return {
    element: canvas,
    show(content) {
      canvas.style.left = `${content.left}px`;
      canvas.style.top = `${content.top}px`;
      canvas.hidden = false;
      draw(content);
    },
    hide() {
      canvas.hidden = true;
    },
  };
}
