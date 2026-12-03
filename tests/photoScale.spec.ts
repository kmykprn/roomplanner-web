import { expect, test, type Page } from '@playwright/test';
import { enterEditor } from './helpers';

/**
 * 写真モードの「計測」（docs/requirements/photo-mode-scale.md）。
 *
 * 出し分け・行の中身・「戻る」で入ったときの線に戻すこと・長さの欄の換算は単体テストで確かめる（tests/unit/）。
 * ここでは、main.ts のつなぎ（線を写真の上に描く、家具を隠す、1 本指で線の端を動かす）と、
 * 部品と状態をまたぐ流れ（長さを入れて保存すると奥行きの直し方が決まり、端末に残る）だけを確かめる
 */

/** 家具の色。写真（赤）とも線（オレンジ）とも、ボタンの黄緑とも見分けがつくように青にする */
const FURNITURE_COLOR = '#2040ff';

/** 写真モードの編集画面を開き、赤一色の写真があることにする（写真の解析は走らせない） */
async function openWithPhoto(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('.sheet').first().waitFor();
  // 開いた直後の真っ白な画面が消えるのを待つ（残っていると、画面の色が薄く写る）
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 3000 });
  await enterEditor(page);
  await page.evaluate(async () => {
    const { photoState } = await import('/src/core/photoState.ts');
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 3;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#c03030';
    context.fillRect(0, 0, 4, 3);
    photoState.set({ backgroundStatus: 'ready', backgroundUrl: canvas.toDataURL(), backgroundAspect: 4 / 3, backgroundName: 'room.png' });
  });
}

/** 青い家具を 1 つ置く */
async function placeFurniture(page: Page): Promise<void> {
  await page.evaluate(async (color) => {
    const { photoScene } = await import('/src/core/photoState.ts');
    const size: [number, number, number] = [0.8, 0.8, 0.8];
    photoScene.add({ id: 'box', typeId: 'box', name: '箱', color, size, baseSize: size, position: photoScene.placementFor(size), rotationY: 0 });
    photoScene.select(null);
  }, FURNITURE_COLOR);
}

/**
 * 写真の解析が済んだことにする（奥行きを決まった値で埋める）。
 * depth が NaN なら、どこの奥行きも分からない写真になる
 */
async function setAnalyzed(page: Page, depth: number): Promise<void> {
  await page.evaluate(async (depth) => {
    const { photoState } = await import('/src/core/photoState.ts');
    const width = 40;
    const height = 30;
    photoState.set({ depthMap: { width, height, data: new Float32Array(width * height).fill(depth) }, vfovDeg: 55 });
  }, depth);
}

/** ［⋯］から計測の画面に入る */
async function enterScale(page: Page): Promise<void> {
  await page.locator('.photo-menu__button').click();
  await page.getByRole('dialog', { name: '背景の編集' }).getByRole('button', { name: '計測' }).click();
  await expect(page.locator('.sub:visible .edit__title')).toHaveText('計測');
}

const scaleScreen = (page: Page) => page.locator('.sub:visible');

/** 背景の状態の一部 */
const stateOf = (page: Page) =>
  page.evaluate(async () => {
    const s = (await import('/src/core/photoState.ts')).photoState.get();
    return { isScaling: s.isScaling, scaleLines: s.scaleLines, depthScale: s.depthScale, view: s.view };
  });

/** 写真の上の線の層に描かれている画素の数 */
const overlayPixels = (page: Page) =>
  page.evaluate(() => {
    const overlay = document.querySelector<HTMLCanvasElement>('.viewport__overlay')!;
    const data = overlay.getContext('2d')!.getImageData(0, 0, overlay.width, overlay.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count += 1;
    return count;
  });

/** 画面に写っている青（家具）の画素の数。写真は出始めに薄く写るので、呼ぶ側は expect.poll で待つ */
async function furniturePixels(page: Page): Promise<number> {
  const shot = (await page.locator('.viewport').screenshot()).toString('base64');
  return page.evaluate(async (b64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${b64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, image.width, image.height).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 2] > data[i] + 40 && data[i + 2] > data[i + 1] + 40) count += 1;
    return count;
  }, shot);
}

test('計測の画面の間だけ、線を写真の上に描き、家具を隠す。「‹ 戻る」で家具が戻り、下のパネルは一覧に戻る', async ({ page }) => {
  await openWithPhoto(page);
  await placeFurniture(page);
  await expect.poll(() => furniturePixels(page)).toBeGreaterThan(200);
  expect(await overlayPixels(page)).toBe(0);

  await enterScale(page);
  await expect(scaleScreen(page).locator('.scale-line')).toHaveCount(1);
  await expect.poll(() => overlayPixels(page)).toBeGreaterThan(100);
  await expect.poll(() => furniturePixels(page)).toBe(0);

  await scaleScreen(page).getByRole('button', { name: '‹ 戻る' }).click();
  await expect(page.locator('.manage__title')).toBeVisible();
  await expect.poll(() => overlayPixels(page)).toBe(0);
  await expect.poll(() => furniturePixels(page)).toBeGreaterThan(200);
});

