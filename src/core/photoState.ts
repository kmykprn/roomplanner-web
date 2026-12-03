/**
 * 写真モードの状態。
 *
 * 背景の写真と、その上に置いた家具を持つ。
 * **部屋モードとは家具の一覧を分けている。** 同じ配列を共有すると、
 * 写真に置いたソファが部屋にも現れてしまうため。
 *
 * 家具の出し入れは部屋モードと同じ処理なので `core/furnitureScene.ts` にある。
 */

import { createStore } from '@/core/store';
import {
  createFurnitureScene,
  type FurnitureSceneState,
} from '@/core/furnitureScene';
import { shrinkForDisplay } from '@/core/imageResize';
import { readFocal35, vfovFromFocal35 } from '@/core/exifFocal';
import { deleteBackground, deleteDepth, saveBackground, saveDepth } from '@/platform/backgroundStore';
import type { DepthMap } from '@/core/depthModel';
import { clampPhotoView, DEFAULT_PHOTO_VIEW, type PhotoPoint, type PhotoView } from '@/core/photoView';
import { CAMERA_HEIGHT, DEFAULT_FLOOR_FIT, clampFloorFit, type FloorFit } from '@/core/floorFit';
import {
  estimateCameraHeight,
  findFloorPlane,
  levelPointAt,
  photoPointOf,
  type Lens,
  type PhotoPose,
} from '@/core/depthPlacement';
import { EYE_DISTANCE } from '@/interaction/photoCamera';
import { clearHistory } from '@/core/editHistory';
import { keepApparentSize, type HeightShare } from '@/core/apparentSize';
import type { PlacedFurniture } from '@/config/furniture';

/**
 * 背景写真の読み込み具合。
 *
 * **成否を状態として持つ。** 画面に出さないと、読み込めなかったときに
 * 「黒いまま」としか分からず、原因の切り分けができない。
 *
 * restoring は、起動時に端末に残した写真を読み戻している間（core/persistence.ts）。
 * 前に写真を選んでいたと分かっているので、画面は写真があるときと同じにする。
 * idle のままにすると、読み終わるまでの 0.5 秒ほど「背景の画像を選ぶ」が出てから「変更」に変わり、ちらついていた
 */
export type BackgroundStatus = 'idle' | 'restoring' | 'loading' | 'ready' | 'failed';

export interface PhotoState extends FurnitureSceneState {
  /** 背景写真の表示用 URL（Blob URL）。未選択なら null */
  backgroundUrl: string | null;
  /** 選んだ写真のファイル名。どれを開いているか分かるように画面に出す */
  backgroundName: string | null;
  backgroundStatus: BackgroundStatus;
  /** 背景写真の縦横比（幅 ÷ 高さ）。写真の矩形の中だけに描くために要る */
  backgroundAspect: number | null;

  /** 写真のどこを、どれだけ寄って見ているか。写真と 3D の両方がこれに従う */
  view: PhotoView;

  /** 写真の床に合わせたカメラの傾き（core/floorFit.ts）。写真ごとに持つ */
  floorFit: FloorFit;
  /** 写真から出した縦の画角（度）。無ければ既定の画角で描く */
  vfovDeg: number | null;
  /**
   * 写真の EXIF にあった 35mm 換算の焦点距離（mm）。無ければ null。
   * あれば画角はこれで決まり、写真の解析は傾きだけを出す（core/exifFocal.ts）
   */
  lensFocal35: number | null;
  /** 写真の解析で出した奥行き。撮った高さを見積もるのに使う。まだ解析していなければ null */
  depthMap: DepthMap | null;
  /**
   * 写真を撮った高さ（カメラから床までの m）。写真の解析で奥行きから見積もる（core/depthPlacement.ts）。
   * まだ解析していない・見積もれなかったときは null で、立って撮った前提の高さ（CAMERA_HEIGHT）を使う
   */
  cameraHeight: number | null;
  /** 表示する範囲を調整している最中か。この間は 1 本指で写真をずらす */
  isFramingPhoto: boolean;

}

