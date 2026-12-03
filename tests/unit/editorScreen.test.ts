import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

/**
 * 編集画面（screens/editorScreen.ts）のうち、写真モードの「写真が無いとき」「［⋯］のメニュー」「拡大・縮小」「寸法」のぶん。
 *
 * 背景の状態（core/photoState）・モード（core/mode）・写真選択（platform/picker）・部品（案内・［⋯］）は偽物に差し替え、
 * 編集画面が「何を見て、何を命じるか」だけを確かめる
 */

/** 作られた案内の偽物。命じられた回数を数える */
interface FakeGuide {
  element: HTMLElement;
  onPick: () => void;
  showIdle: Mock;
  showFailed: Mock;
  hide: Mock;
}

/** 作られた［⋯］の偽物。受け取った処理と、命じられた回数を持つ */
interface FakeMenu {
  element: HTMLElement;
  handlers: Record<'onChangeBackground' | 'onFrame' | 'onScale' | 'onMask' | 'onRemoveBackground', () => void>;
  show: Mock;
  hide: Mock;
}

/** 作られた拡大・縮小の画面の偽物 */
interface FakeFramePanel {
  element: HTMLElement;
  handlers: {
    onBack: () => void;
    onDone: () => void;
    onReset: () => void;
    onSliderInput: (position: number) => void;
    oneScalePosition: () => number;
  };
  show: Mock;
  hide: Mock;
  setSliderPosition: Mock;
}

/** 作られた寸法の画面の偽物 */
interface FakeScalePanel {
  element: HTMLElement;
  handlers: {
    onBack: () => void;
    onDone: () => Promise<void> | void;
    onAddLine: () => void;
    onRemoveLine: (index: number) => void;
    onSelectLine: (index: number) => void;
    onLengthInput: (index: number, text: string) => void;
  };
  show: Mock;
  hide: Mock;
  setLines: Mock;
  showAnalyzing: Mock;
  showFailed: Mock;
  hideStatus: Mock;
  setSaveState: Mock;
}

/** 作られた線の表示ボタンの偽物 */
interface FakeLinesToggle {
  element: HTMLElement;
  onToggle: () => void;
  show: Mock;
  hide: Mock;
  setPressed: Mock;
}

const createdGuides = vi.hoisted(() => [] as FakeGuide[]);
const createdLinesToggles = vi.hoisted(() => [] as FakeLinesToggle[]);
const createdScalePanels = vi.hoisted(() => [] as FakeScalePanel[]);
const createdMenus = vi.hoisted(() => [] as FakeMenu[]);
const createdFramePanels = vi.hoisted(() => [] as FakeFramePanel[]);

vi.mock('@/components/photo/backgroundPickGuide', () => ({
  createBackgroundPickGuide: ({ onPick }: { onPick: () => void }) => {
    const guide: FakeGuide = { element: document.createElement('div'), onPick, showIdle: vi.fn(), showFailed: vi.fn(), hide: vi.fn() };
    createdGuides.push(guide);
    return guide;
  },
}));

vi.mock('@/components/photo/backgroundEditMenu', () => ({
  createBackgroundEditMenu: (handlers: FakeMenu['handlers']) => {
    const menu: FakeMenu = { element: document.createElement('div'), handlers, show: vi.fn(), hide: vi.fn() };
    createdMenus.push(menu);
    return menu;
  },
}));

vi.mock('@/components/photo/photoFramePanel', () => ({
  createPhotoFramePanel: (handlers: FakeFramePanel['handlers']) => {
    const panel: FakeFramePanel = {
      element: document.createElement('div'),
      handlers,
      show: vi.fn(),
      hide: vi.fn(),
      setSliderPosition: vi.fn(),
    };
    createdFramePanels.push(panel);
    return panel;
  },
}));

vi.mock('@/components/photo/photoScalePanel', () => ({
  createPhotoScalePanel: (handlers: FakeScalePanel['handlers']) => {
    const panel: FakeScalePanel = {
      element: document.createElement('div'),
      handlers,
      show: vi.fn(),
      hide: vi.fn(),
      setLines: vi.fn(),
      showAnalyzing: vi.fn(),
      showFailed: vi.fn(),
      hideStatus: vi.fn(),
      setSaveState: vi.fn(),
    };
    createdScalePanels.push(panel);
    return panel;
  },
}));

vi.mock('@/components/photo/scaleLinesToggle', () => ({
  createScaleLinesToggle: ({ onToggle }: { onToggle: () => void }) => {
    const toggle: FakeLinesToggle = { element: document.createElement('button'), onToggle, show: vi.fn(), hide: vi.fn(), setPressed: vi.fn() };
    createdLinesToggles.push(toggle);
    return toggle;
  },
}));

