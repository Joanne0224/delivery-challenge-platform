# 每週備份到 Google 雲端

每週一早上 5 點左右，Google 會自動到網站抓一份備份，存進你的 Google 雲端資料夾，檔名像 `外送王備份_2026-11-30.json`。內容有名單（含電話）、回報、工時、設定、公告。

- 時間選 5 點，是因為 Uber 週在週一 04:00 結算，這樣備份裡會有剛結算完的整週資料。
- 網站管理頁也有「⬇️ 立即下載備份」，想要時隨時可以按。
- 備份檔有學員電話，只放在你自己的雲端資料夾，不要分享出去。

## 一、建立 Apps Script（做一次就好）

1. 用你的 Google 帳號打開 https://script.google.com ，按左上角「新專案」。
2. 左上角「未命名的專案」點一下，改名成「外送王每週備份」。
3. 把編輯區原本的內容全部刪掉，貼上下面整段程式碼，按上方的儲存（磁碟片圖示）。

```javascript
// 外送王每週備份：每週一早上 5 點抓網站的備份，存進 Google 雲端資料夾
const BACKUP_URL = 'https://你的網址/api/backup';
const FOLDER_ID = '你的雲端資料夾 ID';

function backupNow() {
  const key = PropertiesService.getScriptProperties().getProperty('BACKUP_KEY');
  if (!key) throw new Error('還沒設定 BACKUP_KEY：左邊齒輪「專案設定」→ 最下面「指令碼屬性」');
  const res = UrlFetchApp.fetch(BACKUP_URL, {
    headers: { Authorization: 'Bearer ' + key },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    throw new Error('備份失敗（' + res.getResponseCode() + '）：' + res.getContentText().slice(0, 200));
  }
  const date = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd');
  const file = DriveApp.getFolderById(FOLDER_ID).createFile(
    Utilities.newBlob(res.getContent(), 'application/json', '外送王備份_' + date + '.json')
  );
  console.log('已備份：' + file.getName());
}

// 設定每週一早上 5 點（台北時間）自動備份；按一次就好，重按也只會留一個排程
function setupWeeklyTrigger() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'backupNow')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backupNow')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.MONDAY)
    .atHour(5)
    .inTimezone('Asia/Taipei')
    .create();
  console.log('已設定：每週一 05:00–06:00 之間自動備份');
}
```

## 二、填入密鑰

密鑰就是 Vercel 裡的 `CRON_SECRET`（上線時填過的那串）。

1. 到 Vercel → 你的專案 → **Settings** → 左邊 **Environment Variables**，找到 `CRON_SECRET`，按旁邊的眼睛圖示顯示，複製那串字。
2. 回到 Apps Script，按左邊的齒輪「**專案設定**」，拉到最下面「**指令碼屬性**」，按「**新增指令碼屬性**」。
3. 「屬性」填 `BACKUP_KEY`，「值」貼上剛剛複製的那串，按「**儲存指令碼屬性**」。

（密鑰放在這裡，不寫在程式碼裡，別人看到程式碼也拿不到。）

## 三、先手動備份一次，順便授權

1. 按左邊的「< >」回到程式碼。
2. 上方工具列的函式下拉選單選 **backupNow**，按「**執行**」。
3. 第一次會跳出「需要授權」：按「審查權限」→ 選你的帳號 →（如果出現「Google 尚未驗證這個應用程式」，按「進階」→「前往外送王每週備份（不安全）」，這是你自己寫的程式，沒問題）→「允許」。
4. 下方「執行記錄」出現「已備份：外送王備份_日期.json」就成功了，到雲端資料夾看看有沒有那個檔案。

## 四、設定每週自動跑

1. 函式下拉選單改選 **setupWeeklyTrigger**，按「**執行**」。
2. 執行記錄出現「已設定：每週一 05:00–06:00 之間自動備份」就好了。
3. 想確認的話：左邊的鬧鐘圖示「**觸發條件**」裡會有一筆 backupNow、每週一。

## 之後

- 失敗時 Google 會寄信到你的 Gmail（標題有「Apps Script」），照信裡的錯誤訊息找開發者處理。
- 網站管理紀錄會記一筆「系統（每週自動備份）」，可以看到每週有沒有跑。
- 想停掉：到「觸發條件」把那一筆刪掉。
