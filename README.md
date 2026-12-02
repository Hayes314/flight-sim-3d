# 全 3D 透視體感飛行模擬駕駛

**Live Demo:** https://hayes314.github.io/flight-sim-3d/  
**Repository:** https://github.com/Hayes314/flight-sim-3d

可直接部署到 GitHub Pages 的靜態 3D 飛行模擬器。原本的單一 HTML 已拆成 HTML、CSS 與 ES Modules；遊戲玩法、視覺設計、HUD 與感測器輸入正負號皆沿用原版。

姿態流程已重新整理成**單一變數**：`真實傾角 → sim.pitch / sim.roll → 飛行模型 → 相機 → HUD`。預設開啟 1:1 對位模式，讓真實傾斜、機體傾斜與畫面傾斜使用同一個數值。

## 功能

- **三種視角**：第一人稱 HUD、第三人稱後方、第三人稱正面。
- **完整飛行物理**：起飛滾行、抬輪、爬升、轉彎、失速、G 力、進場、落地彈跳、重著陸、碰撞與爆炸粒子。
- **兩種起始模式**：跑道起飛（09R）與 1,600 m 最終進場。
- **體感操縱**：DeviceMotion 重力向量 + DeviceOrientation 備援；可自動採樣 8 幀校準水平零點，也可手動重新校準。
- **控制項**：油門拖曳、HUD 虛擬搖桿、鍵盤、桌面 Pitch/Roll 滑桿、起落架、襟翼、煞車。
- **設定**：1:1 對位模式（預設開啟）、直/橫屏握持模式、反轉軸；關閉對位模式後可使用 Expo/線性曲線、雙軸靈敏度、死區與舊版平滑手感。設定可儲存到 `localStorage` 或回復預設。
- **遙測與事件紀錄**：空速、高度、Pitch/AoA、Roll/HDG、零點、即時對位傾角、VSI、最近障礙物距離，以及可清除的事件黑盒子；另外提供「真實 / 機體 / 畫面 Roll」三數值對位檢查。
- **世界**：跑道、跑道燈、防風林、塔台、機庫、民宅、高樓、遠山。
- **響應式版面**：窄螢幕自動改為單欄。

## 檔案結構

```
flight-sim-3d/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── main.js        # 入口：事件綁定、初始化、動畫迴圈
│   ├── state.js       # 共用 sim 狀態
│   ├── config.js      # 預設值、localStorage 讀寫
│   ├── dom.js         # DOM/canvas 參照
│   ├── world.js       # 跑道、建築、樹木、山脈生成
│   ├── sensors.js     # DeviceMotion/Orientation、自動與手動校準
│   ├── attitude.js    # 單一姿態來源：校準、1:1 直接對位
│   ├── physics.js     # 飛行物理、碰撞、起飛/進場重置、事故
│   ├── renderer.js    # 3D 投影、場景、飛機與 HUD 繪製
│   ├── ui.js          # 遙測、油門、事件紀錄、設定 UI
│   └── utils.js       # 角度與失速速度共用計算
├── tests/
│   └── alignment.test.mjs
├── package.json
├── .nojekyll
└── README.md
```

所有路徑都是相對路徑（`./css/...`、`./js/...`），可直接放在 GitHub Pages 的專案子路徑下。

## 本機執行

ES Modules 需要 HTTP，不能直接用 `file://` 雙擊開啟。於專案資料夾執行：

```bash
cd flight-sim-3d
python3 -m http.server 8080
# 或 npm start
```

然後打開：

```
http://localhost:8080/
```

執行姿態對位單元測試：

```bash
npm test
```

## 操作