vi.mock('@/core/photoState', async () => {
  const { createStore } = await vi.importActual<typeof import('@/core/store')>('@/core/store');
  return {
    photoState: createStore<Record<string, unknown>>({
      backgroundStatus: 'idle',
      furniture: [],
      isFramingPhoto: false,
      isScaling: false,
      isMasking: false,
      view: { scale: 1, centerX: 0.5, centerY: 1 },
      scaleLines: [],
      selectedScaleLine: 0,
      measure: { status: 'idle' },
      showsScaleLines: false,
    }),
    replaceBackgroundPhoto: vi.fn(),
    setPhotoView: vi.fn(),
    setFramingPhoto: vi.fn(),
    setScaling: vi.fn(),
    setMasking: vi.fn(),
    clearBackground: vi.fn(),
    startAnalysis: vi.fn(),
    addScaleLine: vi.fn(),
    removeScaleLine: vi.fn(),
    selectScaleLine: vi.fn(),
    setScaleLines: vi.fn(),
    updateScaleLine: vi.fn(),
    hasUnsavedScale: vi.fn(() => false),
    measureRoom: vi.fn(async () => true),
    setScaleLinesShown: vi.fn(),
  };
});

vi.mock('@/core/mode', async () => {
  const { createStore } = await vi.importActual<typeof import('@/core/store')>('@/core/store');
  const modeState = createStore<{ mode: 'room' | 'photo' }>({ mode: 'photo' });
  return { modeState, isPhotoMode: () => modeState.get().mode === 'photo' };
});

vi.mock('@/platform/picker', () => ({ pickImage: vi.fn() }));

import {
  backgroundMenuShownFor,
  createEditorScreen,
  guideInstructionFor,
  scaleLinesToggleShownFor,
  scaleOverlayFor,
  scaleRowsFor,
  scaleSaveStateFor,
} from '@/screens/editorScreen';
import {
  addScaleLine,
  clearBackground,
  hasUnsavedScale,
  measureRoom,
  removeScaleLine,
  selectScaleLine,
  setScaleLines,
  setScaleLinesShown,
  updateScaleLine,
  photoState,
  replaceBackgroundPhoto,
  setFramingPhoto,
  setMasking,
  setPhotoView,
  setScaling,
  startAnalysis,
} from '@/core/photoState';
import { DEFAULT_PHOTO_VIEW, scaleToSlider, sliderToScale } from '@/core/photoView';
import { modeState } from '@/core/mode';
import { pickImage } from '@/platform/picker';
import type { BackgroundStatus } from '@/core/photoState';

/** 背景の状態（偽物の入れ物は型を緩めてあるので、ここで合わせる） */
const setStatus = (backgroundStatus: BackgroundStatus) => photoState.set({ backgroundStatus } as never);

/** 編集画面を作り、そのとき作られた案内と［⋯］の偽物を返す */
function openScreen() {
  const viewport = document.createElement('div');
  const screen = createEditorScreen({ viewport });
  const guide = createdGuides[createdGuides.length - 1];
  const menu = createdMenus[createdMenus.length - 1];
  const framePanel = createdFramePanels[createdFramePanels.length - 1];
  const scalePanel = createdScalePanels[createdScalePanels.length - 1];
  const linesToggle = createdLinesToggles[createdLinesToggles.length - 1];
  return { screen, guide, menu, framePanel, scalePanel, linesToggle, viewport };
}

/** 案内に命じた回数の合計 */
const instructionCount = (guide: FakeGuide) =>
  guide.showIdle.mock.calls.length + guide.showFailed.mock.calls.length + guide.hide.mock.calls.length;

beforeEach(() => {
  photoState.set({
    backgroundStatus: 'idle',
    furniture: [],
    isFramingPhoto: false,
    isScaling: false,
    isMasking: false,
    view: { scale: 1, centerX: 0.5, centerY: 1 },
    scaleLines: [],
    selectedScaleLine: 0,
    measure: { status: 'idle' },
    showsScaleLines: false,
  } as never);
  modeState.set({ mode: 'photo' });
  (hasUnsavedScale as Mock).mockReturnValue(false);
  (measureRoom as Mock).mockResolvedValue(true);
});

describe('案内を出すかの判断', () => {
  it('写真モードで背景が「無し」なら、通常の案内を出す', () => {
    expect(guideInstructionFor(true, 'idle')).toBe('idle');
  });

  it('写真モードで背景が「失敗」なら、失敗の案内を出す', () => {
    expect(guideInstructionFor(true, 'failed')).toBe('failed');
  });

  it.each(['loading', 'restoring', 'ready'] as const)('写真モードで背景が「%s」なら、隠す', (status) => {
    expect(guideInstructionFor(true, status)).toBe('hidden');
  });

  it.each(['idle', 'failed', 'loading', 'restoring', 'ready'] as const)('部屋モードでは、背景が「%s」でも隠す', (status) => {
    expect(guideInstructionFor(false, status)).toBe('hidden');
  });
});

