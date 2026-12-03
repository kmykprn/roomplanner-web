import { expect, test, type Page } from '@playwright/test';
import { captureCamera, enterEditor, furnitureOnScreen } from './helpers';

/**
 * 写真モードの「拡大・縮小」（docs/requirements/photo-mode-frame.md）。
 *
 * 出し分け・「戻る」で入ったときの見え方に戻すこと・バーと倍率の換算は単体テストで確かめる
 * （tests/unit/）。ここでは、画面の配置と、指の操作が本物のアプリでどうつながっているかだけを確かめる
 */

/** 写真モードの編集画面を開き、写真があることにする（写真の解析は走らせない） */
async function openWithPhoto(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('.sheet').first().waitFor();
  await enterEditor(page);
  await page.evaluate(async () => {
    const { photoState } = await import('/src/core/photoState.ts');
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 3;
    photoState.set({ backgroundStatus: 'ready', backgroundUrl: canvas.toDataURL(), backgroundAspect: 4 / 3, backgroundName: 'room.png' });
  });
}

/** ［⋯］から拡大・縮小の画面に入る */
async function enterFrame(page: Page): Promise<void> {
  await page.locator('.photo-menu__button').click();
  await page.getByRole('dialog', { name: '背景の編集' }).getByRole('button', { name: '拡大・縮小' }).click();
  await expect(page.locator('.sub:visible .edit__title')).toHaveText('拡大・縮小');
}

const frameScreen = (page: Page) => page.locator('.sub:visible');

/** 今の見え方 */
const viewOf = (page: Page) =>
  page.evaluate(async () => (await import('/src/core/photoState.ts')).photoState.get().view);

/** 1 本指で、画面の点 (x, y) から dx だけ横になぞる */
async function dragOneFinger(page: Page, x: number, y: number, dx: number): Promise<void> {
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let step = 1; step <= 10; step += 1) await page.mouse.move(x + (dx * step) / 10, y);
  await page.mouse.up();
}

/** キャンバスの真ん中の画面の点 */
async function canvasCenter(page: Page): Promise<{ x: number; y: number }> {
  const box = (await page.locator('.viewport canvas').first().boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('拡大・縮小の画面の間だけ、1 本指でなぞると写真がずれる。画面を出たあとはずれない', async ({ page }) => {
  await openWithPhoto(page);
  // 寄っておく（倍率 1 のままだと、ずらせる余地が無い向きがある）
  await page.evaluate(async () => (await import('/src/core/photoState.ts')).setPhotoView({ scale: 2, centerX: 0.5, centerY: 0.5 }));
  await enterFrame(page);
  const center = await canvasCenter(page);

  const before = await viewOf(page);
  await dragOneFinger(page, center.x, center.y, -100);
  const moved = await viewOf(page);
  expect(moved.centerX).not.toBeCloseTo(before.centerX, 3);

  await frameScreen(page).getByRole('button', { name: '保存' }).click();
  await expect(frameScreen(page)).toHaveCount(0);
  await dragOneFinger(page, center.x, center.y, -100);
  expect(await viewOf(page)).toEqual(moved);
});

test('拡大・縮小の画面の間は、家具をドラッグしても動かない', async ({ page }) => {
  await captureCamera(page);
  await openWithPhoto(page);
  await page.evaluate(async () => {
    const { photoScene } = await import('/src/core/photoState.ts');
    const size: [number, number, number] = [0.8, 0.8, 0.8];
    photoScene.add({ id: 'box', typeId: 'box', name: '箱', color: '#888888', size, baseSize: size, position: photoScene.placementFor(size), rotationY: 0 });
    photoScene.select(null);
  });

  /** 家具の真ん中あたりが写っている画面の点 */
  async function furniturePoint(): Promise<{ x: number; y: number }> {
    const { foot, heightShare } = await furnitureOnScreen(page, 'box');
    const box = (await page.locator('.viewport canvas').first().boundingBox())!;
    return {
      x: box.x + ((foot[0] + 1) / 2) * box.width,
      y: box.y + ((1 - foot[1]) / 2) * box.height - heightShare * box.height * 0.5,
    };
  }
  const positionOf = () =>
    page.evaluate(async () => (await import('/src/core/photoState.ts')).photoScene.state().furniture[0].position);

  // 画面の外なら、同じなぞり方で家具が動く（なぞる点が家具に当たっていることを先に確かめる）
  const start = await positionOf();
  const point = await furniturePoint();
  await dragOneFinger(page, point.x, point.y, 40);
  const afterOutside = await positionOf();
  expect(afterOutside).not.toEqual(start);

  await enterFrame(page);
  const inside = await furniturePoint();
  await dragOneFinger(page, inside.x, inside.y, 40);
  expect(await positionOf()).toEqual(afterOutside);
});

test('説明文は上のほう、下の段の左に「初期値に戻す」、右に「保存」が出る', async ({ page }) => {
  await openWithPhoto(page);
  await enterFrame(page);
  const screen = frameScreen(page);
  const [title, text, slider, reset, done] = await Promise.all([
    screen.locator('.edit__title').boundingBox(),
    screen.locator('.sub__text').first().boundingBox(),
    screen.getByRole('slider', { name: '倍率を変える' }).boundingBox(),
    screen.getByRole('button', { name: '初期値に戻す' }).boundingBox(),
    screen.getByRole('button', { name: '保存' }).boundingBox(),
  ]);
  await expect(screen.locator('.sub__text').first()).toHaveText(
    '背景を拡大・縮小するには、下のバーを操作するか、画面上を 2 本指で操作してください。'
  );
  // 見出し → 説明文 → バー → 下の段の順に、上から並ぶ
  expect(text!.y).toBeGreaterThan(title!.y);
  expect(slider!.y).toBeGreaterThan(text!.y);
  expect(reset!.y).toBeGreaterThan(slider!.y);
  // 下の段は同じ高さに並び、「初期値に戻す」が左、「保存」が右
  expect(Math.abs(reset!.y + reset!.height / 2 - (done!.y + done!.height / 2))).toBeLessThan(4);
  expect(reset!.x).toBeLessThan(done!.x);
});
