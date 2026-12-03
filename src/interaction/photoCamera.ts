/**
 * 写真モードのカメラ。
 *
 * **利用者がカメラを回すことはしない。** 写真は動かないので、カメラだけ自由に回ると嘘になる。
 * 動かすのは「写真を撮ったときの傾き」に合わせるときだけで、それが core/floorFit.ts の値。
 *
 * 高さは写真の解析で見積もった撮った高さ。見積もる前は立って撮った高さ（1.4 m）（core/depthPlacement.ts の estimateCameraHeight）。
 * 画角はここでは決めず viewer が持つ（core/viewer.ts）。
 */

import * as THREE from 'three';

import type { FloorFit } from '@/core/floorFit';

/** 床（y = 0）の上に立つ位置。前後の位置は、家具を置く場所が画面に入るように取る。奥行きで置くときも使う */
export const EYE_DISTANCE = 4;

/**
 * 写真モードのカメラを、床の傾きに合わせて置く。
 *
 * 回す順を YXZ にしているのは、**ロール（Z）を最後に掛ける**ため。
 * 先に掛けると、見下ろした分だけロールの軸まで傾いて、指の動きと画面の動きがずれる
 */
export function applyPhotoCamera(camera: THREE.PerspectiveCamera, fit: FloorFit, height: number): void {
  camera.position.set(0, height, EYE_DISTANCE);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(
    THREE.MathUtils.degToRad(-fit.pitchDeg),
    0,
    THREE.MathUtils.degToRad(fit.rollDeg)
  );
  camera.updateProjectionMatrix();
}

/**
 * 高さ height の物が足元 position に立つとき、画面の高さのどれだけを占めるか（0〜1）。
 * 置いたときに大きすぎないよう縮めるのと、動かしても写る大きさを変えないため（core/apparentSize.ts）に使う。
 * 写らない（カメラの後ろ）なら null
 */
export function screenHeightShare(camera: THREE.Camera, position: [number, number, number], height: number): number | null {
  camera.updateMatrixWorld(true);
  const foot = new THREE.Vector3(...position).project(camera);
  const top = new THREE.Vector3(position[0], position[1] + height, position[2]).project(camera);
  if (foot.z > 1 || top.z > 1) return null;
  return Math.abs(top.y - foot.y) / 2;
}

/** 床の平面（y = 0）。写真モードの家具はすべてこの上に立つ */
const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const raycaster = new THREE.Raycaster();

/**
 * 画面のある点（NDC、-1〜1）に見えている床の位置。床より上を向いていれば null。
 *
 * 見下ろし角と画角が写真に合っていれば、この点までの距離は
 * 「カメラの高さ ÷ tan(地平線からの角度)」で決まる実際の距離になる。
 * カメラの高さだけが仮定（写真の解析で見積もる。見積もる前は 1.4 m）
 */
export function floorPointOnScreen(
  camera: THREE.Camera,
  x: number,
  y: number
): THREE.Vector3 | null {
  // 回したばかりのカメラは、まだ行列に反映されていないことがある。更新せずに視線を出すと
  // 1 つ前の向きで位置を決めてしまう
  camera.updateMatrixWorld(true);
  raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const hit = new THREE.Vector3();
  return raycaster.ray.intersectPlane(FLOOR, hit) ? hit : null;
}
