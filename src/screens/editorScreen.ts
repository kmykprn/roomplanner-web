/**
 * 編集画面（部屋モード・写真モードで家具を置く画面）。
 * docs/design/photo-mode-empty.md、photo-mode-menu.md、photo-mode-frame.md。
 *
 * 画面に使う部品（components/）を作って置き、状態（core/）の変化を受けて部品に命じる。
 * ボタンが押されたら、core の処理を呼ぶ。計算や状態のルールはここに書かない。
 *
 * 今は写真モードの「写真が無いとき」「［⋯］のメニュー」「拡大・縮小」のぶんだけを持つ。
 * ほかの状態に取り組むたびに、main.ts から少しずつ移してくる
 */

import { createBackgroundEditMenu, type BackgroundEditMenu } from '@/components/photo/backgroundEditMenu';
import { createBackgroundPickGuide, type BackgroundPickGuide } from '@/components/photo/backgroundPickGuide';
import { createPhotoFramePanel, type PhotoFramePanel } from '@/components/photo/photoFramePanel';
import { isPhotoMode, modeState } from '@/core/mode';
import {
  clearBackground,
  photoState,
  replaceBackgroundPhoto,
  setFramingPhoto,
  setMasking,
  setPhotoView,
  setScaling,
  startAnalysis,
  type BackgroundStatus,
} from '@/core/photoState';
import { DEFAULT_PHOTO_VIEW, scaleToSlider, sliderToScale, type PhotoView } from '@/core/photoView';
import { pickImage } from '@/platform/picker';

/** 背景を選ぶ案内に何を命じるか */
export type GuideInstruction = 'idle' | 'failed' | 'hidden';

/**
 * 背景を選ぶ案内を、通常で出すか・失敗で出すか・隠すか。
 *
 * 写真モードで写真が無いときだけ出す。読み込み中・端末に残した写真を読み戻している間・写真がある間は隠す
 * （読み込み中に押させると、どちらが背景になるのか分からない）。
 * 出す側の状態を並べて書く。背景の状態が将来増えても、増えた状態では隠れる
 */
export function guideInstructionFor(isPhoto: boolean, status: BackgroundStatus): GuideInstruction {
  if (!isPhoto) return 'hidden';
  if (status === 'idle') return 'idle';
  if (status === 'failed') return 'failed';
  return 'hidden';
}

/** ［⋯］を出すかを決めるのに見るもの */
export interface BackgroundMenuConditions {
  isPhoto: boolean;
  backgroundStatus: BackgroundStatus;
  /** 拡大・縮小の画面に入っている */
  isFramingPhoto: boolean;
  /** 寸法の画面に入っている */
  isScaling: boolean;
  /** 家具を隠す範囲の画面に入っている */
  isMasking: boolean;
  isFullscreen: boolean;
}

/**
 * 写真の右上の［⋯］を出すか。
 *
 * 写真モードで写真があるときだけ出す（写真が無ければメニューの操作はどれも使えない。写真を選ぶのは画面の真ん中の案内）。
 * 写真を読み込んでいる間・読み込めなかったとき・調整の画面に入っている間・全画面の間も出さない
 */
export function backgroundMenuShownFor(conditions: BackgroundMenuConditions): boolean {
  const { isPhoto, backgroundStatus, isFramingPhoto, isScaling, isMasking, isFullscreen } = conditions;
  return isPhoto && backgroundStatus === 'ready' && !isFramingPhoto && !isScaling && !isMasking && !isFullscreen;
}

export interface EditorScreenOptions {
  /** 3D の絵を描く場所。案内はこの上に重ねる */
  viewport: HTMLElement;
}

export interface EditorScreen {
  /** 写真を選ばせて背景にし、うまくいったら拡大・縮小の画面を開いて写真の解析を始める */
  pickBackgroundPhoto(): Promise<void>;
  /** 全画面になった・やめたことを伝える（全画面のボタンは main.ts にある） */
  setFullscreen(isFullscreen: boolean): void;
  /** 拡大・縮小の画面。下のパネル（main.ts の中の bottomSheet）が作っているので、そちらへ渡して置いてもらう */
  framePanel: HTMLElement;
}

