/**
 * 高效三合一同步引擎 (StorageSyncService)
 * - 優化移動效能：移動時僅透過記憶體 BroadcastChannel 推播，避免頻繁同步寫入 localStorage 造成走路卡頓
 * - 聊天室升級為 3 區域頻道：office（辦公區）、meeting（會議室）、lounge（沙發區）並雙重即時同步＋持久化保留紀錄
 * - 支援後台多則公佈欄公告 CRUD（新增、修改、刪除、置頂）與網頁關閉後完整保存紀錄
 */

import {
  firebaseConfig,
  isFirebaseConfigured,
  getFirebaseConfigDiagnostics,
  getNormalizedDatabaseURL,
} from '../config/firebaseConfig.js';
import { DEFAULT_STAFF_ROSTER } from '../config/officeLayout.js';
import { getTodayDateKey } from './profileStore.js';
import { DEFAULT_ADMIN_SEED } from './authService.js';

const CHANNEL_NAME = 'weicity_office_sync_v2';
const LOCAL_SHARED_KEY = 'weicity_shared_state_v2';
const LOCAL_PRESENCE_KEY = 'weicity_presence_map_v2';
const LOCAL_CHAT_KEY = 'weicity_chat_log_v2';
const VISIT_RECORDED_SESSION_KEY = 'weicity_visit_recorded_v1';

export const CHAT_CHANNELS = ['office', 'meeting', 'lounge'];

const DEFAULT_SHARED_STATE = {
  announcements: [
    {
      id: 'ann-init-1',
      title: '歡迎來到 WEiCiTY_CO 虛擬辦公室',
      text: '每日上班記得點公佈欄報到打卡！週五下午 15:00 沙發區備有手沖咖啡與手作點心交流 ☕🍪',
      pinned: true,
      updatedAt: Date.now(),
      updatedBy: 'WEiCiTY_CO 團隊',
    },
    {
      id: 'ann-init-2',
      title: '空間禮儀與工讀生服務提醒',
      text: '桌上咖啡放超過 30 分鐘會由工讀生阿凱主動幫忙收去垃圾桶；訪客坐沙發區將由阿凱奉上茶點喔 ✨',
      pinned: false,
      updatedAt: Date.now() - 3600000,
      updatedBy: 'WEiCiTY_CO 團隊',
    },
  ],
  meetingLink: {
    url: 'https://meet.google.com/',
    label: 'Google Meet 團隊共享會議室',
  },
  whiteboard: [
    {
      id: 'note-init-1',
      text: '本週衝刺目標：完成官網視覺微調與跨裝置測試',
      author: '系統範例',
      color: 'amber',
      done: false,
      createdAt: Date.now() - 3600000,
    },
    {
      id: 'note-init-2',
      text: '週三 14:00 玻璃會議室同步設計系統元件庫',
      author: '系統範例',
      color: 'sage',
      done: false,
      createdAt: Date.now() - 1800000,
    },
  ],
  attendance: {},
  visitStats: {},
  staffRoster: DEFAULT_STAFF_ROSTER.map((r) => ({
    seatId: r.seatId,
    mode: r.mode,
    npcName: r.npcName,
    jobTitle: r.jobTitle,
    avatarId: r.avatarId,
    humanAccount: r.humanAccount || '',
  })),
  admins: DEFAULT_ADMIN_SEED,
};

function toArraySafe(val) {
  if (Array.isArray(val)) return val.filter((item) => item !== null && item !== undefined);
  if (val && typeof val === 'object') {
    return Object.values(val).filter((item) => item !== null && item !== undefined);
  }
  return null;
}

function sanitizeFirebaseValue(val) {
  if (val === undefined) return null;
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeFirebaseValue(item));
  }
  const out = {};
  Object.entries(val).forEach(([k, v]) => {
    if (v !== undefined) {
      out[k] = sanitizeFirebaseValue(v);
    }
  });
  return out;
}

