import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

/**
 * 編集画面（screens/editorScreen.ts）のうち「写真が無いとき」のぶん。
 *
 * 背景の状態（core/photoState）・モード（core/mode）・写真選択（platform/picker）・案内の部品は偽物に差し替え、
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

const createdGuides = vi.hoisted(() => [] as FakeGuide[]);

vi.mock('@/components/backgroundPickGuide', () => ({
  createBackgroundPickGuide: ({ onPick }: { onPick: () => void }) => {
    const guide: FakeGuide = { element: document.createElement('div'), onPick, showIdle: vi.fn(), showFailed: vi.fn(), hide: vi.fn() };
    createdGuides.push(guide);
    return guide;
  },
}));

vi.mock('@/core/photoState', async () => {
  const { createStore } = await vi.importActual<typeof import('@/core/store')>('@/core/store');
  return {
    photoState: createStore<{ backgroundStatus: string; furniture: unknown[] }>({ backgroundStatus: 'idle', furniture: [] }),
    replaceBackgroundPhoto: vi.fn(),
    setFramingPhoto: vi.fn(),
    startAnalysis: vi.fn(),
  };
});

vi.mock('@/core/mode', async () => {
  const { createStore } = await vi.importActual<typeof import('@/core/store')>('@/core/store');
  const modeState = createStore<{ mode: 'room' | 'photo' }>({ mode: 'photo' });
  return { modeState, isPhotoMode: () => modeState.get().mode === 'photo' };
});

vi.mock('@/platform/picker', () => ({ pickImage: vi.fn() }));

import { createEditorScreen, guideInstructionFor } from '@/screens/editorScreen';
import { photoState, replaceBackgroundPhoto, setFramingPhoto, startAnalysis } from '@/core/photoState';
import { modeState } from '@/core/mode';
import { pickImage } from '@/platform/picker';
import type { BackgroundStatus } from '@/core/photoState';

/** 背景の状態（偽物の入れ物は型を緩めてあるので、ここで合わせる） */
const setStatus = (backgroundStatus: BackgroundStatus) => photoState.set({ backgroundStatus } as never);

/** 編集画面を作り、そのとき作られた案内の偽物を返す */
function openScreen() {
  const viewport = document.createElement('div');
  const screen = createEditorScreen({ viewport });
  const guide = createdGuides[createdGuides.length - 1];
  return { screen, guide, viewport };
}

/** 案内に命じた回数の合計 */
const instructionCount = (guide: FakeGuide) =>
  guide.showIdle.mock.calls.length + guide.showFailed.mock.calls.length + guide.hide.mock.calls.length;

beforeEach(() => {
  photoState.set({ backgroundStatus: 'idle', furniture: [] } as never);
  modeState.set({ mode: 'photo' });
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