test('計測の画面の間に寄っても、出ると入る前の見え方に戻る', async ({ page }) => {
  await openWithPhoto(page);
  const before = (await stateOf(page)).view;
  await enterScale(page);
  await page.evaluate(async () => (await import('/src/core/photoState.ts')).setPhotoView({ scale: 2.5, centerX: 0.4, centerY: 0.6 }));
  expect((await stateOf(page)).view.scale).toBeCloseTo(2.5, 5);
  await scaleScreen(page).getByRole('button', { name: '保存' }).click();
  await expect(scaleScreen(page)).toHaveCount(0);
  expect((await stateOf(page)).view).toEqual(before);
});

test('1 本指で線の端の丸を押してなぞると、その端だけが動く', async ({ page }) => {
  await openWithPhoto(page);
  await enterScale(page);
  const [line] = (await stateOf(page)).scaleLines;
  // 端 a の画面の位置（キャンバスの中の割合）
  const end = await page.evaluate(async (point) => {
    const { photoState } = await import('/src/core/photoState.ts');
    const { screenPointOf } = await import('/src/core/photoView.ts');
    return screenPointOf(photoState.get().view, point);
  }, line.a);
  const box = (await page.locator('.viewport canvas').first().boundingBox())!;
  const x = box.x + end.u * box.width;
  const y = box.y + end.v * box.height;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 10; step += 1) await page.mouse.move(x - 6 * step, y - 3 * step);
  await page.mouse.up();

  const [moved] = (await stateOf(page)).scaleLines;
  expect(moved.a.x).toBeLessThan(line.a.x - 0.02);
  expect(moved.a.y).toBeLessThan(line.a.y - 0.01);
  expect(moved.b).toEqual(line.b);
});

test('長さを入れて「保存」を押すと、奥行きの直し方が決まって画面を出て、開き直しても線と直し方が残る', async ({ page }) => {
  await openWithPhoto(page);
  await setAnalyzed(page, 3);
  await enterScale(page);
  const input = scaleScreen(page).getByRole('spinbutton', { name: '線1に合わせた物の長さ（cm）' });
  await input.fill('120');
  await input.press('Tab');
  // まだ反映していない線があるので、保存が光る
  await expect(scaleScreen(page).getByRole('button', { name: '保存' })).toHaveClass(/is-pending/);
  await scaleScreen(page).getByRole('button', { name: '保存' }).click();
  await expect(scaleScreen(page)).toHaveCount(0);

  const saved = await stateOf(page);
  expect(saved.isScaling).toBe(false);
  expect(saved.scaleLines[0].length).toBeCloseTo(1.2, 6);
  expect(saved.depthScale).not.toBeNull();
  expect(saved.depthScale!.lines[0].length).toBeCloseTo(1.2, 6);

  await page.evaluate(async () => (await import('/src/core/persistence.ts')).flushSaves());
  await page.reload();
  await page.locator('.sheet').first().waitFor();
  await enterEditor(page);
  await expect
    .poll(() => page.evaluate(async () => (await import('/src/core/photoState.ts')).photoState.get().scaleLines.length))
    .toBe(1);
  const restored = await stateOf(page);
  expect(restored.scaleLines[0].length).toBeCloseTo(1.2, 6);
  expect(restored.depthScale!.a).toBeCloseTo(saved.depthScale!.a, 6);
});

test('線の端の奥行きが分からないと、理由を出して画面を出ない', async ({ page }) => {
  await openWithPhoto(page);
  await setAnalyzed(page, Number.NaN);
  await enterScale(page);
  const input = scaleScreen(page).getByRole('spinbutton', { name: '線1に合わせた物の長さ（cm）' });
  await input.fill('120');
  await input.press('Tab');
  await scaleScreen(page).getByRole('button', { name: '保存' }).click();
  await expect(scaleScreen(page).getByRole('status')).toHaveText(/線の端の奥行きが分からないため、計測できませんでした。/);
  await expect(scaleScreen(page).locator('.edit__title')).toHaveText('計測');
  expect((await stateOf(page)).depthScale).toBeNull();
});

