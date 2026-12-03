/**
 * 計測の線（最大 5 本）を、写真の上の線の層（viewer.overlayLayer）に描く。
 *
 * オレンジの線と、両端の小さな点と十字、真ん中に「線1 120 cm」のような札。長さを入れていなければ
 * 「線1 長さを入力」と出す。選んでいる線は太く、ほかの線は少し薄く描く。
 * **両端は小さく描く。** 前は半径 11px の白丸で、丸が物の角を隠してしまい、角にぴったり合わせられなかった。
 * 十字の真ん中を空けて、端の真下の写真が見えるようにしている。指で掴める範囲は描いた大きさとは別に広く取る
 * （interaction/scaleLineDrag.ts）。
 * 写真の座標で持っている両端を、寄り具合（PhotoView）を通して画面の位置に直して描く。
 */

import type { ScaleLine } from '@/core/scaleLine';
import { screenPointOf, type PhotoView } from '@/core/photoView';

export const LINE_COLOR = 'rgb(255, 149, 0)';
/** 選んでいない線の濃さ */
const UNSELECTED_ALPHA = 0.7;
/** 端の十字の、真ん中から腕の先までの長さ（CSS px） */
export const CROSS_ARM = 10;
/** 端の十字の、真ん中に空ける隙間（CSS px）。端の真下の写真が見えるように */
const CROSS_GAP = 3;
/** 端の点の半径（CSS px） */
const END_DOT_RADIUS = 1.5;

/** 両端を、線の層の CSS px に直す */
export function endsOnScreen(line: ScaleLine, view: PhotoView, width: number, height: number): { x: number; y: number }[] {
  return [line.a, line.b].map((point) => {
    const screen = screenPointOf(view, point);
    return { x: screen.u * width, y: screen.v * height };
  });
}

/** 線の札の文字。何本目かと長さ */
export function lineLabel(line: ScaleLine, index: number): string {
  return line.length ? `線${index + 1} ${Math.round(line.length * 100)} cm` : `線${index + 1} 長さを入力`;
}

/** 描く。lines が空なら消すだけ */
export function drawScaleLines(canvas: HTMLCanvasElement, lines: ScaleLine[], selected: number, view: PhotoView): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (lines.length === 0 || width === 0 || height === 0) return;
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);

  // 選んでいる線を最後に描いて、重なったときに上に来るようにする
  const order = lines.map((_, index) => index).filter((index) => index !== selected);
  if (lines[selected]) order.push(selected);
  for (const index of order) {
    context.globalAlpha = index === selected ? 1 : UNSELECTED_ALPHA;
    drawLine(context, lines[index], index, index === selected, view, width, height);
  }
  context.globalAlpha = 1;
}

function drawLine(
  context: CanvasRenderingContext2D,
  line: ScaleLine,
  index: number,
  isSelected: boolean,
  view: PhotoView,
  width: number,
  height: number
): void {
  const [a, b] = endsOnScreen(line, view, width, height);
  // 線は端の十字の腕の先で止める。端まで引くと、太い線が端の真下の写真（物の角）を隠すため
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const trim = length > CROSS_ARM * 2 ? CROSS_ARM / length : 0;
  const from = { x: a.x + (b.x - a.x) * trim, y: a.y + (b.y - a.y) * trim };
  const to = { x: b.x - (b.x - a.x) * trim, y: b.y - (b.y - a.y) * trim };
  // 下に薄い影を敷いて、明るい写真の上でも線が見えるようにする
  context.lineCap = 'butt';
  context.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  context.lineWidth = isSelected ? 8 : 6;
  context.beginPath();
  context.moveTo(from.x, from.y);
  context.lineTo(to.x, to.y);
  context.stroke();
  context.strokeStyle = LINE_COLOR;
  context.lineWidth = isSelected ? 4 : 3;
  context.stroke();

  for (const point of [a, b]) drawEndMark(context, point);

  // 札。線の真ん中から、線に直交する向きへ少し離して置く（線に重ならないように）
  const label = lineLabel(line, index);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const along = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  let normal = { x: -(b.y - a.y) / along, y: (b.x - a.x) / along };
  if (normal.y > 0) normal = { x: -normal.x, y: -normal.y }; // 上側に出す
  const at = { x: mid.x + normal.x * 22, y: mid.y + normal.y * 22 };
  context.font = '600 12px system-ui, sans-serif';
  const labelWidth = context.measureText(label).width + 16;
  context.fillStyle = LINE_COLOR;
  context.beginPath();
  context.roundRect(at.x - labelWidth / 2, at.y - 11, labelWidth, 22, 6);
  context.fill();
  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(label, at.x, at.y + 1);
}


/**
 * 線の端の印。真ん中を空けた細い十字と、真ん中の小さな点。明るい写真でも見えるよう、下に薄い影を敷く。
 * 拡大鏡（components/photo/scaleLoupe.ts）も同じ印を描く
 */
export function drawEndMark(context: CanvasRenderingContext2D, point: { x: number; y: number }): void {
  context.beginPath();
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    context.moveTo(point.x + dx * CROSS_GAP, point.y + dy * CROSS_GAP);
    context.lineTo(point.x + dx * CROSS_ARM, point.y + dy * CROSS_ARM);
  }
  context.lineCap = 'round';
  context.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  context.lineWidth = 3.5;
  context.stroke();
  context.strokeStyle = LINE_COLOR;
  context.lineWidth = 1.5;
  context.stroke();

  context.beginPath();
  context.arc(point.x, point.y, END_DOT_RADIUS, 0, Math.PI * 2);
  context.fillStyle = '#ffffff';
  context.fill();
}