describe('編集画面の出し分け', () => {
  it('作った直後に、今の状態に合った指示を 1 回出す', () => {
    const { guide, viewport } = openScreen();
    expect(guide.showIdle).toHaveBeenCalledTimes(1);
    expect(instructionCount(guide)).toBe(1);
    // 案内は 3D の絵の上に置く
    expect(viewport.contains(guide.element)).toBe(true);
  });

  it('背景の状態が変わると、指示が変わる', () => {
    const { guide } = openScreen();
    setStatus('loading');
    expect(guide.hide).toHaveBeenCalledTimes(1);
    setStatus('failed');
    expect(guide.showFailed).toHaveBeenCalledTimes(1);
  });

  it('部屋モードに切り替えると隠し、写真モードに戻すとまた出す', () => {
    const { guide } = openScreen();
    modeState.set({ mode: 'room' });
    expect(guide.hide).toHaveBeenCalledTimes(1);
    modeState.set({ mode: 'photo' });
    expect(guide.showIdle).toHaveBeenCalledTimes(2);
  });

  it('背景と関係ない値が変わっても、案内への指示は増えない', () => {
    const { guide } = openScreen();
    photoState.set({ furniture: [{ id: 'chair' }] } as never);
    photoState.set({ furniture: [] } as never);
    expect(instructionCount(guide)).toBe(1);
  });

  it('同じ指示になる状態の変わり方（読み込み中 → 写真あり）では、2 回目の指示を出さない', () => {
    const { guide } = openScreen();
    setStatus('loading');
    setStatus('ready');
    expect(guide.hide).toHaveBeenCalledTimes(1);
  });
});

describe('写真を選んで背景にする（pickBackgroundPhoto）', () => {
  it('案内のボタンが押されたら、写真選択を開く', async () => {
    (pickImage as Mock).mockResolvedValue(null);
    const { guide } = openScreen();
    guide.onPick();
    await vi.waitFor(() => expect(pickImage).toHaveBeenCalledTimes(1));
  });

  it('写真選択で何も選ばなければ、背景を差し替えず、ほかにも何もしない', async () => {
    (pickImage as Mock).mockResolvedValue(null);
    const { screen } = openScreen();
    await screen.pickBackgroundPhoto();
    expect(replaceBackgroundPhoto).not.toHaveBeenCalled();
    expect(setFramingPhoto).not.toHaveBeenCalled();
    expect(startAnalysis).not.toHaveBeenCalled();
  });

  it('写真を選ぶと、その写真で背景を差し替える', async () => {
    const file = new File(['x'], 'room.jpg', { type: 'image/jpeg' });
    (pickImage as Mock).mockResolvedValue(file);
    (replaceBackgroundPhoto as Mock).mockResolvedValue(true);
    const { screen } = openScreen();
    await screen.pickBackgroundPhoto();
    expect(replaceBackgroundPhoto).toHaveBeenCalledWith(file);
  });

  it('差し替えに成功したら、拡大・縮小の画面を開き、写真の解析を始める', async () => {
    (pickImage as Mock).mockResolvedValue(new File(['x'], 'room.jpg', { type: 'image/jpeg' }));
    (replaceBackgroundPhoto as Mock).mockResolvedValue(true);
    const { screen } = openScreen();
    await screen.pickBackgroundPhoto();
    expect(setFramingPhoto).toHaveBeenCalledWith(true);
    expect(startAnalysis).toHaveBeenCalledTimes(1);
  });

  it('差し替えに失敗したら、拡大・縮小の画面は開かず、写真の解析も始めない', async () => {
    (pickImage as Mock).mockResolvedValue(new File(['x'], 'broken.jpg', { type: 'image/jpeg' }));
    (replaceBackgroundPhoto as Mock).mockResolvedValue(false);
    const { screen } = openScreen();
    await screen.pickBackgroundPhoto();
    expect(setFramingPhoto).not.toHaveBeenCalled();
    expect(startAnalysis).not.toHaveBeenCalled();
  });
});