export const photoState = createStore<PhotoState>({
  backgroundUrl: null,
  backgroundName: null,
  backgroundStatus: 'idle',
  backgroundAspect: null,
  view: { ...DEFAULT_PHOTO_VIEW },
  floorFit: { ...DEFAULT_FLOOR_FIT },
  vfovDeg: null,
  lensFocal35: null,
  depthMap: null,
  cameraHeight: null,
  isFramingPhoto: false,
  furniture: [],
  selectedId: null,
});

/**
 * 新しい家具を置く位置と、画面に写る大きさを出すための、いまのカメラの写し方。main.ts が入れる。
 *
 * 位置を決め打ちにしない理由: 写真の画角と傾きは写真ごとに違うので、
 * 同じ座標でも「画面のどこに、どの大きさで出るか」が写真ごとに変わる。
 * 広角の写真では 4 m 先が画面の真ん中に小さく出ていた
 */
export interface PhotoProjection {
  /** 画面の縦の位置（3D を描いている範囲の NDC、-1〜1）を渡すと、画面の横の真ん中のその高さに見えている床の位置を返す */
  placementAt(screenY: number): [number, number, number] | null;
  /** 高さ height の物が足元 position に立つとき、画面の高さに占める割合（0〜1）。写らなければ null */
  screenHeightShare: HeightShare;
}

let projection: PhotoProjection | null = null;

export function setPhotoProjection(next: PhotoProjection): void {
  projection = next;
}

/** 画面に占める高さ。写し方がまだ無ければ（起動の直後など）出せない */
const heightShare: HeightShare = (position, height) => projection?.screenHeightShare(position, height) ?? null;

/**
 * 置いた瞬間に家具が画面の高さに占める割合の上限と下限。
 * 実寸のまま置くと、広角の写真では大きな家具が画面からはみ出し、小さな物は見失う。
 * この範囲に収めて置き、あとは操作タブのボタンで好きな大きさにしてもらう
 */
const MAX_SCREEN_SHARE = 0.35;
const MIN_SCREEN_SHARE = 0.15;

/**
 * 置くときの大きさ。置く場所に立てたときに画面に占める高さが上限と下限の間に入るよう、3 辺を同じ割合で変える。
 * 割合が出せないときはそのまま
 */
function fitToScreen(size: [number, number, number]): [number, number, number] {
  const share = heightShare(placementFor(), size[1]);
  if (!share || share <= 0) return size;
  const factor = Math.min(MAX_SCREEN_SHARE, Math.max(MIN_SCREEN_SHARE, share)) / share;
  return [size[0] * factor, size[1] * factor, size[2] * factor];
}

/** 新しい家具の足元を置く、画面の縦の位置。下から 3 割 */
const PLACEMENT_SCREEN_Y = -0.4;

/** カメラで決められないとき（床より上を向いているなど）の置き場。カメラの 2 m 先 */
const FALLBACK_PLACEMENT: [number, number, number] = [0, 0, 2];

/** 写真モードの置き場。UI とドラッグ操作はこの形で受け取る */
export const photoScene = createFurnitureScene(photoState, {
  // 画面の下寄りに見えている床に置く。空きを探して端に置くと画面の外に出て見失う。
  // 重なっても、置いた直後は選択されているので動かせばよい
  placementFor: () => placementFor(),
  sizeForPlacement: (size) => fitToScreen(size),

  // 写真に壁は無いので丸めない。画面の外まで動かせてよい
  constrain: (position) => position,
});

/** 新しい家具を置く場所。画面の真ん中・下から 3 割に見えている床 */
function placementFor(): [number, number, number] {
  return projection?.placementAt(PLACEMENT_SCREEN_Y) ?? FALLBACK_PLACEMENT;
}

