# リファクタリングのための部品の地図

今のフォルダは `config / core / scene / interaction / ui / platform` の**層ごと**に分けてある。
リファクタリングの足がかりとして、これを**機能ごと**に分け直したときの分類と、
部屋モード・写真モードの画面にどの部品があり、どのファイルが作っているかをまとめる。

（2026-12-02 時点の main `2e2b5cb` で調べた）

## 1. 機能ごとの分類

| # | 機能 | ファイル |
|---|---|---|
| 1 | アプリの土台（起動、画面の組み立て、状態管理の仕組み） | `main.ts`, `core/store`, `core/mode`, `core/viewer`, `config/theme` |
| 2 | ホーム（保存した背景・部屋の一覧と保存） | `ui/scenePage`, `ui/sceneHeader`, `ui/nameDialog`, `ui/popupMenu`, `core/sceneLibrary`, `core/persistence`, `platform/backgroundStore` |
| 3 | 部屋モード（3D の部屋と内装） | `config/room`, `config/interior`, `core/appState`, `scene/room`, `scene/interiorTextures`, `scene/lighting`, `interaction/cameraControls`, `interaction/wallVisibility`, `ui/interiorPanel` |
| 4 | 写真モード：背景の表示（写真の拡大・ずらし・全画面） | `core/photoView`, `interaction/photoCamera`, `interaction/photoPan`, `interaction/photoZoom`, `ui/photoMenu`, `ui/photoPanel`, `ui/framePanel`, `ui/subScreen`, `ui/photoEmpty`, `ui/fullscreenButton` |
| 5 | 写真モード：寸法と奥行き（写真から部屋の広さやカメラの傾きを推定する） | `core/photoCalib`, `core/photoCalibModel`, `core/depthModel`, `core/depthPlacement`, `core/floorFit`, `core/exifFocal`, `core/scaleLine`, `core/onnxModel`, `core/onnxWorker`, `interaction/scaleLineDrag`, `ui/scalePanel`, `ui/scaleLineOverlay`, `ui/measureStatus` |
| 6 | 写真モード：家具を隠す範囲と影 | `core/maskEditor`, `core/maskRegions`, `core/placementVisibility`, `interaction/maskPaint`, `scene/depthOccluder`, `scene/photoShadow`, `ui/maskPanel` |
| 7 | 家具の配置と操作（部屋モード・写真モード共通） | `config/furniture`, `core/furnitureScene`, `core/editHistory`, `core/apparentSize`, `core/furnitureHeight`, `scene/furniture`, `scene/billboard`, `scene/modelLoader`, `interaction/furnitureDrag`, `interaction/liftHandle`, `ui/sliderRow`, `ui/stepperRow`, `ui/sizeField`, `ui/icons` |
| 8 | 家具づくり（写真からの切り抜き＝2D、3D モデル生成、家具の保管庫） | `core/cutout`, `core/cutoutModel`, `core/generation`, `core/progress`, `core/engine`, `core/imageResize`, `core/modelLibrary`, `config/samples`, `ui/furniturePage`, `ui/furniturePreview`, `ui/heightStep`, `ui/progressRing`, `ui/previewImage`, `ui/dataWarning`, `ui/productLink`, `platform/picker`, `platform/cutoutCache`, `platform/modelCache`, `platform/previewCache`, `platform/assetCache` |
| 9 | アカウントと課金 | `platform/auth`, `platform/googleLink`, `platform/api`, `platform/native`, `config/api`, `config/tickets`, `core/wallet`, `ui/loginPanel`, `ui/walletBar`, `ui/ticketSheet` |

### 複数の機能にまたがっているファイル

大きいファイルは、どれも 1 つの機能に収まっていない。分けるなら、上の機能の境目で切るのが自然。

| ファイル | 行数 | またがっている機能 |
|---|---|---|
| `ui/modelPanel.ts` | 1444 | 7（家具を置く）・8（家具づくり）・9（ログインと残り回数） |
| `core/photoState.ts` | 895 | 4（背景）・5（寸法と奥行き）・6（マスク）・7（写真に置く家具） |
| `ui/bottomSheet.ts` | 828 | 3（内装タブ）・7（操作タブ）・8（家具ページの開閉） |
| `main.ts` | 574 | 1（組み立て）・3・4・6（モードの切り替え、背景とマスクの反映） |