describe('［⋯］を出すかの判断', () => {
  /** ［⋯］を出す条件がすべてそろった状態 */
  const shown = { isPhoto: true, backgroundStatus: 'ready', isFramingPhoto: false, isScaling: false, isMasking: false, isFullscreen: false } as const;

  it('写真モードで、写真があり、調整の画面に入っておらず、全画面でないとき、出す', () => {
    expect(backgroundMenuShownFor(shown)).toBe(true);
  });

  it('部屋モードなら隠す', () => {
    expect(backgroundMenuShownFor({ ...shown, isPhoto: false })).toBe(false);
  });

  it.each(['idle', 'loading', 'restoring', 'failed'] as const)('背景が「%s」なら隠す', (backgroundStatus) => {
    expect(backgroundMenuShownFor({ ...shown, backgroundStatus })).toBe(false);
  });

  it('拡大・縮小の画面に入っていれば隠す', () => {
    expect(backgroundMenuShownFor({ ...shown, isFramingPhoto: true })).toBe(false);
  });

  it('寸法の画面に入っていれば隠す', () => {
    expect(backgroundMenuShownFor({ ...shown, isScaling: true })).toBe(false);
  });

  it('家具を隠す範囲の画面に入っていれば隠す', () => {
    expect(backgroundMenuShownFor({ ...shown, isMasking: true })).toBe(false);
  });

  it('全画面なら隠す', () => {
    expect(backgroundMenuShownFor({ ...shown, isFullscreen: true })).toBe(false);
  });
});

describe('編集画面の［⋯］の出し分け', () => {
  /** ［⋯］に命じた回数の合計 */
  const menuInstructionCount = (menu: FakeMenu) => menu.show.mock.calls.length + menu.hide.mock.calls.length;

  it('作った直後に、今の状態に合った指示を 1 回出す', () => {
    const { menu } = openScreen();
    expect(menu.hide).toHaveBeenCalledTimes(1);
    expect(menuInstructionCount(menu)).toBe(1);
  });

  it('［⋯］を、背景を選ぶ案内のあとに、3D の絵の上に置く', () => {
    const { guide, menu, viewport } = openScreen();
    expect([...viewport.children].slice(0, 2)).toEqual([guide.element, menu.element]);
  });

  it('背景の状態が変わると、指示が変わる', () => {
    const { menu } = openScreen();
    setStatus('ready');
    expect(menu.show).toHaveBeenCalledTimes(1);
    setStatus('failed');
    expect(menu.hide).toHaveBeenCalledTimes(2);
  });

  it('調整の画面に入ると隠し、出るとまた出す', () => {
    setStatus('ready');
    const { menu } = openScreen();
    photoState.set({ isScaling: true } as never);
    expect(menu.hide).toHaveBeenCalledTimes(1);
    photoState.set({ isScaling: false } as never);
    expect(menu.show).toHaveBeenCalledTimes(2);
  });

  it('部屋モードに切り替えると隠し、写真モードに戻すとまた出す', () => {
    setStatus('ready');
    const { menu } = openScreen();
    modeState.set({ mode: 'room' });
    expect(menu.hide).toHaveBeenCalledTimes(1);
    modeState.set({ mode: 'photo' });
    expect(menu.show).toHaveBeenCalledTimes(2);
  });

  it('全画面になると隠し、全画面をやめるとまた出す', () => {
    setStatus('ready');
    const { screen, menu } = openScreen();
    screen.setFullscreen(true);
    expect(menu.hide).toHaveBeenCalledTimes(1);
    screen.setFullscreen(false);
    expect(menu.show).toHaveBeenCalledTimes(2);
  });

  it('背景と関係ない値が変わっても、［⋯］への指示は増えない', () => {
    setStatus('ready');
    const { menu } = openScreen();
    photoState.set({ furniture: [{ id: 'chair' }] } as never);
    photoState.set({ furniture: [] } as never);
    expect(menuInstructionCount(menu)).toBe(1);
  });
});

describe('［⋯］の項目を押したとき', () => {
  it('「背景の画像を変更」で、写真選択を開く（案内のボタンと同じ流れ）', async () => {
    (pickImage as Mock).mockResolvedValue(null);
    const { menu } = openScreen();
    menu.handlers.onChangeBackground();
    await vi.waitFor(() => expect(pickImage).toHaveBeenCalledTimes(1));
  });

  it('「拡大・縮小」で、拡大・縮小の画面に入る', () => {
    const { menu } = openScreen();
    menu.handlers.onFrame();
    expect(setFramingPhoto).toHaveBeenCalledWith(true);
  });

  it('「寸法」で、寸法の画面に入る', () => {
    const { menu } = openScreen();
    menu.handlers.onScale();
    expect(setScaling).toHaveBeenCalledWith(true);
  });

  it('「家具を隠す範囲」で、家具を隠す範囲の画面に入る', () => {
    const { menu } = openScreen();
    menu.handlers.onMask();
    expect(setMasking).toHaveBeenCalledWith(true);
  });

  it('「背景の画像を外す」で、背景の写真を外す', () => {
    const { menu } = openScreen();
    menu.handlers.onRemoveBackground();
    expect(clearBackground).toHaveBeenCalledTimes(1);
  });
});

