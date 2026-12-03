/**
 * 寸法を合わせる姿のときだけ、1 本指で線の両端を動かす。
 *
 * 端の印（から 32 px 以内）を押すとその端が指についてくる。線が何本かあるときは、
 * いちばん近い端を掴み、その線を選ぶ。2 本目の指が来たら離し、
 * 写真に寄る操作（interaction/photoZoom.ts）に譲る。位置は写真の座標で持つので、
 * 寄っていても同じように動かせる。
 *
 * **「1 本目の指（isPrimary）」と「離した」の知らせには頼らない。** iPhone の Safari では、
 * 2 本目の指も 1 本目と報告されたり、タップのすぐあとの指の知らせが欠けたりする（WebKit の不具合）。
 * 前はそのせいで、線をタップしたあとに 2 本指で触ると、端が別の指の位置へ飛んでいた。
 * そこで、端を掴んだ指を番号（pointerId）で覚えてその指でしか動かさず、
 * 触れている指を自分で数えて、ほかの指があるときは掴まない・掴んでいたら離す。
 */

import { photoState, selectScaleLine, updateScaleLine } from '@/core/photoState';
import { photoPointAt, type PhotoPoint } from '@/core/photoView';
import { CROSS_ARM, endsOnScreen } from '@/components/photo/scaleLineOverlay';

/** 端からこれだけ離れて押しても掴める（CSS px）。端の印は小さいが、指先は大きいので広く取る */
const GRAB_DISTANCE = 32;
/**
 * 触れている指のうち、これだけ（ms）何の知らせも無いものは、「離した」が届かなかったとみなして数えない。
 * 数え続けると、ほかの指があることになって二度と端を掴めなくなるため。
 * 2 本指の操作の途中でじっと置いた指を数え落とさないよう、短くしすぎない
 */
const STALE_POINTER_MS = 1000;

/** 端を動かしている間の様子。拡大鏡を出すのに使う（main.ts） */
export interface ScaleLineDragState {
  /** 動かしている端（写真の割合） */
  end: PhotoPoint;
  /** 同じ線のもう一方の端（写真の割合） */
  other: PhotoPoint;
  /** 指の位置（キャンバスの左上からの CSS px） */
  finger: { x: number; y: number };
}

export interface ScaleLineDragOptions {
  /** 端を掴んだ・動かしたときに今の様子を、離したときに null を知らせる */
  onDrag?: (drag: ScaleLineDragState | null) => void;
  /**
   * 画面に見えている範囲（キャンバスの左上からの CSS px）。端はこの中にしか動かさない。
   * 渡さなければキャンバス全体
   */
  visibleArea?: () => { left: number; top: number; right: number; bottom: number };
}

/**
 * 見えている範囲の縁から、端をこれだけ内側で止める（CSS px）。端の十字の腕の長さと同じにして、十字が切れないようにする
 */
const EDGE_INSET = CROSS_ARM;

