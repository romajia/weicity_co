/**
 * WEiCiTY_CO 虛擬辦公室 / WEiCiTY_CO Studio Virtual Office
 * 主程式進入點、高效渲染主迴圈與互動協調中心
 */

import * as THREE from 'three';
import { SPAWN_POINT, SEAT_MAP, INTERACTABLES, TRASH_BINS, BOSS_ACCOUNTS } from './config/officeLayout.js';
import { EMOTE_ACTIONS } from './config/avatars.js';
import { SceneManager } from './scene/SceneManager.js';
import { OfficeBuilder } from './scene/OfficeBuilder.js';
import { FurnitureBuilder } from './scene/FurnitureBuilder.js';
import { AvatarController } from './scene/AvatarFactory.js';
import { CollisionSystem } from './scene/CollisionSystem.js';
import { CameraController } from './scene/CameraController.js';
import { OcclusionManager } from './scene/OcclusionManager.js';
import { InteractionManager } from './scene/InteractionManager.js';
import { TableItemManager } from './scene/TableItemManager.js';
import { NPCManager } from './scene/NPCManager.js';
import {
  getOrCreateSessionId,
  loadProfile,
  saveProfile,
  loadPrefs,
  savePrefs,
} from './services/profileStore.js';
import { StorageSyncService } from './services/storageSync.js';
import { AuthService } from './services/authService.js';
import { SoundManager } from './audio/SoundManager.js';
import { NameplateOverlay } from './ui/NameplateOverlay.js';
import { SetupModal } from './ui/SetupModal.js';
import { ChatPanel } from './ui/ChatPanel.js';
import { WhiteboardModal } from './ui/WhiteboardModal.js';
import { BulletinModal } from './ui/BulletinModal.js';
import { AdminModal } from './ui/AdminModal.js';
import { UIManager } from './ui/UIManager.js';

function setBootProgress(percent, text) {
  const bar = document.getElementById('boot-progress-bar');
  const txt = document.getElementById('boot-status-text');
  const pct = document.getElementById('boot-percent');
  if (bar) bar.style.width = `${percent}%`;
  if (txt) txt.textContent = text;
  if (pct) pct.textContent = `${percent}%`;
}

