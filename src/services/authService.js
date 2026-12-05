/**
 * 管理員驗證與帳號管理服務
 * - 採用 Web Crypto API 加鹽 SHA-256 雜湊（絕不以明文儲存任何密碼）
 * - 登入工作階段僅存於 sessionStorage，關閉分頁即自動登出
 */

const ADMIN_SESSION_KEY = 'weicity_admin_session_v1';

// 預設最高權限管理員（密碼已預先加鹽 SHA-256 雜湊，程式碼不含明文密碼）
export const DEFAULT_ADMIN_SEED = {
  admin: {
    username: 'admin',
    role: 'superadmin',
    salt: 'weicity_salt_2026_v1',
    hash: '368e32107a89cf7ce61eb83ec8889cf206c3ea3f05357259963d3550d0db107a',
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
    if (!table || Object.keys(table).length === 0) {
      return { ...DEFAULT_ADMIN_SEED };
    }
    return table;
  }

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
    const computed = await hashPassword(password, record.salt);
    if (computed !== record.hash) {
      return { ok: false, error: '帳號或密碼錯誤。' };
    }
    const session = {
      username: record.username,
      role: record.role || 'admin',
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

  async addAdmin(username, password) {
    const session = this.getSession();
    if (!session || session.role !== 'superadmin') {
      return { ok: false, error: '僅最高權限管理員可新增帳號。' };
    }
    const cleanUser = (username || '').trim().toLowerCase();
    if (!/^[a-z0-9_-]{3,20}$/.test(cleanUser)) {
      return { ok: false, error: '帳號須為 3~20 碼英數字、底線或連字號。' };
    }
    if (!password || password.length < 6) {
      return { ok: false, error: '密碼長度至少需 6 個字元。' };
    }
    const table = await this.getAdminTable();
    if (table[cleanUser]) {
      return { ok: false, error: '該管理員帳號已存在。' };
    }
    const salt = generateSalt(16);
    const hash = await hashPassword(password, salt);
    table[cleanUser] = {
      username: cleanUser,
      role: 'admin',
      salt,
      hash,
      createdAt: Date.now(),
    };
    await this.sync.saveAdmins(table);
    return { ok: true };
  }

  async removeAdmin(username) {
    const session = this.getSession();
    if (!session || session.role !== 'superadmin') {
      return { ok: false, error: '僅最高權限管理員可刪除帳號。' };
    }
    const cleanUser = (username || '').trim().toLowerCase();
    if (cleanUser === session.username) {
      return { ok: false, error: '無法刪除目前登入中的帳號。' };
    }
    const table = await this.getAdminTable();
    if (!table[cleanUser]) {
      return { ok: false, error: '找不到指定帳號。' };
    }
    if (table[cleanUser].role === 'superadmin') {
      return { ok: false, error: '無法刪除最高權限管理員。' };
    }
    delete table[cleanUser];
    await this.sync.saveAdmins(table);
    return { ok: true };
  }
}