export function createScaleLineDrag(canvas: HTMLElement, isActive: () => boolean, options: ScaleLineDragOptions = {}): void {
  /** 掴んでいる指・線・端。掴んでいなければ null */
  let grabbed: { pointerId: number; index: number; end: 'a' | 'b' } | null = null;

  /** 掴んでいた端を離し、離したことを知らせる */
  function release(): void {
    if (!grabbed) return;
    grabbed = null;
    options.onDrag?.(null);
  }

  /** 掴んでいる端と指の今の様子を知らせる。end を渡さなければ、状態にある端の位置を使う */
  function notifyDrag(finger: { x: number; y: number }, end?: PhotoPoint): void {
    if (!grabbed || !options.onDrag) return;
    const line = photoState.get().scaleLines[grabbed.index];
    if (!line) return;
    options.onDrag({ end: end ?? line[grabbed.end], other: line[grabbed.end === 'a' ? 'b' : 'a'], finger });
  }
  /** 触れている指と、最後に知らせが来た時刻 */
  const touching = new Map<number, number>();

  function locate(event: PointerEvent): { x: number; y: number; u: number; v: number } {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    return { x, y, u: x / rect.width, v: y / rect.height };
  }

  /** この指のほかに、触れている指があるか（しばらく知らせの無い指は、離したものとみなして忘れる） */
  function hasOtherPointer(pointerId: number): boolean {
    const now = Date.now();
    for (const [id, seen] of touching) {
      if (now - seen > STALE_POINTER_MS) touching.delete(id);
    }
    return [...touching.keys()].some((id) => id !== pointerId);
  }

  canvas.addEventListener('pointerdown', (event) => {
    touching.set(event.pointerId, Date.now());
    if (!isActive()) return;
    // ほかの指が触れたら、掴んでいた端を離す（2 本指は写真に寄る操作）。
    // 掴んだ指の「離した」が届いていなかったときも、ここで離れる
    if (grabbed && grabbed.pointerId !== event.pointerId) {
      release();
      return;
    }
    if (hasOtherPointer(event.pointerId)) return;

    const { scaleLines, selectedScaleLine, view } = photoState.get();
    const rect = canvas.getBoundingClientRect();
    const at = locate(event);
    // いちばん近い端を探す。同じ近さなら選んでいる線を優先する（重なった端を掴み分けられるように）
    let nearest: { index: number; end: 'a' | 'b'; distance: number } | null = null;
    for (let index = 0; index < scaleLines.length; index += 1) {
      const [a, b] = endsOnScreen(scaleLines[index], view, rect.width, rect.height);
      for (const [end, point] of [['a', a], ['b', b]] as const) {
        const distance = Math.hypot(point.x - at.x, point.y - at.y) - (index === selectedScaleLine ? 0.5 : 0);
        if (!nearest || distance < nearest.distance) nearest = { index, end, distance };
      }
    }
    if (nearest && nearest.distance <= GRAB_DISTANCE) {
      grabbed = { pointerId: event.pointerId, index: nearest.index, end: nearest.end };
      selectScaleLine(nearest.index);
      canvas.setPointerCapture(event.pointerId);
      notifyDrag({ x: at.x, y: at.y });
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    if (touching.has(event.pointerId)) touching.set(event.pointerId, Date.now());
    // 端を掴んだ指の動きだけを使う。「1 本目の指」と報告されても、ほかの指では動かさない
    if (!grabbed || event.pointerId !== grabbed.pointerId || !isActive()) return;
    if (hasOtherPointer(event.pointerId)) {
      release();
      return;
    }
    const at = locate(event);
    // 見えている範囲の中で止める。写真の上下や左右が画面の外に切り落とされていたり、
    // 下のパネルが写真に重なっていたりするので、写真の中に止めるだけでは端が見えなくなる（掴めなくなる）
    const rect = canvas.getBoundingClientRect();
    const area = options.visibleArea?.() ?? { left: 0, top: 0, right: rect.width, bottom: rect.height };
    const x = clampBetween(at.x, area.left + EDGE_INSET, area.right - EDGE_INSET);
    const y = clampBetween(at.y, area.top + EDGE_INSET, area.bottom - EDGE_INSET);
    const point = photoPointAt(photoState.get().view, { u: x / rect.width, v: y / rect.height });
    // 写真の外にも出さない
    const end = { x: clamp01(point.x), y: clamp01(point.y) };
    updateScaleLine(grabbed.index, { [grabbed.end]: end });
    notifyDrag({ x: at.x, y: at.y }, end);
  });

  // キャンバスの外で離した指も数えから外すよう、画面全体で受ける
  for (const type of ['pointerup', 'pointercancel'] as const) {
    window.addEventListener(
      type,
      (event) => {
        touching.delete(event.pointerId);
        if (grabbed?.pointerId === event.pointerId) release();
      },
      true
    );
  }
}

function clamp01(value: number): number {
  return clampBetween(value, 0, 1);
}

function clampBetween(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