describe('編集画面の拡大・縮小のぶん', () => {
  /** 拡大・縮小の画面に入る・出る */
  const setFraming = (isFramingPhoto: boolean) => photoState.set({ isFramingPhoto } as never);
  const setView = (view: { scale: number; centerX: number; centerY: number }) => photoState.set({ view } as never);

  beforeEach(() => setStatus('ready'));

  it('拡大・縮小の画面を、下のパネルに渡すために外へ出す', () => {
    const { screen, framePanel } = openScreen();
    expect(screen.framePanel).toBe(framePanel.element);
  });

  it('拡大・縮小の画面に入ると「出して」と命じ、出ると「隠して」と命じる', () => {
    const { framePanel } = openScreen();
    setFraming(true);
    expect(framePanel.show).toHaveBeenCalledTimes(1);
    setFraming(false);
    expect(framePanel.hide).toHaveBeenCalledTimes(2); // 作った直後の 1 回と、出たときの 1 回
  });

  it('入ったときに、バーを今の倍率の位置にする', () => {
    setView({ scale: 2, centerX: 0.5, centerY: 0.5 });
    const { framePanel } = openScreen();
    setFraming(true);
    expect(framePanel.setSliderPosition).toHaveBeenLastCalledWith(scaleToSlider(2));
  });

  it('出ている間に見え方が変わると、バーを新しい倍率の位置にする', () => {
    const { framePanel } = openScreen();
    setFraming(true);
    setView({ scale: 3, centerX: 0.5, centerY: 0.5 });
    expect(framePanel.setSliderPosition).toHaveBeenLastCalledWith(scaleToSlider(3));
  });

  it('背景と関係ない値が変わっても、出す・隠すの指示は増えない', () => {
    const { framePanel } = openScreen();
    setFraming(true);
    photoState.set({ furniture: [{ id: 'chair' }] } as never);
    expect(framePanel.show).toHaveBeenCalledTimes(1);
    expect(framePanel.hide).toHaveBeenCalledTimes(1);
  });

  it('「保存」で、見え方を変えずに画面を出る', () => {
    const { framePanel } = openScreen();
    setFraming(true);
    framePanel.handlers.onDone();
    expect(setFramingPhoto).toHaveBeenCalledWith(false);
    expect(setPhotoView).not.toHaveBeenCalled();
  });

  it('「‹ 戻る」で、入ったときの見え方に戻してから画面を出る', () => {
    const entered = { scale: 2, centerX: 0.3, centerY: 0.6 };
    setView(entered);
    const { framePanel } = openScreen();
    setFraming(true);
    setView({ scale: 3, centerX: 0.5, centerY: 0.5 });
    framePanel.handlers.onBack();
    expect(setPhotoView).toHaveBeenCalledWith(entered);
    expect(setFramingPhoto).toHaveBeenCalledWith(false);
    expect((setPhotoView as Mock).mock.invocationCallOrder[0]).toBeLessThan((setFramingPhoto as Mock).mock.invocationCallOrder[0]);
  });

  it('入ってから見え方を何度変えても、「‹ 戻る」で戻るのは入ったときの見え方', () => {
    const entered = { scale: 1.5, centerX: 0.4, centerY: 0.7 };
    setView(entered);
    const { framePanel } = openScreen();
    setFraming(true);
    setView({ scale: 2, centerX: 0.5, centerY: 0.5 });
    setView({ scale: 3, centerX: 0.6, centerY: 0.4 });
    framePanel.handlers.onBack();
    expect(setPhotoView).toHaveBeenLastCalledWith(entered);
  });

  it('「初期値に戻す」で、倍率 1・下寄せにする。画面は出ない', () => {
    const { framePanel } = openScreen();
    setFraming(true);
    framePanel.handlers.onReset();
    expect(setPhotoView).toHaveBeenCalledWith(DEFAULT_PHOTO_VIEW);
    expect(setFramingPhoto).not.toHaveBeenCalled();
  });

  it('バーを動かすと、見ている場所の中心はそのままで、倍率だけが変わる', () => {
    setView({ scale: 2, centerX: 0.3, centerY: 0.6 });
    const { framePanel } = openScreen();
    setFraming(true);
    framePanel.handlers.onSliderInput(800);
    expect(setPhotoView).toHaveBeenCalledWith({ scale: sliderToScale(800), centerX: 0.3, centerY: 0.6 });
  });

  it('「1倍」のボタンが戻す先として、倍率 1 のバーの位置を渡す', () => {
    const { framePanel } = openScreen();
    expect(framePanel.handlers.oneScalePosition()).toBe(scaleToSlider(1));
  });
});

/** 線（両端は写真の中の割合、長さは m） */
const lineOf = (length: number | null, y = 0.8) => ({ a: { x: 0.3, y }, b: { x: 0.7, y }, length });

