# リファクタリングのための部品の地図

今のフォルダは `config / core / scene / interaction / ui / platform` の**層ごと**に分けてある。
リファクタリングの足がかりとして、これを**機能ごと**に分け直したときの分類と、
部屋モード・写真モードの画面にどの部品があり、どのファイルが作っているかをまとめる。

（2026-12-02 時点の main `2e2b5cb` で調べた）

## 0. 大きな画面の状態

- **起動画面（スプラッシュ）**
- **ホーム（保存した背景と部屋の一覧）**
  - 一覧
  - ＋ のメニュー（新しい背景／新しい部屋）
  - タイルの ⋯ のメニュー（名前を変える など）
  - 背景も部屋も 1 つも無い初回は、ここを飛ばして写真モードの編集画面から始まる
- **編集画面：部屋モード**
  - 内装タブ
  - 操作タブ：配置した家具の一覧
  - 操作タブ：家具を選んだとき（向き・大きさ・細かく調整）
- **編集画面：写真モード**
  - 写真が無いとき
  - 写真あり：配置した家具の一覧
  - 写真あり：家具を選んだとき
  - ［⋯］のメニュー
  - 拡大・縮小
  - ~~寸法~~・~~家具を隠す範囲~~（2026-12-03 に外した。下の「5.」）
- **家具のページ（画面全体に開く）** ※ `ui/modelPanel.ts` の先頭の説明から書き出したもの。実際の画面ではまだ確かめていない
  - 家具の一覧（作成中・失敗のタイルを含む）
  - タイルを押したときのメニュー（2D／3D で置く、編集）
  - 家具を追加（2D を作る／3D モデルを作る、匿名ならログインを求める）
  - 家具の大きさを入力（切り抜く写真を選んだ直後）
  - 3D にする 2D を選ぶ
  - 家具の編集（アイコン・名前・サイズ・3D の作成・削除）
  - 回数券の一覧（下から出る）
- **全画面表示**（部屋・写真を画面いっぱいに見る）

## 1. 機能ごとの分類

| # | 機能 | ファイル |
|---|---|---|
| 1 | アプリの土台（起動、画面の組み立て、状態管理の仕組み） | `main.ts`, `core/store`, `core/mode`, `core/viewer`, `config/theme` |
| 2 | ホーム（保存した背景・部屋の一覧と保存） | `ui/scenePage`, `ui/sceneHeader`, `ui/nameDialog`, `ui/popupMenu`, `core/sceneLibrary`, `core/persistence`, `platform/backgroundStore` |
| 3 | 部屋モード（3D の部屋と内装） | `config/room`, `config/interior`, `core/appState`, `scene/room`, `scene/interiorTextures`, `scene/lighting`, `interaction/cameraControls`, `interaction/wallVisibility`, `ui/interiorPanel` |
| 4 | 写真モード：背景の表示（写真の拡大・ずらし・全画面） | `core/photoView`, `interaction/photoCamera`, `interaction/photoPan`, `interaction/photoZoom`, `ui/photoMenu`, `ui/photoPanel`, `ui/framePanel`, `ui/subScreen`, `ui/photoEmpty`, `ui/fullscreenButton` |
| 5 | 写真モード：写真の解析（画角・床の傾き・奥行き・撮った高さ） | `core/photoCalib`, `core/photoCalibModel`, `core/depthModel`, `core/depthPlacement`, `core/floorFit`, `core/exifFocal`, `core/onnxModel`, `core/onnxWorker` |
| 6 | 写真モード：影 | `scene/photoShadow` |
| 7 | 家具の配置と操作（部屋モード・写真モード共通） | `config/furniture`, `core/furnitureScene`, `core/editHistory`, `core/apparentSize`, `core/furnitureHeight`, `scene/furniture`, `scene/billboard`, `scene/modelLoader`, `interaction/furnitureDrag`, `interaction/liftHandle`, `ui/sliderRow`, `ui/stepperRow`, `ui/sizeField`, `ui/icons` |
| 8 | 家具づくり（写真からの切り抜き＝2D、3D モデル生成、家具の保管庫） | `core/cutout`, `core/cutoutModel`, `core/generation`, `core/progress`, `core/engine`, `core/imageResize`, `core/modelLibrary`, `config/samples`, `ui/furniturePage`, `ui/furniturePreview`, `ui/heightStep`, `ui/progressRing`, `ui/previewImage`, `ui/dataWarning`, `ui/productLink`, `platform/picker`, `platform/cutoutCache`, `platform/modelCache`, `platform/previewCache`, `platform/assetCache` |
| 9 | アカウントと課金 | `platform/auth`, `platform/googleLink`, `platform/api`, `platform/native`, `config/api`, `config/tickets`, `core/wallet`, `ui/loginPanel`, `ui/walletBar`, `ui/ticketSheet` |

### 複数の機能にまたがっているファイル

大きいファイルは、どれも 1 つの機能に収まっていない。分けるなら、上の機能の境目で切るのが自然。

