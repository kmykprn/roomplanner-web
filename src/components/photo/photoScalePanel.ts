/**
 * 「寸法」の画面。写真の右上の［⋯］（components/photo/backgroundEditMenu.ts）から入る。下のパネルに出す（ui/photoPanel.ts）。
 *
 * 背景の画像の上にオレンジの線が出る（components/photo/scaleLineOverlay.ts。描くのは main.ts）。利用者はその両端を、
 * 長さの分かる物に合わせ、実際の長さを cm で入れる。線は最大 5 本まで足せ、増やすほど正確になる。
 * 「保存」を押すと、写真の奥行きを線の長さに合わせる。写真の解析がまだなら、終わるまで進み具合の 1 行を出す。
 *
 *   ✻ 写真を解析しています… 12秒
 *
 * 進み具合は、止まっていないことが分かるように**経過秒数と 1 行**だけを出す（Claude Code の進み具合と同じ見せ方）。
 * 文は段階を分けず「写真を解析しています」だけ（ダウンロードなどの言葉は出すと驚かれる）。
 * 先頭の記号は ✻ 1 つだけで、動いていることはゆっくり回して示す（CSS）。形を入れ替えると目がちらついた。
 *
 * 見た目だけを受け持つ。いつ出すか・何を出すか・押されたら何をするかは編集画面（screens/editorScreen.ts）が決める。
 * 背景の状態も線も、ここでは見に行かない
 */

import { LENGTH_LIMITS_CM } from '@/core/scaleLine';
import { createSentences, createSubScreen } from '@/components/common/subScreen';

/** この画面の目的。見出しのすぐ下に小さく出す */
const PURPOSE = [
  '部屋の寸法を設定すると、家具の大きさが部屋の寸法に合わせて調整されます。',
  '誤差が出る場合があります。',
];
const STEPS = [
  '画像の中で、実際の寸法がわかっているもの（例：床や壁）にオレンジの線を合わせ、長さを入力してください。',
  '長さを入力したら、「保存」を押してください。',
];
const ADD_HINT = '線を増やすと、寸法の計算が正確になります。';

/** 計算できなかった理由ごとの文 */
const FAILED_MESSAGES = {
  lines: '線の端の奥行きが分からないため、室内の寸法を計算できませんでした。',
  compute: '室内の寸法を計算できませんでした。',
} as const;

/** 計算中の先頭の記号 */
const SPARK = '✻';
/** 経過秒数を書き換える間隔（ms）。秒の変わり目から遅れすぎないよう、1 秒より短くする */
const TICK_INTERVAL_MS = 250;

/** 線の行に出すもの */
export interface ScaleRows {
  /** 線ごとの長さ（cm）。入れていなければ null */
  lengths: (number | null)[];
  /** 選んでいる線の番号 */
  selected: number;
  /** ［＋ 線を追加］を出すか */
  canAdd: boolean;
  /** ［削除］を出すか */
  canRemove: boolean;
}

export interface PhotoScalePanelHandlers {
  /** ‹ 戻る */
  onBack: () => void;
  /** 保存 */
  onDone: () => void;
  /** ＋ 線を追加 */
  onAddLine: () => void;
  /** その線の［削除］ */
  onRemoveLine: (index: number) => void;
  /** ［線N］の札を押した・長さの欄を押した */
  onSelectLine: (index: number) => void;
  /** 長さの欄を確定した。入れた文字をそのまま渡す（使える値かは受け取った側が決める） */
  onLengthInput: (index: number, text: string) => void;
}

export interface PhotoScalePanel {
  /** 画面そのもの。下のパネルに置く */
  element: HTMLElement;
  show(): void;
  hide(): void;
  /** 線の行を、言われたとおりにする */
  setLines(rows: ScaleRows): void;
  /** 「写真を解析しています…」と、startedAt（ms）からの秒数を出す */
  showAnalyzing(startedAt: number): void;
  /** 計算できなかった理由を出す */
  showFailed(reason: keyof typeof FAILED_MESSAGES): void;
  /** 進み具合の 1 行を隠す */
  hideStatus(): void;
  /** locked なら「戻る」と「保存」を押せなくする。pending なら「保存」を光らせる */
  setSaveState(state: { locked: boolean; pending: boolean }): void;
}

/** 線 1 本ぶんの行。「線1」、長さの欄、削除 */
interface LineRow {
  element: HTMLElement;
  name: HTMLButtonElement;
  input: HTMLInputElement;
  remove: HTMLButtonElement;
}