describe('寸法の線の行に出すもの', () => {
  it('長さは cm に直して丸め、入れていない線は空にする', () => {
    expect(scaleRowsFor([lineOf(1.234), lineOf(null), lineOf(0.855)], 2).lengths).toEqual([123, null, 86]);
  });

  it('選んでいる線の番号はそのまま渡す', () => {
    expect(scaleRowsFor([lineOf(null), lineOf(null)], 1).selected).toBe(1);
  });

  it('線が 5 本未満なら追加を出し、5 本なら出さない', () => {
    expect(scaleRowsFor([1, 2, 3, 4].map(() => lineOf(null)), 0).canAdd).toBe(true);
    expect(scaleRowsFor([1, 2, 3, 4, 5].map(() => lineOf(null)), 0).canAdd).toBe(false);
  });

  it('線が 1 本なら削除を出さず、2 本以上なら出す', () => {
    expect(scaleRowsFor([lineOf(null)], 0).canRemove).toBe(false);
    expect(scaleRowsFor([lineOf(null), lineOf(null)], 0).canRemove).toBe(true);
  });
});

describe('寸法の画面の「戻る」と「保存」の状態', () => {
  it('計算中は押せなくし、光らせない', () => {
    expect(scaleSaveStateFor({ status: 'running', startedAt: 0 }, true)).toEqual({ locked: true, pending: false });
  });

  it('計算中でなく、反映していない線があれば光らせる', () => {
    expect(scaleSaveStateFor({ status: 'idle' }, true)).toEqual({ locked: false, pending: true });
    expect(scaleSaveStateFor({ status: 'failed', reason: 'lines' }, true)).toEqual({ locked: false, pending: true });
  });

  it('反映していない線が無ければ光らせない', () => {
    expect(scaleSaveStateFor({ status: 'done' }, false)).toEqual({ locked: false, pending: false });
  });
});

