/**
 * 身分驗證與帳號安全服務 (AuthService)
 * - 採用 Web Crypto API 加鹽 SHA-256 雜湊（程式碼與雲端資料庫皆不儲存明文密碼）
 * - 同時支援：
 *   1. 開始畫面「🔐 BOSS／員工登入」（需帳號＋密碼驗證）
 *   2. 右上角「⚙️ 管理員安全後台」（僅限 superadmin / admin / boss 進入，一般員工不可進入後台）
 */

const ADMIN_SESSION_KEY = 'weicity_admin_session_v1';

// 預設系統管理員、兩位創辦人 BOSS 與暫時員工測試帳號（皆以加鹽 SHA-256 雜湊儲存）
export const DEFAULT_ADMIN_SEED = {
  admin: {
    username: 'admin',
    role: 'superadmin',
    jobTitle: '最高管理員',
    salt: 'weicity_salt_2026_v1',
    hash: '368e32107a89cf7ce61eb83ec8889cf206c3ea3f05357259963d3550d0db107a',
    createdAt: 1735689600000,
  },
  maja: {
    username: 'maja',
    role: 'boss',
    jobTitle: '創辦人 BOSS',
    salt: 'weicity_member_salt_2026',
    hash: 'e54fb251f1e90bea6a22a111693a47e43a016a96844b42b9e96c876fbb430fd9',
    createdAt: 1735689600000,
  },
  ezlife: {
    username: 'ezlife',
    role: 'boss',
    jobTitle: '共同創辦人 BOSS',
    salt: 'weicity_member_salt_2026',
    hash: '23a6c2f68bdf2731c19e9f9cd45abc3491898383b7f79b299fb5c5f9f29ec5ae',
    createdAt: 1735689600000,
  },
  staff01: {
    username: 'staff01',
    role: 'staff',
    jobTitle: '專案經理 PM',
    salt: 'weicity_member_salt_2026',
    hash: 'da147054da67dc45a6f881698ebf21cadd6e92c9672d863c4901edae6c33bd42',
    createdAt: 1735689600000,
  },
  staff02: {
    username: 'staff02',
    role: 'staff',
    jobTitle: 'UI/UX 設計師',
    salt: 'weicity_member_salt_2026',
    hash: 'da147054da67dc45a6f881698ebf21cadd6e92c9672d863c4901edae6c33bd42',
    createdAt: 1735689600000,
  },
  staff03: {
    username: 'staff03',
    role: 'staff',
    jobTitle: '全端工程師',
    salt: 'weicity_member_salt_2026',
    hash: 'da147054da67dc45a6f881698ebf21cadd6e92c9672d863c4901edae6c33bd42',
    createdAt: 1735689600000,
  },
};

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateSalt(length = 16) {
  const arr = new Uint8Array(length);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

// 純 JS SHA-256 備援（僅在非安全 Origin 無法使用 crypto.subtle 時啟用）
function sha256Fallback(message) {
  const bytes = new TextEncoder().encode(message);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = (((bytes.length + 9 + 63) >> 6) << 6);
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) W[i] = dv.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H).map((x) => x.toString(16).padStart(8, '0')).join('');
}

export async function hashPassword(password, salt) {
  const payload = `${salt}:${password}`;
  if (window.crypto && window.crypto.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const buffer = await window.crypto.subtle.digest('SHA-256', encoded);
    return bytesToHex(new Uint8Array(buffer));
  }
  return sha256Fallback(payload);
}

export class AuthService {
  constructor(syncService) {
    this.sync = syncService;
  }

