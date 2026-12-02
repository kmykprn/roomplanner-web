/**
 * 編集画面（部屋モード・写真モードで家具を置く画面）。docs/design/photo-mode-empty.md。
 *
 * 画面に使う部品（components/）を作って置き、状態（core/）の変化を受けて部品に命じる。
 * ボタンが押されたら、core の処理を呼ぶ。計算や状態のルールはここに書かない。
 *
 * 今は写真モードの「写真が無いとき」のぶんだけを持つ。ほかの状態に取り組むたびに、
 * main.ts から少しずつ移してくる
 */

import { createBackgroundPickGuide, type BackgroundPickGuide } from '@/components/backgroundPickGuide';
import { isPhotoMode, modeState } from '@/core/mode';
import {
  photoState,
  replaceBackgroundPhoto,
  setFramingPhoto,
  startAnalysis,
  type BackgroundStatus,
} from '@/core/photoState';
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

export interface EditorScreenOptions {
  /** 3D の絵を描く場所。案内はこの上に重ねる */
  viewport: HTMLElement;
}

export interface EditorScreen {
  /** 写真を選ばせて背景にし、うまくいったら拡大・縮小の画面を開いて写真の解析を始める */
  pickBackgroundPhoto(): Promise<void>;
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

  return { pickBackgroundPhoto };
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