describe('編集画面の寸法のぶん', () => {
  /** 寸法の画面に入る・出る */
  const setScalingState = (isScaling: boolean) => photoState.set({ isScaling } as never);
  const setLinesState = (scaleLines: ReturnType<typeof lineOf>[], selectedScaleLine = 0) =>
    photoState.set({ scaleLines, selectedScaleLine } as never);
  const setMeasure = (measure: unknown) => photoState.set({ measure } as never);

  beforeEach(() => setStatus('ready'));

  it('寸法の画面を、下のパネルに渡すために外へ出す', () => {
    const { screen, scalePanel } = openScreen();
    expect(screen.scalePanel).toBe(scalePanel.element);
  });

  it('寸法の画面に入ると「出して」と命じ、出ると「隠して」と命じる', () => {
    const { scalePanel } = openScreen();
    setScalingState(true);
    expect(scalePanel.show).toHaveBeenCalledTimes(1);
    setScalingState(false);
    expect(scalePanel.hide).toHaveBeenCalledTimes(2); // 作った直後の 1 回と、出たときの 1 回
  });

  it('入ったときに、線の行・進み具合・保存のボタンを今の状態に合わせる', () => {
    setLinesState([lineOf(1.2), lineOf(null)], 1);
    (hasUnsavedScale as Mock).mockReturnValue(true);
    const { scalePanel } = openScreen();
    setScalingState(true);
    expect(scalePanel.setLines).toHaveBeenLastCalledWith({ lengths: [120, null], selected: 1, canAdd: true, canRemove: true });
    expect(scalePanel.hideStatus).toHaveBeenCalled();
    expect(scalePanel.setSaveState).toHaveBeenLastCalledWith({ locked: false, pending: true });
  });

  it('出ている間に線が変わると、線の行を命じ直す', () => {
    setLinesState([lineOf(null)]);
    const { scalePanel } = openScreen();
    setScalingState(true);
    setLinesState([lineOf(null), lineOf(null)], 1);
    expect(scalePanel.setLines).toHaveBeenLastCalledWith({ lengths: [null, null], selected: 1, canAdd: true, canRemove: true });
  });

  it('出ていない間は、線が変わっても命じない', () => {
    const { scalePanel } = openScreen();
    setLinesState([lineOf(null), lineOf(null)]);
    expect(scalePanel.setLines).not.toHaveBeenCalled();
  });

  it('背景と関係ない値が変わっても、同じ指示は繰り返さない', () => {
    setLinesState([lineOf(null)]);
    const { scalePanel } = openScreen();
    setScalingState(true);
    const counts = () => [
      scalePanel.show.mock.calls.length,
      scalePanel.setLines.mock.calls.length,
      scalePanel.hideStatus.mock.calls.length,
      scalePanel.setSaveState.mock.calls.length,
    ];
    const before = counts();
    photoState.set({ furniture: [{ id: 'chair' }] } as never);
    expect(counts()).toEqual(before);
  });

  it('計算中になると、始まった時刻を付けて「解析中を出して」と命じる', () => {
    const { scalePanel } = openScreen();
    setScalingState(true);
    setMeasure({ status: 'running', startedAt: 1234 });
    expect(scalePanel.showAnalyzing).toHaveBeenCalledWith(1234);
    expect(scalePanel.setSaveState).toHaveBeenLastCalledWith({ locked: true, pending: false });
  });

  it('計算できなかったら、理由を付けて「失敗を出して」と命じる', () => {
    const { scalePanel } = openScreen();
    setScalingState(true);
    setMeasure({ status: 'failed', reason: 'lines' });
    expect(scalePanel.showFailed).toHaveBeenCalledWith('lines');
  });

  it('計算が終わる・まだ計算していないときは、進み具合を隠す', () => {
    const { scalePanel } = openScreen();
    setScalingState(true);
    setMeasure({ status: 'running', startedAt: 1 });
    scalePanel.hideStatus.mockClear();
    setMeasure({ status: 'done' });
    expect(scalePanel.hideStatus).toHaveBeenCalledTimes(1);
  });

  it('「‹ 戻る」で、入ったときの線に戻してから画面を出る', () => {
    const entered = [lineOf(1.2)];
    setLinesState(entered);
    const { scalePanel } = openScreen();
    setScalingState(true);
    setLinesState([lineOf(0.5), lineOf(null, 0.7)]);
    setLinesState([lineOf(0.9)]);
    scalePanel.handlers.onBack();
    expect(setScaleLines).toHaveBeenCalledWith(entered);
    expect(setScaling).toHaveBeenCalledWith(false);
    expect((setScaleLines as Mock).mock.invocationCallOrder[0]).toBeLessThan((setScaling as Mock).mock.invocationCallOrder[0]);
  });

  it('入るたびに、そのときの線を控え直す', () => {
    setLinesState([lineOf(1.2)]);
    const { scalePanel } = openScreen();
    setScalingState(true);
    setScalingState(false);
    const second = [lineOf(0.6)];
    setLinesState(second);
    setScalingState(true);
    scalePanel.handlers.onBack();
    expect(setScaleLines).toHaveBeenLastCalledWith(second);
  });

  it('「保存」で、反映していない線が無ければ、計算せずに画面を出る', async () => {
    const { scalePanel } = openScreen();
    setScalingState(true);
    await scalePanel.handlers.onDone();
    expect(measureRoom).not.toHaveBeenCalled();
    expect(setScaling).toHaveBeenCalledWith(false);
  });

  it('「保存」で、反映していない線があれば計算し、計算できたら画面を出る', async () => {
    (hasUnsavedScale as Mock).mockReturnValue(true);
    const { scalePanel } = openScreen();
    setScalingState(true);
    await scalePanel.handlers.onDone();
    expect(measureRoom).toHaveBeenCalledTimes(1);
    expect(setScaling).toHaveBeenCalledWith(false);
  });

  it('「保存」で計算できなかったら、画面を出ない', async () => {
    (hasUnsavedScale as Mock).mockReturnValue(true);
    (measureRoom as Mock).mockResolvedValue(false);
    const { scalePanel } = openScreen();
    setScalingState(true);
    await scalePanel.handlers.onDone();
    expect(setScaling).not.toHaveBeenCalled();
  });

  it('［＋ 線を追加］で線を足し、［削除］でその線を消し、［線N］でその線を選ぶ', () => {
    const { scalePanel } = openScreen();
    scalePanel.handlers.onAddLine();
    scalePanel.handlers.onRemoveLine(2);
    scalePanel.handlers.onSelectLine(1);
    expect(addScaleLine).toHaveBeenCalledTimes(1);
    expect(removeScaleLine).toHaveBeenCalledWith(2);
    expect(selectScaleLine).toHaveBeenCalledWith(1);
  });

  it('長さの欄は m に直して入れ、使えない値なら長さを外す', () => {
    const { scalePanel } = openScreen();
    scalePanel.handlers.onLengthInput(1, '120');
    expect((updateScaleLine as Mock).mock.calls[0][0]).toBe(1);
    expect((updateScaleLine as Mock).mock.calls[0][1].length).toBeCloseTo(1.2, 10);
    scalePanel.handlers.onLengthInput(0, '3');
    expect(updateScaleLine).toHaveBeenLastCalledWith(0, { length: null });
  });
});

