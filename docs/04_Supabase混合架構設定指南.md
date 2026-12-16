# ☁️ Supabase 混合架構設定指南 (Hybrid Cloud + Offline Setup)

> **Designed & Built by 温采穎 & 蔡懷萱**  
> 本專案已升級為 **「Supabase 雲端資料庫 ＋ 本機 IndexedDB 雙軌混合架構」**。

---

## 一、 混合架構資料分工一覽

| 資料類型 | 儲存位置 | 說明 |
| :--- | :--- | :--- |
| **用戶回饋與每月報表** | ☁️ Supabase (`feedbacks`) ＋ 💾 本機備份 | 所有用戶送出的回饋即時集中至雲端，管理員登入即可查看與匯出 CSV/Excel |
| **帳號、播放器名稱、主題、自訂按鍵與快捷鍵** | ☁️ Supabase (`profiles`) ＋ 💾 LocalStorage | 換電腦、換手機登入帳號即自動還原所有個人化設定 |
| **YouTube 歌單、歌詞、播放次數統計** | ☁️ Supabase (`cloud_songs`, `cloud_playlists`) ＋ 💾 IndexedDB | 跨裝置登入皆可直接播放 YouTube 歌曲並同步歌詞與聆聽報告 |
| **本機 MP3 音檔本體** | 💾 本機 IndexedDB（不上傳雲端） | 節省雲端容量、零版權風險、斷網離線依然流暢播放；他機顯示 `💾 僅原裝置` |

---

## 二、 5 分鐘啟用步驟

### 步驟 1：建立免費 Supabase 專案
1. 前往 [https://supabase.com](https://supabase.com) 並使用 GitHub 帳號登入。
2. 點擊 **New project**，填入專案名稱（例如 `vinyl-music-player`）、設定資料庫密碼、區域選擇 `Northeast Asia (Tokyo)` 或 `Southeast Asia (Singapore)`。
3. 等待約 1～2 分鐘建立完成。

### 步驟 2：一鍵建立資料表與安全權限 (RLS)
1. 在 Supabase 左側選單點選 **SQL Editor** ➡️ **New query**。
2. 打開本專案的 [`supabase/schema.sql`](../supabase/schema.sql)，全選複製內容貼進編輯區。
3. 點擊右下角 **Run** 執行，看到 `Success. No rows returned` 即代表 4 張資料表與安全規則全數建置完成！

### 步驟 3：取得 API 金鑰並填入環境變數
1. 在 Supabase 左側選單點選 **Project Settings (齒輪)** ➡️ **API**。
2. 複製這兩個值：
   * **Project URL**（例如 `https://xxxxxx.supabase.co`）
   * **anon public** key
3. **本機開發設定**：在專案根目錄將 `.env.example` 複製並改名為 `.env`，填入上述兩個值：
   ```env
   VITE_SUPABASE_URL=https://你的專案ID.supabase.co
   VITE_SUPABASE_ANON_KEY=你的anon_public_key
   ```
4. **Vercel 線上網站設定**：
   * 登入 [Vercel](https://vercel.com) ➡️ 進入您的 `vinyl-music-player` 專案 ➡️ **Settings** ➡️ **Environment Variables**。
   * 新增 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_ANON_KEY`，按 **Save** 後重新部署（Redeploy）即可上線！

### 步驟 4：將您與朋友設為「雲端管理員 (Admin)」
1. 打開播放器，點擊左上角 **「☁️ 登入雲端同步」**，由您與朋友各自註冊／登入自己的帳號。
2. 回到 Supabase 的 **SQL Editor**，執行以下指令（換成您與朋友的 Email）：
   ```sql
   update public.profiles
   set role = 'admin'
   where email in ('你的Email@example.com', '朋友的Email@example.com');
   ```
3. 重新整理播放器頁面，您和朋友的帳號徽章就會變成 **`👑 雲端管理員`**，點開 **「💬 用戶回饋」** 無需密碼即可自動檢視全球用戶送出的所有回饋並匯出月報表！

---

## 三、 常見問題

* **Q：如果我還沒設定 Supabase 金鑰，網站會壞掉嗎？**  
  不會！系統具備優雅降級機制，未設定金鑰時會自動以「純本機離線模式」正常運作，並維持本機密碼 `0903` 管理後台。
* **Q：聽說 Supabase 免費版 7 天沒用會休眠怎麼辦？**  
  若連續 7 天完全沒有任何人造訪網站，Supabase 會暫停專案（資料不會遺失），只需登入 Supabase Dashboard 按一下 **Restore project** 即可在 1 分鐘內恢復。
