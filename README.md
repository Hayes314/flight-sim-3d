# 全 3D 透視體感飛行模擬駕駛

**Live Demo:** https://hayes314.github.io/flight-sim-3d/  
**Repository:** https://github.com/Hayes314/flight-sim-3d

可直接部署到 GitHub Pages 的靜態 3D 飛行模擬器。原本的單一 HTML 已拆成 HTML、CSS 與 ES Modules；遊戲玩法、視覺設計、HUD 與感測器輸入正負號皆沿用原版，並修正了世界→相機的 Roll 投影方向，讓畫面滾轉方向與機身一致。

## 功能

- **三種視角**：第一人稱 HUD、第三人稱後方、第三人稱正面。
- **完整飛行物理**：起飛滾行、抬輪、爬升、轉彎、失速、G 力、進場、落地彈跳、重著陸、碰撞與爆炸粒子。
- **兩種起始模式**：跑道起飛（09R）與 1,600 m 最終進場。
- **體感操縱**：DeviceMotion 重力向量 + DeviceOrientation 備援；可自動採樣 8 幀校準水平零點，也可手動重新校準。
- **控制項**：油門拖曳、HUD 虛擬搖桿、鍵盤、桌面 Pitch/Roll 滑桿、起落架、襟翼、煞車。
- **設定**：直/橫屏握持模式、Expo/線性曲線、雙軸靈敏度、死區、平滑濾波、反轉軸；可儲存到 `localStorage` 或回復預設。
- **遙測與事件紀錄**：空速、高度、Pitch/AoA、Roll/HDG、零點、原始重力傾角、VSI、最近障礙物距離，以及可清除的事件黑盒子。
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
│   ├── physics.js     # 飛行物理、碰撞、起飛/進場重置、事故
│   ├── renderer.js    # 3D 投影、場景、飛機與 HUD 繪製
│   ├── ui.js          # 遙測、油門、事件紀錄、設定 UI
│   └── utils.js       # 角度與失速速度共用計算
├── .nojekyll
└── README.md
```

所有路徑都是相對路徑（`./css/...`、`./js/...`），可直接放在 GitHub Pages 的專案子路徑下。

## 本機執行

ES Modules 需要 HTTP，不能直接用 `file://` 雙擊開啟。於專案資料夾執行：

```bash
cd flight-sim-3d
python3 -m http.server 8080
```

然後打開：

```
http://localhost:8080/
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
| 儲存／預設 | 儲存或重設裝置設定（`flight_sim_full3d_cfg_v6`） |

## 感測器、HTTPS 與 iOS

- 手機瀏覽器的動作／方向感測器通常需要 **HTTPS**（或 `localhost`）。用 LAN IP 的純 HTTP 網址開啟時可能無法取得資料，可改用 GitHub Pages、Cloudflare Tunnel 等 HTTPS 來源。
- iOS Safari 需在使用者手勢中呼叫 `DeviceMotionEvent.requestPermission()`；請按「啟動並自動校準感測器」再允許。若曾誤按拒絕，重新載入頁面後再授權。
- 沒有感測器或權限時，仍可用 HUD 拖曳、鍵盤與桌面 Pitch/Roll 滑桿完整遊玩。
- 校正：按下啟動後會採樣 8 幀；將裝置保持在你想要的水平姿態。飛行中按「重新校準零點」可重設。
- 感測器輸入正負號保持原版；修正的是 3D 相機的 Roll 投影。當飛機向左滾轉（手機右側抬高）時，畫面地平線會呈現左高右低，與真實座機視角一致。

### 左右方向修正（2026-12-02）

原始投影在套用相機 Roll 時使用了反向旋轉，導致「機身向左滾轉、畫面卻像向右滾轉」的顛倒感。現已改為：

- 正 Roll（右滾、右轉）→ 地平線右端升高、左端降低。
- 負 Roll（左滾、左轉）→ 地平線左端升高、右端降低。
- 偏航、俯仰與感測器輸入方向均未改動。

## GitHub Pages 部署

1. 將整個 `flight-sim-3d` 資料夾內容推送到 GitHub repository（可以是 repo 根目錄，或放在 `docs/` 等資料夾）。
2. 到 repository 的 **Settings → Pages**。
3. Source 選擇 **Deploy from a branch**，選擇要發布的分支與資料夾（`/` 或 `/docs`），儲存。
4. 等待 Pages 建置完成，開啟 `https://<你的帳號>.github.io/<repo>/`。

`.nojekyll` 已包含在內，避免 Jekyll 處理靜態檔案；本專案不需要任何建置步驟或伺服器端程式。