## 2. 部屋モードの部品

![部屋モードの部品](room-mode-components.webp)

| # | 部品 | ファイル |
|---|---|---|
| 1 | 画面の見出し | `ui/sceneHeader.ts` |
| 2 | 3D の部屋（床・壁・照明） | `scene/room.ts`, `scene/interiorTextures.ts`, `scene/lighting.ts` |
| 3 | 全画面ボタン | `ui/fullscreenButton.ts` |
| 4 | タブ（内装／操作） | `ui/bottomSheet.ts` |
| 5 | 内装の一覧 | `ui/interiorPanel.ts` |
| 6 | 置いた家具 | `scene/furniture.ts`, `scene/modelLoader.ts` |
| 7 | 配置した家具の一覧 | `ui/bottomSheet.ts` |
| 8 | 家具を追加ボタン | `ui/bottomSheet.ts` |
| 9 | 選択の枠 | `scene/furniture.ts` |
| 10 | 上下のつまみ | `interaction/liftHandle.ts` |
| 11 | 操作の見出し（戻る・＋） | `ui/bottomSheet.ts` |
| 12 | 向きのバー | `ui/sliderRow.ts` |
| 13 | 大きさのボタン | `ui/stepperRow.ts` |
| 14 | 細かく調整（傾き） | `ui/bottomSheet.ts`, `ui/sliderRow.ts` |
| 15 | 下の帯（初期値に戻す・削除） | `ui/bottomSheet.ts` |

画面に見えない部品（指の動きやカメラの位置に反応する）

| # | 部品 | ファイル |
|---|---|---|
| A | カメラ操作（指で回す・寄る） | `interaction/cameraControls.ts` |
| B | 家具のドラッグ・タップ選択 | `interaction/furnitureDrag.ts` |
| C | 手前の壁を自動で透明にする | `interaction/wallVisibility.ts` |

4・7・8・11・14・15 の 6 つが、すべて `ui/bottomSheet.ts` の中にある。

## 3. 写真モードの部品

![写真モードの部品](photo-mode-components.webp)

見出し・全画面ボタン・家具を選んだときの操作（向き・大きさなど）は部屋モードと同じなので省略。

| # | 部品 | ファイル |
|---|---|---|
| 1 | 写真が無いときの案内 | `ui/photoEmpty.ts` |
| 2 | 背景の写真 | `core/photoState.ts`, `core/photoView.ts` |
| 3 | 写真に置いた家具 | `scene/furniture.ts`, `core/depthPlacement.ts`, `core/apparentSize.ts` |
| 4 | メニューボタン［⋯］ | `ui/photoMenu.ts` |
| 5 | 配置した家具の一覧（部屋モードと共通） | `ui/bottomSheet.ts` |
| 6 | 背景の編集メニュー | `ui/photoMenu.ts` |
| 7 | 調整画面の枠（戻る・題・保存） | `ui/subScreen.ts` |
| 8 | 拡大・縮小のバー | `ui/framePanel.ts`, `ui/sliderRow.ts` |
| 9 | 寸法の線（写真の上） | `ui/scaleLineOverlay.ts` |
| 10 | 寸法の入力欄 | `ui/scalePanel.ts` |
| 11 | 隠す範囲の道具 | `ui/maskPanel.ts` |
| 12 | 隠す範囲を塗る写真 | `interaction/maskPaint.ts`, `core/maskEditor.ts` |

画面に見えない部品（指の動き・写真の解析・描画の裏側）

| # | 部品 | ファイル |
|---|---|---|
| A | 写真に合わせた 3D のカメラ | `interaction/photoCamera.ts` |
| B | 写真に寄る・ずらす | `interaction/photoZoom.ts`, `interaction/photoPan.ts` |
| C | 寸法の線の端を動かす | `interaction/scaleLineDrag.ts` |
| D | 家具の影 | `scene/photoShadow.ts` |
| E | 手前の物で家具を隠す面 | `scene/depthOccluder.ts`, `core/maskRegions.ts` |
| F | 写真の解析（奥行き・画角） | `core/depthModel.ts`, `core/photoCalib.ts` ほか |
| G | 計算の進み具合（計算中・失敗時だけ出る） | `ui/measureStatus.ts` |

2・9・12・E・F の状態は、どれも `core/photoState.ts` が持っている。
