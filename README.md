# かえりみちクエスト ⚔️🏠
**最寄駅から自宅までをリアルな地図で歩いて帰るレトロ風RPG**

## 主な機能
- **リアル地図＆実ルート歩行**: 出発地（最寄駅）と目的地（自宅・ランドマーク）を入力すると、実際の歩行ルートを生成します。
  - **OpenStreetMap モード（標準）**: APIキー不要・無料で今すぐ遊べます（Nominatim + OSRM利用）。
  - **Google Maps モード**: Google Maps APIキーを入力するだけで本物のGoogleマップ＋Directions APIルートに切り替え可能です。
- **2つの移動スタイル**:
  - 🏠 **家の中で遊ぶ**: 「👣 ルートを すすむ」ボタンで自分のペースで歩行。
  - 📡 **外を歩いて遊ぶ**: 画面右上の「GPS連動: ON」にすると、実際の歩行に合わせてルート上を進みます。
- **本格レトロRPG要素**:
  - ターン制コマンドバトル（たたかう / とくぎ / どうぐ / にげる）
  - ドット絵モンスター（終電スライム、夜道コウモリ、酔っ払いゴブリン、踏切ゴーレム、自宅前ボス「寝落ち魔王」）
  - レベルアップ・装備ドロップ＆装備変更・自動セーブ
  - 道中イベント（コンビニ、赤信号、自販機、野良猫、落とし物）
  - Web Audio API によるチップチューンBGM＆効果音

---

## 遊び方（ブラウザ / スマホPWA）
ES Modules を使用しているため、ローカルサーバー経由で開いてください。

### PCで試す場合
PowerShell またはターミナルでプロジェクトフォルダを開き、以下を実行します：

```powershell
# Python が入っている場合
python -m http.server 8080
```
ブラウザで `http://localhost:8080` を開き、開発者ツール（F12）でスマホ表示に切り替えると快適です。

### スマホで遊ぶ場合（PWA）
1. 同じWi-Fi上のPCでサーバーを起動するか、GitHub Pages / Vercel / Cloudflare Pages などにこのフォルダをそのままアップロードします（※GPS連動をスマホで使う場合は HTTPS 環境が必要です）。
2. スマホの Safari（iOS）または Chrome（Android）で開き、「ホーム画面に追加」を選ぶとアプリのように全画面で起動できます。

---

## Google Maps API を使う方法
1. Google Cloud Console で **Maps JavaScript API** と **Directions API**（および住所検索用の **Geocoding API**）を有効化し、APIキーを取得します。
2. ゲームのタイトル画面で「地図モード」を **Google Maps (APIキー)** に切り替え、キーを入力して冒険を始めてください。

---

## Android / iOS のネイティブアプリ化（Capacitor）
将来的に Google Play や App Store 向けのアプリにしたい場合は、[Capacitor](https://capacitorjs.com/) でこのフォルダをそのままラップできます：

```bash
npm init -y
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/ios
npx cap init "かえりみちクエスト" "com.example.kaerimichi" --web-dir .
npx cap add android
npx cap add ios
npx cap sync
```