test('長さを入れて保存すると写真の右下に線の表示ボタンが出て、押すと通常の画面でも線と長さを描く。もう一度押すと消す', async ({ page }) => {
  await openWithPhoto(page);
  await placeFurniture(page);
  await setAnalyzed(page, 3);
  const toggle = page.getByRole('button', { name: '計測した線を表示' });
  await expect(toggle).toHaveCount(0);

  await enterScale(page);
  const input = scaleScreen(page).getByRole('spinbutton', { name: '線1に合わせた物の長さ（cm）' });
  await input.fill('120');
  await input.press('Tab');
  await scaleScreen(page).getByRole('button', { name: '保存' }).click();
  await expect(scaleScreen(page)).toHaveCount(0);

  // 最初は隠している
  await expect(toggle).toBeVisible();
  await expect.poll(() => overlayPixels(page)).toBe(0);
  // 全画面のボタンの左に並ぶ
  const [toggleBox, fullBox] = await Promise.all([toggle.boundingBox(), page.locator('.view-full').boundingBox()]);
  expect(toggleBox!.x + toggleBox!.width).toBeLessThanOrEqual(fullBox!.x);
  expect(Math.abs(toggleBox!.y - fullBox!.y)).toBeLessThan(2);

  await toggle.click();
  await expect.poll(() => overlayPixels(page)).toBeGreaterThan(100);
  // 家具は隠さない
  await expect.poll(() => furniturePixels(page)).toBeGreaterThan(200);

  await page.getByRole('button', { name: '計測した線を隠す' }).click();
  await expect.poll(() => overlayPixels(page)).toBe(0);
});

test('線の端を押してなぞる間だけ、指の上に拡大鏡が出て、端のまわりの写真を描く。指を離すと消える', async ({ page }) => {
  await openWithPhoto(page);
  await enterScale(page);
  const [line] = (await stateOf(page)).scaleLines;
  const end = await page.evaluate(async (point) => {
    const { photoState } = await import('/src/core/photoState.ts');
    const { screenPointOf } = await import('/src/core/photoView.ts');
    return screenPointOf(photoState.get().view, point);
  }, line.a);
  const box = (await page.locator('.viewport canvas').first().boundingBox())!;
  const x = box.x + end.u * box.width;
  const y = box.y + end.v * box.height;
  const loupe = page.locator('.scale-loupe');
  await expect(loupe).toBeHidden();

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 10, y - 5);
  await expect(loupe).toBeVisible();
  // 指の真上に出す（指で隠れないように）
  const loupeBox = (await loupe.boundingBox())!;
  expect(loupeBox.y + loupeBox.height).toBeLessThan(y - 5);
  expect(Math.abs(loupeBox.x + loupeBox.width / 2 - (x + 10))).toBeLessThan(4);
  const drawn = await loupe.evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count += 1;
    return count / (canvas.width * canvas.height);
  });
  // 丸の中（全体の約 78%）を描いている
  expect(drawn).toBeGreaterThan(0.7);

  await page.mouse.up();
  await expect(loupe).toBeHidden();
});

test('縦長の写真で線の端を下へなぞっても、端は下のパネルの手前で止まり、見えたまま', async ({ page }) => {
  await openWithPhoto(page);
  // 縦長の写真にする（写真の上下が画面の外に切り落とされる）
  await page.evaluate(async () => (await import('/src/core/photoState.ts')).photoState.set({ backgroundAspect: 3 / 4 }));
  await enterScale(page);
  const [line] = (await stateOf(page)).scaleLines;
  const screenOf = (point: { x: number; y: number }) =>
    page.evaluate(async (point) => {
      const { photoState } = await import('/src/core/photoState.ts');
      const { screenPointOf } = await import('/src/core/photoView.ts');
      return screenPointOf(photoState.get().view, point);
    }, point);
  const box = (await page.locator('.viewport canvas').first().boundingBox())!;
  const sheetTop = (await page.locator('.sheet').first().boundingBox())!.y;
  const start = await screenOf(line.a);
  const x = box.x + start.u * box.width;
  const y = box.y + start.v * box.height;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 10; step += 1) await page.mouse.move(x, y + step * 40);
  await page.mouse.up();

  const [moved] = (await stateOf(page)).scaleLines;
  const end = await screenOf(moved.a);
  const endY = box.y + end.v * box.height;
  // 下のパネルの上の縁から、端の十字の腕（10px）ぶん内側で止まる
  expect(endY).toBeLessThanOrEqual(sheetTop - 10 + 0.5);
  expect(endY).toBeGreaterThan(sheetTop - 10 - 2);
  // 写真の中でもある（写真の下の縁まで行っていない）
  expect(moved.a.y).toBeLessThan(1);
});