describe('計測した線の表示ボタンを出すかの判断', () => {
  /** ボタンを出す条件がすべてそろった状態 */
  const shown = { isPhoto: true, backgroundStatus: 'ready', isAdjusting: false, hasMeasuredLines: true } as const;

  it('写真モードで、写真があり、調整の画面に入っておらず、長さを入れた線があるとき、出す', () => {
    expect(scaleLinesToggleShownFor(shown)).toBe(true);
  });

  it('長さを入れた線が無ければ出さない', () => {
    expect(scaleLinesToggleShownFor({ ...shown, hasMeasuredLines: false })).toBe(false);
  });

  it('調整の画面（拡大・縮小・計測・家具を隠す範囲）に入っていれば出さない', () => {
    expect(scaleLinesToggleShownFor({ ...shown, isAdjusting: true })).toBe(false);
  });

  it('部屋モード・写真が無い・読み込み中なら出さない', () => {
    expect(scaleLinesToggleShownFor({ ...shown, isPhoto: false })).toBe(false);
    for (const backgroundStatus of ['idle', 'loading', 'restoring', 'failed'] as const) {
      expect(scaleLinesToggleShownFor({ ...shown, backgroundStatus })).toBe(false);
    }
  });
});

describe('写真の上に描く線の判断', () => {
  const measured = lineOf(1.2);
  const unmeasured = lineOf(null, 0.7);
  const base = {
    isPhoto: true,
    isScaling: false,
    isAdjusting: false,
    showsScaleLines: false,
    scaleLines: [measured, unmeasured],
    selectedScaleLine: 1,
  };

  it('計測の画面の間は、長さの無い線も含めて全部描き、選んでいる線を目立たせる', () => {
    expect(scaleOverlayFor({ ...base, isScaling: true, isAdjusting: true })).toEqual({ lines: [measured, unmeasured], selected: 1 });
  });

  it('通常の画面で表示にしていれば、長さを入れた線だけを、どれも目立たせずに描く', () => {
    expect(scaleOverlayFor({ ...base, showsScaleLines: true })).toEqual({ lines: [measured], selected: -1 });
  });

  it('通常の画面で表示にしていなければ、描かない', () => {
    expect(scaleOverlayFor(base)).toEqual({ lines: [], selected: -1 });
  });

  it('ほかの調整の画面（拡大・縮小など）の間は、表示にしていても描かない', () => {
    expect(scaleOverlayFor({ ...base, showsScaleLines: true, isAdjusting: true })).toEqual({ lines: [], selected: -1 });
  });

  it('部屋モードでは描かない', () => {
    expect(scaleOverlayFor({ ...base, isPhoto: false, isScaling: true })).toEqual({ lines: [], selected: -1 });
  });
});

describe('編集画面の、計測した線の表示ボタンのぶん', () => {
  const setLinesState = (scaleLines: ReturnType<typeof lineOf>[]) => photoState.set({ scaleLines } as never);

  it('ボタンを、3D の絵の上に置く', () => {
    const { linesToggle, viewport } = openScreen();
    expect([...viewport.children]).toContain(linesToggle.element);
  });

  it('長さを入れた線があり、写真があれば出し、線の長さを外すと隠す', () => {
    setStatus('ready');
    const { linesToggle } = openScreen();
    expect(linesToggle.hide).toHaveBeenCalledTimes(1);
    setLinesState([lineOf(1.2)]);
    expect(linesToggle.show).toHaveBeenCalledTimes(1);
    setLinesState([lineOf(null)]);
    expect(linesToggle.hide).toHaveBeenCalledTimes(2);
  });

  it('調整の画面に入ると隠し、出るとまた出す', () => {
    setStatus('ready');
    setLinesState([lineOf(1.2)]);
    const { linesToggle } = openScreen();
    photoState.set({ isScaling: true } as never);
    expect(linesToggle.hide).toHaveBeenCalledTimes(1);
    photoState.set({ isScaling: false } as never);
    expect(linesToggle.show).toHaveBeenCalledTimes(2);
  });

  it('表示にしているかを、押されている見た目に映す。同じなら命じ直さない', () => {
    const { linesToggle } = openScreen();
    expect(linesToggle.setPressed).toHaveBeenLastCalledWith(false);
    photoState.set({ showsScaleLines: true } as never);
    expect(linesToggle.setPressed).toHaveBeenLastCalledWith(true);
    const count = linesToggle.setPressed.mock.calls.length;
    photoState.set({ furniture: [{ id: 'chair' }] } as never);
    expect(linesToggle.setPressed).toHaveBeenCalledTimes(count);
  });

  it('押すと、表示と非表示を入れ替える', () => {
    const { linesToggle } = openScreen();
    linesToggle.onToggle();
    expect(setScaleLinesShown).toHaveBeenLastCalledWith(true);
    photoState.set({ showsScaleLines: true } as never);
    linesToggle.onToggle();
    expect(setScaleLinesShown).toHaveBeenLastCalledWith(false);
  });
});