/**
 * 背景の写真を、ユーザーが選んだ写真に差し替える。差し替えられたら true、描けなければ false を返す。
 *
 * **表示できることを確かめてから差し替える。** URL を作った時点では、その画像を
 * ブラウザが描けるかどうかは分からない（対応していない形式、壊れたファイル、
 * 端末の上限を超える大きさ）。確かめずに背景へ入れると、黙って黒いままになる。
 * 描けなければ「失敗」にして、前の写真とその計算をそのまま残す。
 *
 * 次の画面へ進むこと（拡大・縮小の画面を開く・写真の解析を始める）はしない。
 * 画面の流れなので、編集画面（screens/editorScreen.ts）が決める
 */
export async function replaceBackgroundPhoto(file: File): Promise<boolean> {
  // 置いてある家具が、いまの写真のどこに写っているか。写真を変えたあとも、新しい写真の同じ点に置く
  // （画角・傾き・撮った高さは写真ごとに違うので、3D の位置のままにすると、画面の外や遠くへ行ってしまう）
  const furniturePoints = furnitureOnPhoto();
  photoState.set({ backgroundStatus: 'loading', backgroundName: file.name });

  // 縮めると EXIF が消えるので、先に元のファイルからレンズの焦点距離を読んでおく
  const lensFocal35 = await readFocal35(file);
  // 原寸のままだと Safari が描かないことがあるので、表示用に縮めてから渡す。
  // 縮められないとき（読めない形式など）は元のファイルが返り、描けるかどうかは showBackground で確かめる
  const shrunk = await shrinkForDisplay(file);

  if (!(await showBackground(shrunk))) return false; // 出せなかったら前の写真のまま

  resetCalculationsForNewPhoto(lensFocal35);
  // 新しい写真のカメラ（画角・傾き）で、控えた点に置き直す（寄った表示を戻すより前。作り替える前と同じ順番）
  placeOnPhoto(furniturePoints);
  discardPreviousPhotoData();

  // 次に開いたときも残っているように、縮めた1枚を端末に置く。
  // 置けなくても（容量・プライベートモード）いま見えているものは変わらない
  saveBackground(shrunk).catch(() => {});
  return true;
}

/**
 * 前の写真の画角・傾き・奥行き・撮った高さを捨て、新しい写真の焦点距離から画角を決め直す。
 *
 * 別の写真では意味がないので捨てる。showBackground では捨てないのは、起動時の読み戻しでも
 * showBackground を通るため。同じ写真の読み戻しで捨てると、開くたびに計算し直しになる。
 * EXIF に焦点距離があれば、画角は計算を待たずにここで決まる
 */
function resetCalculationsForNewPhoto(lensFocal35: number | null): void {
  const aspect = photoState.get().backgroundAspect;
  photoState.set({
    lensFocal35,
    vfovDeg: lensFocal35 && aspect ? vfovFromFocal35(lensFocal35, aspect) : null,
    floorFit: { ...DEFAULT_FLOOR_FIT },
    ...FRESH_ANALYSIS,
  });
}

/** 前の写真のために残していたもの（端末の奥行き・家具の操作の履歴・寄った表示）を片付ける */
function discardPreviousPhotoData(): void {
  deleteDepth().catch(() => {});
  // 前の写真での家具の操作は、別の写真では戻せても意味がないので捨てる
  clearHistory(photoScene);
  // 前の写真で寄ったままだと、新しい写真がいきなり拡大された状態で出る
  photoState.set({ view: { ...DEFAULT_PHOTO_VIEW } });
}

/**
 * 写真を画面に出す。選んだ直後と、起動時に読み戻したときの両方から呼ぶ。
 * 読めなければ「失敗」にして false を返す
 */
export async function showBackground(blob: Blob): Promise<boolean> {
  const url = URL.createObjectURL(blob);
  let aspect: number;
  try {
    const image = await decodeImage(url);
    aspect = image.naturalWidth / image.naturalHeight;
  } catch {
    URL.revokeObjectURL(url);
    photoState.set({ backgroundStatus: 'failed' });
    return false;
  }

  replaceBackgroundUrl(url);
  photoState.set({ backgroundStatus: 'ready', backgroundAspect: aspect });
  return true;
}

