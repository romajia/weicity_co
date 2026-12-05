/**
 * Firebase Realtime Database 連線設定檔（適用 Spark 免費方案）
 *
 * 使用說明：
 * 1. 當 databaseURL 為空字串 "" 時，系統會自動啟用「零設定本機多人預覽模式」
 *    （透過 localStorage + BroadcastChannel，同瀏覽器開兩個分頁就能即時雙人同屏互動）。
 * 2. 若要啟用跨裝置、跨網路雲端多人即時連線，請依照根目錄 FIREBASE_SETUP.md
 *    填入您的 Firebase 專案設定值即可立即切換為雲端 WebSocket 即時同步。
 */

export const firebaseConfig = {
  apiKey: '',
  authDomain: 'weicity-virtual-office.firebaseapp.com',
  databaseURL: 'https://weicity-virtual-office-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'weicity-virtual-office',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

export function getNormalizedDatabaseURL() {
  return (firebaseConfig.databaseURL || '').trim().replace(/\/+$/, '');
}

export function isFirebaseConfigured() {
  const url = getNormalizedDatabaseURL();
  return Boolean(
    url &&
    url.startsWith('https://') &&
    (url.includes('.firebasedatabase.app') || url.includes('.firebaseio.com')) &&
    !url.includes('YOUR_PROJECT')
  );
}

/**
 * 檢查 Firebase 設定狀態，回傳可讀診斷資訊（方便排查缺漏欄位）
 */
export function getFirebaseConfigDiagnostics() {
  const url = getNormalizedDatabaseURL();
  const projectId = (firebaseConfig.projectId || '').trim();
  const apiKey = (firebaseConfig.apiKey || '').trim();

  if (!apiKey && !url && !projectId) {
    return {
      configured: false,
      partial: false,
      reason: 'src/config/firebaseConfig.js 尚未填入任何 Firebase 專案設定，目前使用本機雙分頁預覽模式。',
    };
  }
  if (!url || url.includes('YOUR_PROJECT')) {
    return {
      configured: false,
      partial: true,
      reason: 'firebaseConfig.js 缺少 databaseURL（請到 Firebase Console → Realtime Database 複製資料庫網址填入）。',
    };
  }
  if (!url.startsWith('https://') || (!url.includes('.firebasedatabase.app') && !url.includes('.firebaseio.com'))) {
    return {
      configured: false,
      partial: true,
      reason: 'firebaseConfig.js 的 databaseURL 格式不正確（應為 https://...firebasedatabase.app 或 .firebaseio.com）。',
    };
  }
  return { configured: true, partial: false, reason: '' };
}