function hideBootLoader() {
  const el = document.getElementById('boot-loader');
  if (!el) return;
  el.classList.add('hidden-loader');
  setTimeout(() => el.remove(), 600);
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function isBossAccount(nickname) {
  const clean = (nickname || '').trim().toLowerCase();
  return BOSS_ACCOUNTS.some((b) => b.username === clean);
}

class VirtualOfficeApp {
  constructor() {
    this.sessionId = getOrCreateSessionId();
    this.prefs = loadPrefs();
    this.profile = loadProfile();
    this.hasEnteredOffice = false;

    this.isPaused = false;
    this.rafId = null;
    this.lastFrameTime = performance.now();
    this.clockRefreshTimer = 0;

    this.lastBulletinSig = '';
    this.lastWhiteboardSig = '';
    this.lastOccupiedSig = '';
    this.lastRosterSig = '';

    this.localState = {
      x: SPAWN_POINT.x,
      z: SPAWN_POINT.z,
      rotY: SPAWN_POINT.rotY,
      moving: false,
      seatId: null,
      hasCoffee: false,
      hasSnack: false,
      status: this.profile?.status || 'available',
      bubble: null,
      emote: null,
    };

    this.navPath = [];
    this.pendingArrivalAction = null;
    this.pendingSeatId = null;
    this.navStuckTime = 0;
    this.hasMovedSinceBoot = false;
    this.keys = new Set();

    this.latestPresenceList = [];
    this.remoteAvatars = new Map();
    this.hoveredNpcUid = null;
    this._renderedPlayers = [];
    this._dynProxies = [];
    this._npcStandBuf = [];
    this._occupiedSet = new Set();
    this._localRenderEntry = {
      uid: this.sessionId,
      isLocal: true,
      showPill: true,
      nickname: '',
      role: '',
      status: 'available',
      bubble: null,
      avatar: null,
    };

    this._camForward = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
  }

  async start() {
    setBootProgress(25, '正在初始化高效 Three.js 奶油光影...');
    const container = document.getElementById('canvas-container');
    this.sceneManager = new SceneManager(container);

    setBootProgress(48, '正在佈置服務台、大名牌工位、超級電腦與毛布沙發...');
    this.officeBuilder = new OfficeBuilder(this.sceneManager.scene);
    this.officeArtifacts = this.officeBuilder.build();

    this.furnitureBuilder = new FurnitureBuilder(this.sceneManager.scene);
    this.furnitureArtifacts = this.furnitureBuilder.build();

    this.sceneManager.onNightUpdate((t) => {
      this.officeArtifacts.updateNightBlend(t);
      this.furnitureArtifacts.updateNightBlend(t);
    });

    setBootProgress(68, '正在啟動 12 席專業員工 NPC、行政與工讀生...');
    this.collision = new CollisionSystem();
    this.cameraCtrl = new CameraController(this.sceneManager.camera, this.sceneManager.renderer.domElement);
    this.occlusion = new OcclusionManager(this.sceneManager.camera, this.officeArtifacts.occludableGroups);
    this.tableItems = new TableItemManager(this.sceneManager.scene);

    this.sound = new SoundManager(this.prefs);
    this.sync = new StorageSyncService(this.sessionId);
    this.auth = new AuthService(this.sync);
    this._initUI();

    this.npcManager = new NPCManager({
      scene: this.sceneManager.scene,
      collision: this.collision,
      tableItems: this.tableItems,
      sound: this.sound,
      onToast: (msg, type) => this.ui.showToast(msg, type),
    });

    const floorMeshes = [];
    this.sceneManager.scene.traverse((obj) => {
      if (obj.isMesh && obj.userData.isWalkableFloor) floorMeshes.push(obj);
    });

    this.interaction = new InteractionManager({
      camera: this.sceneManager.camera,
      domElement: this.sceneManager.renderer.domElement,
      scene: this.sceneManager.scene,
      floorMeshes,
      interactableMeshes: this.furnitureArtifacts.interactableMeshes,
      getDynamicInteractTargets: () => {
        const out = this._dynProxies;
        out.length = 0;
        const itemProxies = this.tableItems.getInteractableProxies();
        for (let i = 0; i < itemProxies.length; i += 1) out.push(itemProxies[i]);
        const npcProxies = this.npcManager.getInteractableProxies();
        for (let i = 0; i < npcProxies.length; i += 1) out.push(npcProxies[i]);
        this.remoteAvatars.forEach((r) => {
          if (r.visible && r.controller.hitProxy) out.push(r.controller.hitProxy);
        });
        if (this.hasEnteredOffice && this.localAvatar?.hitProxy) {
          this.localAvatar.hitProxy.userData.interactLabel = '點擊轉向正面打招呼 👋';
          out.push(this.localAvatar.hitProxy);
        }
        return out;
      },
      callbacks: {
        onFloorClick: (pt) => this.handleFloorClick(pt),
        onInteract: (data, hitPt) => this.handleObjectInteract(data, hitPt),
        onHoverNpcChange: (uid) => { this.hoveredNpcUid = uid; },
      },
    });

    this.localAvatar = new AvatarController({
      uid: this.sessionId,
      presetId: this.profile?.avatarId || 'female',
      isLocal: true,
    });
    this.localAvatar.root.position.set(this.localState.x, 0, this.localState.z);
    this.localAvatar.root.rotation.y = this.localState.rotY;
    // 在真人使用者於開始畫面選擇身分按下進入前，隱藏主角模型（門口絕不預先站著假人！）
    this.localAvatar.root.visible = false;
    this.sceneManager.scene.add(this.localAvatar.root);

    setBootProgress(85, '正在連線多人同步與每日上線統計系統...');
    this._bindSyncEvents();
    this._bindKeyboardAndLifecycle();

    try {
      await this.sync.init();
    } catch (syncErr) {
      console.warn('[WEiCiTY_CO] 多人同步降階為本機模式：', syncErr);
    }
    this.ui.setSyncModeBadge(this.sync.mode, this.sync.lastFirebaseError);
    if (this.sync.lastFirebaseError) {
      this.ui.showToast(`⚠️ Firebase 連線未啟用：${this.sync.lastFirebaseError}`, 'warn');
    }

    this._refreshSharedViews();

    this.sceneManager.setNightMode(this.prefs.nightMode, true);
    this.ui.setDayNightUI(this.prefs.nightMode);
    this.cameraCtrl.setPreset(this.prefs.cameraPreset || 'front', this.localState, true);
    this.ui.setCameraActive(this.prefs.cameraPreset || 'front');
    this.ui.setAudioUI({ muted: this.prefs.muted, lofi: this.prefs.lofi });
    this.ui.setWorkStatusActive(this.localState.status);

    window.__WEICITY_BOOTED__ = true;
    setBootProgress(100, '歡迎進入 WEiCiTY_CO 虛擬辦公室！');
    setTimeout(() => {
      hideBootLoader();
      // 每次開啟網頁皆從開始畫面選擇「👋 我是訪客（真人玩家）」或「🔐 BOSS／員工」！
      this.setupModal.open(this.profile, false);
    }, 220);

    this._startLoop();
  }

  _initUI() {
    this.nameplateOverlay = new NameplateOverlay(document.getElementById('nameplate-layer'));

    this.ui = new UIManager({
      onCameraPreset: (cam) => {
        this.cameraCtrl.setPreset(cam, this.localState, false);
        this.prefs = savePrefs({ cameraPreset: cam });
      },
      onToggleDayNight: () => {
        const next = !this.prefs.nightMode;
        this.prefs = savePrefs({ nightMode: next });
        this.ui.setDayNightUI(next);
        this.sceneManager.setNightMode(next, false);
        this.ui.showToast(next ? '🌙 已切換為夜間溫馨加班暖燈模式' : '☀️ 已切換為日間自然採光模式');
      },
      onToggleLofi: () => {
        const next = !this.prefs.lofi;
        this.prefs = savePrefs({ lofi: next });
        this.sound.setLofi(next);
        this.ui.setAudioUI({ muted: this.prefs.muted, lofi: next });
        this.ui.showToast(next ? '🎵 已開啟辦公室背景音樂' : '🎵 已關閉背景音樂');
      },
      onToggleMute: () => {
        const next = !this.prefs.muted;
        this.prefs = savePrefs({ muted: next });
        this.sound.setMuted(next);
        this.ui.setAudioUI({ muted: next, lofi: this.prefs.lofi });
      },
      onOpenProfile: () => this.setupModal.open(this.profile, true),
      onOpenAdmin: () => this.adminModal.open(),
      onOpenBulletin: () => this.bulletinModal.open(),
      onOpenWhiteboard: () => this.whiteboardModal.open(),
      onToggleChat: () => this.chatPanel.toggle(this._detectCurrentChatChannel()),
      onTriggerEmote: (emoteId) => this.triggerEmote(emoteId),
      onStandUp: () => this.standUpFromSeat(),
      onDeskType: () => this.triggerDeskTyping(),
      onNudgePlayer: (target) => this.sendNudgeTo(target),
      onInternCleanupNow: () => this.npcManager?.requestImmediateCleanup(),
      onInternWaterNow: () => this.npcManager?.requestWaterPlantsNow(),
    });

    this.setupModal = new SetupModal({
      authService: this.auth,
      onVisibilityChange: (open) => this.ui.setOverlayState(open),
      onSave: (data) => {
        const isFirstEnter = !this.hasEnteredOffice;
        this.hasEnteredOffice = true;
        this.profile = saveProfile({ ...data, status: this.localState.status });
        this.localAvatar.buildModel(this.profile.avatarId);
        this.localAvatar.root.visible = true;
        this.sceneManager.requestShadowUpdate();
        this._pushMyPresence(true);
        if (isFirstEnter) {
          this.sync.recordOnlineVisit(this.profile.nickname).catch(() => {});
        }
        if (this.profile.isGuest) {
          this.sync.recordVisitorArrival(this.profile)
            .then(() => this._refreshSharedViews())
            .catch(() => {});
        }
        this.sound.playEmote();
        const bossTag = isBossAccount(this.profile.nickname) ? '👑 BOSS ' : '';
        this.ui.showToast(`✨ 歡迎進場，${bossTag}${this.profile.nickname}（${this.profile.role}）！`);
        this._refreshSharedViews();
      },
    });

    this.chatPanel = new ChatPanel({
      sessionId: this.sessionId,
      onVisibilityChange: (open) => this.ui.setOverlayState(open),
      onSend: async (channel, text) => {
        if (!this.profile) return;
        this.sound.playMessage();
        await this.sync.sendChat(channel, text, this.profile);
        this.showLocalBubble(text, false);
      },
    });

    this.whiteboardModal = new WhiteboardModal({
      onVisibilityChange: (open) => this.ui.setOverlayState(open),
      onAdd: async (text, color) => {
        await this.sync.addWhiteboardItem(text, color, this.profile?.nickname || '同事');
        this.sound.playMessage();
        this.ui.showToast('📝 已新增便利貼並同步至 3D 會議室白板');
      },
      onToggle: async (id) => {
        await this.sync.toggleWhiteboardItem(id);
      },
      onDelete: async (id) => {
        await this.sync.deleteWhiteboardItem(id);
      },
    });

    this.bulletinModal = new BulletinModal({
      onVisibilityChange: (open) => this.ui.setOverlayState(open),
      onCheckIn: () => this.performCheckIn(),
    });

    this.adminModal = new AdminModal({
      authService: this.auth,
      syncService: this.sync,
      onToast: (msg, type) => this.ui.showToast(msg, type),
      onVisibilityChange: (open) => this.ui.setOverlayState(open),
    });
  }

  _detectCurrentChatChannel() {
    if (this.localState.seatId) {
      if (this.localState.seatId.startsWith('meet-')) return 'meeting';
      if (this.localState.seatId.startsWith('sofa-')) return 'lounge';
    }
    if (this.localState.x >= 2.6 && this.localState.z <= 0.4) return 'meeting';
    if (this.localState.x >= 2.6 && this.localState.z > 0.4) return 'lounge';
    return 'office';
  }

  _bindSyncEvents() {
    this.sync.on('presence', (list) => {
      this.latestPresenceList = list;
      this._ensureSpawnNotStacked(list);
      this._reconcileRemotePlayers(list);
      this._refreshSharedViews();
    });

    this.sync.on('sync_status', ({ mode, error }) => {
      this.ui.setSyncModeBadge(mode, error);
    });

    this.sync.on('chat', ({ channel, messages }) => {
      this.chatPanel.setMessages(channel, messages);
    });

    this.sync.on('chat_incoming', ({ channel, message }) => {
      this.sound.playMessage();
      this.chatPanel.notifyIncoming(channel);
      if (message?.nickname) {
        const chLabel = channel === 'meeting' ? '會議室' : channel === 'lounge' ? '沙發區' : '辦公區';
        this.ui.showToast(`💬 [${chLabel}] ${message.nickname}：${message.text.slice(0, 26)}`);
      }
    });

    this.sync.on('interaction', (evt) => {
      if (!evt) return;
      if (evt.kind === 'emote') {
        const remote = this.remoteAvatars.get(evt.fromUid);
        if (remote) remote.controller.triggerEmote(evt.emoteId);
        this.sound.playEmote();
      } else if (evt.kind === 'typing') {
        const remote = this.remoteAvatars.get(evt.fromUid);
        if (remote) remote.controller.triggerTyping(2.8);
      } else if (evt.kind === 'nudge' && evt.targetUid === this.sessionId) {
        this.sound.playNudge();
        this.localAvatar.triggerEmote('nudge');
        this.ui.showToast(`👋 ${evt.fromNickname || '同事'} 輕輕敲了你的肩膀打招呼！`);
      }
    });

    this.sync.on('shared', () => {
      this._refreshSharedViews();
    });
  }

  _bindKeyboardAndLifecycle() {
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const code = e.code;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        this.keys.add(code);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
    });

    document.addEventListener('visibilitychange', () => {
      const hidden = document.hidden;
      this.isPaused = hidden;
      this.sound.handleVisibility(hidden);
      this.sync.handleVisibilityChange(hidden);
      if (!hidden) {
        this.lastFrameTime = performance.now();
        this._startLoop();
      } else if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    });

    const unlockAudio = () => {
      if (this.prefs.lofi) this.sound.setLofi(true);
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
  }

  // ==================== 互動與防隔空取物尋路邏輯 ====================

  handleFloorClick(point) {
    if (!this.profile) return;
    this.hasMovedSinceBoot = true;
    this.pendingSeatId = null;
    if (this.localState.seatId) {
      this.standUpFromSeat(false);
    }
    this.pendingArrivalAction = null;
    const safeGoal = this._avoidStandingOverlap(point.x, point.z);
    this.navPath = this.collision.findPath(this.localState.x, this.localState.z, safeGoal.x, safeGoal.z);
  }

  _avoidStandingOverlap(tx, tz) {
    const npcStands = this.npcManager ? this.npcManager.getStandingActorPositions(this._npcStandBuf) : [];
    const checkClear = (cx, cz) => {
      for (const [, rem] of this.remoteAvatars.entries()) {
        if (rem.visible && Math.hypot(cx - rem.curX, cz - rem.curZ) < 0.80) return false;
      }
      for (let i = 0; i < npcStands.length; i += 1) {
        if (Math.hypot(cx - npcStands[i].x, cz - npcStands[i].z) < 0.80) return false;
      }
      return true;
    };
    if (checkClear(tx, tz)) return { x: tx, z: tz };
    const dirs = [[0.85, 0], [-0.85, 0], [0, 0.85], [0, -0.85], [0.65, 0.65], [-0.65, 0.65]];
    for (let i = 0; i < dirs.length; i += 1) {
      const cand = this.collision.findNearestWalkable(tx + dirs[i][0], tz + dirs[i][1]);
      if (checkClear(cand.x, cand.z)) return cand;
    }
    return { x: tx, z: tz };
  }

  _ensureSpawnNotStacked(presenceList) {
    if (this.hasMovedSinceBoot || this.localState.seatId || this.navPath.length > 0) return;
    const others = (presenceList || []).filter((p) => p.uid && p.uid !== this.sessionId && !p.seatId);
    const tooClose = others.some((p) => Math.hypot((p.x ?? 0) - this.localState.x, (p.z ?? 0) - this.localState.z) < 0.85);
    if (!tooClose) return;

    const candidates = [
      { x: -7.4, z: 7.0 },
      { x: -6.35, z: 7.0 },
      { x: -8.45, z: 7.0 },
      { x: -7.4, z: 5.95 },
      { x: -6.35, z: 5.95 },
      { x: -8.45, z: 5.95 },
      { x: -5.3, z: 7.0 },
    ];
    for (let i = 0; i < candidates.length; i += 1) {
      const c = candidates[i];
      const clear = others.every((p) => Math.hypot((p.x ?? 0) - c.x, (p.z ?? 0) - c.z) >= 0.85);
      if (clear) {
        this.localState.x = c.x;
        this.localState.z = c.z;
        this.localAvatar?.root.position.set(c.x, 0, c.z);
        if (this.profile) this._pushMyPresence(true);
        return;
      }
    }
  }

  handleObjectInteract(data, hitPoint = null) {
    if (!this.profile || !data) return;

    // 1. 點擊桌上的咖啡或點心（不隔空取物：唯有在自己入座桌面上或緊貼物品 1.18m 內才可直接伸手）
    if (data.interactType === 'tableItem') {
      const item = this.tableItems.getItem(data.tableItemId);
      if (!item) return;

      const isOnMySeatedTable = Boolean(
        this.localState.seatId && (
          item.seatId === this.localState.seatId ||
          (this.localState.seatId.startsWith('sofa-') && item.zone === 'lounge')
        )
      );
      const standingRightNextToIt = !this.localState.seatId &&
        Math.hypot(item.pos.x - this.localState.x, item.pos.z - this.localState.z) < 1.18;

      const pickup = () => {
        const cur = this.tableItems.getItem(item.id);
        if (!cur) return;
        if (cur.kind === 'coffee') {
          if (this.localState.hasCoffee) {
            this.ui.showToast('您右手已經拿著一杯咖啡囉 ☕', 'warn');
            return;
          }
          this.tableItems.removeItem(cur.id);
          this.localState.hasCoffee = true;
          this.sound.playCoffee();
          this.showLocalBubble('☕ 拿起桌上的咖啡喝一口～', false);
          this.ui.showToast('☕ 已用右手拿起桌上的咖啡！');
        } else {
          if (this.localState.hasSnack) {
            this.ui.showToast('您左手已經拿著點心盤囉 🍪', 'warn');
            return;
          }
          this.tableItems.removeItem(cur.id);
          this.localState.hasSnack = true;
          this.sound.playSnack();
          this.showLocalBubble('🍪 享用美味手作點心！', false);
          this.ui.showToast('🍪 已拿起桌上的點心！');
        }
        this._pushMyPresence(true);
      };

      if (isOnMySeatedTable || standingRightNextToIt) {
        pickup();
      } else {
        this._walkToAndRun(item.standPos, () => {
          this._facePoint(item.pos);
          pickup();
        });
      }
      return;
    }

    // 2. 手拿咖啡／點心點擊桌子表面 → 精準放置於桌上空位（絕不放到鍵盤上！）
    if (data.interactType === 'tableSurface') {
      if (!this.localState.hasCoffee && !this.localState.hasSnack) return;

      const isMyOwnTable = Boolean(
        this.localState.seatId && (
          data.seatId === this.localState.seatId ||
          (this.localState.seatId.startsWith('meet-') && data.tableZone === 'meeting') ||
          (this.localState.seatId.startsWith('sofa-') && data.tableZone === 'lounge')
        )
      );

      // 工位與會議桌一律使用精算過的鍵盤外空位 drinkSpot / snackSpot，絕不蓋到鍵盤！
      const seatObj = data.seatId ? SEAT_MAP[data.seatId] : (this.localState.seatId ? SEAT_MAP[this.localState.seatId] : null);
      const coffeePos = (data.tableZone === 'desk' || data.tableZone === 'meeting')
        ? (seatObj?.drinkSpot || data.drinkSpot)
        : (hitPoint ? { x: Number(hitPoint.x.toFixed(2)), y: data.drinkSpot.y, z: Number(hitPoint.z.toFixed(2)) } : data.drinkSpot);
      const snackPos = (data.tableZone === 'desk' || data.tableZone === 'meeting')
        ? (seatObj?.snackSpot || data.snackSpot || { x: coffeePos.x + 0.24, y: coffeePos.y, z: coffeePos.z })
        : { x: Number((coffeePos.x - 0.24).toFixed(2)), y: coffeePos.y, z: coffeePos.z };

      const targetStand = data.standPos || this.collision.findNearestWalkable(coffeePos.x, coffeePos.z);

      const placeDown = () => {
        const placed = [];
        if (this.localState.hasCoffee) {
          this.tableItems.placeItem({
            kind: 'coffee',
            zone: data.tableZone,
            seatId: data.seatId || this.localState.seatId || null,
            ownerUid: this.sessionId,
            pos: coffeePos,
            standPos: targetStand,
          });
          this.localState.hasCoffee = false;
          placed.push('咖啡');
        }
        if (this.localState.hasSnack) {
          this.tableItems.placeItem({
            kind: 'snack',
            zone: data.tableZone,
            seatId: data.seatId || this.localState.seatId || null,
            ownerUid: this.sessionId,
            pos: snackPos,
            standPos: targetStand,
          });
          this.localState.hasSnack = false;
          placed.push('點心');
        }
        if (placed.length > 0) {
          this.sound.playSit();
          this._pushMyPresence(true);
          this.ui.showToast(`☕ 已將手中的${placed.join('與')}放於桌面空位（避開鍵盤）`);
        }
      };

      const closeEnoughStanding = !this.localState.seatId &&
        Math.hypot(coffeePos.x - this.localState.x, coffeePos.z - this.localState.z) < 1.3;

      if (isMyOwnTable || closeEnoughStanding) {
        placeDown();
      } else {
        this._walkToAndRun(targetStand, () => {
          this._facePoint(coffeePos);
          placeDown();
        });
      }
      return;
    }

    // 3. 點擊工位專業員工 NPC（點擊瞬間 NPC 立即原地停步，玩家上前正面相對並平滑聚焦鏡頭！）
    if (data.interactType === 'staffNpc' && data.staffSeatId) {
      const standPos = this.npcManager.freezeNpcOnClick('staffNpc', data.staffSeatId, this.localState);
      this._walkToAndRun(standPos, () => {
        const isGuest = Boolean(this.profile?.isGuest);
        const info = this.npcManager.interactWithStaffNpc(
          data.staffSeatId,
          this.profile?.nickname || '貴賓',
          this.localState,
          isGuest
        );
        if (info) {
          this._facePoint({ x: info.x, z: info.z });
          this.cameraCtrl.focusCharacterFront(info.x, info.z, info.rotY);
          this.localAvatar.triggerEmote('wave');
          this.showLocalBubble(
            isGuest
              ? `👋 ${info.npcName} 您好，來參觀一下${info.jobTitle}的作品！`
              : `👋 ${info.npcName}，最近${info.jobTitle}的進度如何？`,
            false
          );
        }
      });
      return;
    }

    // 4. 點擊「⚡ 超級電腦」（最靠近共享白板）→ 開啟雲端專案中樞彈窗
    if (data.interactType === 'superComputer') {
      this._walkToAndRun(INTERACTABLES.superComputer.standPos, () => {
        this._facePoint(INTERACTABLES.superComputer.lookAt);
        this.sound.playEmote();
        this.ui.openSuperPcModal();
      });
      return;
    }

    // 5. 入口服務台與行政 NPC「小琳」（上前並正面面對小琳）
    if (data.interactType === 'receptionDesk') {
      this._walkToAndRun(INTERACTABLES.receptionDesk.standPos, () => {
        const npcPos = INTERACTABLES.receptionDesk.npcPos;
        this._facePoint(npcPos);
        this.npcManager.interactWithReceptionist(this.localState);
        this.cameraCtrl.focusCharacterFront(npcPos.x, npcPos.z, 0);
        this.localAvatar.triggerEmote('wave');
        this.sound.playEmote();
        this.ui.openReceptionModal();
      });
      return;
    }

    // 6. 工讀生 NPC「阿凱」（點擊瞬間阿凱立即停下走動／澆花動作，絕不倒退走！）
    if (data.interactType === 'internNpc') {
      const st = this.npcManager.internState;
      const standPos = this.npcManager.freezeNpcOnClick('internNpc', null, this.localState);
      this._walkToAndRun(standPos, () => {
        this._facePoint({ x: st.x, z: st.z });
        this.npcManager.interactWithIntern(this.localState);
        this.cameraCtrl.focusCharacterFront(st.x, st.z, st.rotY);
        this.localAvatar.triggerEmote('wave');
        this.sound.playEmote();
        this.ui.openInternModal(this.npcManager.getInternStatusSummary());
      });
      return;
    }

    // 7. 點擊自己或其他在線真人角色（點自己轉向正面並拉近正視；點他人走近並正面面對對方！）
    if (data.interactType === 'player') {
      if (data.playerUid === this.sessionId) {
        if (!this.localState.seatId) {
          this._facePoint({ x: this.localState.x, z: this.localState.z + 1.0 });
        }
        this.cameraCtrl.focusCharacterFront(this.localState.x, this.localState.z, this.localState.rotY);
        this.localAvatar.triggerEmote('wave');
        this.sound.playEmote();
        return;
      }
      const target = this.latestPresenceList.find((p) => p.uid === data.playerUid);
      if (target) {
        const tx = target.x || 0;
        const tz = target.z || 0;
        const dist = Math.hypot(tx - this.localState.x, tz - this.localState.z);
        if (dist > 1.25) {
          const meetSpot = this.collision.findNearestWalkable(tx - 0.32, tz + 0.86);
          this._walkToAndRun(meetSpot, () => {
            this._facePoint({ x: tx, z: tz });
            this.cameraCtrl.focusCharacterFront(tx, tz, target.rotY ?? 0);
            this.sendNudgeTo(target);
          });
        } else {
          this._facePoint({ x: tx, z: tz });
          this.cameraCtrl.focusCharacterFront(tx, tz, target.rotY ?? 0);
          this.sendNudgeTo(target);
        }
      }
      return;
    }

    // 8. 點擊座位（工位／會議席／毛布沙發：若該席有 NPC 坐著，NPC 立即禮讓並前往其他空位待命，絕不同座重疊！）
    if (data.interactType === 'seat') {
      const seat = SEAT_MAP[data.seatId];
      if (!seat) return;
      if (this.localState.seatId === seat.id) {
        this.standUpFromSeat();
        return;
      }
      const occupant = this.latestPresenceList.find(
        (p) => p.uid !== this.sessionId && p.seatId === seat.id
      );
      if (occupant) {
        this.ui.showToast(`${seat.label} 目前由 ${occupant.nickname} 使用中`, 'warn');
        return;
      }
      this.pendingSeatId = seat.id;
      this.npcManager.askStaffToYieldSeat(seat.id, Boolean(this.profile?.isGuest));
      this._walkToAndRun(seat.exitPos, () => this._sitOnSeat(seat), seat.id);
      return;
    }

    // 9. 共享白板
    if (data.interactType === 'whiteboard') {
      this._walkToAndRun(INTERACTABLES.whiteboard.standPos, () => {
        this._facePoint(INTERACTABLES.whiteboard.lookAt);
        this.whiteboardModal.open();
      });
      return;
    }

    // 10. 咖啡機與點心吧
    if (data.interactType === 'coffeeMachine') {
      this._walkToAndRun(INTERACTABLES.coffeeMachine.standPos, () => {
        this._facePoint(INTERACTABLES.coffeeMachine.lookAt);
        this.pourCoffee();
      });
      return;
    }

    if (data.interactType === 'snackBar') {
      this._walkToAndRun(INTERACTABLES.snackBar.standPos, () => {
        this._facePoint(INTERACTABLES.snackBar.lookAt);
        this.takeSnack();
      });
      return;
    }

    // 11. 影印機（觸發蓋子下方「翠綠色雷射掃描光束」動態掃描！）
    if (data.interactType === 'printerStation') {
      this._walkToAndRun(INTERACTABLES.printerStation.standPos, () => {
        this._facePoint(INTERACTABLES.printerStation.lookAt);
        this.furnitureArtifacts.triggerPrinterScan(3.4);
        this.sound.playPrint();
        this.showLocalBubble('🖨️ 正在用綠光掃描並列印專案文件...', false);
        this.ui.showToast('🖨️ 影印機已啟動綠光掃描光束列印文件！');
      });
      return;
    }

    // 12. 檔案資料櫃 → 開啟指定 Google Drive 團隊檔案櫃彈窗
    if (data.interactType === 'fileCabinets') {
      this._walkToAndRun(INTERACTABLES.fileCabinets.standPos, () => {
        this._facePoint(INTERACTABLES.fileCabinets.lookAt);
        this.sound.playMessage();
        this.ui.openDriveModal();
      });
      return;
    }

    // 13. 垃圾桶
    if (data.interactType === 'trashBin') {
      const bin = TRASH_BINS.find((b) => b.id === data.trashId) || TRASH_BINS[0];
      this._walkToAndRun(bin.standPos, () => {
        this._facePoint(bin.pos);
        if (this.localState.hasCoffee || this.localState.hasSnack) {
          this.localState.hasCoffee = false;
          this.localState.hasSnack = false;
          this.sound.playTrash();
          this.showLocalBubble('🗑️ 已做好環保分類丟入垃圾桶！', false);
          this._pushMyPresence(true);
          this.ui.showToast(`🗑️ 已將手中物品分類投入${bin.label}`);
        } else {
          this.ui.showToast(`🗑️ 這是${bin.label}（桌上放置超過 30 分鐘的咖啡將由工讀生收來這裡丟）`);
        }
      });
      return;
    }

    // 14. 公司公佈欄
    if (data.interactType === 'bulletinBoard') {
      this._walkToAndRun(INTERACTABLES.bulletinBoard.standPos, () => {
        this._facePoint(INTERACTABLES.bulletinBoard.lookAt);
        this.bulletinModal.open();
      });
    }
  }

  _walkToAndRun(targetPos, action, targetSeatId = null) {
    this.pendingSeatId = targetSeatId;
    if (this.localState.seatId) {
      this.standUpFromSeat(false);
    }
    const dist = Math.hypot(targetPos.x - this.localState.x, targetPos.z - this.localState.z);
    if (dist < 0.72) {
      this.navPath = [];
      this.pendingArrivalAction = null;
      action();
      return;
    }
    this.interaction.showDestinationMarker(targetPos.x, targetPos.z);
    this.navPath = this.collision.findPath(this.localState.x, this.localState.z, targetPos.x, targetPos.z);
    this.pendingArrivalAction = action;
    if (this.navPath.length === 0) {
      action();
    }
  }

  _facePoint(pt) {
    this.localState.rotY = Math.atan2(pt.x - this.localState.x, pt.z - this.localState.z);
    this.localAvatar.root.rotation.y = this.localState.rotY;
    this._pushMyPresence(true);
  }

  _sitOnSeat(seat) {
    const occupant = this.latestPresenceList.find(
      (p) => p.uid !== this.sessionId && p.seatId === seat.id
    );
    if (occupant) {
      this.pendingSeatId = null;
      this.ui.showToast(`${seat.label} 剛剛已被 ${occupant.nickname} 坐下囉`, 'warn');
      return;
    }
    this.npcManager.askStaffToYieldSeat(seat.id, Boolean(this.profile?.isGuest));
    this.pendingSeatId = null;
    this.localState.seatId = seat.id;
    this.localState.x = seat.x;
    this.localState.z = seat.z;
    this.localState.rotY = seat.rotY;
    this.localState.moving = false;
    this.navPath = [];
    this.pendingArrivalAction = null;

    const placedItems = [];
    const tableZone = seat.type === 'sofa' ? 'lounge' : seat.type;

    // 嚴格將咖啡與點心放於鍵盤外的純淨空地 drinkSpot / snackSpot！
    if (this.localState.hasCoffee && seat.drinkSpot) {
      this.tableItems.placeItem({
        kind: 'coffee',
        zone: tableZone,
        seatId: seat.id,
        ownerUid: this.sessionId,
        pos: seat.drinkSpot,
        standPos: seat.exitPos,
      });
      this.localState.hasCoffee = false;
      placedItems.push('咖啡');
    }

    if (this.localState.hasSnack && (seat.snackSpot || seat.drinkSpot)) {
      this.tableItems.placeItem({
        kind: 'snack',
        zone: tableZone,
        seatId: seat.id,
        ownerUid: this.sessionId,
        pos: seat.snackSpot || seat.drinkSpot,
        standPos: seat.exitPos,
      });
      this.localState.hasSnack = false;
      placedItems.push('點心');
    }

    this.localAvatar.root.position.set(seat.x, 0, seat.z);
    this.localAvatar.root.rotation.y = seat.rotY;
    this.sound.playSit();
    this.ui.setSeatedContext(seat);
    this._pushMyPresence(true);

    if (placedItems.length > 0) {
      this.ui.showToast(`已入座 ${seat.jobTitle || seat.label}，${placedItems.join('與')}已自動放在桌上空位（避開鍵盤）`);
    } else if (seat.isSuperComputerSeat) {
      this.ui.showToast('⚡ 已入座超級電腦席 M8，點擊前方超級電腦可開啟雲端核心專案！');
    } else if (seat.type === 'meeting') {
      this.ui.showToast(`已入座 ${seat.label}，前方已備好筆電與共享白板 📝`);
    } else if (seat.type === 'sofa') {
      this.ui.showToast(`已坐上毛布${seat.label}，工讀生阿凱將為您奉上咖啡與點心 ☕🍪`);
    } else {
      this.ui.showToast(`已入座 ${seat.jobTitle}（${seat.label}），可點下方「⌨️ 敲鍵盤」專注辦公！`);
    }
  }

  standUpFromSeat(showNotice = true) {
    if (!this.localState.seatId) return;
    const safeExit = this.collision.getSafeExitForSeat(this.localState.seatId);
    this.localState.seatId = null;
    this.localState.x = safeExit.x;
    this.localState.z = safeExit.z;
    this.localAvatar.root.position.set(safeExit.x, 0, safeExit.z);
    this.ui.setSeatedContext(null);
    this._pushMyPresence(true);
    if (showNotice) this.ui.showToast('已起身回到走道');
  }

  triggerDeskTyping() {
    if (!this.localState.seatId) return;
    this.localAvatar.triggerTyping(3.0);
    this.sound.playKeyboard();
    this.showLocalBubble('⌨️ 專注敲打鍵盤辦公中...', false);
    this.sync.sendInteraction({ kind: 'typing', fromNickname: this.profile?.nickname });
  }

  pourCoffee() {
    this.localState.hasCoffee = true;
    this.sound.playCoffee();
    this.showLocalBubble('☕ 倒了一杯香醇手沖咖啡！', false);
    this._pushMyPresence(true);
    this.ui.showToast('☕ 右手已端起熱咖啡！入座或點擊桌子即可放在桌上空位');
  }

  takeSnack() {
    this.localState.hasSnack = true;
    this.sound.playSnack();
    this.showLocalBubble('🍪 拿了一盤手作餅乾與馬卡龍！', false);
    this._pushMyPresence(true);
    this.ui.showToast('🍪 已從免費點心吧取用點心，坐下或點桌子可擺上空位！');
  }

  async performCheckIn() {
    if (!this.profile) return;
    if (this.profile.isGuest) {
      this.ui.showToast('👋 貴賓客戶免員工打卡，系統已自動登記您的參觀訪客紀錄！');
      return;
    }
    const { already } = await this.sync.checkInToday(this.profile);
    this.sound.playCheckIn();
    if (already) {
      this.ui.showToast('✅ 您今天已經打過卡囉！');
      this.bulletinModal.open();
    } else {
      this.localAvatar.triggerEmote('cheers');
      this.showLocalBubble('🔔 早安！上班打卡成功！', false);
      this.ui.showToast(`🎉 打卡成功！${this.profile.nickname} 今日上班報到完成`);
      this._refreshSharedViews();
    }
  }

  triggerEmote(emoteId) {
    if (!this.profile) return;
    const meta = EMOTE_ACTIONS[emoteId];
    if (!meta) return;
    this.localAvatar.triggerEmote(emoteId);
    this.sound.playEmote();
    this.showLocalBubble(meta.emoji, true);
    this.sync.sendInteraction({
      kind: 'emote',
      emoteId,
      fromNickname: this.profile.nickname,
    });
  }

  sendNudgeTo(target) {
    if (!this.profile || !target) return;
    this.localAvatar.triggerEmote('wave');
    this.sound.playEmote();
    this.showLocalBubble(`👋 嗨 ${target.nickname}！`, false);
    this.sync.sendInteraction({
      kind: 'nudge',
      targetUid: target.uid,
      fromNickname: this.profile.nickname,
    });
    this.ui.showToast(`👋 已向 ${target.nickname} 送出敲肩提醒！`);
  }

  showLocalBubble(text, isEmote = false) {
    this.localState.bubble = {
      text: String(text).slice(0, 80),
      isEmote,
      ts: Date.now(),
    };
    this._pushMyPresence(true);
  }

  _pushMyPresence(immediate = false) {
    if (!this.profile || !this.hasEnteredOffice) return;
    this.sync.updatePresence({
      nickname: this.profile.nickname,
      role: this.profile.role,
      avatarId: this.profile.avatarId,
      status: this.localState.status,
      x: this.localState.x,
      z: this.localState.z,
      rotY: this.localState.rotY,
      moving: this.localState.moving,
      seatId: this.localState.seatId,
      hasCoffee: this.localState.hasCoffee,
      hasSnack: this.localState.hasSnack,
      bubble: this.localState.bubble,
    }, immediate);
  }

  _reconcileRemotePlayers(presenceList) {
    const remoteList = presenceList.filter((p) => p.uid && p.uid !== this.sessionId);
    const maxRemote = this.sceneManager.isMobile ? 15 : 30;

    remoteList.sort((a, b) => {
      const da = Math.hypot((a.x || 0) - this.localState.x, (a.z || 0) - this.localState.z);
      const db = Math.hypot((b.x || 0) - this.localState.x, (b.z || 0) - this.localState.z);
      return da - db;
    });

    const visibleIds = new Set(remoteList.slice(0, maxRemote).map((p) => p.uid));
    const allIds = new Set(remoteList.map((p) => p.uid));

    remoteList.forEach((p) => {
      let entry = this.remoteAvatars.get(p.uid);
      if (!entry) {
        const controller = new AvatarController({
          uid: p.uid,
          presetId: p.avatarId || 'engineer',
          isLocal: false,
        });
        controller.root.position.set(p.x || 0, 0, p.z || 0);
        controller.root.rotation.y = p.rotY || 0;
        this.sceneManager.scene.add(controller.root);
        entry = {
          controller,
          data: p,
          curX: p.x || 0,
          curZ: p.z || 0,
          curRotY: p.rotY || 0,
          visible: true,
        };
        this.remoteAvatars.set(p.uid, entry);
      } else {
        if (entry.controller.presetId !== p.avatarId) {
          entry.controller.buildModel(p.avatarId);
        }
        entry.data = p;
      }

      const shouldShow = visibleIds.has(p.uid);
      entry.visible = shouldShow;
      entry.controller.root.visible = shouldShow;
    });

    for (const [uid, entry] of this.remoteAvatars.entries()) {
      if (!allIds.has(uid)) {
        this.sceneManager.scene.remove(entry.controller.root);
        this.remoteAvatars.delete(uid);
      }
    }

    const occupied = new Set();
    presenceList.forEach((p) => {
      if (p.seatId) occupied.add(p.seatId);
    });
    const occSig = Array.from(occupied).sort().join(',');
    if (occSig !== this.lastOccupiedSig) {
      this.lastOccupiedSig = occSig;
      this.furnitureArtifacts.updateSeatOccupancy(occupied);
    }

    this.ui.updateOnlineList(presenceList, this.sessionId);
  }

  _refreshSharedViews() {
    const shared = this.sync.shared || {};
    const announcements = this.sync.getAnnouncements();
    const checkIns = this.sync.getTodayCheckIns();
    const visitors = this.sync.getTodayVisitors();
    const analytics = this.sync.getVisitAnalytics();
    const roster = this.sync.getStaffRoster();
    const totalOnline = Math.max(1, this.latestPresenceList.length);
    const maxRemote = this.sceneManager.isMobile ? 15 : 30;

    this.ui.updateCounts({
      totalOnline,
      maxRemote,
      checkinCount: checkIns.length,
      visitorCount: visitors.length,
      dailyVisits: analytics.daily,
    });

    // 同步 12 席團隊編制（NPC 轉真人帳號與 3D 職務名牌）
    const rosterSig = JSON.stringify(roster.map((r) => [r.seatId, r.mode, r.jobTitle, r.humanAccount]));
    if (rosterSig !== this.lastRosterSig) {
      this.lastRosterSig = rosterSig;
      this.npcManager.syncStaffRoster(roster);
      this.sceneManager.requestShadowUpdate();
      this.setupModal.setRoster(roster);
      roster.forEach((r) => {
        const seat = SEAT_MAP[r.seatId];
        if (seat) seat.jobTitle = r.jobTitle;
        this.furnitureArtifacts.updateDeskNameplate(r.seatId, {
          jobTitle: r.jobTitle,
          isHuman: r.mode === 'human',
          accountName: r.humanAccount || '',
        });
      });
    }

    const wbSig = JSON.stringify([shared.whiteboard || [], shared.meetingLink || null]);
    if (wbSig !== this.lastWhiteboardSig) {
      this.lastWhiteboardSig = wbSig;
      this.furnitureArtifacts.updateWhiteboardTexture(shared.whiteboard || [], shared.meetingLink);
      this.whiteboardModal.updateData(shared.whiteboard || [], shared.meetingLink);
    }

    const bullSig = JSON.stringify([
      announcements,
      totalOnline,
      checkIns.length,
      visitors,
      analytics.daily,
      this.profile?.nickname || '',
      Boolean(this.profile?.isGuest),
    ]);
    if (bullSig !== this.lastBulletinSig) {
      this.lastBulletinSig = bullSig;
      this.furnitureArtifacts.updateBulletinTexture({
        announcements,
        onlineCount: totalOnline,
        checkinCount: checkIns.length,
        visitorCount: visitors.length,
        dailyVisits: analytics.daily,
      });
      this.bulletinModal.updateData({
        announcements,
        checkIns,
        visitors,
        onlineCount: totalOnline,
        myNickname: this.profile?.nickname || '',
        isGuest: Boolean(this.profile?.isGuest),
      });
    }
  }

  // ==================== 高效能 60fps 渲染主迴圈 ====================

  _startLoop() {
    if (this.rafId || this.isPaused) return;
    const tick = (now) => {
      if (this.isPaused) {
        this.rafId = null;
        return;
      }
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;

      this._updateLocalMovement(dt);
      this._updateRemoteAvatars(dt);
      this.npcManager.update(dt, {
        localUid: this.sessionId,
        localPos: this.localState,
        localSeatId: this.localState.seatId,
        pendingSeatId: this.pendingSeatId,
        presenceList: this.latestPresenceList,
      });
      this.furnitureArtifacts.updateAnimations(dt);

      // 即時同步玩家與跨區 NPC（會議室／沙發／工位）的座位光圈狀態
      const occ = this._occupiedSet;
      occ.clear();
      if (this.localState.seatId) occ.add(this.localState.seatId);
      for (let i = 0; i < this.latestPresenceList.length; i += 1) {
        const sid = this.latestPresenceList[i].seatId;
        if (sid) occ.add(sid);
      }
      this.npcManager.appendNpcOccupiedSeats(occ);
      if (occ.size !== this._lastOccSize || this._frameCounter === undefined || (this._frameCounter % 20 === 0)) {
        this._lastOccSize = occ.size;
        this.furnitureArtifacts.updateSeatOccupancy(occ);
      }
      this._frameCounter = ((this._frameCounter || 0) + 1) % 600;

      this.clockRefreshTimer += dt;
      if (this.clockRefreshTimer >= 15) {
        this.clockRefreshTimer = 0;
        this.officeArtifacts.updateClock?.();
      }

      this.sceneManager.update(dt);
      this.cameraCtrl.update(dt, this.localState);
      this.occlusion.update(dt, this.localAvatar.root.position);
      this.interaction.update(dt);

      // 重用預分配陣列與快取物件，每分鐘省去超過 5 萬次暫存物件 GC 分配！
      const renderedPlayers = this._renderedPlayers;
      renderedPlayers.length = 0;
      if (this.profile && this.hasEnteredOffice) {
        const le = this._localRenderEntry;
        le.nickname = isBossAccount(this.profile.nickname)
          ? `👑 ${this.profile.nickname}`
          : this.profile.nickname;
        le.role = this.profile.role;
        le.status = this.localState.status;
        le.bubble = this.localState.bubble;
        le.avatar = this.localAvatar;
        renderedPlayers.push(le);
      }
      this.remoteAvatars.forEach((entry, uid) => {
        if (!entry.visible) return;
        if (!entry.renderItem) {
          entry.renderItem = { uid, isLocal: false, showPill: true, nickname: '', role: '', status: 'available', bubble: null, avatar: entry.controller };
        }
        const ri = entry.renderItem;
        ri.nickname = isBossAccount(entry.data.nickname)
          ? `👑 ${entry.data.nickname}`
          : entry.data.nickname;
        ri.role = entry.data.role;
        ri.status = entry.data.status;
        ri.bubble = entry.data.bubble;
        renderedPlayers.push(ri);
      });
      this.npcManager.appendRenderEntriesForNameplates(renderedPlayers, this.hoveredNpcUid);
      this.nameplateOverlay.update(this.sceneManager.camera, renderedPlayers);

      this.sceneManager.render();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _updateLocalMovement(dt) {
    const moveSpeed = 6.8;

    let inputX = 0;
    let inputY = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputY += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;

    const hasManualInput = Math.hypot(inputX, inputY) > 0.08;
    let moved = false;

    if (hasManualInput && this.profile && this.hasEnteredOffice) {
      this.hasMovedSinceBoot = true;
      this.pendingSeatId = null;
      if (this.localState.seatId) {
        this.standUpFromSeat(false);
      }
      this.navPath = [];
      this.pendingArrivalAction = null;

      this.sceneManager.camera.getWorldDirection(this._camForward);
      this._camForward.y = 0;
      if (this._camForward.lengthSq() < 0.0001) this._camForward.set(0, 0, -1);
      this._camForward.normalize();
      this._camRight.set(-this._camForward.z, 0, this._camForward.x);

      const mag = Math.hypot(inputX, inputY) || 1;
      const nx = inputX / mag;
      const ny = inputY / mag;

      const worldDx = (this._camRight.x * nx - this._camForward.x * ny) * moveSpeed * dt;
      const worldDz = (this._camRight.z * nx - this._camForward.z * ny) * moveSpeed * dt;

      const resolved = this.collision.resolveMove(this.localState.x, this.localState.z, worldDx, worldDz);
      const stepDist = Math.hypot(resolved.x - this.localState.x, resolved.z - this.localState.z);
      if (stepDist > 0.0005) {
        this.localState.x = resolved.x;
        this.localState.z = resolved.z;
        const targetRot = Math.atan2(worldDx, worldDz);
        this.localState.rotY = lerpAngle(this.localState.rotY, targetRot, Math.min(1, dt * 16));
        moved = true;
      }
    } else if (this.navPath.length > 0 && !this.localState.seatId) {
      let remaining = moveSpeed * dt;

      while (remaining > 0 && this.navPath.length > 0) {
        const nextPt = this.navPath[0];
        const dx = nextPt.x - this.localState.x;
        const dz = nextPt.z - this.localState.z;
        const dist = Math.hypot(dx, dz);

        if (dist <= remaining + 0.04) {
          this.localState.x = nextPt.x;
          this.localState.z = nextPt.z;
          remaining -= dist;
          this.navPath.shift();
          this.navStuckTime = 0;
          moved = true;
          if (this.navPath.length === 0 && this.pendingArrivalAction) {
            const action = this.pendingArrivalAction;
            this.pendingArrivalAction = null;
            action();
            break;
          }
        } else {
          const vx = (dx / dist) * remaining;
          const vz = (dz / dist) * remaining;
          const resolved = this.collision.resolveMove(this.localState.x, this.localState.z, vx, vz);
          const actualStep = Math.hypot(resolved.x - this.localState.x, resolved.z - this.localState.z);
          this.localState.x = resolved.x;
          this.localState.z = resolved.z;
          const targetRot = Math.atan2(dx, dz);
          this.localState.rotY = lerpAngle(this.localState.rotY, targetRot, Math.min(1, dt * 16));
          moved = true;

          if (actualStep < remaining * 0.25) {
            this.navStuckTime += dt;
            if (this.navStuckTime > 0.35) {
              this.navStuckTime = 0;
              const finalGoal = this.navPath[this.navPath.length - 1];
              const replanned = finalGoal
                ? this.collision.findPath(this.localState.x, this.localState.z, finalGoal.x, finalGoal.z)
                : [];
              if (replanned.length > 0) {
                this.navPath = replanned;
              } else {
                this.navPath.shift();
              }
            }
          } else {
            this.navStuckTime = 0;
          }
          break;
        }
      }
    } else if (!this.localState.seatId) {
      // 站立待機防重疊微避讓：若有其他在線真人角色貼近 < 0.76m，柔和滑開保持個人空間！
      let pushX = 0;
      let pushZ = 0;
      this.remoteAvatars.forEach((rem) => {
        if (!rem.visible || rem.data?.seatId) return;
        const dx = this.localState.x - rem.curX;
        const dz = this.localState.z - rem.curZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.76) {
          const ux = dist > 0.001 ? dx / dist : 1;
          const uz = dist > 0.001 ? dz / dist : 0;
          const amt = Math.min(0.76 - dist, (0.76 - dist) * 4.5 * dt);
          pushX += ux * amt;
          pushZ += uz * amt;
        }
      });
      if (Math.abs(pushX) > 0.0004 || Math.abs(pushZ) > 0.0004) {
        const res = this.collision.resolveMove(this.localState.x, this.localState.z, pushX, pushZ);
        if (Math.hypot(res.x - this.localState.x, res.z - this.localState.z) > 0.0005) {
          this.localState.x = res.x;
          this.localState.z = res.z;
          moved = true;
        }
      }
    }

    const wasMoving = this.localState.moving;
    this.localState.moving = moved;

    const currentSeat = this.localState.seatId ? SEAT_MAP[this.localState.seatId] : null;
    this.localAvatar.root.position.set(this.localState.x, 0, this.localState.z);
    this.localAvatar.root.rotation.y = this.localState.rotY;
    this.localAvatar.updateAnimation(dt, {
      moving: moved,
      seated: Boolean(currentSeat),
      seatY: currentSeat?.seatY ?? 0.46,
      atTable: currentSeat ? currentSeat.type !== 'sofa' : true,
      hasCoffee: this.localState.hasCoffee,
      hasSnack: this.localState.hasSnack,
    });

    if (moved || wasMoving !== moved) {
      this._pushMyPresence(false);
    }
    return moved;
  }

  _updateRemoteAvatars(dt) {
    let anyRemoteMoved = false;
    const smooth = Math.min(1, dt * 12);
    this.remoteAvatars.forEach((entry) => {
      if (!entry.visible) return;
      const d = entry.data;
      const tx = d.x ?? entry.curX;
      const tz = d.z ?? entry.curZ;
      const trot = d.rotY ?? entry.curRotY;

      const dist = Math.hypot(tx - entry.curX, tz - entry.curZ);
      if (dist > 0.015) anyRemoteMoved = true;
      entry.curX += (tx - entry.curX) * smooth;
      entry.curZ += (tz - entry.curZ) * smooth;
      entry.curRotY = lerpAngle(entry.curRotY, trot, smooth);

      const remoteSeat = d.seatId ? SEAT_MAP[d.seatId] : null;
      entry.controller.root.position.set(entry.curX, 0, entry.curZ);
      entry.controller.root.rotation.y = entry.curRotY;
      entry.controller.updateAnimation(dt, {
        moving: Boolean(d.moving) || dist > 0.08,
        seated: Boolean(remoteSeat),
        seatY: remoteSeat?.seatY ?? 0.46,
        atTable: remoteSeat ? remoteSeat.type !== 'sofa' : true,
        hasCoffee: Boolean(d.hasCoffee),
        hasSnack: Boolean(d.hasSnack),
      });
    });
    return anyRemoteMoved;
  }
}

const app = new VirtualOfficeApp();
app.start().catch((err) => {
  console.error('[WEiCiTY_CO Virtual Office] 啟動失敗：', err);
  const reason = err?.message ? `（原因：${err.message}）` : '';
  setBootProgress(100, `初始化發生錯誤${reason}，請重新整理頁面。`);
});