/**
 * 写真モードを最初の状態に戻す（写真・解析の結果・家具を全部捨てる）。
 * 開く背景を切り替えるとき（core/persistence.ts の loadPhoto）に、前の背景のものが残らないように呼ぶ。
 * 端末に残したものは消さない（切り替え元の背景のものなので）
 */
export function resetPhotoState(): void {
  replaceBackgroundUrl(null);
  clearHistory(photoScene);
  photoState.set({
    backgroundName: null,
    backgroundStatus: 'idle',
    backgroundAspect: null,
    view: { ...DEFAULT_PHOTO_VIEW },
    floorFit: { ...DEFAULT_FLOOR_FIT },
    vfovDeg: null,
    lensFocal35: null,
    depthMap: null,
    cameraHeight: null,
    isFramingPhoto: false,
    furniture: [],
    selectedId: null,
  });
}

/** 背景の写真を外す */
export function clearBackground(): void {
  replaceBackgroundUrl(null);
  photoState.set({
    backgroundName: null,
    backgroundStatus: 'idle',
    backgroundAspect: null,
    // 写真に付いていた解析の結果も一緒に捨てる
    vfovDeg: null,
    lensFocal35: null,
    floorFit: { ...DEFAULT_FLOOR_FIT },
    ...FRESH_ANALYSIS,
  });
  // 端末に残した1枚も捨てる。次に開いたときに戻ってこないように
  deleteBackground().catch(() => {});
  deleteDepth().catch(() => {});
  clearHistory(photoScene);
}

/** 表示する範囲を調整する姿に入る・出る */
export function setFramingPhoto(isFramingPhoto: boolean): void {
  if (photoState.get().isFramingPhoto !== isFramingPhoto) photoState.set({ isFramingPhoto });
}

/**
 * いま写真を描いているカメラの画角を返す関数。main.ts が入れる。
 * 写真の解析が終わる前の家具が、写真のどこに写っているかを出すのに要る
 */
let lensSource: (() => Lens) | null = null;

export function setLensSource(source: () => Lens): void {
  lensSource = source;
}

/** 写真の解析の結果を、写真ごとの初期状態に戻す。新しい写真を選んだとき・外したとき */
const FRESH_ANALYSIS: Pick<PhotoState, 'depthMap' | 'cameraHeight'> = {
  depthMap: null,
  cameraHeight: null,
};

/**
 * 家具を写真の点に置き直すときの画角。解析で出した画角と写真の縦横比。
 *
 * 描いているカメラ（lensSource）からは取らない。状態を変えてからカメラに届くまでの間は
 * カメラが前の画角のままになっている
 */
function depthLens(): Lens | null {
  const { vfovDeg, backgroundAspect } = photoState.get();
  return vfovDeg !== null && backgroundAspect !== null ? { vfovDeg, aspect: backgroundAspect } : null;
}

/** 写真を撮った高さ（m）。見積もれていなければ、立って撮った前提の高さ */
export function photoCameraHeight(): number {
  return photoState.get().cameraHeight ?? CAMERA_HEIGHT;
}

/** 写真を描いているカメラの向きと位置（interaction/photoCamera.ts と同じ置き方） */
function currentPose(): PhotoPose {
  return { fit: photoState.get().floorFit, position: [0, photoCameraHeight(), EYE_DISTANCE] };
}

/** 家具の足元が写っている写真の点と、そのとき画面に占めていた高さ。置き直したあとも同じ大きさに写るように控える */
interface FootOnPhoto {
  point: PhotoPoint;
  heightShare: number | null;
}

/** 置いてある家具の足元が、いま写真のどこに、どの大きさで写っているか。家具ごと */
function furnitureOnPhoto(): Map<string, FootOnPhoto> {
  const feet = new Map<string, FootOnPhoto>();
  if (!lensSource) return feet;
  const lens = lensSource();
  const pose = currentPose();
  for (const item of photoState.get().furniture) {
    const point = photoPointOf(item.position, lens, pose);
    if (point) feet.set(item.id, { point, heightShare: heightShare(item.position, item.size[1]) });
  }
  return feet;
}