  getSession() {
    try {
      const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  logout() {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
  }

  async getAdminTable() {
    const table = await this.sync.getAdmins();
    // 將預設種子與雲端帳號表合併，確保預設 BOSS／員工帳號立即可用且支援雲端改密覆寫
    return { ...DEFAULT_ADMIN_SEED, ...(table || {}) };
  }

  /**
   * 開始畫面「🔐 BOSS／員工登入」帳密驗證
   */
  async loginMember(username, password, customJobTitle = '') {
    const cleanUser = (username || '').trim().toLowerCase();
    if (!cleanUser || !password) {
      return { ok: false, error: '請輸入完整的 BOSS／員工帳號與密碼！' };
    }
    const table = await this.getAdminTable();
    const record = table[cleanUser];
    if (!record || !record.salt || !record.hash) {
      return { ok: false, error: '帳號或密碼錯誤，請重新確認！' };
    }
    const computed = await hashPassword(password, record.salt);
    if (computed !== record.hash) {
      return { ok: false, error: '帳號或密碼錯誤，請重新確認！' };
    }

    const isBoss = record.role === 'boss';
    const resolvedTitle = isBoss
      ? (record.jobTitle || '創辦人 BOSS')
      : (customJobTitle && customJobTitle !== '自動依帳號職稱'
          ? customJobTitle
          : (record.jobTitle || '團隊同仁'));

    return {
      ok: true,
      member: {
        username: record.username,
        accountRole: record.role,
        jobTitle: resolvedTitle,
      },
    };
  }

  /**
   * 右上角「⚙️ 管理員安全後台」登入驗證（僅限 superadmin / admin / boss）
   */
  async login(username, password) {
    const cleanUser = (username || '').trim().toLowerCase();
    if (!cleanUser || !password) {
      return { ok: false, error: '請輸入完整的帳號與密碼。' };
    }
    const table = await this.getAdminTable();
    const record = table[cleanUser];
    if (!record || !record.salt || !record.hash) {
      return { ok: false, error: '帳號或密碼錯誤。' };
    }
    if (record.role === 'staff') {
      return { ok: false, error: '一般員工帳號僅供進入辦公室，無管理後台權限。' };
    }
    const computed = await hashPassword(password, record.salt);
    if (computed !== record.hash) {
      return { ok: false, error: '帳號或密碼錯誤。' };
    }
    const session = {
      username: record.username,
      role: record.role === 'boss' ? 'superadmin' : (record.role || 'admin'),
      loginAt: Date.now(),
    };
    sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
    return { ok: true, session };
  }

  async changePassword(oldPassword, newPassword) {
    const session = this.getSession();
    if (!session) return { ok: false, error: '尚未登入管理員帳號。' };
    if (!newPassword || newPassword.length < 6) {
      return { ok: false, error: '新密碼長度至少需 6 個字元。' };
    }
    const table = await this.getAdminTable();
    const record = table[session.username];
    if (!record) return { ok: false, error: '找不到目前管理員帳號。' };

    const checkHash = await hashPassword(oldPassword, record.salt);
    if (checkHash !== record.hash) {
      return { ok: false, error: '目前密碼不正確。' };
    }

    const newSalt = generateSalt(16);
    const newHash = await hashPassword(newPassword, newSalt);
    table[session.username] = {
      ...record,
      salt: newSalt,
      hash: newHash,
      updatedAt: Date.now(),
    };
    await this.sync.saveAdmins(table);
    return { ok: true };
  }

  async upsertAccount(username, password, roleType = 'staff', jobTitle = '團隊同仁') {
    const session = this.getSession();
    if (!session || session.role !== 'superadmin') {
      return { ok: false, error: '僅最高權限管理員或 BOSS 可新增／重設帳號。' };
    }
    const cleanUser = (username || '').trim().toLowerCase();
    if (!/^[a-z0-9_-]{2,20}$/.test(cleanUser)) {
      return { ok: false, error: '帳號須為 2~20 碼英數字、底線或連字號。' };
    }
    if (!password || password.length < 6) {
      return { ok: false, error: '密碼長度至少需 6 個字元。' };
    }
    const table = await this.getAdminTable();
    const salt = generateSalt(16);
    const hash = await hashPassword(password, salt);
    const validRole = ['boss', 'admin', 'staff'].includes(roleType) ? roleType : 'staff';
    table[cleanUser] = {
      username: cleanUser,
      role: cleanUser === 'admin' ? 'superadmin' : validRole,
      jobTitle: (jobTitle || (validRole === 'boss' ? '創辦人 BOSS' : '團隊同仁')).trim().slice(0, 20),
      salt,
      hash,
      createdAt: table[cleanUser]?.createdAt || Date.now(),
      updatedAt: Date.now(),
    };
    await this.sync.saveAdmins(table);
    return { ok: true };
  }

  async addAdmin(username, password, roleType = 'staff', jobTitle = '團隊同仁') {
    return this.upsertAccount(username, password, roleType, jobTitle);
  }

  async deleteAdmin(username) {
    const session = this.getSession();
    if (!session || session.role !== 'superadmin') {
      return { ok: false, error: '僅最高權限管理員或 BOSS 可刪除帳號。' };
    }
    const cleanUser = (username || '').trim().toLowerCase();
    if (cleanUser === 'admin' || cleanUser === 'maja' || cleanUser === 'ezlife') {
      return { ok: false, error: '核心創辦人與最高管理員帳號不可刪除（可直接重設密碼）。' };
    }
    const table = await this.getAdminTable();
    delete table[cleanUser];
    await this.sync.saveAdmins(table);
    return { ok: true };
  }
}
