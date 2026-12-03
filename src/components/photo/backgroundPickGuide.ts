/**
 * 写真モードで写真がまだ無いとき、キャンバスの真ん中に出す「背景を選ぶ案内」。
 *
 * 起動時は写真モードなので、初回はこれが最初の画面になる。何も無い灰色の
 * キャンバスだけだと、何から始めればいいか分からない。写真を選ぶ入口は、ここだけ
 * （写真を選んだあとの変更は、写真の右上の［⋯］。components/photo/backgroundEditMenu.ts）。
 *
 * 見た目だけを受け持つ。いつ出すか・押されたら何をするかは編集画面（screens/editorScreen.ts）が決める。
 * 背景の状態もモードも、ここでは見に行かない
 */

/** 背景の画像がまだ無いときの案内文 */
const IDLE_MESSAGE = '選択した画像の上に家具を置くことができます';
/** 読み込めなかったときの案内文。形式と大きさのどちらでも起こるので、利用者にできることを先に出す */
const FAILED_MESSAGE = '背景の画像を読み込めませんでした。別の画像をお試しください';

export interface BackgroundPickGuide {
  /** 案内そのもの。3D の絵の上に置く */
  element: HTMLElement;
  /** 通常の案内を表示する */
  showIdle(): void;
  /** 読み込みに失敗した案内を表示する（案内文を赤字にする） */
  showFailed(): void;
  /** 案内を隠す */
  hide(): void;
}

export interface BackgroundPickGuideOptions {
  /** ［背景の画像を選ぶ］が押されたときに呼ぶ */
  onPick: () => void;
}

/** 作った直後は隠れている。出すかどうかは作った側がすぐ命じる */
export function createBackgroundPickGuide({ onPick }: BackgroundPickGuideOptions): BackgroundPickGuide {
  const element = document.createElement('div');
  element.className = 'viewport__empty';
  element.hidden = true;

  const icon = document.createElement('span');
  icon.className = 'viewport__empty-icon';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button';
  button.textContent = '背景の画像を選ぶ';
  button.addEventListener('click', () => onPick());

  const note = document.createElement('p');
  note.className = 'hint';

  element.append(icon, button, note);

  /** 案内文を差し替えて表示する。失敗のときだけ赤字にする */
  function show(message: string, isError: boolean): void {
    note.textContent = message;
    note.classList.toggle('is-error', isError);
    element.hidden = false;
  }

  return {
    element,
    showIdle: () => show(IDLE_MESSAGE, false),
    showFailed: () => show(FAILED_MESSAGE, true),
    hide: () => {
      element.hidden = true;
    },
  };
}