/**
 * 家具を position へ置き直したときに、控えた大きさ（foot.heightShare）と同じ大きさに写るための size と baseSize。
 * 控えがどちらかの時点で無ければ、大きさは変えない
 */
function sizeKeptFrom(item: PlacedFurniture, foot: FootOnPhoto, position: [number, number, number]): Pick<PlacedFurniture, 'size' | 'baseSize'> {
  return keepApparentSize(item, position, heightShare, foot.heightShare);
}

/**
 * カメラが変わっても（画角・傾き・撮った高さ）、家具が写真の同じ場所に写ったままになるよう置き直す。
 *
 * 写真の解析は裏で進むので、終わる前に置いた家具がある。解析の結果でカメラが変わると、
 * そのままでは家具が画面の上で動いてしまう。変える前に写真のどこに写っていたかを控え、
 * 変えたあと、同じ点を通る視線と、その家具の足元の高さの水平な面との交点へ置き直す
 */
export function keepOnPhoto(change: () => void): void {
  const feet = furnitureOnPhoto();
  change();
  placeOnPhoto(feet);
}

/**
 * 写真の点に写るように置き直すとき、カメラからこれより遠くなるなら、新しく置くときの場所に置く（m）。
 * 写真の点が地平線のすぐ下だと、その点を通る視線は床とずっと遠くで交わり、家具が豆粒になって見失う
 */
const MAX_KEEP_DISTANCE = 12;

/**
 * 家具を、控えた写真の点に写るよう、いまのカメラで置き直す（足元の高さは変えない）。
 * 写真の点を通る視線が足元の高さの面と交わらない（地平線より上）か、交わっても遠すぎる家具は、
 * 新しく家具を置くときと同じ場所（画面の中央・下から 3 割）に置く。どちらでも画面の外には行かない
 */
function placeOnPhoto(feet: Map<string, FootOnPhoto>): void {
  const lens = depthLens() ?? lensSource?.();
  if (!lens || feet.size === 0) return;
  const pose = currentPose();
  const fallback = placementFor;
  const furniture = photoState.get().furniture.map((item) => {
    const foot = feet.get(item.id);
    if (!foot) return item;
    const kept = levelPointAt(foot.point, item.position[1], lens, pose);
    const near = kept && Math.hypot(kept[0] - pose.position[0], kept[2] - pose.position[2]) <= MAX_KEEP_DISTANCE;
    const [x, , z] = fallback();
    const position: [number, number, number] = kept && near ? kept : [x, item.position[1], z];
    // 置き直しても写る大きさを変えない（core/apparentSize.ts）
    return { ...item, position, ...sizeKeptFrom(item, foot, position) };
  });
  photoState.set({ furniture });
}

/**
 * 写真の解析（傾き・画角と奥行き）。背景の写真を選んだら裏で始める（startAnalysis）。
 * 同じ写真で 2 度走らないよう、いま走っている（または走り終えた）解析の写真を控える。
 * 失敗しても繰り返さない（その写真では、立って撮った前提の床に置く）
 */
let analyzedUrl: string | null = null;

/** この写真の解析を始める。同じ写真で走っている・走り終えていれば何もしない */
function analyze(): void {
  const { backgroundUrl, backgroundAspect, lensFocal35 } = photoState.get();
  if (!backgroundUrl || !backgroundAspect || analyzedUrl === backgroundUrl) return;
  analyzedUrl = backgroundUrl;
  computeDepth(backgroundUrl, backgroundAspect, lensFocal35).catch((error: unknown) => {
    console.error('写真を解析できませんでした', error);
  });
}

/**
 * 背景の写真の解析を裏で始める。写真を選んだとき・起動時に写真を読み戻したとき（奥行きが残っていなければ）に呼ぶ。
 * 解析が終わると、傾き・画角・撮った高さがすぐ家具に効く。進み具合は画面に出さない
 */
