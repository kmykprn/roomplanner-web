import { expect, test, type Page } from '@playwright/test';
import { enterEditor } from './helpers';

/**
 * 写真モードの「写真が無いとき」（docs/requirements/photo-mode-empty.md）。
 *
 * 作り替え（docs/design/photo-mode-empty.md）の前に、そのときの動きを確かめるために書いたテスト。
 * 作り替えたあとも、ここが通り続けることを確かめる
 * （作り替えで変わった呼び方は合わせて直した。背景を差し替える関数 setBackground → replaceBackgroundPhoto）
 */

/** 画面の真ん中の案内（背景の画像を選ぶ） */
const guide = (page: Page) => page.locator('.viewport__empty');
const guideNote = (page: Page) => guide(page).locator('.hint');

const IDLE_TEXT = '選択した画像の上に家具を置くことができます';
const FAILED_TEXT = '背景の画像を読み込めませんでした。別の画像をお試しください';

/** アプリを開いて、写真モードの編集画面へ（初めての起動なので写真は無い） */
async function openEmpty(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('.sheet').first().waitFor();
  await enterEditor(page);
  await expect(guide(page)).toBeVisible();
}

/** ページの中で描いた小さな PNG のバイト列（写真選択に渡すため） */
async function pngBytes(page: Page, width = 64, height = 48): Promise<Buffer> {
  const base64 = await page.evaluate(
    async ([w, h]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#c8b090';
      context.fillRect(0, 0, w, h);
      return canvas.toDataURL('image/png').split(',')[1];
    },
    [width, height]
  );
  return Buffer.from(base64, 'base64');
}

/** 写真として描けないファイル（中身が画像ではない） */
const BROKEN_IMAGE = { name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('これは画像ではない') };

/** ［背景の画像を選ぶ］を押し、開いた写真選択にファイルを渡す（空なら選ばずに閉じたことになる） */
async function pickFromGuide(page: Page, files: { name: string; mimeType: string; buffer: Buffer }[]): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await guide(page).getByRole('button', { name: '背景の画像を選ぶ' }).click();
  await (await chooser).setFiles(files);
}

/** 写真 A を背景にした（解析は済んでいない）ことにする */
async function showPhotoA(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const { showBackground, photoState } = await import('/src/core/photoState.ts');
    const canvas = document.createElement('canvas');
    canvas.width = 40;
    canvas.height = 30;
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
    await showBackground(blob);
    return photoState.get().backgroundUrl!;
  });
}

/** 今の背景の状態の一部 */
async function photoFields(page: Page) {
  return page.evaluate(async () => {
    const { photoState } = await import('/src/core/photoState.ts');
    const s = photoState.get();
    return {
      backgroundStatus: s.backgroundStatus,
      backgroundUrl: s.backgroundUrl,
      isFramingPhoto: s.isFramingPhoto,
      vfovDeg: s.vfovDeg,
      floorFit: s.floorFit,
      scaleLines: s.scaleLines.length,
      selectedScaleLine: s.selectedScaleLine,
      depthScale: s.depthScale,
      cameraHeight: s.cameraHeight,
      measure: s.measure.status,
      maskUrl: s.maskUrl,
      view: s.view,
      furniture: s.furniture.length,
    };
  });
}

/** 前の写真で計算した値・寸法の線・隠す範囲・家具の操作の履歴・寄った表示があることにする */
async function fillPreviousPhotoData(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const { photoState, photoScene, addScaleLine, setMaskUrl } = await import('/src/core/photoState.ts');
    const { recordEdit } = await import('/src/core/editHistory.ts');
    photoState.set({ vfovDeg: 50, floorFit: { pitchDeg: 20, rollDeg: 3 }, cameraHeight: 1.1, view: { scale: 2, centerX: 0.4, centerY: 0.6 } });
    // 2 本足して、2 本目を選んだ状態にする（選んでいる線も初期の 0 ではなくなる）
    addScaleLine();
    addScaleLine();
    const canvas = document.createElement('canvas');
    canvas.width = 40;
    canvas.height = 30;
    canvas.getContext('2d')!.fillRect(0, 0, 10, 10);
    setMaskUrl(canvas.toDataURL('image/png'));
    const size: [number, number, number] = [0.5, 0.8, 0.5];
    photoScene.add({ id: 'chair', typeId: 'box', name: 'いす', color: '#888888', size, baseSize: size, position: [0, 0, -2], rotationY: 0 });
    recordEdit(photoScene, () => photoScene.update('chair', { rotationY: 0.5 }));
  });
}