function createLineRow(index: number, handlers: PhotoScalePanelHandlers): LineRow {
  const element = document.createElement('div');
  element.className = 'scale-line';

  // 行の名前を押すと、その線を選ぶ（画面の線が太くなる）
  const name = document.createElement('button');
  name.type = 'button';
  name.className = 'scale-line__name';
  name.textContent = `線${index + 1}`;
  name.addEventListener('click', () => handlers.onSelectLine(index));

  const input = document.createElement('input');
  input.type = 'number';
  input.inputMode = 'decimal';
  input.id = `scale-length-${index + 1}`;
  input.className = 'field__input field__input--short';
  input.placeholder = '例: 120';
  input.min = String(LENGTH_LIMITS_CM.min);
  input.max = String(LENGTH_LIMITS_CM.max);
  input.setAttribute('aria-label', `線${index + 1}に合わせた物の長さ（cm）`);
  input.addEventListener('focus', () => handlers.onSelectLine(index));
  input.addEventListener('change', () => handlers.onLengthInput(index, input.value));
  const unit = document.createElement('span');
  unit.textContent = 'cm';

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'button is-text is-small scale-line__remove';
  remove.textContent = '削除';
  remove.setAttribute('aria-label', `線${index + 1}を削除`);
  remove.addEventListener('click', () => handlers.onRemoveLine(index));

  element.append(name, input, unit, remove);
  return { element, name, input, remove };
}

/** 線の枠のいちばん下の「＋ 線を追加」。その下に、増やすと正確になることを添える */
function createAddRow(onAddLine: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'scale-add';
  const label = document.createElement('span');
  label.className = 'scale-add__label';
  label.textContent = '＋ 線を追加';
  const hint = document.createElement('span');
  hint.className = 'scale-add__hint';
  hint.textContent = ADD_HINT;
  button.append(label, hint);
  button.addEventListener('click', onAddLine);
  return button;
}

/** 進み具合の 1 行。計算中と、計算できなかったときだけ出す */
function createStatusLine() {
  const element = document.createElement('p');
  element.className = 'measure-status';
  element.setAttribute('role', 'status');
  const glyph = document.createElement('span');
  glyph.className = 'measure-status__glyph';
  glyph.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  const seconds = document.createElement('span');
  seconds.className = 'measure-status__seconds';
  element.append(glyph, text, seconds);
  element.hidden = true;

  let timer: number | null = null;
  const stopTimer = (): void => {
    if (timer === null) return;
    window.clearInterval(timer);
    timer = null;
  };

  return {
    element,
    showAnalyzing(startedAt: number): void {
      element.hidden = false;
      element.classList.add('is-running');
      element.classList.remove('is-error');
      glyph.textContent = SPARK;
      text.textContent = '写真を解析しています…';
      // 文は命じられたときに書き、経過秒数だけを数え直す
      const tick = (): void => {
        seconds.textContent = `${Math.floor((Date.now() - startedAt) / 1000)}秒`;
      };
      tick();
      stopTimer();
      timer = window.setInterval(tick, TICK_INTERVAL_MS);
    },
    showFailed(reason: keyof typeof FAILED_MESSAGES): void {
      stopTimer();
      element.hidden = false;
      element.classList.remove('is-running');
      element.classList.add('is-error');
      glyph.textContent = '!';
      text.textContent = FAILED_MESSAGES[reason];
      seconds.textContent = '';
    },
    hide(): void {
      stopTimer();
      element.hidden = true;
      element.classList.remove('is-running', 'is-error');
    },
  };
}

/** 作った直後は隠れている。出すかどうか・何を出すかは作った側が命じる */
export function createPhotoScalePanel(handlers: PhotoScalePanelHandlers): PhotoScalePanel {
  const screen = createSubScreen({ title: '寸法', onBack: handlers.onBack, onDone: handlers.onDone });

  // 線の行と「＋ 線を追加」を 1 つの枠にまとめる
  const group = document.createElement('div');
  group.className = 'scale-group';
  const list = document.createElement('div');
  list.className = 'scale-lines';
  let rows: LineRow[] = [];
  const addRow = createAddRow(handlers.onAddLine);
  group.append(list, addRow);

  const status = createStatusLine();

  screen.body.append(createSentences(PURPOSE, 'sub__text is-sub'), createSentences(STEPS), group, status.element);
  screen.element.hidden = true;

  function setLines({ lengths, selected, canAdd, canRemove }: ScaleRows): void {
    // 本数が変わったときだけ行を作り直す（打ち込んでいる欄を消さないように）
    if (rows.length !== lengths.length) {
      rows = lengths.map((_, index) => createLineRow(index, handlers));
      list.replaceChildren(...rows.map((row) => row.element));
    }
    lengths.forEach((length, index) => {
      const row = rows[index];
      const isSelected = index === selected;
      row.element.classList.toggle('is-selected', isSelected);
      row.name.setAttribute('aria-pressed', String(isSelected));
      row.remove.hidden = !canRemove;
      if (document.activeElement !== row.input) row.input.value = length === null ? '' : String(length);
    });
    addRow.hidden = !canAdd;
  }

  return {
    element: screen.element,
    show: () => {
      screen.element.hidden = false;
    },
    hide: () => {
      screen.element.hidden = true;
    },
    setLines,
    showAnalyzing: status.showAnalyzing,
    showFailed: status.showFailed,
    hideStatus: status.hide,
    setSaveState: ({ locked, pending }) => {
      screen.back.disabled = locked;
      screen.done.disabled = locked;
      screen.done.classList.toggle('is-pending', pending);
    },
  };
}
