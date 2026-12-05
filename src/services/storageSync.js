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
    this.mode = isFirebaseConfigured() ? 'firebase' : 'local';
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
    if (this.mode === 'firebase') {
      try {
        await this._initFirebase();
        this.lastFirebaseError = '';
      } catch (err) {
        const msg = err?.message || String(err);
        this.lastFirebaseError = msg;
        console.error('[StorageSync] Firebase 初始化失敗，自動降級為本機多人同步模式：', err);
        this.mode = 'local';
        this._initLocal();
      }
    } else {
      if (this.configDiagnostics.partial) {
        console.warn('[StorageSync] Firebase 設定不完整：', this.configDiagnostics.reason);
      }
      this._initLocal();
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

  // ==================== Firebase Realtime Database 模式 ====================

  async _initFirebase() {
    const [{ initializeApp, getApps }, dbMod] = await Promise.all([
      import('firebase/app'),
      import('firebase/database'),
    ]);
    this.fb = dbMod;
    const dbUrl = getNormalizedDatabaseURL();
    const cleanConfig = { databaseURL: dbUrl };
    Object.entries(firebaseConfig).forEach(([k, v]) => {
      if (k === 'databaseURL') return;
      const str = typeof v === 'string' ? v.trim() : v;
      if (str) cleanConfig[k] = str;
    });
    const app = getApps().length > 0 ? getApps()[0] : initializeApp(cleanConfig);
    // 明確傳入 databaseURL，確保新加坡（asia-southeast1）等非美區資料庫不會誤連美區預設主機
    this.db = dbMod.getDatabase(app, dbUrl);

    const { ref, onValue, onChildAdded, onChildChanged, onChildRemoved, onDisconnect, query, limitToLast, set } = dbMod;

    const myPresenceRef = ref(this.db, `presence/${this.sessionId}`);
    const connectedRef = ref(this.db, '.info/connected');
    onValue(connectedRef, (snap) => {
      if (snap.val() === true) {
        // 無論玩家是否已完成入場設定，一連線就立即註冊 onDisconnect().remove() 避免幽靈分身殘留
        this._disconnectRegistered = true;
        onDisconnect(myPresenceRef).remove().catch((err) => {
          console.warn('[StorageSync] onDisconnect 註冊失敗：', err);
        });
        if (this.myPresenceState) {
          set(myPresenceRef, sanitizeFirebaseValue({ ...this.myPresenceState, ts: Date.now() })).catch((err) => {
            console.error('[StorageSync] Firebase presence 重連同步失敗：', err);
          });
        }
      }
    });

    const presenceRef = ref(this.db, 'presence');
    const upsertPresence = (snap) => {
      const val = snap.val();
      if (!val) return;
      this.presenceMap.set(snap.key, val);
      this.emit('presence', this.getPresenceList());
    };
    onChildAdded(presenceRef, upsertPresence);
    onChildChanged(presenceRef, upsertPresence);
    onChildRemoved(presenceRef, (snap) => {
      this.presenceMap.delete(snap.key);
      this.emit('presence', this.getPresenceList());
    });

    // 3 區域聊天室增量監聽（limitToLast 80）
    CHAT_CHANNELS.forEach((channel) => {
      const chatQuery = query(ref(this.db, `chat/${channel}`), limitToLast(80));
      onChildAdded(chatQuery, (snap) => {
        const msg = { id: snap.key, ...snap.val() };
        const arr = this.chatLogs[channel];
        if (!arr.some((m) => m.id === msg.id)) {
          arr.push(msg);
          if (arr.length > 80) arr.shift();
          this.emit('chat', { channel, messages: [...arr] });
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

    // 加上 8 秒逾時保護，避免 databaseURL 填錯時載入畫面無限卡死在 85%
    await withTimeout(this._fetchFirebaseShared(true), 8000, 'Firebase Realtime Database 連線');

    this.lowFreqTimer = setInterval(() => {
      if (!document.hidden && !this.isOfflinePaused) {
        this._fetchFirebaseShared(false).catch((err) => {
          console.warn('[StorageSync] 定時同步 shared 失敗：', err);
        });
      }
    }, 30000);
  }

  async _fetchFirebaseShared(seedMissing = false) {
    if (!this.db || !this.fb) return;
    const { ref, get, set } = this.fb;
    const snap = await get(ref(this.db, 'shared'));
    const data = snap.val();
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
          ? data.admins
          : DEFAULT_ADMIN_SEED,
      };
    }

    // 修正 PERMISSION_DENIED：database.rules.json 僅授權 /shared 下各子節點寫入，不可直接寫入 /shared 根節點！
    if (seedMissing) {
      const seedTasks = [];
      const hasData = data && typeof data === 'object';
      if (!hasData || !Object.prototype.hasOwnProperty.call(data, 'announcements')) {
        seedTasks.push(set(ref(this.db, 'shared/announcements'), sanitizeFirebaseValue(this.shared.announcements)));
      }
      if (!hasData || !data.meetingLink) {
        seedTasks.push(set(ref(this.db, 'shared/meetingLink'), sanitizeFirebaseValue(this.shared.meetingLink)));
      }
      if (!hasData || !Object.prototype.hasOwnProperty.call(data, 'whiteboard')) {
        seedTasks.push(set(ref(this.db, 'shared/whiteboard'), sanitizeFirebaseValue(this.shared.whiteboard)));
      }
      if (!hasData || !data.staffRoster) {
        seedTasks.push(set(ref(this.db, 'shared/staffRoster'), sanitizeFirebaseValue(this.shared.staffRoster)));
      }
      if (!hasData || !data.admins) {
        seedTasks.push(set(ref(this.db, 'shared/admins'), sanitizeFirebaseValue(this.shared.admins)));
      }
      if (seedTasks.length > 0) {
        const results = await Promise.allSettled(seedTasks);
        const rejected = results.find((r) => r.status === 'rejected');
        if (rejected) {
          throw rejected.reason;
        }
      }
    }

    this.emit('shared', this.shared);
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
    return Array.from(this.presenceMap.values());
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

    if (this.mode === 'firebase' && this.db && this.fb && !this.isOfflinePaused) {
      const myRef = this.fb.ref(this.db, `presence/${this.sessionId}`);
      if (!this._disconnectRegistered) {
        this._disconnectRegistered = true;
        this.fb.onDisconnect(myRef).remove().catch(() => {});
      }
      this.fb.set(myRef, sanitizeFirebaseValue(payload)).catch((err) => {
        console.error('[StorageSync] Firebase presence 寫入失敗：', err);
      });
    } else if (this.mode === 'local') {
      // 關鍵效能修正：高頻移動時只用零延遲記憶體廣播 BroadcastChannel，不每幀阻塞寫磁碟！
      this._postLocal({ type: 'presence_update', from: this.sessionId, payload });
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

    if (this.mode === 'firebase' && this.db && this.fb) {
      const chatRef = this.fb.ref(this.db, `chat/${ch}`);
      await this.fb.push(chatRef, sanitizeFirebaseValue(message));
    } else {
      this._loadLocalChat();
      this.chatLogs[ch].push(message);
      if (this.chatLogs[ch].length > 80) this.chatLogs[ch].shift();
      this._saveLocalChat();
      this._postLocal({ type: 'chat_msg', from: this.sessionId, channel: ch, message });
      this.emit('chat', { channel: ch, messages: [...this.chatLogs[ch]] });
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
    if (this.mode === 'firebase' && this.db && this.fb) {
      await this.fb.set(this.fb.ref(this.db, `shared/${path}`), sanitizeFirebaseValue(value));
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
    return { ...(this.shared.admins || DEFAULT_ADMIN_SEED) };
  }

  async saveAdmins(table) {
    this.shared.admins = table;
    await this._commitSharedPatch('admins', table);
  }

  // ==================== 每日／每週／每月／每年與總計上線人數統計 ====================

  async recordOnlineVisit(nickname = '訪客') {
    // 同一分頁工作階段只累加 1 次，避免重新整理重複灌水
    if (sessionStorage.getItem(VISIT_RECORDED_SESSION_KEY)) {
      return this.getVisitAnalytics();
    }
    sessionStorage.setItem(VISIT_RECORDED_SESSION_KEY, '1');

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
    if (this.mode === 'local') {
      // 保留所有聊天室、公告、白板、打卡等持久化紀錄，只移除線上暫態位置
      this._saveLocalChat();
      this._writeLocalPresenceEntry(this.sessionId, null);
      this._postLocal({ type: 'presence_leave', from: this.sessionId });
    } else if (this.mode === 'firebase' && this.db && this.fb) {
      this.fb.remove(this.fb.ref(this.db, `presence/${this.sessionId}`)).catch(() => {});
    }
  }
}