| 操作 | 功能 |
| --- | --- |
| 拖曳油門軌道 | 調整推力 |
| 拖曳 HUD 畫面 | 虛擬搖桿（Pitch / Roll） |
| 點擊視角按鈕 | FPV / 第三人稱後方 / 正面 |
| `W` `S` 或 `↑` `↓` | Pitch（拉高／推低） |
| `A` `D` 或 `←` `→` | Roll（左／右轉彎） |
| `Shift` / `Ctrl` | 增加／減少油門 |
| `Space`（按住） | 煞車 |
| 跑道起飛模式 | 重設至跑道頭，推油門至 95 kt 後拉桿起飛 |
| 進場降落模式 | 重設至 1,600 m 進場航道、590 ft |
| 起落架／襟翼／煞車 | 對應按鈕；地面不可收起落架 |
| 啟動並自動校準感測器 | 要求感測器權限並開始 8 幀零點採樣 |
| 重新校準零點 | 立即以目前姿態為零點並重新採樣 |
| 1:1 對位模式 | 預設開啟；真實／機體／畫面共用同一個 Roll / Pitch 變數 |
| 儲存／預設 | 儲存或重設裝置設定（`flight_sim_full3d_cfg_v6`） |

## 感測器、HTTPS 與 iOS

- 手機瀏覽器的動作／方向感測器通常需要 **HTTPS**（或 `localhost`）。用 LAN IP 的純 HTTP 網址開啟時可能無法取得資料，可改用 GitHub Pages、Cloudflare Tunnel 等 HTTPS 來源。
- iOS Safari 需在使用者手勢中呼叫 `DeviceMotionEvent.requestPermission()`；請按「啟動並自動校準感測器」再允許。若曾誤按拒絕，重新載入頁面後再授權。
- 沒有感測器或權限時，仍可用 HUD 拖曳、鍵盤與桌面 Pitch/Roll 滑桿完整遊玩。
- 校正：按下啟動後會採樣 8 幀；將裝置保持在你想要的水平姿態。飛行中按「重新校準零點」可重設。

### 1:1 對位模式（預設）

此模式把流程縮成一個變數：

```
校準後感測器傾角
        ↓
sim.pitch / sim.roll       ← 唯一姿態變數
        ├── 飛行模型（轉彎率、G 力、失速、離地判定）
        ├── 相機（FPV / 後方 / 正面都直接使用 sim.roll、sim.pitch）
        └── HUD（Pitch / Roll / 對位檢查）
```

- 校準後的真實傾角直接寫入 `sim.pitch` / `sim.roll`，不再另外產生 `targetRoll`、`filteredRoll` 或相機專用的 0.25x 滾轉。
- 三個視角的相機都使用同一個 `sim.roll`；第三人稱視角中相機會跟著機身滾轉，因此機身在畫面中保持水平、由地平線表示實際傾斜。
- 靈敏度、Expo 曲線、死區、舊版平滑在對位模式下不會套用，避免把真實角度縮放成不同數值。
- 反轉 Pitch / Roll 仍可使用；它會讓機體與畫面一起反向，屬於刻意的使用者設定。
- 遙測卡最下方會顯示 `真實 / 機體 / 畫面 Roll`；三個數值應一致（反轉或手動舵面輸入時除外）。

關閉對位模式後，才會恢復原本的靈敏度、曲線、死區、平滑與第三人稱局部滾轉運鏡。

### 左右方向修正

世界→相機的 Roll 旋轉方向已修正，並進一步統一變數：

- 正 Roll（右滾、右轉）→ 地平線右端升高、左端降低。
- 負 Roll（左滾、左轉）→ 地平線左端升高、右端降低。
- 感測器到 `sim.roll` 為 1:1，不再經過會改變角度的靈敏度或相機倍率。

## GitHub Pages 部署

1. 將整個 `flight-sim-3d` 資料夾內容推送到 GitHub repository（可以是 repo 根目錄，或放在 `docs/` 等資料夾）。
2. 到 repository 的 **Settings → Pages**。
3. Source 選擇 **Deploy from a branch**，選擇要發布的分支與資料夾（`/` 或 `/docs`），儲存。
4. 等待 Pages 建置完成，開啟 `https://<你的帳號>.github.io/<repo>/`。

`.nojekyll` 已包含在內，避免 Jekyll 處理靜態檔案；本專案不需要任何建置步驟或伺服器端程式。