test.describe('出し分け', () => {
  test('部屋モードに切り替えると案内が隠れ、写真モードに戻すとまた出る', async ({ page }) => {
    await openEmpty(page);
    await page.evaluate(async () => (await import('/src/core/mode.ts')).setMode('room'));
    await expect(guide(page)).toBeHidden();
    await page.evaluate(async () => (await import('/src/core/mode.ts')).setMode('photo'));
    await expect(guide(page)).toBeVisible();
    await expect(guideNote(page)).toHaveText(IDLE_TEXT);
  });

  test('［⋯］の「背景の画像を外す」を押すと、通常の案内がまた出る', async ({ page }) => {
    await openEmpty(page);
    await showPhotoA(page);
    await expect(guide(page)).toBeHidden();
    await page.locator('.photo-menu__button').click();
    await page.getByRole('dialog', { name: '背景の編集' }).getByRole('button', { name: '背景の画像を外す' }).click();
    await expect(guide(page)).toBeVisible();
    await expect(guideNote(page)).toHaveText(IDLE_TEXT);
    await expect(guideNote(page)).not.toHaveClass(/is-error/);
  });
});

test.describe('［背景の画像を選ぶ］', () => {
  test('写真を選ぶと、案内が消えて拡大・縮小の画面が出る', async ({ page }) => {
    await openEmpty(page);
    await pickFromGuide(page, [{ name: 'room.png', mimeType: 'image/png', buffer: await pngBytes(page) }]);
    await expect(guide(page)).toBeHidden();
    await expect(page.locator('.sub:not([hidden]) .edit__title')).toHaveText('拡大・縮小');
    expect((await photoFields(page)).backgroundStatus).toBe('ready');
  });

  test('写真選択で何も選ばずに閉じると、何も起きない', async ({ page }) => {
    await openEmpty(page);
    await pickFromGuide(page, []);
    // 写真選択の結果を受け取り終えるのを待つ
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)));
    await expect(guide(page)).toBeVisible();
    await expect(guideNote(page)).toHaveText(IDLE_TEXT);
    const fields = await photoFields(page);
    expect(fields.backgroundStatus).toBe('idle');
    expect(fields.isFramingPhoto).toBe(false);
  });

  test('描けないファイルを選ぶと、案内が失敗の文で出て、拡大・縮小の画面は開かず、写真の解析も始まらない', async ({ page }) => {
    const modelRequests: string[] = [];
    page.on('request', (request) => {
      if (/\.onnx(\?|$)/.test(request.url())) modelRequests.push(request.url());
    });
    await openEmpty(page);
    await pickFromGuide(page, [BROKEN_IMAGE]);
    await expect.poll(async () => (await photoFields(page)).backgroundStatus).toBe('failed');
    await expect(guide(page)).toBeVisible();
    await expect(guideNote(page)).toHaveText(FAILED_TEXT);
    await expect(guideNote(page)).toHaveClass(/is-error/);
    expect((await photoFields(page)).isFramingPhoto).toBe(false);
    // 解析が始まれば、解析のモデル（.onnx）を読みに行く
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
    expect(modelRequests).toEqual([]);
  });
});