| ファイル | 行数 | またがっている機能 |
|---|---|---|
| `ui/modelPanel.ts` | 1444 | 7（家具を置く）・8（家具づくり）・9（ログインと残り回数） |
| `core/photoState.ts` | 895 | 4（背景）・5（写真の解析）・7（写真に置く家具）。行数は寸法と隠す範囲を外す前 |
| `ui/bottomSheet.ts` | 828 | 3（内装タブ）・7（操作タブ）・8（家具ページの開閉） |
| `main.ts` | 574 | 1（組み立て）・3・4・6（モードの切り替え、背景と影の反映）。行数は寸法と隠す範囲を外す前 |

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

9〜12（寸法の線・寸法の入力欄・隠す範囲の道具・隠す範囲を塗る写真）は外した（下の「5.」）。

画面に見えない部品（指の動き・写真の解析・描画の裏側）

| # | 部品 | ファイル |
|---|---|---|
| A | 写真に合わせた 3D のカメラ | `interaction/photoCamera.ts` |
| B | 写真に寄る・ずらす | `interaction/photoZoom.ts`, `interaction/photoPan.ts` |
| D | 家具の影 | `scene/photoShadow.ts` |
| F | 写真の解析（奥行き・画角） | `core/depthModel.ts`, `core/photoCalib.ts` ほか |

C（寸法の線の端を動かす）・E（手前の物で家具を隠す面）・G（計算の進み具合）は外した（下の「5.」）。

2・F の状態は、どれも `core/photoState.ts` が持っている。

## 4. あとでやること：部屋モードを外す（2026-12-03 に決めた）

このアプリならではの点は「本物の寸法の 3D 家具を、写真の奥行きに合わせて、何度でも置き直せる」こと。
部屋モード（空の 3D の部屋に家具を置く）はこれを使っていないので、アプリから外す。

### いつやるか

- **リファクタリングが全部終わり、テストが揃ってから**。いきなり消すと、共有部分を壊したときに気づけないため
- それまでの間、部屋モードの状態（内装タブ、操作タブ 2 つ）は**リファクタリングの対象にしない**
  - 共有部分（`main.ts` のモードの切り替え、`ui/bottomSheet.ts` など）は、写真モードの作業の中で、部屋モードを壊さない範囲で整理する

### 外し方

1. 消す直前の main に、Git のタグ（例：`room-mode-last`）を付ける。あとで取り出すときは、このタグの時点のコードを使う
2. 共有部分から部屋の分を外し、部屋モードのファイルとテストを消す
   - コメントアウトや、別のフォルダへ移して残すことはしない（型チェックもテストも通らないまま古くなり、戻すときには結局手直しが要るため）
3. 外したあと、成果物（dist）に部屋モードのコードと内装の画像が入っていないことを確かめる

### 決めておくこと

- 端末にすでに保存されている部屋を、ホームの一覧でどう扱うか

### 部屋モードのファイルを読み込んでいる共有部分（2026-12-03 時点）

| 部屋モードのファイル | 部屋モード以外で読み込んでいる所 |
|---|---|
| `core/appState.ts`（部屋の状態） | `core/mode.ts`・`core/persistence.ts`・`core/modelLibrary.ts`・`core/furnitureHeight.ts`、`ui/bottomSheet.ts` |
| `config/interior.ts`（内装） | `core/persistence.ts`（保存） |
| `interaction/cameraControls.ts` | `interaction/furnitureDrag.ts`（家具のドラッグ） |
| `ui/interiorPanel.ts` | `ui/bottomSheet.ts`（内装タブ） |
| `scene/room.ts`・`scene/lighting.ts`・`interaction/wallVisibility.ts` | `main.ts` だけ |

ほかに、`core/mode.ts`（モードは「部屋」か「写真」）と `core/sceneLibrary.ts`（ホームの一覧の種類）に「部屋」が入っている。
部屋モードだけのファイルは 8 つ・約 1200 行と、内装の見本画像 12 枚。部屋モードに触れている Playwright のテストは 7 ファイル。

## 5. 寸法と家具を隠す範囲を外した（2026-12-03）

機能としてあっても、利用者が使いこなせないため外した。

### 取り出すとき

- 外す直前のコードは、Git のタグ `scale-mask-last`（コミット `346aa26`）に残す
- 部屋モードと同じく、コメントアウトや別のフォルダへの移動はしていない

### 一緒になくなったもの

- **奥行きに足元を合わせる置き方。** 寸法の線を引いたときだけ使っていたもの。線を引いていない背景では、もともと使っていない
- 新しく置いた家具を、動かすまで写真の物の手前に描く仕組み（隠す範囲があるときだけ意味があった）
- 写真の解析の進み具合の表示（寸法の画面の中にだけ出していた）

### 残したもの

- 写真の解析（画角・床の傾き・奥行き・撮った高さ）。家具は、解析した撮った高さ・傾き・画角で作った床の面に置く

### 端末に残っている前の版のデータ

- 保存した寸法の線と奥行きの直し方は、読み込まずに無視する（書き直しもしない）
- 隠す範囲の塗った形（IndexedDB の `mask`）は、読み込まない。背景を消すときだけ一緒に消す。複製するときは写さない
