/**
 * 写真に寄る操作。
 *
 *   2 本指ピンチ  … 寄る / 引く
 *   2 本指ドラッグ … 寄ったまま見る場所をずらす
 *
 * **1 本目の指は家具のドラッグに残す**（`interaction/furnitureDrag.ts`）。
 * 指が 2 本そろったときだけ動くので、置く操作と取り合いにならない。
 *
 * 寄るのは写真だけではない。3D も同じ矩形に切り取られるので、
 * 家具は写真の同じ場所に貼り付いたまま一緒に大きくなる（`core/viewer.ts`）。
 *
 * **取り残された指を忘れる。** iPhone の Safari では、タップの直後などに「指を離した」の知らせが
 * 届かないことがある。前はその指が数に残って 3 本扱いになり、それ以降ずっと寄れなくなっていた。
 * そこで、新しい指が来たときに、しばらく何の知らせも無い指を忘れる。じっと置いていただけの指を
 * 忘れてしまっても、動けばまた数える。キャンバスの外で離した指も数えから外す。
 */

import { photoState, setPhotoView } from '@/core/photoState';
import { clampScale, photoPointAt, viewAnchoredAt, type ScreenPoint } from '@/core/photoView';

/**
 * 触れている指のうち、これだけ（ms）何の知らせも無いものは、「離した」が届かなかったとみなして忘れる。
 * 線の端を動かす操作（interaction/scaleLineDrag.ts）と同じ長さ
 */
const STALE_POINTER_MS = 1000;

export function createPhotoZoom(
  canvas: HTMLCanvasElement,
  /** 写真モードを開いている間だけ効かせる */
  isEnabled: () => boolean
): () => void {
  /** 画面に触れている指と、最後に知らせが来た時刻。2 本そろってから動かす */
  const pointers = new Map<number, { point: ScreenPoint; seen: number }>();

  /** 直前の 2 本指の状態。ここからの変化で倍率とずらし量を出す */
  let previous: { distance: number; middle: ScreenPoint } | null = null;

  /** 画面の座標を、キャンバスの中の割合（左上が 0、右下が 1）に直す */
  function toScreenPoint(event: PointerEvent): ScreenPoint {
    const rect = canvas.getBoundingClientRect();
    return {
      u: (event.clientX - rect.left) / rect.width,
      v: (event.clientY - rect.top) / rect.height,
    };
  }

  /** いま触れている 2 本の指の、間の距離と真ん中 */
  function pinchOf(points: ScreenPoint[]): { distance: number; middle: ScreenPoint } {
    const [a, b] = points;
    return {
      distance: Math.hypot(a.u - b.u, a.v - b.v),
      middle: { u: (a.u + b.u) / 2, v: (a.v + b.v) / 2 },
    };
  }

  function onPointerDown(event: PointerEvent): void {
    // 新しい指が来たら、しばらく何の知らせも無い指（離した知らせが届かなかった指）を忘れる
    const now = Date.now();
    for (const [id, { seen }] of pointers) {
      if (now - seen > STALE_POINTER_MS) pointers.delete(id);
    }
    pointers.set(event.pointerId, { point: toScreenPoint(event), seen: now });
    previous = null; // 指の本数が変わったら、次の動きから測り直す
  }

  function onPointerMove(event: PointerEvent): void {
    // 知らない指の動きは、触れているもの（押している）だけ数え直す。
    // 忘れた指がじっと置かれていただけだったときに、動いたらまた数えるため
    if (!pointers.has(event.pointerId)) {
      if (event.buttons === 0) return;
      previous = null;
    }
    pointers.set(event.pointerId, { point: toScreenPoint(event), seen: Date.now() });

    if (!isEnabled() || pointers.size !== 2) return;

    const pinch = pinchOf([...pointers.values()].map(({ point }) => point));
    if (!previous || previous.distance === 0) {
      previous = pinch;
      return;
    }

    const view = photoState.get().view;
    const scale = clampScale(view.scale * (pinch.distance / previous.distance));

    // 挟んだところが指の下から逃げないように、その点を留めたまま倍率を変える。
    // 指が平行に動いたぶんは、そのまま見る場所のずれになる
    const held = photoPointAt(view, previous.middle);
    setPhotoView(viewAnchoredAt(scale, held, pinch.middle));

    previous = pinch;
  }

  function onPointerUp(event: PointerEvent): void {
    pointers.delete(event.pointerId);
    previous = null;
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  // キャンバスの外で離した指も数えから外すよう、画面全体で受ける
  window.addEventListener('pointerup', onPointerUp, true);
  window.addEventListener('pointercancel', onPointerUp, true);

  return function dispose(): void {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp, true);
    window.removeEventListener('pointercancel', onPointerUp, true);
  };
}