export function createEditorScreen({ viewport }: EditorScreenOptions): EditorScreen {
  /**
   * 写真を選ばせて背景にする。案内のボタンと、［⋯］の「背景の画像を変更」の両方から呼ぶ。
   * 選んだ直後に表示する範囲を決めてもらい、その間に裏で写真の解析を進める。
   * 寸法の画面は開かない（解析した奥行きから撮った高さを出すので、寸法を合わせなくても大きさはほぼ合う）
   */
  async function pickBackgroundPhoto(): Promise<void> {
    const file = await pickImage();
    if (!file) return; // 選ばずに閉じた
    if (!(await replaceBackgroundPhoto(file))) return; // 描けなかった。案内が失敗の文で出る
    setFramingPhoto(true);
    startAnalysis();
  }

  const guide = createBackgroundPickGuide({ onPick: () => void pickBackgroundPhoto() });
  viewport.append(guide.element);
  connectGuide(guide);

  // ［⋯］は案内のあとに置く（重なりの順番を作り替える前と同じにする）
  const menu = createBackgroundEditMenu({
    onChangeBackground: () => void pickBackgroundPhoto(),
    onFrame: () => setFramingPhoto(true),
    onScale: () => setScaling(true),
    onMask: () => setMasking(true),
    onRemoveBackground: clearBackground,
  });
  viewport.append(menu.element);
  let isFullscreen = false;
  const showMenuForBackground = connectMenu(menu, () => isFullscreen);

  const framePanel = createFramingScreen();

  return {
    pickBackgroundPhoto,
    framePanel: framePanel.element,
    setFullscreen: (full) => {
      isFullscreen = full;
      showMenuForBackground();
    },
  };
}

/**
 * 背景の状態とモードが変わるたびに、案内に命じ直す。
 *
 * 背景の状態の入れ物は、背景と関係ない値（家具を動かした、寸法を変えたなど）が変わっても毎回知らせてくる。
 * 家具をドラッグしている間も知らせ続けるので、前回と同じ指示なら何もしない
 */
function connectGuide(guide: BackgroundPickGuide): void {
  let lastInstruction: GuideInstruction | null = null;

  function showGuideForBackground(): void {
    const instruction = guideInstructionFor(isPhotoMode(), photoState.get().backgroundStatus);
    if (instruction === lastInstruction) return;
    lastInstruction = instruction;
    if (instruction === 'idle') guide.showIdle();
    else if (instruction === 'failed') guide.showFailed();
    else guide.hide();
  }

  showGuideForBackground();
  photoState.subscribe(showGuideForBackground);
  modeState.subscribe(showGuideForBackground);
}

/**
 * 背景の状態・モードが変わるたびに、［⋯］に出すか隠すかを命じ直す。命じ直す関数を返す（全画面が変わったときにも呼ぶ）。
 * 案内と同じく、前回と同じ指示なら何もしない
 */
function connectMenu(menu: BackgroundEditMenu, isFullscreen: () => boolean): () => void {
  let lastShown: boolean | null = null;

  function showMenuForBackground(): void {
    const { backgroundStatus, isFramingPhoto, isScaling, isMasking } = photoState.get();
    const shown = backgroundMenuShownFor({
      isPhoto: isPhotoMode(),
      backgroundStatus,
      isFramingPhoto,
      isScaling,
      isMasking,
      isFullscreen: isFullscreen(),
    });
    if (shown === lastShown) return;
    lastShown = shown;
    if (shown) menu.show();
    else menu.hide();
  }

  showMenuForBackground();
  photoState.subscribe(showMenuForBackground);
  modeState.subscribe(showMenuForBackground);
  return showMenuForBackground;
}

/**
 * 拡大・縮小の画面を作り、状態につなぐ。
 *
 * 入った瞬間の見え方を控えておき、「‹ 戻る」でそこへ戻す。「保存」は今の見え方のまま出る。
 * 出ている間は、見え方が変わるたびに（2 本指で寄ったときも）バーを今の倍率の位置に合わせる
 */
function createFramingScreen(): PhotoFramePanel {
  /** 入ったときの見え方。出ている間だけ持つ */
  let entered: PhotoView | null = null;

  const panel = createPhotoFramePanel({
    onBack: () => {
      if (entered) setPhotoView(entered);
      setFramingPhoto(false);
    },
    onDone: () => setFramingPhoto(false),
    onReset: () => setPhotoView({ ...DEFAULT_PHOTO_VIEW }),
    // 見ている場所の中心はそのままで、倍率だけを変える
    onSliderInput: (position) => setPhotoView({ ...photoState.get().view, scale: sliderToScale(position) }),
    oneScalePosition: () => scaleToSlider(1),
  });

  /** 前回の出す・隠すの指示。背景と関係ない値の変化でも知らせが来るので、同じなら命じ直さない */
  let lastShown: boolean | null = null;

  function showFramingForBackground(): void {
    const { isFramingPhoto, view } = photoState.get();
    if (isFramingPhoto !== lastShown) {
      lastShown = isFramingPhoto;
      entered = isFramingPhoto ? { ...view } : null;
      if (isFramingPhoto) panel.show();
      else panel.hide();
    }
    if (isFramingPhoto) panel.setSliderPosition(scaleToSlider(view.scale));
  }

  showFramingForBackground();
  photoState.subscribe(showFramingForBackground);
  return panel;
}