function withTimeout(promise, ms, label) {
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label}逾時（>${Math.round(ms / 1000)}秒），請檢查 databaseURL、網路或 Firebase 規則`)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function normalizeAnnouncements(shared) {
  if (shared && Object.prototype.hasOwnProperty.call(shared, 'announcements')) {
    const arr = toArraySafe(shared.announcements);
    if (arr) return arr;
    return [];
  }
  if (shared?.announcement && shared.announcement.text) {
    return [
      {
        id: 'ann-migrated-1',
        title: '團隊公告',
        text: shared.announcement.text,
        pinned: true,
        updatedAt: shared.announcement.updatedAt || Date.now(),
        updatedBy: shared.announcement.updatedBy || 'admin',
      },
    ];
  }
  return structuredClone(DEFAULT_SHARED_STATE.announcements);
}

export class StorageSyncService {
  constructor(sessionId) {
    this.sessionId = sessionId;
    this.configDiagnostics = getFirebaseConfigDiagnostics();
    const isIsolatedLocalTest = typeof window !== 'undefined' &&
      (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
      new URLSearchParams(window.location.search).has('localtest');
    this.mode = (!isIsolatedLocalTest && isFirebaseConfigured()) ? 'firebase' : 'local';
    this.lastFirebaseError = this.configDiagnostics.partial ? this.configDiagnostics.reason : '';
    this.listeners = new Map();
    this.presenceMap = new Map();
    this.chatLogs = { office: [], meeting: [], lounge: [] };
    this.shared = structuredClone(DEFAULT_SHARED_STATE);

    this.myPresenceState = null;
    this.lastPresencePushAt = 0;
    this.pendingPresenceTimer = null;
    this.lastLocalDiskWriteAt = 0;

    this.fb = null;
    this.db = null;
    this.dbUrl = getNormalizedDatabaseURL();
    this.wsConnected = false;
    this.restReachable = false;
    this.restPollTimer = null;
    this._disconnectRegistered = false;
    this.isOfflinePaused = false;
    this.bgOfflineTimer = null;
    this.lowFreqTimer = null;
    this.connectedTime = Date.now();

    this.bc = null;
    this.heartbeatTimer = null;
    this._cleanedUp = false;
  }

  on(event, handler) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(handler);
    return () => this.listeners.get(event)?.delete(handler);
  }

  emit(event, payload) {
    const set = this.listeners.get(event);
    if (!set) return;
    set.forEach((fn) => {
      try {
        fn(payload);
      } catch (err) {
        console.error(`[StorageSync] handler error (${event}):`, err);
      }
    });
  }

  async init() {
    this.connectedTime = Date.now();

    // 無論雲端或本機模式皆啟用 BroadcastChannel，讓同瀏覽器雙分頁擁有 0ms 零延遲即時聊天與位置同步！
    if ('BroadcastChannel' in window && !this.bc) {
      try {
        this.bc = new BroadcastChannel(CHANNEL_NAME);
        this.bc.onmessage = (evt) => this._handleLocalMessage(evt.data);
      } catch {
        // 忽略極少數不支援環境
      }
    }

    if (this.mode === 'firebase') {
      try {
        await this._initFirebase();
        this.lastFirebaseError = '';
        this.emit('sync_status', { mode: this.mode, error: '' });
      } catch (err) {
        const msg = err?.message || String(err);
        this.lastFirebaseError = msg;
        console.error('[StorageSync] Firebase 初始化失敗，自動降級為本機多人同步模式：', err);
        this.mode = 'local';
        this._initLocal();
        this.emit('sync_status', { mode: this.mode, error: msg });
      }
    } else {
      if (this.configDiagnostics.partial) {
        console.warn('[StorageSync] Firebase 設定不完整：', this.configDiagnostics.reason);
      }
      this._initLocal();
      this.emit('sync_status', { mode: this.mode, error: this.lastFirebaseError });
    }

    window.addEventListener('beforeunload', () => this.cleanupOnExit());
    window.addEventListener('pagehide', () => this.cleanupOnExit());
    window.addEventListener('unload', () => this.cleanupOnExit());
  }

  // ==================== 本機 BroadcastChannel + localStorage 模式 ====================

  _initLocal() {
    this._loadLocalShared();
    this._loadLocalChat();
    this._syncLocalPresenceFromStorage();

    if ('BroadcastChannel' in window) {
      this.bc = new BroadcastChannel(CHANNEL_NAME);
      this.bc.onmessage = (evt) => this._handleLocalMessage(evt.data);
    }

    window.addEventListener('storage', (evt) => {
      if (evt.key === LOCAL_PRESENCE_KEY) {
        this._syncLocalPresenceFromStorage();
      } else if (evt.key === LOCAL_SHARED_KEY) {
        this._loadLocalShared();
        this.emit('shared', this.shared);
      } else if (evt.key === LOCAL_CHAT_KEY) {
        const prevCounts = {
          office: this.chatLogs.office.length,
          meeting: this.chatLogs.meeting.length,
          lounge: this.chatLogs.lounge.length,
        };
        this._loadLocalChat();
        CHAT_CHANNELS.forEach((ch) => {
          const msgs = this.chatLogs[ch] || [];
          this.emit('chat', { channel: ch, messages: [...msgs] });
          if (msgs.length > prevCounts[ch]) {
            const latest = msgs[msgs.length - 1];
            if (latest && latest.uid !== this.sessionId) {
              this.emit('chat_incoming', { channel: ch, message: latest });
            }
          }
        });
      }
    });

    // 低頻心跳（每 3 秒更新磁碟存在感與清理離線分頁，不阻塞平時走路幀率！）
    this.heartbeatTimer = setInterval(() => {
      if (document.hidden) return;
      if (this.myPresenceState) {
        this._writeLocalPresenceEntry(this.sessionId, {
          ...this.myPresenceState,
          ts: Date.now(),
        });
      }
      this._pruneStaleLocalPresence();
    }, 3000);

    this._postLocal({ type: 'presence_ping', from: this.sessionId });

    this.emit('shared', this.shared);
    this.emit('presence', this.getPresenceList());
    CHAT_CHANNELS.forEach((ch) => {
      this.emit('chat', { channel: ch, messages: [...(this.chatLogs[ch] || [])] });
    });
  }

  _postLocal(msg) {
    if (this.bc) {
      try {
        this.bc.postMessage(msg);
      } catch {
        // 忽略已關閉通道
      }
    }
  }

  _handleLocalMessage(data) {
    if (!data || data.from === this.sessionId) return;

    switch (data.type) {
      case 'presence_update': {
        this.presenceMap.set(data.from, data.payload);
        this.emit('presence', this.getPresenceList());
        break;
      }
      case 'presence_leave': {
        this.presenceMap.delete(data.from);
        this.emit('presence', this.getPresenceList());
        break;
      }
      case 'presence_ping': {
        if (this.myPresenceState) {
          this._postLocal({
            type: 'presence_update',
            from: this.sessionId,
            payload: { ...this.myPresenceState, ts: Date.now() },
          });
        }
        break;
      }
      case 'chat_msg': {
        const ch = CHAT_CHANNELS.includes(data.channel) ? data.channel : 'office';
        const msg = data.message;
        if (msg && !this.chatLogs[ch].some((m) => m.id === msg.id)) {
          this.chatLogs[ch].push(msg);
          if (this.chatLogs[ch].length > 80) this.chatLogs[ch].shift();
          this.emit('chat', { channel: ch, messages: [...this.chatLogs[ch]] });
          this.emit('chat_incoming', { channel: ch, message: msg });
        }
        break;
      }
      case 'interaction_event': {
        this.emit('interaction', data.event);
        break;
      }
      case 'shared_updated': {
        this._loadLocalShared();
        this.emit('shared', this.shared);
        break;
      }
      default:
        break;
    }
  }

  _loadLocalShared() {
    try {
      const raw = localStorage.getItem(LOCAL_SHARED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.shared = {
          ...structuredClone(DEFAULT_SHARED_STATE),
          ...parsed,
          announcements: normalizeAnnouncements(parsed),
          visitStats: parsed.visitStats && typeof parsed.visitStats === 'object' ? parsed.visitStats : {},
          staffRoster: Array.isArray(parsed.staffRoster) && parsed.staffRoster.length === DEFAULT_STAFF_ROSTER.length
            ? parsed.staffRoster
            : structuredClone(DEFAULT_SHARED_STATE.staffRoster),
          admins: parsed.admins && Object.keys(parsed.admins).length > 0
            ? parsed.admins
            : DEFAULT_ADMIN_SEED,
        };
      } else {
        localStorage.setItem(LOCAL_SHARED_KEY, JSON.stringify(this.shared));
      }
    } catch {
      this.shared = structuredClone(DEFAULT_SHARED_STATE);
    }
  }

  _saveLocalShared() {
    try {
      localStorage.setItem(LOCAL_SHARED_KEY, JSON.stringify(this.shared));
    } catch {
      // 忽略配額限制
    }
    this._postLocal({ type: 'shared_updated', from: this.sessionId });
    this.emit('shared', this.shared);
  }

  _loadLocalChat() {
    try {
      const raw = localStorage.getItem(LOCAL_CHAT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.chatLogs = {
          office: Array.isArray(parsed.office) ? parsed.office.slice(-80) : [],
          meeting: Array.isArray(parsed.meeting) ? parsed.meeting.slice(-80) : [],
          lounge: Array.isArray(parsed.lounge) ? parsed.lounge.slice(-80) : [],
        };
      }
    } catch {
      this.chatLogs = { office: [], meeting: [], lounge: [] };
    }
  }

  _saveLocalChat() {
    try {
      localStorage.setItem(LOCAL_CHAT_KEY, JSON.stringify(this.chatLogs));
    } catch {
      // 忽略配額限制
    }
  }

  _readLocalPresenceStorage() {
    try {
      const raw = localStorage.getItem(LOCAL_PRESENCE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  _writeLocalPresenceEntry(uid, entry) {
    const all = this._readLocalPresenceStorage();
    if (entry === null) {
      delete all[uid];
    } else {
      all[uid] = entry;
    }
    try {
      localStorage.setItem(LOCAL_PRESENCE_KEY, JSON.stringify(all));
    } catch {
      // 忽略例外
    }
  }

  _syncLocalPresenceFromStorage() {
    const now = Date.now();
    const all = this._readLocalPresenceStorage();
    let changed = false;
    let mapChanged = false;

    const validIds = new Set();
    Object.entries(all).forEach(([uid, item]) => {
      if (item && now - (item.ts || 0) < 9500) {
        validIds.add(uid);
        if (uid !== this.sessionId) {
          this.presenceMap.set(uid, item);
          mapChanged = true;
        }
      } else {
        delete all[uid];
        changed = true;
      }
    });

    for (const uid of this.presenceMap.keys()) {
      if (!validIds.has(uid) && uid !== this.sessionId) {
        this.presenceMap.delete(uid);
        mapChanged = true;
      }
    }

    if (changed) {
      try {
        localStorage.setItem(LOCAL_PRESENCE_KEY, JSON.stringify(all));
      } catch {
        // 忽略
      }
    }
    if (mapChanged) {
      this.emit('presence', this.getPresenceList());
    }
  }

  _pruneStaleLocalPresence() {
    this._syncLocalPresenceFromStorage();
  }

  // ==================== Firebase Realtime Database 雙引擎模式（WebSocket 即時推播 ＋ HTTPS REST 極速備援） ====================

  async _fetchJsonRest(subPath, options = {}, timeoutMs = 5500) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tid = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const sep = subPath.includes('?') ? '&' : '?';
      const url = `${this.dbUrl}/${subPath}${ options.method && options.method !== 'GET' ? '' : `${sep}_t=${Date.now()}` }`;
      const res = await fetch(url, {
        cache: 'no-store',
        ...options,
        signal: ctrl?.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      if (tid) clearTimeout(tid);
    }
  }

  _ingestSharedObject(data) {
    if (data && typeof data === 'object') {
      const rawRoster = toArraySafe(data.staffRoster);
      const rawWhiteboard = toArraySafe(data.whiteboard);
      this.shared = {
        ...structuredClone(DEFAULT_SHARED_STATE),
        ...data,
        announcements: normalizeAnnouncements(data),
        visitStats: data.visitStats && typeof data.visitStats === 'object' ? data.visitStats : {},
        staffRoster: rawRoster && rawRoster.length === DEFAULT_STAFF_ROSTER.length
          ? rawRoster
          : structuredClone(DEFAULT_SHARED_STATE.staffRoster),
        whiteboard: rawWhiteboard || [],
        admins: data.admins && Object.keys(data.admins).length > 0
          ? { ...DEFAULT_ADMIN_SEED, ...data.admins }
          : { ...DEFAULT_ADMIN_SEED },
      };
    }
    this.emit('shared', this.shared);
  }

  async _pollRestFallback() {
    if (this.mode !== 'firebase' || this.wsConnected || document.hidden || this.isOfflinePaused) return;
    try {
      const presObj = await this._fetchJsonRest('presence.json', {}, 4000);
      const now = Date.now();
      const seen = new Set();
      if (presObj && typeof presObj === 'object') {
        Object.entries(presObj).forEach(([uid, val]) => {
          if (val && now - (val.ts || 0) < 38000) {
            seen.add(uid);
            if (uid !== this.sessionId) this.presenceMap.set(uid, val);
          }
        });
      }
      for (const uid of Array.from(this.presenceMap.keys())) {
        if (uid !== this.sessionId && !seen.has(uid)) this.presenceMap.delete(uid);
      }
      this.emit('presence', this.getPresenceList());

      await Promise.all(CHAT_CHANNELS.map(async (ch) => {
        const rawChat = await this._fetchJsonRest(`chat/${ch}.json?orderBy=%22$key%22&limitToLast=50`, {}, 4000);
        if (!rawChat || typeof rawChat !== 'object') return;
        const arr = this.chatLogs[ch];
        let added = false;
        Object.entries(rawChat).sort(([a], [b]) => (a < b ? -1 : 1)).forEach(([key, val]) => {
          if (!val) return;
          const msgId = val.id || key;
          if (!arr.some((m) => m.id === msgId || m._fbKey === key)) {
            const msg = { ...val, id: msgId, _fbKey: key };
            arr.push(msg);
            added = true;
            if ((msg.ts || 0) >= this.connectedTime - 2000 && msg.uid !== this.sessionId) {
              this.emit('chat_incoming', { channel: ch, message: msg });
            }
          }
        });
        if (added) {
          arr.sort((a, b) => (a.ts || 0) - (b.ts || 0));
          while (arr.length > 80) arr.shift();
          this._saveLocalChat();
          this.emit('chat', { channel: ch, messages: [...arr] });
        }
      }));
    } catch {
      // REST 輪詢暫時失敗時靜默等待下輪
    }
  }

  async _initFirebase() {
    this._loadLocalChat();
    const dbUrl = this.dbUrl;

    // 1. 先透過極速 HTTPS REST (~150ms) 載入共享資料與歷史聊天，徹底消除 8 秒冷啟動逾時誤判「Firebase 未就緒」！
    const initialShared = await this._fetchJsonRest('shared.json', {}, 6500);
    this.restReachable = true;
    this.mode = 'firebase';
    this.lastFirebaseError = '';
    this._ingestSharedObject(initialShared);

    // 同步預載 3 個聊天室歷史訊息，確保一打開聊天室立即看到完整對話紀錄！
    Promise.all(CHAT_CHANNELS.map(async (ch) => {
      try {
        const rawChat = await this._fetchJsonRest(`chat/${ch}.json?orderBy=%22$key%22&limitToLast=60`, {}, 5000);
        if (rawChat && typeof rawChat === 'object') {
          const merged = Object.entries(rawChat)
            .filter(([, v]) => v && v.text)
            .map(([k, v]) => ({ ...v, id: v.id || k, _fbKey: k }))
            .sort((a, b) => (a.ts || 0) - (b.ts || 0))
            .slice(-80);
          this.chatLogs[ch] = merged;
          this._saveLocalChat();
          this.emit('chat', { channel: ch, messages: [...merged] });
        } else {
          this.emit('chat', { channel: ch, messages: [...(this.chatLogs[ch] || [])] });
        }
      } catch {
        this.emit('chat', { channel: ch, messages: [...(this.chatLogs[ch] || [])] });
      }
    }));

    // 2. 背景非阻塞啟動 Firebase WebSocket SDK（即使手機電信商或防火牆延遲 WSS 握手，也絕不降級斷線！）
    this._connectFirebaseWebSocket(dbUrl, initialShared).catch((wsErr) => {
      console.warn('[StorageSync] WebSocket SDK 受阻，自動維持 HTTPS REST 雲端同步模式：', wsErr);
    });

    // 3. 每 10 秒發送線上心跳並自動清除超過 38 秒未更新的殘留幽靈分身，根除「相同人物疊在一起」！
    this.heartbeatTimer = setInterval(() => {
      if (document.hidden || this.isOfflinePaused) return;
      if (this.myPresenceState) {
        this._pushPresenceNow({ ...this.myPresenceState, ts: Date.now() }, false);
      }
      this._pruneStaleCloudPresence();
    }, 10000);

    // 4. 當 WebSocket 尚未連通時，每 2.5 秒透過 HTTPS REST 同步聊天與線上名單（WebSocket 連通後自動休眠零耗能）
    this.restPollTimer = setInterval(() => {
      this._pollRestFallback();
    }, 2500);

    this.lowFreqTimer = setInterval(() => {
      if (!document.hidden && !this.isOfflinePaused) {
        this._fetchFirebaseShared(false).catch(() => {});
      }
    }, 30000);
  }

  async _connectFirebaseWebSocket(dbUrl, initialShared) {
    const [{ initializeApp, getApps }, dbMod] = await Promise.all([
      import('firebase/app'),
      import('firebase/database'),
    ]);
    this.fb = dbMod;
    const cleanConfig = { databaseURL: dbUrl };
    Object.entries(firebaseConfig).forEach(([k, v]) => {
      if (k === 'databaseURL') return;
      const str = typeof v === 'string' ? v.trim() : v;
      if (str) cleanConfig[k] = str;
    });
    const app = getApps().length > 0 ? getApps()[0] : initializeApp(cleanConfig);
    this.db = dbMod.getDatabase(app, dbUrl);

    const { ref, onValue, onChildAdded, onChildChanged, onChildRemoved, onDisconnect, query, limitToLast, set } = dbMod;

    const myPresenceRef = ref(this.db, `presence/${this.sessionId}`);
    const connectedRef = ref(this.db, '.info/connected');
    onValue(connectedRef, (snap) => {
      const isConn = snap.val() === true;
      this.wsConnected = isConn;
      if (isConn) {
        this.mode = 'firebase';
        this.lastFirebaseError = '';
        this.emit('sync_status', { mode: 'firebase', error: '' });
        this._disconnectRegistered = true;
        onDisconnect(myPresenceRef).remove().catch(() => {});
        if (this.myPresenceState) {
          set(myPresenceRef, sanitizeFirebaseValue({ ...this.myPresenceState, ts: Date.now() })).catch(() => {});
        }
      }
    });

    const presenceRef = ref(this.db, 'presence');
    const upsertPresence = (snap) => {
      const val = snap.val();
      if (!val) return;
      // 過濾超過 40 秒未心跳的過期殘留節點，防止手機重整產生重複人物分身！
      if (snap.key !== this.sessionId && Date.now() - (val.ts || 0) > 40000) {
        dbMod.remove(ref(this.db, `presence/${snap.key}`)).catch(() => {});
        this.presenceMap.delete(snap.key);
        this.emit('presence', this.getPresenceList());
        return;
      }
      this.presenceMap.set(snap.key, val);
      this.emit('presence', this.getPresenceList());
    };
    onChildAdded(presenceRef, upsertPresence);
    onChildChanged(presenceRef, upsertPresence);
    onChildRemoved(presenceRef, (snap) => {
      this.presenceMap.delete(snap.key);
      this.emit('presence', this.getPresenceList());
    });

    // 3 區域聊天室增量監聽（以 msg.id 與 snap.key 雙重去重，與 REST / BroadcastChannel 完美銜接！）
    CHAT_CHANNELS.forEach((channel) => {
      const chatQuery = query(ref(this.db, `chat/${channel}`), limitToLast(80));
      onChildAdded(chatQuery, (snap) => {
        const val = snap.val();
        if (!val || !val.text) return;
        const msgId = val.id || snap.key;
        const arr = this.chatLogs[channel];
        if (!arr.some((m) => m.id === msgId || m._fbKey === snap.key)) {
          const msg = { ...val, id: msgId, _fbKey: snap.key };
          arr.push(msg);
          arr.sort((a, b) => (a.ts || 0) - (b.ts || 0));
          if (arr.length > 80) arr.shift();
          this._saveLocalChat();
          this.emit('chat', { channel: channel, messages: [...arr] });
          if ((msg.ts || 0) >= this.connectedTime - 1500 && msg.uid !== this.sessionId) {
            this.emit('chat_incoming', { channel, message: msg });
          }
        }
      });
    });

    const interQuery = query(ref(this.db, 'interactions'), limitToLast(15));
    onChildAdded(interQuery, (snap) => {
      const evt = snap.val();
      if (!evt || (evt.ts || 0) < this.connectedTime - 1500) return;
      if (evt.fromUid === this.sessionId) return;
      this.emit('interaction', evt);
    });

    // 若初始資料庫尚缺預設種子節點，補齊種子
    if (!initialShared || typeof initialShared !== 'object') {
      await this._fetchFirebaseShared(true).catch(() => {});
    }
  }

  _pruneStaleCloudPresence() {
    const now = Date.now();
    let changed = false;
    for (const [uid, val] of Array.from(this.presenceMap.entries())) {
      if (uid === this.sessionId) continue;
      if (!val || now - (val.ts || 0) > 38000) {
        this.presenceMap.delete(uid);
        changed = true;
        if (this.wsConnected && this.db && this.fb) {
          this.fb.remove(this.fb.ref(this.db, `presence/${uid}`)).catch(() => {});
        } else if (this.restReachable) {
          this._fetchJsonRest(`presence/${uid}.json`, { method: 'DELETE' }, 3500).catch(() => {});
        }
      }
    }
    if (changed) {
      this.emit('presence', this.getPresenceList());
    }
  }

  async _fetchFirebaseShared(seedMissing = false) {
    if (this.wsConnected && this.db && this.fb) {
      const { ref, get, set } = this.fb;
      const snap = await get(ref(this.db, 'shared'));
      const data = snap.val();
      this._ingestSharedObject(data);

      if (seedMissing) {
        const seedTasks = [];
        const hasData = data && typeof data === 'object';
        if (!hasData || !Object.prototype.hasOwnProperty.call(data, 'announcements')) {
          seedTasks.push(set(ref(this.db, 'shared/announcements'), sanitizeFirebaseValue(this.shared.announcements)));
        }
        if (!hasData || !data.meetingLink) {
          seedTasks.push(set(ref(this.db, 'shared/meetingLink'), sanitizeFirebaseValue(this.shared.meetingLink)));
        }
        if (!hasData || !data.staffRoster) {
          seedTasks.push(set(ref(this.db, 'shared/staffRoster'), sanitizeFirebaseValue(this.shared.staffRoster)));
        }
        if (!hasData || !data.admins) {
          seedTasks.push(set(ref(this.db, 'shared/admins'), sanitizeFirebaseValue(this.shared.admins)));
        }
        if (seedTasks.length > 0) {
          await Promise.allSettled(seedTasks);
        }
      }
      return;
    }

    if (this.restReachable) {
      const data = await this._fetchJsonRest('shared.json', {}, 5000);
      this._ingestSharedObject(data);
    }
  }

  handleVisibilityChange(isHidden) {
    if (this.mode !== 'firebase' || !this.db || !this.fb) return;

    if (isHidden) {
      if (this.bgOfflineTimer) clearTimeout(this.bgOfflineTimer);
      this.bgOfflineTimer = setTimeout(() => {
        if (document.hidden && !this.isOfflinePaused) {
          this.isOfflinePaused = true;
          this.fb.goOffline(this.db);
        }
      }, 15000);
    } else {
      if (this.bgOfflineTimer) {
        clearTimeout(this.bgOfflineTimer);
        this.bgOfflineTimer = null;
      }
      if (this.isOfflinePaused) {
        this.isOfflinePaused = false;
        this.fb.goOnline(this.db);
        if (this.myPresenceState) {
          this.updatePresence(this.myPresenceState, true);
        }
        this._fetchFirebaseShared().catch(() => {});
      }
    }
  }

  // ==================== 公開統一讀寫 API ====================

  getPresenceList() {
    const now = Date.now();
    const raw = Array.from(this.presenceMap.values()).filter((p) => {
      if (!p || !p.uid) return false;
      if (p.uid === this.sessionId) return true;
      return now - (p.ts || 0) < 40000;
    });

    // 同名具名帳號（BOSS 或員工重新整理分頁時）去重保護：僅保留本機分頁或最新時間戳的一筆，徹底杜絕「相同人物疊在一起」！
    const byNamedAccount = new Map();
    const result = [];
    for (let i = 0; i < raw.length; i += 1) {
      const p = raw[i];
      const nick = (p.nickname || '').trim().toLowerCase();
      const isGenericGuest = !nick || nick === '貴賓訪客' || nick === '訪客' || p.role === '來訪貴賓';
      if (isGenericGuest) {
        result.push(p);
        continue;
      }
      const prev = byNamedAccount.get(nick);
      if (!prev) {
        byNamedAccount.set(nick, p);
      } else if (p.uid === this.sessionId || (prev.uid !== this.sessionId && (p.ts || 0) > (prev.ts || 0))) {
        byNamedAccount.set(nick, p);
      }
    }
    byNamedAccount.forEach((p) => result.push(p));
    return result;
  }

  updatePresence(state, immediate = false) {
    const payload = {
      uid: this.sessionId,
      nickname: String(state.nickname || '夥伴').slice(0, 24),
      role: String(state.role || '夥伴').slice(0, 24),
      avatarId: state.avatarId || 'engineer',
      status: state.status || 'available',
      x: Number((state.x || 0).toFixed(2)),
      z: Number((state.z || 0).toFixed(2)),
      rotY: Number((state.rotY || 0).toFixed(2)),
      moving: Boolean(state.moving),
      seatId: state.seatId || null,
      hasCoffee: Boolean(state.hasCoffee),
      hasSnack: Boolean(state.hasSnack),
      typing: Boolean(state.typing),
      bubble: state.bubble || null,
      emote: state.emote || null,
      ts: Date.now(),
    };
    this.myPresenceState = payload;
    this.presenceMap.set(this.sessionId, payload);

    const now = Date.now();
    const minInterval = 110;

    if (immediate || now - this.lastPresencePushAt >= minInterval) {
      if (this.pendingPresenceTimer) {
        clearTimeout(this.pendingPresenceTimer);
        this.pendingPresenceTimer = null;
      }
      this._pushPresenceNow(payload, immediate);
    } else if (!this.pendingPresenceTimer) {
      this.pendingPresenceTimer = setTimeout(() => {
        this.pendingPresenceTimer = null;
        if (this.myPresenceState) {
          this._pushPresenceNow({ ...this.myPresenceState, ts: Date.now() }, false);
        }
      }, minInterval - (now - this.lastPresencePushAt));
    }
  }

  _pushPresenceNow(payload, writeDiskNow = false) {
    this.lastPresencePushAt = Date.now();
    this.emit('presence', this.getPresenceList());
    // 同瀏覽器跨分頁永遠同步零延遲廣播
    this._postLocal({ type: 'presence_update', from: this.sessionId, payload });

    if (this.mode === 'firebase' && !this.isOfflinePaused) {
      if (this.wsConnected && this.db && this.fb) {
        const myRef = this.fb.ref(this.db, `presence/${this.sessionId}`);
        if (!this._disconnectRegistered) {
          this._disconnectRegistered = true;
          this.fb.onDisconnect(myRef).remove().catch(() => {});
        }
        this.fb.set(myRef, sanitizeFirebaseValue(payload)).catch(() => {});
      } else if (this.restReachable) {
        const now = Date.now();
        if (writeDiskNow || now - this.lastLocalDiskWriteAt > 1200) {
          this.lastLocalDiskWriteAt = now;
          this._fetchJsonRest(`presence/${this.sessionId}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(sanitizeFirebaseValue(payload)),
          }, 3500).catch(() => {});
        }
      }
    } else if (this.mode === 'local') {
      const now = Date.now();
      if (writeDiskNow || now - this.lastLocalDiskWriteAt > 2000) {
        this.lastLocalDiskWriteAt = now;
        this._writeLocalPresenceEntry(this.sessionId, payload);
      }
    }
  }

  async sendChat(channel, text, sender) {
    const cleanText = (text || '').trim().slice(0, 160);
    if (!cleanText) return null;
    const ch = CHAT_CHANNELS.includes(channel) ? channel : 'office';
    const message = {
      id: `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      uid: this.sessionId,
      nickname: String(sender?.nickname || '夥伴').slice(0, 24),
      role: String(sender?.role || '夥伴').slice(0, 24),
      text: cleanText,
      ts: Date.now(),
    };

    // 1. 立即樂觀更新本地畫面並透過 BroadcastChannel 同步同機所有分頁（0ms 即時回饋！）
    if (!this.chatLogs[ch].some((m) => m.id === message.id)) {
      this.chatLogs[ch].push(message);
      if (this.chatLogs[ch].length > 80) this.chatLogs[ch].shift();
      this._saveLocalChat();
      this.emit('chat', { channel: ch, messages: [...this.chatLogs[ch]] });
    }
    this._postLocal({ type: 'chat_msg', from: this.sessionId, channel: ch, message });

    // 2. 雲端同步（優先 WebSocket push，若 WebSocket 尚未就緒則自動改走 HTTPS REST POST 確保 100% 送達！）
    if (this.mode === 'firebase') {
      let sentViaWs = false;
      if (this.wsConnected && this.db && this.fb) {
        try {
          const chatRef = this.fb.ref(this.db, `chat/${ch}`);
          await withTimeout(this.fb.push(chatRef, sanitizeFirebaseValue(message)), 3500, '發送訊息');
          sentViaWs = true;
        } catch (wsPushErr) {
          console.warn('[StorageSync] WebSocket 發訊改走 REST 備援：', wsPushErr);
        }
      }
      if (!sentViaWs && this.restReachable) {
        await this._fetchJsonRest(`chat/${ch}.json`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sanitizeFirebaseValue(message)),
        }, 5000).catch((err) => {
          console.error('[StorageSync] REST 聊天訊息寫入失敗：', err);
        });
      }
    }
    return message;
  }

  async sendInteraction(event) {
    const payload = sanitizeFirebaseValue({
      id: `i_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      fromUid: this.sessionId,
      ...event,
      ts: Date.now(),
    });
    if (this.mode === 'firebase' && this.db && this.fb) {
      await this.fb.push(this.fb.ref(this.db, 'interactions'), payload).catch((err) => {
        console.error('[StorageSync] Firebase interaction 寫入失敗：', err);
      });
    } else {
      this._postLocal({ type: 'interaction_event', from: this.sessionId, event: payload });
    }
  }

  // ==================== 低頻共享層讀寫（多則公告 CRUD、白板、打卡、連結、管理員） ====================

  async _commitSharedPatch(path, value) {
    if (this.mode === 'firebase') {
      if (this.wsConnected && this.db && this.fb) {
        await this.fb.set(this.fb.ref(this.db, `shared/${path}`), sanitizeFirebaseValue(value));
      } else if (this.restReachable) {
        await this._fetchJsonRest(`shared/${path}.json`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sanitizeFirebaseValue(value)),
        }, 5000);
      }
      this._postLocal({ type: 'shared_updated', from: this.sessionId });
      await this._fetchFirebaseShared(false);
    } else {
      this._saveLocalShared();
    }
  }

  getAnnouncements() {
    const list = Array.isArray(this.shared.announcements) ? this.shared.announcements : [];
    return [...list].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }

  async addAnnouncement({ title, text, pinned = false, updatedBy = 'admin' }) {
    const cleanText = (text || '').trim().slice(0, 300);
    if (!cleanText) return;
    if (this.mode === 'local') this._loadLocalShared();
    const list = Array.isArray(this.shared.announcements) ? [...this.shared.announcements] : [];
    list.unshift({
      id: `ann_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      title: (title || '團隊公告').trim().slice(0, 40),
      text: cleanText,
      pinned: Boolean(pinned),
      updatedAt: Date.now(),
      updatedBy,
    });
    this.shared.announcements = list.slice(0, 20);
    await this._commitSharedPatch('announcements', this.shared.announcements);
  }

  async editAnnouncement(id, { title, text, pinned = false, updatedBy = 'admin' }) {
    const cleanText = (text || '').trim().slice(0, 300);
    if (!cleanText) return;
    if (this.mode === 'local') this._loadLocalShared();
    this.shared.announcements = (this.shared.announcements || []).map((item) =>
      item.id === id
        ? {
            ...item,
            title: (title || '團隊公告').trim().slice(0, 40),
            text: cleanText,
            pinned: Boolean(pinned),
            updatedAt: Date.now(),
            updatedBy,
          }
        : item
    );
    await this._commitSharedPatch('announcements', this.shared.announcements);
  }

  async deleteAnnouncement(id) {
    if (this.mode === 'local') this._loadLocalShared();
    this.shared.announcements = (this.shared.announcements || []).filter((item) => item.id !== id);
    await this._commitSharedPatch('announcements', this.shared.announcements);
  }

  async addWhiteboardItem(text, color, author) {
    const clean = (text || '').trim().slice(0, 80);
    if (!clean) return;
    if (this.mode === 'local') this._loadLocalShared();
    const list = Array.isArray(this.shared.whiteboard) ? [...this.shared.whiteboard] : [];
    list.unshift({
      id: `wb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      text: clean,
      color: color || 'amber',
      author: author || '夥伴',
      done: false,
      createdAt: Date.now(),
    });
    this.shared.whiteboard = list.slice(0, 40);
    await this._commitSharedPatch('whiteboard', this.shared.whiteboard);
  }

  async toggleWhiteboardItem(id) {
    if (this.mode === 'local') this._loadLocalShared();
    this.shared.whiteboard = (this.shared.whiteboard || []).map((item) =>
      item.id === id ? { ...item, done: !item.done } : item
    );
    await this._commitSharedPatch('whiteboard', this.shared.whiteboard);
  }

  async deleteWhiteboardItem(id) {
    if (this.mode === 'local') this._loadLocalShared();
    this.shared.whiteboard = (this.shared.whiteboard || []).filter((item) => item.id !== id);
    await this._commitSharedPatch('whiteboard', this.shared.whiteboard);
  }

  async clearWhiteboard() {
    this.shared.whiteboard = [];
    await this._commitSharedPatch('whiteboard', []);
  }

  async updateMeetingLink(url, label) {
    if (this.mode === 'local') this._loadLocalShared();
    const cleanUrl = (url || '').trim();
    this.shared.meetingLink = {
      url: cleanUrl,
      label: label || (cleanUrl ? cleanUrl.replace(/^https?:\/\//, '').slice(0, 38) : '尚未設定'),
    };
    await this._commitSharedPatch('meetingLink', this.shared.meetingLink);
  }

  async checkInToday(profile) {
    const dateKey = getTodayDateKey();
    if (this.mode === 'local') this._loadLocalShared();
    if (!this.shared.attendance) this.shared.attendance = {};
    if (!this.shared.attendance[dateKey]) this.shared.attendance[dateKey] = {};

    const entryKey = (profile.nickname || this.sessionId).replace(/[.#$/[\]]/g, '_') || this.sessionId;
    const already = Boolean(this.shared.attendance[dateKey][entryKey]);
    if (!already) {
      const record = {
        nickname: String(profile.nickname || '夥伴').slice(0, 24),
        role: String(profile.role || '夥伴').slice(0, 24),
        time: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }),
        ts: Date.now(),
      };
      this.shared.attendance[dateKey][entryKey] = record;
      // 修正 PERMISSION_DENIED：精準寫入單筆 attendance/$dateKey/$entryKey，符合 database.rules.json 並避免覆蓋他人打卡
      await this._commitSharedPatch(`attendance/${dateKey}/${entryKey}`, record);
    }
    return { already, list: this.getTodayCheckIns() };
  }

  getTodayCheckIns() {
    const dateKey = getTodayDateKey();
    const map = this.shared.attendance?.[dateKey] || {};
    return Object.values(map).sort((a, b) => (a.ts || 0) - (b.ts || 0));
  }

  async getAdmins() {
    if (this.mode === 'local') this._loadLocalShared();
    return { ...DEFAULT_ADMIN_SEED, ...(this.shared.admins || {}) };
  }

  async saveAdmins(table) {
    this.shared.admins = { ...DEFAULT_ADMIN_SEED, ...(table || {}) };
    await this._commitSharedPatch('admins', this.shared.admins);
  }

  // ==================== 今日參觀訪客（客戶來訪）獨立紀錄系統 ====================

  async recordVisitorArrival(profile) {
    if (!profile || !profile.isGuest) return this.getTodayVisitors();
    const dateKey = getTodayDateKey();
    const nick = String(profile.nickname || '來訪貴賓').trim().slice(0, 20) || '來訪貴賓';
    const entryKey = nick.replace(/[.#$/[\]]/g, '_') || this.sessionId;
    const visitorItem = {
      nickname: nick,
      role: '參觀訪客',
      time: new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' }),
      ts: Date.now(),
    };

    if (this.mode === 'firebase' && this.db && this.fb && this.fb.runTransaction && this.wsConnected) {
      try {
        const dayRef = this.fb.ref(this.db, `shared/visitStats/${dateKey}`);
        const txRes = await this.fb.runTransaction(dayRef, (cur) => {
          const next = (cur && typeof cur === 'object') ? { ...cur } : { count: 0, users: {}, visitors: {} };
          next.visitors = (next.visitors && typeof next.visitors === 'object') ? { ...next.visitors } : {};
          next.visitors[entryKey] = visitorItem;
          return next;
        });
        if (!this.shared.visitStats || typeof this.shared.visitStats !== 'object') {
          this.shared.visitStats = {};
        }
        if (txRes?.snapshot?.val()) {
          this.shared.visitStats[dateKey] = txRes.snapshot.val();
        }
        this.emit('shared', this.shared);
        return this.getTodayVisitors();
      } catch (err) {
        console.warn('[StorageSync] 訪客紀錄交易寫入降級為 REST：', err);
      }
    }

    if (this.mode === 'local') this._loadLocalShared();
    if (!this.shared.visitStats || typeof this.shared.visitStats !== 'object') {
      this.shared.visitStats = {};
    }
    const dayEntry = (this.shared.visitStats[dateKey] && typeof this.shared.visitStats[dateKey] === 'object')
      ? { ...this.shared.visitStats[dateKey] }
      : { count: 0, users: {}, visitors: {} };
    dayEntry.visitors = (dayEntry.visitors && typeof dayEntry.visitors === 'object')
      ? { ...dayEntry.visitors }
      : {};
    dayEntry.visitors[entryKey] = visitorItem;
    this.shared.visitStats[dateKey] = dayEntry;
    await this._commitSharedPatch(`visitStats/${dateKey}`, dayEntry);
    return this.getTodayVisitors();
  }

  getTodayVisitors() {
    const dateKey = getTodayDateKey();
    const map = this.shared.visitStats?.[dateKey]?.visitors || {};
    return Object.values(map)
      .filter((v) => v && v.nickname)
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));
  }

  // ==================== 每日／每週／每月／每年與總計上線人數統計 ====================

  async recordOnlineVisit(nickname = '訪客') {
    // 同一分頁工作階段只累加 1 次，避免重新整理重複灌水（加上 try/catch 相容行動無痕模式）
    try {
      if (sessionStorage.getItem(VISIT_RECORDED_SESSION_KEY)) {
        return this.getVisitAnalytics();
      }
      sessionStorage.setItem(VISIT_RECORDED_SESSION_KEY, '1');
    } catch {
      if (this._visitRecordedInMem) return this.getVisitAnalytics();
      this._visitRecordedInMem = true;
    }

    const dateKey = getTodayDateKey();
    const safeUser = (nickname || '夥伴').replace(/[.#$/[\]]/g, '_').slice(0, 20) || 'guest';

    if (this.mode === 'firebase' && this.db && this.fb && this.fb.runTransaction) {
      // 使用原子交易遞增，避免多位同事同時上線互相覆寫今日訪問次數
      try {
        const dayRef = this.fb.ref(this.db, `shared/visitStats/${dateKey}`);
        const txResult = await this.fb.runTransaction(dayRef, (cur) => {
          const next = (cur && typeof cur === 'object') ? { ...cur } : { count: 0, users: {} };
          next.count = Number(next.count || 0) + 1;
          next.users = (next.users && typeof next.users === 'object') ? { ...next.users } : {};
          next.users[safeUser] = Number(next.users[safeUser] || 0) + 1;
          return next;
        });
        if (!this.shared.visitStats || typeof this.shared.visitStats !== 'object') {
          this.shared.visitStats = {};
        }
        if (txResult?.snapshot?.val()) {
          this.shared.visitStats[dateKey] = txResult.snapshot.val();
        }
        this.emit('shared', this.shared);
      } catch (err) {
        console.error('[StorageSync] Firebase visitStats 交易計數失敗：', err);
      }
      return this.getVisitAnalytics();
    }

    if (this.mode === 'local') this._loadLocalShared();
    if (!this.shared.visitStats || typeof this.shared.visitStats !== 'object') {
      this.shared.visitStats = {};
    }
    const dayEntry = this.shared.visitStats[dateKey] || { count: 0, users: {} };
    dayEntry.count = Number(dayEntry.count || 0) + 1;
    if (!dayEntry.users || typeof dayEntry.users !== 'object') dayEntry.users = {};
    dayEntry.users[safeUser] = (dayEntry.users[safeUser] || 0) + 1;
    this.shared.visitStats[dateKey] = dayEntry;

    await this._commitSharedPatch(`visitStats/${dateKey}`, dayEntry);
    return this.getVisitAnalytics();
  }

  getVisitAnalytics() {
    const stats = this.shared.visitStats || {};
    const now = new Date();
    const todayKey = getTodayDateKey();
    const thisYear = now.getFullYear();
    const thisMonthPrefix = `${thisYear}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    // 計算近 7 日日期鍵（含今日）
    const last7Keys = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      last7Keys.push({
        key: k,
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        count: Number(stats[k]?.count || 0),
      });
    }
    const weekSet = new Set(last7Keys.map((x) => x.key));

    let daily = Number(stats[todayKey]?.count || 0);
    let weekly = 0;
    let monthly = 0;
    let yearly = 0;
    let total = 0;

    Object.entries(stats).forEach(([dateKey, entry]) => {
      const cnt = Number(entry?.count || 0);
      total += cnt;
      if (weekSet.has(dateKey)) weekly += cnt;
      if (dateKey.startsWith(thisMonthPrefix)) monthly += cnt;
      if (dateKey.startsWith(`${thisYear}-`)) yearly += cnt;
    });

    return { daily, weekly, monthly, yearly, total, last7Days: last7Keys };
  }

  // ==================== 團隊編制管理（NPC 轉為真人帳號與職稱） ====================

  getStaffRoster() {
    const list = Array.isArray(this.shared.staffRoster) && this.shared.staffRoster.length > 0
      ? this.shared.staffRoster
      : DEFAULT_STAFF_ROSTER;
    return list.map((item) => {
      const base = DEFAULT_STAFF_ROSTER.find((d) => d.seatId === item.seatId) || {};
      // 始終優先採用最新預設差異化造型 avatarId，確保雲端舊快取也能立即套用 12 位差異化外觀
      return { ...base, ...item, avatarId: base.avatarId || item.avatarId };
    });
  }

  async updateStaffSeat(seatId, { mode, humanAccount, jobTitle }) {
    if (this.mode === 'local') this._loadLocalShared();
    const list = this.getStaffRoster();
    const updated = list.map((r) => {
      if (r.seatId !== seatId) {
        return {
          seatId: r.seatId,
          mode: r.mode,
          npcName: r.npcName,
          jobTitle: r.jobTitle,
          avatarId: r.avatarId,
          humanAccount: r.humanAccount || '',
        };
      }
      return {
        seatId: r.seatId,
        mode: mode === 'human' ? 'human' : 'npc',
        npcName: r.npcName,
        jobTitle: (jobTitle || r.jobTitle || '').trim().slice(0, 16) || r.jobTitle,
        avatarId: r.avatarId,
        humanAccount: mode === 'human' ? (humanAccount || '').trim().slice(0, 20) : '',
      };
    });
    this.shared.staffRoster = updated;
    await this._commitSharedPatch('staffRoster', updated);
  }

  cleanupOnExit() {
    if (this._cleanedUp) return;
    this._cleanedUp = true;
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.lowFreqTimer) clearInterval(this.lowFreqTimer);
    if (this.restPollTimer) clearInterval(this.restPollTimer);
    this._saveLocalChat();
    this._postLocal({ type: 'presence_leave', from: this.sessionId });
    if (this.mode === 'local') {
      this._writeLocalPresenceEntry(this.sessionId, null);
    } else if (this.mode === 'firebase') {
      if (this.wsConnected && this.db && this.fb) {
        this.fb.remove(this.fb.ref(this.db, `presence/${this.sessionId}`)).catch(() => {});
      }
      if (this.dbUrl && typeof fetch === 'function') {
        fetch(`${this.dbUrl}/presence/${this.sessionId}.json`, { method: 'DELETE', keepalive: true }).catch(() => {});
      }
    }
  }
}