test.describe('背景の差し替え', () => {
  test('差し替えている途中は「読み込み中」になり、描けたら「写真あり」になる', async ({ page }) => {
    await openEmpty(page);
    const statuses = await page.evaluate(async () => {
      const { photoState, replaceBackgroundPhoto } = await import('/src/core/photoState.ts');
      const seen: string[] = [];
      const stop = photoState.subscribe((s) => {
        if (seen[seen.length - 1] !== s.backgroundStatus) seen.push(s.backgroundStatus);
      });
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 48;
      const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
      await replaceBackgroundPhoto(new File([blob], 'room.png', { type: 'image/png' }));
      stop();
      return seen;
    });
    expect(statuses).toEqual(['loading', 'ready']);
  });

  test('描けない写真に差し替えようとすると「失敗」になり、前の写真と、前の写真の計算・隠す範囲が残る', async ({ page }) => {
    await openEmpty(page);
    const previousUrl = await showPhotoA(page);
    await fillPreviousPhotoData(page);
    const before = await photoFields(page);
    await page.evaluate(async () => {
      const { replaceBackgroundPhoto } = await import('/src/core/photoState.ts');
      await replaceBackgroundPhoto(new File(['これは画像ではない'], 'broken.jpg', { type: 'image/jpeg' }));
    });
    const after = await photoFields(page);
    expect(after.backgroundStatus).toBe('failed');
    expect(after.backgroundUrl).toBe(previousUrl);
    // 計算・寸法の線・隠す範囲・寄った表示・家具は、失敗する前のまま
    expect({ ...after, backgroundStatus: before.backgroundStatus }).toEqual(before);
    expect(await page.evaluate(async () => (await import('/src/core/editHistory.ts')).canUndo((await import('/src/core/photoState.ts')).photoScene))).toBe(true);
  });

  test('写真に焦点距離（EXIF）が記録されていれば、それで画角が決まる', async ({ page }) => {
    await openEmpty(page);
    const result = await page.evaluate(async () => {
      const { photoState, replaceBackgroundPhoto } = await import('/src/core/photoState.ts');
      const { vfovFromFocal35 } = await import('/src/core/exifFocal.ts');
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 48;
      const jpeg = new Uint8Array(await (await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/jpeg'))).arrayBuffer());
      // 35mm 換算の焦点距離 28mm だけを持つ EXIF（APP1）を、JPEG の先頭（SOI）の直後に差し込む
      const tiff = new DataView(new ArrayBuffer(44));
      tiff.setUint16(0, 0x4d4d); // 'MM'（ビッグエンディアン）
      tiff.setUint16(2, 0x002a);
      tiff.setUint32(4, 8); // IFD0 の位置
      tiff.setUint16(8, 1); // IFD0 の項目数
      tiff.setUint16(10, 0x8769); // Exif IFD の位置
      tiff.setUint16(12, 4); // LONG
      tiff.setUint32(14, 1);
      tiff.setUint32(18, 26);
      tiff.setUint32(22, 0); // 次の IFD は無い
      tiff.setUint16(26, 1); // Exif IFD の項目数
      tiff.setUint16(28, 0xa405); // 35mm 換算の焦点距離
      tiff.setUint16(30, 3); // SHORT
      tiff.setUint32(32, 1);
      tiff.setUint16(36, 28);
      tiff.setUint32(40, 0);
      const app1 = new Uint8Array(4 + 6 + 44);
      app1.set([0xff, 0xe1, 0, 2 + 6 + 44, 0x45, 0x78, 0x69, 0x66, 0, 0]);
      app1.set(new Uint8Array(tiff.buffer), 10);
      const withExif = new Blob([jpeg.slice(0, 2), app1, jpeg.slice(2)], { type: 'image/jpeg' });
      await replaceBackgroundPhoto(new File([withExif], 'room.jpg', { type: 'image/jpeg' }));
      const { vfovDeg, backgroundAspect, lensFocal35 } = photoState.get();
      return { vfovDeg, lensFocal35, expected: vfovFromFocal35(28, backgroundAspect!) };
    });
    expect(result.lensFocal35).toBe(28);
    expect(result.vfovDeg).toBeCloseTo(result.expected, 6);
  });

  test('差し替えると、前の写真の計算・寸法の線・隠す範囲・家具の操作の履歴・寄った表示が片付き、家具は残る', async ({ page }) => {
    await openEmpty(page);
    await showPhotoA(page);
    await fillPreviousPhotoData(page);
    await page.evaluate(async () => {
      const { replaceBackgroundPhoto } = await import('/src/core/photoState.ts');
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 48;
      const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
      await replaceBackgroundPhoto(new File([blob], 'room-b.png', { type: 'image/png' }));
    });
    const after = await photoFields(page);
    const defaults = await page.evaluate(async () => {
      const { DEFAULT_FLOOR_FIT } = await import('/src/core/floorFit.ts');
      const { DEFAULT_PHOTO_VIEW } = await import('/src/core/photoView.ts');
      return { floorFit: DEFAULT_FLOOR_FIT, view: DEFAULT_PHOTO_VIEW };
    });
    expect(after.backgroundStatus).toBe('ready');
    // 焦点距離の無い写真なので、画角は決まっていない
    expect(after.vfovDeg).toBeNull();
    expect(after.floorFit).toEqual(defaults.floorFit);
    expect(after.scaleLines).toBe(0);
    expect(after.selectedScaleLine).toBe(0);
    expect(after.depthScale).toBeNull();
    expect(after.cameraHeight).toBeNull();
    expect(after.measure).toBe('idle');
    expect(after.maskUrl).toBeNull();
    expect(after.view).toEqual(defaults.view);
    expect(await page.evaluate(async () => (await import('/src/core/editHistory.ts')).canUndo((await import('/src/core/photoState.ts')).photoScene))).toBe(false);
    expect(after.furniture).toBe(1);
  });
});

test('開いたときの読み戻し（showBackground）では、写真の計算・寸法の線を捨てない', async ({ page }) => {
  await openEmpty(page);
  await showPhotoA(page);
  await fillPreviousPhotoData(page);
  const before = await photoFields(page);
  await page.evaluate(async () => {
    const { showBackground } = await import('/src/core/photoState.ts');
    const canvas = document.createElement('canvas');
    canvas.width = 40;
    canvas.height = 30;
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
    await showBackground(blob);
  });
  const after = await photoFields(page);
  expect({ ...after, backgroundUrl: before.backgroundUrl }).toEqual(before);
});
