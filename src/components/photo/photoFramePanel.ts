/**
 * 「拡大・縮小」の画面。写真の右上の［⋯］（components/photo/backgroundEditMenu.ts）と、
 * 写真を選んだ直後に入る。下のパネルに出す（ui/photoPanel.ts）。
 *
 * 背景の画像は画面いっぱいに敷き、はみ出た分は切り落として見せている（core/photoView.ts）。
 * どこを見せるかを利用者に決めてもらう。1 本指でずらし（interaction/photoPan.ts）、2 本指かバーで拡大・縮小する。
 * 縮めると背景の画像の全体が入り、その分は余白になる。
 * **切るのは表示だけ。** 画像そのものは切らないので、画角や写真の解析の結果は変わらない。
 *
 * 見た目だけを受け持つ。いつ出すか・押されたら何をするかは編集画面（screens/editorScreen.ts）が決める。
 * 背景の状態も見え方も、ここでは見に行かない
 */

import { SLIDER_STEPS } from '@/core/photoView';
import { createSliderRow } from '@/components/common/sliderRow';
import { createQuietButton, createSentences, createSubScreen } from '@/components/common/subScreen';

const SENTENCES = ['背景を拡大・縮小するには、下のバーを操作するか、画面上を 2 本指で操作してください。'];

export interface PhotoFramePanelHandlers {
  /** ‹ 戻る */
  onBack: () => void;
  /** 保存 */
  onDone: () => void;
  /** 初期値に戻す */
  onReset: () => void;
  /** バーを動かした（位置は 0〜SLIDER_STEPS） */
  onSliderInput: (position: number) => void;
  /** 倍率 1 のバーの位置。「1倍」のボタンが戻す先（画面と写真の縦横比で変わるので、そのつど聞く） */
  oneScalePosition: () => number;
}

export interface PhotoFramePanel {
  /** 画面そのもの。下のパネルに置く */
  element: HTMLElement;
  show(): void;
  hide(): void;
  /** バーを指定の位置（0〜SLIDER_STEPS）にする */
  setSliderPosition(position: number): void;
}

/** 作った直後は隠れている。出すかどうかは作った側が命じる */
export function createPhotoFramePanel(handlers: PhotoFramePanelHandlers): PhotoFramePanel {
  const screen = createSubScreen({ title: '拡大・縮小', onBack: handlers.onBack, onDone: handlers.onDone });

  const zoom = createSliderRow({
    label: '倍率',
    hideLabel: true,
    min: 0,
    max: SLIDER_STEPS,
    ends: ['縮小', '拡大'],
    reset: { value: handlers.oneScalePosition, label: '1倍' },
    onInput: handlers.onSliderInput,
  });
  screen.body.append(createSentences(SENTENCES), zoom.element);
  screen.actions.append(createQuietButton('初期値に戻す', handlers.onReset));
  screen.element.hidden = true;

  return {
    element: screen.element,
    show: () => {
      screen.element.hidden = false;
    },
    hide: () => {
      screen.element.hidden = true;
    },
    setSliderPosition: (position) => zoom.setValue(position),
  };
}