export function startAnalysis(): void {
  const { backgroundStatus, depthMap } = photoState.get();
  if (backgroundStatus !== 'ready' || depthMap) return;
  analyze();
}

/**
 * 写真の傾き・画角と奥行きを出して、状態に入れる。
 * 写真が途中で替わったら、入れずに終わる（呼んだ側が確かめる）。
 * 計算の道具（onnxruntime とモデル）は大きいので、ここで初めて読む。写真は端末の中だけで処理する
 */
async function computeDepth(backgroundUrl: string, backgroundAspect: number, lensFocal35: number | null): Promise<void> {
  const isCurrent = (): boolean => photoState.get().backgroundUrl === backgroundUrl;
  const [{ calibratePhoto }, { runDepthNetwork, estimateVfov, depthFromOutput }] = await Promise.all([
    import('@/core/photoCalibModel'),
    import('@/core/depthModel'),
  ]);

  // 1. 奥行きの AI を先に動かす（画角を推定するのに、その出力を使う）
  const network = await runDepthNetwork(backgroundUrl);
  if (!isCurrent()) return;
  // 2. 画角: EXIF に焦点距離があればそれ、無ければ奥行きの AI に推定させる（傾きの AI より合う）
  const vfovDeg = lensFocal35 ? vfovFromFocal35(lensFocal35, backgroundAspect) : estimateVfov(network);
  // 3. 傾きの AI には、その画角を渡して見下ろし角・傾きだけを出させる。ロールはカメラの回す向きが逆なので符号を返す
  const calibration = await calibratePhoto(backgroundUrl, vfovDeg);
  if (!isCurrent()) return;
  const prior = clampFloorFit({ pitchDeg: calibration.pitchDeg, rollDeg: -calibration.rollDeg });
  const depthMap = depthFromOutput(network.output, network.photoWidth, network.photoHeight, vfovDeg);
  // 4. 床の面から、見下ろし角・傾きと撮った高さを決める。見つからない・怪しいときは、傾きの AI の値と、
  //    奥行きの点から見積もった高さにする
  const lens = { vfovDeg, aspect: backgroundAspect };
  const floor = findFloorPlane(depthMap, lens, prior);
  const floorFit = floor ? clampFloorFit(floor.fit) : prior;
  const cameraHeight = floor ? floor.cameraHeight : estimateCameraHeight(depthMap, lens, floorFit);
  keepOnPhoto(() => photoState.set({ vfovDeg, floorFit, depthMap, cameraHeight }));
  // 次に開いたときに計算し直さなくて済むように残す。残せなくても、いまの結果は使える
  saveDepth(depthMap).catch(() => {});
}

/** 端末に残しておいた奥行きを戻す（起動時の読み戻し）。解析は済んでいる扱いにする */
export function restoreDepth(depthMap: DepthMap): void {
  photoState.set({ depthMap });
}

/**
 * 見ている場所を変える。**丸めはここ1箇所に置く。**
 *
 * ピンチ（`interaction/photoZoom.ts`）から呼ばれる。写真からはみ出す値が来ても、
 * ここで枠の中へ戻してから入れる
 */
export function setPhotoView(view: PhotoView): void {
  photoState.set({ view: clampPhotoView(view) });
}

/**
 * 背景の URL を差し替え、前の URL を解放する。
 *
 * **解放しないと、選び直すたびに写真1枚ぶん（数MB）がメモリに居座り続ける。**
 * Blob URL はドキュメントが生きている限り元のデータを固定するため。
 */
function replaceBackgroundUrl(url: string | null): void {
  const previous = photoState.get().backgroundUrl;
  if (previous) URL.revokeObjectURL(previous);
  photoState.set({ backgroundUrl: url });
}

/** 実際に画像として読めるところまで確かめる。読めなければ例外になる */
function decodeImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('写真として読み込めませんでした'));
    image.src = url;
  });
}
