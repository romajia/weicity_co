/**
 * 辦公室全員 NPC 智慧管理系統 (NPCManager)
 * 1. 入口服務台行政 NPC（「小琳｜櫃檯行政」）：端坐迎賓、點擊引導預約日曆
 * 2. 辦公室工讀生 NPC（「阿凱｜辦公室工讀生」）：
 *    - 沙發區有訪客入座 → 泡咖啡＋拿點心送到橢圓長桌招待
 *    - 訪客離開後 → 收桌子並走到流理台水槽洗杯子
 *    - 辦公桌／會議桌放置超過 30 分鐘的咖啡 → 主動拿去分類垃圾桶丟棄
 *    - 拿灑水壺幫植物澆水與日常整理辦公室
 * 3. 12 席工位專業員工 NPC（隨管理後台「NPC 轉真人」動態進出退場）：
 *    - 平時在各自工位上敲鍵盤專注辦公
 *    - BOSS (maja / ezlife) 或玩家點擊找他時，會熱情聊聊自己的專業領域進度
 *    - 偶爾主動走去相關部門 NPC 旁聊工作上的事，或起身到茶水間走動休息後回座
 */

import {
  INTERACTABLES,
  LOUNGE_SERVICE_SPOTS,
  TRASH_BINS,
  PLANT_STATIONS,
  SEAT_MAP,
  DEFAULT_STAFF_ROSTER,
} from '../config/officeLayout.js';
import { AvatarController } from './AvatarFactory.js';

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

const PATROL_POINTS = [
  { pos: PLANT_STATIONS[1].standPos, lookAt: PLANT_STATIONS[1].pos, isWatering: true, msg: '🌿 拿灑水壺幫北窗琴葉榕澆水中...' },
  { pos: { x: -10.85, z: -6.15 }, lookAt: { x: -12.35, z: -6.15 }, isWatering: false, msg: '📁 整理團隊檔案櫃資料夾中...' },
  { pos: PLANT_STATIONS[0].standPos, lookAt: PLANT_STATIONS[0].pos, isWatering: true, msg: '🌿 拿灑水壺幫西北琴葉榕澆水中...' },
  { pos: { x: -10.85, z: -0.25 }, lookAt: { x: -12.2, z: -0.25 }, isWatering: false, msg: '🖨️ 檢查印表機紙匣並補充 A4 紙張' },
  { pos: PLANT_STATIONS[3].standPos, lookAt: PLANT_STATIONS[3].pos, isWatering: true, msg: '🌿 幫茶水間龜背芋細心澆水中...' },
  { pos: { x: 10.6, z: -6.5 }, lookAt: { x: 7.5, z: -4.3 }, isWatering: false, msg: '✨ 巡視玻璃會議室筆電與超級電腦整潔' },
];

// 跨部門專業 NPC 互聊工作劇本庫
const CROSS_DEPT_SCRIPTS = [
  {
    from: 'desk-02', to: 'desk-08',
    ask: 'Ray，新版毛布沙發介面跟設計系統間距我都標註好囉 🎨',
    reply: '收到 Mia！我馬上套進去順便最佳化渲染效能 ⚡',
  },
  {
    from: 'desk-04', to: 'desk-07',
    ask: 'Max，後台每日／每週／每月上線儀表板這週能驗收嗎？📋',
    reply: '沒問題 Kevin！資料聚合跟圖表剛剛都實作測試完了 📊',
  },
  {
    from: 'desk-01', to: 'desk-03',
    ask: 'Chloe，這季奶油木質主視覺的色階平衡做得超溫潤！✨',
    reply: '謝謝總監！我等等把最終版設計原檔同步進雲端檔案櫃 📁',
  },
  {
    from: 'desk-05', to: 'desk-06',
    ask: 'Yuna，週四的創辦人專訪文案配我們的新版視覺一定很吸睛 📣',
    reply: '剛潤完最後一段囉 Nina，等妳排程上線衝一波自然流量 📖',
  },
  {
    from: 'desk-10', to: 'desk-11',
    ask: 'Owen，客戶最常問的產品亮點跟方案比較表我整理好了 ✨',
    reply: '太及時了 Eva！下週三的企業合作提案剛好派上用場 🤝',
  },
  {
    from: 'desk-09', to: 'desk-07',
    ask: 'Max，管理員加鹽 SHA-256 與資料庫安全規則我都複核完了 🔐',
    reply: '太穩了 Sam！這樣 BOSS 們在後台管理編制與公告就超安心 👍',
  },
  {
    from: 'desk-12', to: 'desk-01',
    ask: '總監，橢圓長桌配落地琴葉榕的動線視覺是不是寬敞很多？🌿',
    reply: '質感大升級 Tina！整個空間終於有精品文創工作室的氣場了 ✨',
  },
];

export class NPCManager {
  constructor({ scene, collision, tableItems, sound, onToast }) {
    this.scene = scene;
    this.collision = collision;
    this.tableItems = tableItems;
    this.sound = sound;
    this.onToast = onToast;

    this.receptionist = null;
    this.intern = null;
    this.staffNpcs = new Map(); // seatId -> staffState

    this.receptionGreetCooldown = 0;
    this.receptionIdleTimer = 8;

    // 跨區域多元活動排程（工位互訪／玻璃會議室小組討論／毛布沙發區放鬆休息）
    this.staffSocialCooldown = 3.2;
    this.scriptCursor = 0;
    this.sofaCursor = 0;
    this.meetingPairCursor = 0;
    this.activityCycle = 0;
    this._sepPeers = [];

    this.internState = {
      x: 1.2,
      z: 3.2,
      rotY: 0,
      moving: false,
      hasCoffee: false,
      hasSnack: false,
      washing: false,
      watering: false,
      taskType: 'idle',
      stepQueue: [],
      waitTimer: 0,
      statusText: '正在巡視整理辦公室與幫植物澆水',
      bubble: null,
      patrolIdx: 0,
      loungeEmptySeconds: 0,
      forceDisposeRequested: false,
      talkFreezeTimer: 0,
    };

    this._spawnCoreNPCs();
    this.syncStaffRoster(DEFAULT_STAFF_ROSTER);
  }

  _spawnCoreNPCs() {
    const recCfg = INTERACTABLES.receptionDesk.npcPos;
    const recAvatar = new AvatarController({
      uid: 'npc-receptionist',
      presetId: 'receptionist',
      npcType: 'receptionist',
    });
    recAvatar.root.position.set(recCfg.x, 0, recCfg.z);
    recAvatar.root.rotation.y = recCfg.rotY;
    this.scene.add(recAvatar.root);

    this.receptionist = {
      uid: 'npc-receptionist',
      nickname: '小琳',
      role: '櫃檯行政・預約諮詢',
      status: 'available',
      avatar: recAvatar,
      bubble: { text: '歡迎來到 WEiCiTY_CO！點擊服務台可預約諮詢 📅', ts: Date.now() },
    };

    const internAvatar = new AvatarController({
      uid: 'npc-intern',
      presetId: 'intern',
      npcType: 'intern',
    });
    internAvatar.root.position.set(this.internState.x, 0, this.internState.z);
    internAvatar.root.rotation.y = this.internState.rotY;
    this.scene.add(internAvatar.root);

    this.intern = {
      uid: 'npc-intern',
      nickname: '阿凱',
      role: '辦公室工讀生',
      status: 'available',
      avatar: internAvatar,
      bubble: { text: '大家好！我負責澆花整理環境與茶水招待 ✨', ts: Date.now() },
    };
  }

  /**
   * 依據後台團隊編制動態建立／更新／退場 12 席專業 NPC
   */
  syncStaffRoster(rosterList) {
    const activeNpcSeatIds = new Set();

    (rosterList || []).forEach((item) => {
      const seat = SEAT_MAP[item.seatId];
      if (!seat) return;

      if (item.mode === 'npc') {
        activeNpcSeatIds.add(item.seatId);
        const existing = this.staffNpcs.get(item.seatId);
        if (!existing) {
          const base = DEFAULT_STAFF_ROSTER.find((d) => d.seatId === item.seatId) || item;
          const avatar = new AvatarController({
            uid: `npc-staff-${item.seatId}`,
            presetId: item.avatarId || base.avatarId || 'engineer',
            npcType: 'staffNpc',
            seatId: item.seatId,
            interactLabel: `找 ${item.npcName || base.npcName}（${item.jobTitle}）聊聊專業 💬`,
          });
          avatar.root.position.set(seat.x, 0, seat.z);
          avatar.root.rotation.y = seat.rotY;
          this.scene.add(avatar.root);

          this.staffNpcs.set(item.seatId, {
            uid: `npc-staff-${item.seatId}`,
            seatId: item.seatId,
            npcName: item.npcName || base.npcName || '夥伴',
            jobTitle: item.jobTitle || base.jobTitle || '專員',
            specialty: base.specialty || '專業領域',
            bossLines: base.bossLines || ['BOSS 您好！我正在位子上專注推進本週工作進度！'],
            lineIdx: 0,
            avatar,
            x: seat.x,
            z: seat.z,
            rotY: seat.rotY,
            seated: true,
            activeSeatId: item.seatId,
            reservedSeatId: null,
            activityTyping: false,
            moving: false,
            mode: 'work', // work | walk_chat | meeting_sync | sofa_break | walk_break
            stepQueue: [],
            waitTimer: 0,
            talkTimer: 0,
            talkFreezeTimer: 0,
            typingPulse: Math.random() * 4,
            bubble: null,
          });
        } else {
          // 更新可能從後台修改過的職稱
          existing.jobTitle = item.jobTitle || existing.jobTitle;
        }
      }
    });

    // 若後台將某席改為真人，立即移除該席 NPC 把位子騰給真人！
    for (const [seatId, staff] of this.staffNpcs.entries()) {
      if (!activeNpcSeatIds.has(seatId)) {
        this.scene.remove(staff.avatar.root);
        this.staffNpcs.delete(seatId);
      }
    }
  }

  /**
   * 玩家點擊 NPC 的瞬間立即呼叫：讓走動／澆花／打字中的 NPC 當場原地停下動作並面向玩家，且鎖定位置絕不倒退走！
   */
  freezeNpcOnClick(npcType, seatId = null, visitorPos = null) {
    if (npcType === 'internNpc') {
      const st = this.internState;
      if (!st) return { x: 0, z: 0 };
      st.moving = false;
      st.watering = false;
      st.washing = false;
      st.talkFreezeTimer = 7.5;
      if (st.stepQueue[0]?.type === 'walk') {
        st.stepQueue[0].path = null;
      }

      let dirX = 0;
      let dirZ = 1;
      if (visitorPos) {
        const dx = visitorPos.x - st.x;
        const dz = visitorPos.z - st.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.05) {
          dirX = dx / d;
          dirZ = dz / d;
          st.rotY = Math.atan2(dx, dz);
          this.intern.avatar.root.rotation.y = st.rotY;
        }
      }
      const raw = this.collision.findNearestWalkable(st.x + dirX * 1.08, st.z + dirZ * 1.08);
      return this._findNonOverlappingStandSpot(raw.x, raw.z, 'npc-intern');
    }

    const staff = this.staffNpcs.get(seatId);
    const homeSeat = SEAT_MAP[seatId];
    if (!staff) return homeSeat?.exitPos || { x: 0, z: 0 };

    staff.moving = false;
    staff.talkFreezeTimer = 7.5;
    if (staff.stepQueue[0]?.type === 'walk') {
      staff.stepQueue[0].path = null;
    }

    if (staff.seated && staff.activeSeatId && SEAT_MAP[staff.activeSeatId]) {
      staff.activityTyping = false;
      staff.talkTimer = 7.5;
      staff.talkRotY = staff.rotY;
      const curSeat = SEAT_MAP[staff.activeSeatId];
      // 玩家站於出口左側 (-0.48m)，NPC 起身站於出口右側 (+0.48m)，雙方相距 ~0.96m 正面相對、0% 擠壓倒退！
      return this._findNonOverlappingStandSpot(curSeat.exitPos.x - 0.48, curSeat.exitPos.z, staff.uid);
    }

    let dirX = 0;
    let dirZ = 1;
    if (visitorPos) {
      const dx = visitorPos.x - staff.x;
      const dz = visitorPos.z - staff.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.05) {
        dirX = dx / d;
        dirZ = dz / d;
        staff.rotY = Math.atan2(dx, dz);
        staff.talkRotY = staff.rotY;
        staff.talkTimer = 7.5;
        staff.avatar.root.rotation.y = staff.rotY;
      }
    }
    const raw = this.collision.findNearestWalkable(staff.x + dirX * 1.08, staff.z + dirZ * 1.08);
    return this._findNonOverlappingStandSpot(raw.x, raw.z, staff.uid);
  }

  /**
   * BOSS 或玩家點擊某位工位 NPC 聊他的專業領域
   */
  interactWithStaffNpc(seatId, visitorName = 'BOSS', visitorPos = null, isGuest = false) {
    const staff = this.staffNpcs.get(seatId);
    if (!staff) return null;

    const line = isGuest
      ? `${visitorName}您好！歡迎蒞臨參觀，我是負責「${staff.specialty}」的 ${staff.npcName} ✨`
      : staff.bossLines[staff.lineIdx % staff.bossLines.length];
    staff.lineIdx += 1;

    // 若原本背對走道坐著辦公，禮貌起身站到椅旁固定位置迎接（與玩家保持約 1m 舒適間距，絕不後退滑步！）
    if (staff.seated) {
      this._standUpStaff(staff, 0.48);
      staff.mode = 'walk_break';
      staff.waitTimer = 5.6;
      staff.stepQueue = [];
    }

    staff.moving = false;
    staff.talkFreezeTimer = 5.8;
    if (visitorPos) {
      const dx = visitorPos.x - staff.x;
      const dz = visitorPos.z - staff.z;
      const faceAng = Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : staff.rotY;
      staff.rotY = faceAng;
      staff.talkRotY = faceAng;
      staff.talkTimer = 5.8;
      staff.avatar.root.position.set(staff.x, 0, staff.z);
      staff.avatar.root.rotation.y = faceAng;
    }
    staff.avatar.triggerEmote('wave');
    staff.bubble = { text: line, ts: Date.now() };

    this.sound?.playEmote();
    this.onToast?.(`💬 ${staff.npcName}（${staff.jobTitle}）：${line}`);
    return {
      npcName: staff.npcName,
      jobTitle: staff.jobTitle,
      specialty: staff.specialty,
      reply: line,
      visitorName,
      x: staff.x,
      z: staff.z,
      rotY: staff.rotY,
    };
  }

  interactWithReceptionist(visitorPos = null) {
    if (!this.receptionist) return;
    if (visitorPos) {
      const recPos = INTERACTABLES.receptionDesk.npcPos;
      this.receptionist.avatar.root.rotation.y = Math.atan2(visitorPos.x - recPos.x, visitorPos.z - recPos.z);
    }
    this.receptionist.avatar.triggerEmote('wave');
    this._setReceptionBubble('您好！很高興為您服務，需要預約諮詢請點擊下方按鈕開啟日曆 📅');
  }

  interactWithIntern(visitorPos = null) {
    const st = this.internState;
    if (!st) return;
    st.moving = false;
    st.watering = false;
    st.washing = false;
    st.talkFreezeTimer = 5.8;
    st.waitTimer = Math.max(st.waitTimer || 0, 3.6);
    if (visitorPos) {
      const dx = visitorPos.x - st.x;
      const dz = visitorPos.z - st.z;
      if (Math.hypot(dx, dz) > 0.05) {
        st.rotY = Math.atan2(dx, dz);
        this.intern.avatar.root.rotation.y = st.rotY;
      }
    }
    this.intern.avatar.triggerEmote('wave');
    this._setInternBubble('嗨！需要我幫忙澆花或巡收桌上的咖啡杯嗎？🧑‍🔧✨');
  }

  _standUpStaff(staff, offsetSide = 0) {
    const prevSeatId = staff.activeSeatId || staff.seatId;
    const prevSeat = prevSeatId ? SEAT_MAP[prevSeatId] : null;
    staff.seated = false;
    staff.activeSeatId = null;
    staff.activityTyping = false;
    staff.talkTimer = 0;
    if (prevSeat) {
      const safe = this._findNonOverlappingStandSpot(prevSeat.exitPos.x + offsetSide, prevSeat.exitPos.z, staff.uid);
      staff.x = safe.x;
      staff.z = safe.z;
    } else {
      const safe = this.collision.findNearestWalkable(staff.x, staff.z);
      staff.x = safe.x;
      staff.z = safe.z;
    }
  }

  /**
   * 若真人玩家／BOSS 點擊任何目前由 NPC 坐著或預約前往的位子（工位／會議室／沙發），NPC 立即貼心禮讓不重疊！
   */
  askStaffToYieldSeat(seatId, isGuest = false) {
    const targetSeat = SEAT_MAP[seatId];
    if (!targetSeat) return;

    this.staffNpcs.forEach((staff) => {
      const isUsingThisSeat = staff.activeSeatId === seatId || staff.reservedSeatId === seatId || (staff.seatId === seatId && staff.seated);
      if (!isUsingThisSeat) return;

      const wasHomeSeat = staff.seatId === seatId;
      staff.reservedSeatId = null;

      if (staff.seated) {
        this._standUpStaff(staff, 0.72);
      }

      const homeSeat = SEAT_MAP[staff.seatId];
      if (wasHomeSeat) {
        staff.mode = 'walk_break';
        staff.bubble = {
          text: isGuest
            ? '歡迎請坐體驗看看！我先去沙發茶水區走走 ☕'
            : '請坐請坐！我先去沙發茶水區走走放鬆一下 ☕',
          ts: Date.now(),
        };
        staff.waitTimer = 0;
        staff.stepQueue = [
          { type: 'walk', target: { x: 9.6, z: 4.4 }, lookAt: { x: 11.8, z: 4.4 } },
          { type: 'wait', seconds: 8.5 },
        ];
      } else if (homeSeat) {
        staff.mode = 'walk_break';
        staff.bubble = { text: '請坐請坐！我先回自己的工位繼續忙囉 ✨', ts: Date.now() };
        staff.waitTimer = 0;
        staff.stepQueue = [
          { type: 'walk', target: homeSeat.exitPos, lookAt: { x: homeSeat.x, z: homeSeat.z } },
        ];
      }
    });
  }

  getStaffNpcStandPos(seatId, visitorPos = null) {
    const staff = this.staffNpcs.get(seatId);
    const homeSeat = SEAT_MAP[seatId];
    if (!staff) return homeSeat?.exitPos || { x: 0, z: 0 };

    if (staff.seated && staff.activeSeatId && SEAT_MAP[staff.activeSeatId]) {
      const curSeat = SEAT_MAP[staff.activeSeatId];
      // 微偏 0.36m 站立，讓玩家與入座角色正面對望時鏡頭能同時拍到雙方正臉！
      return this._findNonOverlappingStandSpot(curSeat.exitPos.x - 0.36, curSeat.exitPos.z, staff.uid);
    }

    // 若 NPC 正在走道／茶水間站立，取距離他 0.92m 的安全交談站點，絕不走進他身體裡重疊！
    let dirX = 0;
    let dirZ = 1;
    if (visitorPos) {
      const dx = visitorPos.x - staff.x;
      const dz = visitorPos.z - staff.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.05) {
        dirX = dx / d;
        dirZ = dz / d;
      }
    }
    const raw = this.collision.findNearestWalkable(staff.x + dirX * 0.92, staff.z + dirZ * 0.92);
    return this._findNonOverlappingStandSpot(raw.x, raw.z, staff.uid);
  }

  /**
   * 匯出所有目前站立／走動中 NPC 的座標，供玩家端防重疊與出生點避讓使用
   */
  getStandingActorPositions(outArray = []) {
    outArray.length = 0;
    if (this.internState) {
      outArray.push({ uid: 'npc-intern', x: this.internState.x, z: this.internState.z });
    }
    this.staffNpcs.forEach((s) => {
      if (!s.seated) {
        outArray.push({ uid: s.uid, x: s.x, z: s.z });
      }
    });
    return outArray;
  }

  /**
   * 取得目前 NPC 實際入座佔用的座位 ID 集合（供座位地墊光圈即時呈現）
   */
  appendNpcOccupiedSeats(targetSet) {
    this.staffNpcs.forEach((s) => {
      if (s.seated && s.activeSeatId) targetSet.add(s.activeSeatId);
    });
  }

  getInteractableProxies() {
    if (!this._proxyBuf) this._proxyBuf = [];
    const proxies = this._proxyBuf;
    proxies.length = 0;
    if (this.receptionist?.avatar?.hitProxy) proxies.push(this.receptionist.avatar.hitProxy);
    if (this.intern?.avatar?.hitProxy) proxies.push(this.intern.avatar.hitProxy);
    this.staffNpcs.forEach((s) => {
      if (s.avatar?.hitProxy) proxies.push(s.avatar.hitProxy);
    });
    return proxies;
  }

  /**
   * 零 GC 版本：重用每個 NPC 身上的 renderEntry 物件直接推入 targetArray，避免每幀建立 14 個新物件！
   */
  appendRenderEntriesForNameplates(targetArray, hoveredNpcUid = null) {
    if (!this._recRenderEntry) {
      this._recRenderEntry = {
        uid: this.receptionist.uid,
        isLocal: false,
        showPill: false,
        nickname: this.receptionist.nickname,
        role: this.receptionist.role,
        status: this.receptionist.status,
        bubble: null,
        avatar: this.receptionist.avatar,
      };
      this._internRenderEntry = {
        uid: this.intern.uid,
        isLocal: false,
        showPill: false,
        nickname: this.intern.nickname,
        role: this.intern.role,
        status: this.intern.status,
        bubble: null,
        avatar: this.intern.avatar,
      };
    }

    this._recRenderEntry.showPill = hoveredNpcUid === this.receptionist.uid;
    this._recRenderEntry.bubble = this.receptionist.bubble;
    targetArray.push(this._recRenderEntry);

    this._internRenderEntry.showPill = hoveredNpcUid === this.intern.uid;
    this._internRenderEntry.bubble = this.internState.bubble;
    targetArray.push(this._internRenderEntry);

    this.staffNpcs.forEach((s) => {
      if (!s._renderEntry) {
        s._renderEntry = {
          uid: s.uid,
          isLocal: false,
          showPill: false,
          nickname: `${s.npcName} (NPC)`,
          role: s.jobTitle,
          status: 'focus',
          bubble: null,
          avatar: s.avatar,
        };
      }
      const re = s._renderEntry;
      re.showPill = hoveredNpcUid === s.uid;
      re.role = s.jobTitle;
      re.status = s.seated ? 'focus' : 'available';
      re.bubble = s.bubble;
      targetArray.push(re);
    });
  }

  getInternStatusSummary() {
    const deskCoffees = this.tableItems.getExpiredDeskCoffees(Date.now(), true).length;
    return {
      statusText: this.internState.statusText,
      itemsCount: deskCoffees,
    };
  }

  requestImmediateCleanup() {
    this.internState.forceDisposeRequested = true;
    const deskCoffees = this.tableItems.getExpiredDeskCoffees(Date.now(), true);
    const loungeItems = this.tableItems.getLoungeItems();
    if (deskCoffees.length === 0 && loungeItems.length === 0) {
      this._setInternBubble('剛剛檢查過，桌上都很乾淨沒有需要收的杯子喔 ✨');
      this.onToast?.('🧑‍🔧 阿凱回報：目前各桌面都很整潔，沒有待收的咖啡杯！');
      this.internState.forceDisposeRequested = false;
      return;
    }
    this._setInternBubble('收到！馬上過去幫忙收拾桌面並分類丟棄 🗑️');
    this.onToast?.('🧑‍🔧 阿凱已出發巡收桌上的咖啡杯！');
    if (this.internState.taskType === 'patrol' || this.internState.taskType === 'idle') {
      this.internState.watering = false;
      this.internState.taskType = 'idle';
      this.internState.stepQueue = [];
      this.internState.waitTimer = 0;
    }
  }

  requestWaterPlantsNow() {
    const st = this.internState;
    const targetPlant = PLANT_STATIONS[st.patrolIdx % PLANT_STATIONS.length];
    st.patrolIdx += 1;
    st.washing = false;
    st.watering = false;
    st.hasCoffee = false;
    st.hasSnack = false;
    st.taskType = 'patrol';
    st.waitTimer = 0;
    st.statusText = `正在拿灑水壺幫${targetPlant.label}澆水 🌿`;
    this._setInternBubble(`好喔！馬上拿灑水壺去幫${targetPlant.label}澆水 🌿`);
    this.onToast?.(`🌿 工讀生阿凱已出發為${targetPlant.label}澆水！`);

    st.stepQueue = [
      { type: 'walk', target: targetPlant.standPos, lookAt: targetPlant.pos },
      {
        type: 'action',
        run: () => {
          st.watering = true;
          this._setInternBubble(`🌿 拿灑水壺幫${targetPlant.label}澆水補給水分中...`);
          this.sound?.playWash?.();
        },
      },
      { type: 'wait', seconds: 3.6 },
      {
        type: 'action',
        run: () => {
          st.watering = false;
          this._setInternBubble(`${targetPlant.label}喝飽水精神飽滿囉 ✨`);
        },
      },
    ];
  }

  _setInternBubble(text) {
    this.internState.bubble = { text, ts: Date.now() };
  }

  _setReceptionBubble(text) {
    this.receptionist.bubble = { text, ts: Date.now() };
  }

  update(dt, { localUid = null, localPos, localSeatId = null, pendingSeatId = null, presenceList }) {
    this._frameParity = !this._frameParity;
    this._rebuildSeparationPeers(localUid, localPos, presenceList);
    this._updateReceptionist(dt, localPos);
    this._updateIntern(dt, presenceList);
    const anyStaffMoving = this._updateStaffNpcs(dt, { localPos, localSeatId, pendingSeatId, presenceList });
    return Boolean(this.internState.moving || anyStaffMoving);
  }

  // ==================== 全場角色防重疊個人空間系統 ====================

  _rebuildSeparationPeers(localUid, localPos, presenceList) {
    if (!this._sepPool) this._sepPool = [];
    const peers = this._sepPeers;
    peers.length = 0;
    let idx = 0;
    const pushPeer = (uid, x, z, seated) => {
      let item = this._sepPool[idx];
      if (!item) {
        item = { uid: '', x: 0, z: 0, seated: false };
        this._sepPool[idx] = item;
      }
      item.uid = uid;
      item.x = x;
      item.z = z;
      item.seated = seated;
      peers.push(item);
      idx += 1;
    };

    if (localPos && Number.isFinite(localPos.x)) {
      pushPeer(localUid || 'local', localPos.x, localPos.z, Boolean(localPos.seatId));
    }
    if (presenceList) {
      for (let i = 0; i < presenceList.length; i += 1) {
        const p = presenceList[i];
        if (!p || (localUid && p.uid === localUid)) continue;
        if (Number.isFinite(p.x) && Number.isFinite(p.z)) {
          pushPeer(p.uid || `remote-${i}`, p.x, p.z, Boolean(p.seatId));
        }
      }
    }
    if (this.receptionist) {
      const recCfg = INTERACTABLES.receptionDesk.npcPos;
      pushPeer('npc-receptionist', recCfg.x, recCfg.z, true);
    }
    if (this.internState) {
      pushPeer('npc-intern', this.internState.x, this.internState.z, false);
    }
    this.staffNpcs.forEach((s) => {
      pushPeer(s.uid, s.x, s.z, Boolean(s.seated));
    });
  }

  _applyPersonalSpace(agent, selfUid, dt) {
    // 若 NPC 已入座，或正因玩家點擊而停步交談中，嚴格鎖定原地座標，絕不因玩家靠近而出現「倒退走」推擠！
    if (agent.seated || agent.talkTimer > 0 || agent.talkFreezeTimer > 0) return;
    let pushX = 0;
    let pushZ = 0;
    const peers = this._sepPeers;

    for (let i = 0; i < peers.length; i += 1) {
      const peer = peers[i];
      if (peer.uid === selfUid) continue;
      const minDist = peer.seated ? 0.64 : 0.86;
      const dx = agent.x - peer.x;
      const dz = agent.z - peer.z;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist) {
        let ux;
        let uz;
        if (dist < 0.001) {
          const hashAng = ((selfUid.charCodeAt(selfUid.length - 1) || 1) * 2.17 + i) % (Math.PI * 2);
          ux = Math.cos(hashAng);
          uz = Math.sin(hashAng);
        } else {
          ux = dx / dist;
          uz = dz / dist;
        }
        const overlap = minDist - dist;
        const step = Math.min(overlap, overlap * 5.5 * dt + 0.008);
        pushX += ux * step;
        pushZ += uz * step;
      }
    }

    if (Math.abs(pushX) > 0.0002 || Math.abs(pushZ) > 0.0002) {
      const resolved = this.collision.resolveMove(agent.x, agent.z, pushX, pushZ);
      agent.x = resolved.x;
      agent.z = resolved.z;
      for (let i = 0; i < peers.length; i += 1) {
        if (peers[i].uid === selfUid) {
          peers[i].x = agent.x;
          peers[i].z = agent.z;
          break;
        }
      }
    }
  }

  _findNonOverlappingStandSpot(baseX, baseZ, excludeUid = '') {
    const offsets = [
      [0, 0], [0.84, 0], [-0.84, 0], [0, 0.84], [0, -0.84],
      [0.68, 0.68], [-0.68, 0.68], [0.68, -0.68], [-0.68, -0.68],
    ];
    for (let k = 0; k < offsets.length; k += 1) {
      const cand = this.collision.findNearestWalkable(baseX + offsets[k][0], baseZ + offsets[k][1]);
      let clear = true;
      for (let i = 0; i < this._sepPeers.length; i += 1) {
        const p = this._sepPeers[i];
        if (p.uid === excludeUid) continue;
        const req = p.seated ? 0.62 : 0.82;
        if (Math.hypot(cand.x - p.x, cand.z - p.z) < req) {
          clear = false;
          break;
        }
      }
      if (clear) return cand;
    }
    return this.collision.findNearestWalkable(baseX, baseZ);
  }

  _getUnavailableSeats(humanOccupiedSeats) {
    const unavailable = new Set(humanOccupiedSeats);
    this.staffNpcs.forEach((s) => {
      if (s.activeSeatId) unavailable.add(s.activeSeatId);
      if (s.reservedSeatId) unavailable.add(s.reservedSeatId);
    });
    return unavailable;
  }

  // ==================== 12 席專業員工 NPC AI 更新（辦公區＋會議室討論＋沙發區休息） ====================

  _updateStaffNpcs(dt, { localPos, localSeatId = null, pendingSeatId = null, presenceList }) {
    // 嚴格將「本地玩家目前入座座位、正要走去坐的目標座位、所有線上玩家座位」全數納入鎖定集合，0 毫秒零延遲防撞座！
    const humanOccupiedSeats = new Set();
    if (localSeatId) humanOccupiedSeats.add(localSeatId);
    if (localPos?.seatId) humanOccupiedSeats.add(localPos.seatId);
    if (pendingSeatId) humanOccupiedSeats.add(pendingSeatId);
    if (presenceList) {
      for (let i = 0; i < presenceList.length; i += 1) {
        if (presenceList[i]?.seatId) humanOccupiedSeats.add(presenceList[i].seatId);
      }
    }

    let awayCount = 0;

    this.staffNpcs.forEach((staff) => {
      if (staff.mode !== 'work') awayCount += 1;
      // 若真人坐到（或正走向）該 NPC 目前佔用或預約中的位子（含工位／會議席／沙發），立即起身禮讓！
      const curOccupied = staff.activeSeatId || (staff.seated ? staff.seatId : null);
      if (
        (curOccupied && humanOccupiedSeats.has(curOccupied)) ||
        (staff.reservedSeatId && humanOccupiedSeats.has(staff.reservedSeatId))
      ) {
        this.askStaffToYieldSeat(curOccupied || staff.reservedSeatId);
      }
    });

    // 定期排程多元跨區活動：玻璃會議室雙人專案討論、毛布沙發區放鬆休息、跨部門工位交流（最多同時 2 組外勤維持極致流暢！）
    if (awayCount <= 1 && this.staffNpcs.size >= 2) {
      this.staffSocialCooldown -= dt;
      if (this.staffSocialCooldown <= 0) {
        this.staffSocialCooldown = 8.5 + Math.random() * 5.5;
        const unavailable = this._getUnavailableSeats(humanOccupiedSeats);
        const pickType = this.activityCycle % 3;
        this.activityCycle += 1;

        if (pickType === 0) {
          if (!this._triggerMeetingRoomSync(unavailable, humanOccupiedSeats)) {
            this._triggerSofaLoungeBreak(unavailable, humanOccupiedSeats);
          }
        } else if (pickType === 1) {
          if (!this._triggerSofaLoungeBreak(unavailable, humanOccupiedSeats)) {
            this._triggerCrossDeptChat(humanOccupiedSeats);
          }
        } else {
          this._triggerCrossDeptChat(humanOccupiedSeats);
        }
      }
    }

    let anyActuallyMoved = false;
    const claimedSeatsThisFrame = new Set(humanOccupiedSeats);

    this.staffNpcs.forEach((staff) => {
      const homeSeat = SEAT_MAP[staff.seatId];
      staff.moving = false;
      if (staff.talkFreezeTimer > 0) {
        staff.talkFreezeTimer = Math.max(0, staff.talkFreezeTimer - dt);
      }

      if (staff.mode === 'work') {
        if (humanOccupiedSeats.has(staff.seatId)) {
          // 真人正在使用該工位：絕不坐回原位，自動改去會議室或茶水休息區待命！
          this._sendDisplacedStaffToLounge(staff, humanOccupiedSeats);
        } else if (homeSeat && !staff.seated) {
          staff.x = homeSeat.x;
          staff.z = homeSeat.z;
          staff.rotY = homeSeat.rotY;
          staff.seated = true;
          staff.activeSeatId = staff.seatId;
        }
        if (staff.seated) {
          const sid = staff.activeSeatId || staff.seatId;
          if (claimedSeatsThisFrame.has(sid)) {
            this._sendDisplacedStaffToLounge(staff, humanOccupiedSeats);
          } else {
            claimedSeatsThisFrame.add(sid);
          }
        }
        if (!staff.seated) {
          this._applyPersonalSpace(staff, staff.uid, dt);
        }
        if (staff.talkTimer > 0) {
          staff.talkTimer = Math.max(0, staff.talkTimer - dt);
          staff.rotY = staff.talkRotY ?? staff.rotY;
          if (staff.talkTimer === 0 && homeSeat && staff.seated) {
            staff.rotY = homeSeat.rotY;
          }
        }
        staff.typingPulse += dt;
        // 坐著辦公的靜態 NPC 採 30Hz 隔幀更新骨骼動畫（視覺完全流暢、省一半 CPU 計算！）
        if (this._frameParity || staff.avatar.emoteTimer > 0 || staff.talkTimer > 0 || staff.talkFreezeTimer > 0 || !staff.seated) {
          const isTyping = staff.seated && !(staff.talkTimer > 0) && !(staff.talkFreezeTimer > 0) && (Math.sin(staff.typingPulse * 0.7) > -0.25);
          staff.avatar.root.position.set(staff.x, 0, staff.z);
          staff.avatar.root.rotation.y = staff.rotY;
          staff.avatar.updateAnimation(this._frameParity ? dt * 2 : dt, {
            moving: false,
            seated: staff.seated,
            seatY: homeSeat?.seatY ?? 0.46,
            atTable: homeSeat?.type !== 'sofa',
            typing: isTyping,
          });
        }
        return;
      }

      // 執行走動／會議室討論／沙發休息／跨部門交流佇列（若被玩家點擊停步交談中則原地暫停動作！）
      if (staff.talkFreezeTimer > 0) {
        staff.moving = false;
      } else if (staff.waitTimer > 0) {
        staff.waitTimer = Math.max(0, staff.waitTimer - dt);
      } else if (staff.stepQueue.length > 0) {
        const step = staff.stepQueue[0];
        if (step.type === 'walk') {
          this._stepAgentWalk(dt, staff, step, 3.45);
          if (staff.moving) anyActuallyMoved = true;
        } else if (step.type === 'action') {
          staff.stepQueue.shift();
          step.run?.();
        } else if (step.type === 'wait') {
          staff.stepQueue.shift();
          staff.waitTimer = step.seconds;
        }
      } else {
        staff.reservedSeatId = null;
        staff.activityTyping = false;
        // 唯有當原工位「未被真人佔用」時才走回原位入座；若真人仍坐在該工位，繼續留在沙發／會議室／茶水間待命！
        if (homeSeat && !humanOccupiedSeats.has(staff.seatId) && !claimedSeatsThisFrame.has(staff.seatId)) {
          const distHome = Math.hypot(staff.x - homeSeat.exitPos.x, staff.z - homeSeat.exitPos.z);
          if (distHome > 1.25) {
            // 若原本坐在會議椅或沙發上，務必先脫離椅子碰撞區至安全起身點再開始尋路，徹底杜絕卡在會議椅上！
            if (staff.seated || this.collision.isPointBlocked(staff.x, staff.z)) {
              this._standUpStaff(staff, 0);
            } else {
              staff.seated = false;
              staff.activeSeatId = null;
            }
            staff.stepQueue = [
              { type: 'walk', target: homeSeat.exitPos, lookAt: { x: homeSeat.x, z: homeSeat.z } },
            ];
          } else {
            staff.x = homeSeat.x;
            staff.z = homeSeat.z;
            staff.rotY = homeSeat.rotY;
            staff.seated = true;
            staff.activeSeatId = staff.seatId;
            staff.mode = 'work';
            claimedSeatsThisFrame.add(staff.seatId);
          }
        } else {
          this._sendDisplacedStaffToLounge(staff, humanOccupiedSeats);
        }
      }

      // 強制單一座位唯一鎖：若因任何時序導致兩位角色指向同一張椅子，立即請後者離座退開！
      if (staff.seated) {
        const sid = staff.activeSeatId || staff.seatId;
        if (!sid || claimedSeatsThisFrame.has(sid)) {
          this._sendDisplacedStaffToLounge(staff, humanOccupiedSeats);
        } else {
          claimedSeatsThisFrame.add(sid);
        }
      }

      // 只要處於未入座狀態（走動或站立交談），一律執行防重疊推離保護！
      if (!staff.seated) {
        this._applyPersonalSpace(staff, staff.uid, dt);
      }

      const activeSeatObj = staff.activeSeatId ? SEAT_MAP[staff.activeSeatId] : homeSeat;
      if (staff.talkTimer > 0) {
        staff.talkTimer = Math.max(0, staff.talkTimer - dt);
        staff.rotY = staff.talkRotY ?? staff.rotY;
        if (staff.talkTimer === 0 && activeSeatObj && staff.seated) {
          staff.rotY = activeSeatObj.rotY;
        }
      }
      staff.typingPulse += dt;
      const isMeetingTyping = Boolean(staff.seated && !(staff.talkTimer > 0) && !(staff.talkFreezeTimer > 0) && staff.activityTyping && Math.sin(staff.typingPulse * 0.85) > -0.2);

      staff.avatar.root.position.set(staff.x, 0, staff.z);
      staff.avatar.root.rotation.y = staff.rotY;
      staff.avatar.updateAnimation(dt, {
        moving: staff.moving,
        seated: staff.seated,
        seatY: activeSeatObj?.seatY ?? 0.46,
        atTable: activeSeatObj?.type !== 'sofa',
        typing: isMeetingTyping,
      });
    });
    return anyActuallyMoved;
  }

  /**
   * 當真人坐著某位 NPC 的工位時，安排該 NPC 前往空閒的會議室座位或茶水休息點待命，直到真人離開才回原位！
   */
  _sendDisplacedStaffToLounge(staff, humanOccupiedSeats) {
    if (staff.seated) {
      this._standUpStaff(staff, 0.78);
    }
    staff.reservedSeatId = null;
    staff.mode = 'walk_break';

    const unavailable = this._getUnavailableSeats(humanOccupiedSeats);
    const fallbackSeats = ['meet-03', 'meet-06', 'sofa-05', 'meet-07', 'sofa-03', 'meet-01'];
    for (let i = 0; i < fallbackSeats.length; i += 1) {
      const sid = fallbackSeats[(i + staff.lineIdx) % fallbackSeats.length];
      if (!unavailable.has(sid) && SEAT_MAP[sid]) {
        const targetSeat = SEAT_MAP[sid];
        staff.reservedSeatId = sid;
        staff.stepQueue = [
          { type: 'walk', target: targetSeat.exitPos, lookAt: { x: targetSeat.x, z: targetSeat.z } },
          {
            type: 'action',
            run: () => {
              if (humanOccupiedSeats.has(sid)) {
                staff.reservedSeatId = null;
                return;
              }
              staff.reservedSeatId = null;
              staff.activeSeatId = sid;
              staff.seated = true;
              staff.activityTyping = sid.startsWith('meet-');
              staff.x = targetSeat.x;
              staff.z = targetSeat.z;
              staff.rotY = targetSeat.rotY;
            },
          },
          { type: 'wait', seconds: 8.0 },
          {
            type: 'action',
            run: () => {
              // 結束暫坐後先安全起身站到 exitPos，絕不直接從椅子碰撞區內起走！
              if (!humanOccupiedSeats.has(staff.seatId)) {
                this._standUpStaff(staff, 0);
              }
            },
          },
        ];
        return;
      }
    }

    const loungeSpot = this._findNonOverlappingStandSpot(9.6, 4.4, staff.uid);
    staff.stepQueue = [
      { type: 'walk', target: loungeSpot, lookAt: { x: 11.8, z: 4.4 } },
      { type: 'wait', seconds: 6.0 },
    ];
  }

  /**
   * 活動 A：兩位相關部門 NPC 相約走進「玻璃會議室」對坐開會討論（入座會議席＋筆電打字記錄）
   */
  _triggerMeetingRoomSync(unavailableSeats, humanOccupiedSeats) {
    const meetingPairs = [
      ['meet-02', 'meet-05'],
      ['meet-01', 'meet-04'],
      ['meet-03', 'meet-06'],
    ];
    let chosenPair = null;
    for (let i = 0; i < meetingPairs.length; i += 1) {
      const pair = meetingPairs[(this.meetingPairCursor + i) % meetingPairs.length];
      if (!unavailableSeats.has(pair[0]) && !unavailableSeats.has(pair[1])) {
        chosenPair = pair;
        this.meetingPairCursor = (this.meetingPairCursor + i + 1) % meetingPairs.length;
        break;
      }
    }
    if (!chosenPair) return false;

    for (let tries = 0; tries < CROSS_DEPT_SCRIPTS.length; tries += 1) {
      const sc = CROSS_DEPT_SCRIPTS[(this.scriptCursor + tries) % CROSS_DEPT_SCRIPTS.length];
      const npcA = this.staffNpcs.get(sc.from);
      const npcB = this.staffNpcs.get(sc.to);
      if (npcA && npcB && npcA.mode === 'work' && npcB.mode === 'work' && npcA.seated && npcB.seated) {
        this.scriptCursor = (this.scriptCursor + tries + 1) % CROSS_DEPT_SCRIPTS.length;
        const homeA = SEAT_MAP[npcA.seatId];
        const homeB = SEAT_MAP[npcB.seatId];
        const meetA = SEAT_MAP[chosenPair[0]];
        const meetB = SEAT_MAP[chosenPair[1]];
        if (!homeA || !homeB || !meetA || !meetB) return false;

        const setupAttendee = (npc, homeSeat, meetSeat, partnerName, openLine, chatLine, delaySay) => {
          npc.seated = false;
          npc.activeSeatId = null;
          npc.reservedSeatId = meetSeat.id;
          const startSpot = this._findNonOverlappingStandSpot(homeSeat.exitPos.x, homeSeat.exitPos.z, npc.uid);
          npc.x = startSpot.x;
          npc.z = startSpot.z;
          npc.mode = 'meeting_sync';
          npc.bubble = { text: openLine, ts: Date.now() };

          npc.stepQueue = [
            { type: 'walk', target: meetSeat.exitPos, lookAt: { x: meetSeat.x, z: meetSeat.z } },
            {
              type: 'action',
              run: () => {
                if (humanOccupiedSeats.has(meetSeat.id)) {
                  npc.reservedSeatId = null;
                  return;
                }
                npc.reservedSeatId = null;
                npc.activeSeatId = meetSeat.id;
                npc.seated = true;
                npc.activityTyping = true;
                npc.x = meetSeat.x;
                npc.z = meetSeat.z;
                npc.rotY = meetSeat.rotY;
              },
            },
            { type: 'wait', seconds: delaySay },
            {
              type: 'action',
              run: () => {
                npc.avatar.triggerEmote(delaySay < 2 ? 'wave' : 'like');
                npc.bubble = { text: chatLine, ts: Date.now() };
              },
            },
            { type: 'wait', seconds: 8.5 - delaySay },
            {
              type: 'action',
              run: () => {
                npc.seated = false;
                npc.activeSeatId = null;
                npc.activityTyping = false;
                const exitClear = this._findNonOverlappingStandSpot(meetSeat.exitPos.x, meetSeat.exitPos.z, npc.uid);
                npc.x = exitClear.x;
                npc.z = exitClear.z;
                npc.bubble = { text: `會議結論跟 ${partnerName} 對齊完畢，回工位執行囉 📋`, ts: Date.now() };
              },
            },
            { type: 'walk', target: homeSeat.exitPos, lookAt: { x: homeSeat.x, z: homeSeat.z } },
          ];
        };

        setupAttendee(
          npcA, homeA, meetA, npcB.npcName,
          `跟 ${npcB.npcName} 去玻璃會議室對一下專案細節 📋`,
          sc.ask, 1.2
        );
        setupAttendee(
          npcB, homeB, meetB, npcA.npcName,
          `帶著資料進會議室跟 ${npcA.npcName} 開個短會 💻`,
          sc.reply, 4.2
        );
        return true;
      }
    }
    return false;
  }

  /**
   * 活動 B：員工 NPC 走到右側「毛布沙發休憩區」入座放鬆休息，充飽電再回工位
   */
  _triggerSofaLoungeBreak(unavailableSeats, humanOccupiedSeats) {
    const sofaOrder = ['sofa-02', 'sofa-05', 'sofa-01', 'sofa-04', 'sofa-03'];
    let targetSofa = null;
    for (let i = 0; i < sofaOrder.length; i += 1) {
      const sid = sofaOrder[(this.sofaCursor + i) % sofaOrder.length];
      if (!unavailableSeats.has(sid) && SEAT_MAP[sid]) {
        targetSofa = SEAT_MAP[sid];
        this.sofaCursor = (this.sofaCursor + i + 1) % sofaOrder.length;
        break;
      }
    }
    if (!targetSofa) return false;

    const candidates = Array.from(this.staffNpcs.values()).filter((s) => s.mode === 'work' && s.seated);
    if (candidates.length === 0) return false;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    const fromSeat = SEAT_MAP[picked.seatId];
    if (!fromSeat) return false;

    picked.seated = false;
    picked.activeSeatId = null;
    picked.reservedSeatId = targetSofa.id;
    const startSpot = this._findNonOverlappingStandSpot(fromSeat.exitPos.x, fromSeat.exitPos.z, picked.uid);
    picked.x = startSpot.x;
    picked.z = startSpot.z;
    picked.mode = 'sofa_break';
    picked.bubble = { text: '去毛布沙發區坐一下放鬆眼睛 🛋️☕', ts: Date.now() };

    picked.stepQueue = [
      { type: 'walk', target: targetSofa.exitPos, lookAt: { x: targetSofa.x, z: targetSofa.z } },
      {
        type: 'action',
        run: () => {
          if (humanOccupiedSeats.has(targetSofa.id)) {
            picked.reservedSeatId = null;
            return;
          }
          picked.reservedSeatId = null;
          picked.activeSeatId = targetSofa.id;
          picked.seated = true;
          picked.x = targetSofa.x;
          picked.z = targetSofa.z;
          picked.rotY = targetSofa.rotY;
          picked.bubble = { text: '毛布沙發好蓬鬆舒服～小憩充電中 🛋️✨', ts: Date.now() };
        },
      },
      { type: 'wait', seconds: 9.5 },
      {
        type: 'action',
        run: () => {
          picked.seated = false;
          picked.activeSeatId = null;
          const exitClear = this._findNonOverlappingStandSpot(targetSofa.exitPos.x, targetSofa.exitPos.z, picked.uid);
          picked.x = exitClear.x;
          picked.z = exitClear.z;
          picked.bubble = { text: '沙發休息充電完畢，精神滿滿回工位囉！💪', ts: Date.now() };
        },
      },
      { type: 'walk', target: fromSeat.exitPos, lookAt: { x: fromSeat.x, z: fromSeat.z } },
    ];
    return true;
  }

  /**
   * 活動 C：跨部門工位走訪交流（站立點自動避開其他角色，絕不重疊）
   */
  _triggerCrossDeptChat(humanOccupiedSeats) {
    for (let tries = 0; tries < CROSS_DEPT_SCRIPTS.length; tries += 1) {
      const sc = CROSS_DEPT_SCRIPTS[(this.scriptCursor + tries) % CROSS_DEPT_SCRIPTS.length];
      const speaker = this.staffNpcs.get(sc.from);
      const listener = this.staffNpcs.get(sc.to);
      if (speaker && listener && speaker.mode === 'work' && listener.mode === 'work' && speaker.seated && listener.seated) {
        this.scriptCursor = (this.scriptCursor + tries + 1) % CROSS_DEPT_SCRIPTS.length;
        const fromSeat = SEAT_MAP[speaker.seatId];
        const toSeat = SEAT_MAP[listener.seatId];
        if (!fromSeat || !toSeat) return;

        speaker.seated = false;
        speaker.activeSeatId = null;
        const startSpot = this._findNonOverlappingStandSpot(fromSeat.exitPos.x, fromSeat.exitPos.z, speaker.uid);
        speaker.x = startSpot.x;
        speaker.z = startSpot.z;
        speaker.mode = 'walk_chat';
        speaker.bubble = { text: `去找 ${listener.npcName}（${listener.jobTitle}）討論一下工作 💬`, ts: Date.now() };

        const chatStand = this._findNonOverlappingStandSpot(toSeat.exitPos.x + 0.32, toSeat.exitPos.z, speaker.uid);
        speaker.stepQueue = [
          { type: 'walk', target: chatStand, lookAt: { x: toSeat.x, z: toSeat.z } },
          {
            type: 'action',
            run: () => {
              speaker.avatar.triggerEmote('wave');
              speaker.bubble = { text: sc.ask, ts: Date.now() };
            },
          },
          { type: 'wait', seconds: 3.2 },
          {
            type: 'action',
            run: () => {
              if (listener.seated) listener.avatar.triggerEmote('like');
              listener.bubble = { text: sc.reply, ts: Date.now() };
            },
          },
          { type: 'wait', seconds: 3.4 },
          {
            type: 'walk',
            target: fromSeat.exitPos,
            lookAt: { x: fromSeat.x, z: fromSeat.z },
          },
          {
            type: 'action',
            run: () => {
              if (!humanOccupiedSeats.has(speaker.seatId)) {
                speaker.x = fromSeat.x;
                speaker.z = fromSeat.z;
                speaker.rotY = fromSeat.rotY;
                speaker.seated = true;
                speaker.activeSeatId = speaker.seatId;
              }
              speaker.mode = 'work';
            },
          },
        ];
        return;
      }
    }
  }

  _stepAgentWalk(dt, agent, step, speed) {
    if (!step.path) {
      if (this.collision.isPointBlocked(agent.x, agent.z)) {
        const safeOrigin = this.collision.findNearestWalkable(agent.x, agent.z);
        agent.x = safeOrigin.x;
        agent.z = safeOrigin.z;
      }
      step.path = this.collision.findPath(agent.x, agent.z, step.target.x, step.target.z);
      step.stuckTime = 0;
      if (step.path.length === 0) {
        const snap = this.collision.findNearestWalkable(step.target.x, step.target.z);
        agent.x = snap.x;
        agent.z = snap.z;
        if (step.lookAt) {
          agent.rotY = Math.atan2(step.lookAt.x - agent.x, step.lookAt.z - agent.z);
        }
        agent.stepQueue.shift();
        return;
      }
    }

    let remaining = speed * dt;
    while (remaining > 0 && step.path.length > 0) {
      const pt = step.path[0];
      const dx = pt.x - agent.x;
      const dz = pt.z - agent.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= remaining + 0.05) {
        agent.x = pt.x;
        agent.z = pt.z;
        remaining -= dist;
        step.path.shift();
        step.stuckTime = 0;
        agent.moving = true;
        if (step.path.length === 0) {
          if (step.lookAt) {
            agent.rotY = Math.atan2(step.lookAt.x - agent.x, step.lookAt.z - agent.z);
          }
          agent.stepQueue.shift();
          break;
        }
      } else {
        const vx = (dx / dist) * remaining;
        const vz = (dz / dist) * remaining;
        const resolved = this.collision.resolveMove(agent.x, agent.z, vx, vz);
        const movedDist = Math.hypot(resolved.x - agent.x, resolved.z - agent.z);
        agent.x = resolved.x;
        agent.z = resolved.z;
        const targetRot = Math.atan2(dx, dz);
        agent.rotY = lerpAngle(agent.rotY, targetRot, Math.min(1, dt * 14));
        agent.moving = true;

        // 自動防卡死保護：若因桌角或多人交會推擠導致步進受阻，0.38s 重算路徑、0.95s 安全脫困到位！
        if (movedDist < remaining * 0.28) {
          step.stuckTime = (step.stuckTime || 0) + dt;
          if (step.stuckTime > 0.95) {
            const safeDest = this.collision.findNearestWalkable(step.target.x, step.target.z);
            agent.x = safeDest.x;
            agent.z = safeDest.z;
            if (step.lookAt) {
              agent.rotY = Math.atan2(step.lookAt.x - agent.x, step.lookAt.z - agent.z);
            }
            agent.stepQueue.shift();
          } else if (step.stuckTime > 0.38) {
            const safeCur = this.collision.findNearestWalkable(agent.x, agent.z);
            agent.x = safeCur.x;
            agent.z = safeCur.z;
            step.path = this.collision.findPath(agent.x, agent.z, step.target.x, step.target.z);
          }
        } else {
          step.stuckTime = 0;
        }
        break;
      }
    }
  }

  // ==================== 行政 NPC & 工讀生 NPC ====================

  _updateReceptionist(dt, localPos) {
    this.receptionGreetCooldown = Math.max(0, this.receptionGreetCooldown - dt);
    this.receptionIdleTimer -= dt;

    if (localPos && this.receptionGreetCooldown <= 0) {
      const recPos = INTERACTABLES.receptionDesk.pos;
      const dist = Math.hypot(localPos.x - recPos.x, localPos.z - recPos.z);
      if (dist < 2.65) {
        this.receptionist.avatar.triggerEmote('wave');
        this._setReceptionBubble('您好！需要預約諮詢請點服務台開啟預約日曆 📅');
        this.receptionGreetCooldown = 18;
        this.receptionIdleTimer = 16;
      }
    }

    if (this.receptionIdleTimer <= 0) {
      const tips = [
        '歡迎光臨 WEiCiTY_CO！需要預約洽談請點擊服務台 📅',
        '訪客請到右側毛布沙發區稍坐，工讀生會奉上咖啡點心 ☕',
        '每日上班記得點擊西側公佈欄完成打卡報到喔 🔔',
      ];
      this._setReceptionBubble(tips[Math.floor(Math.random() * tips.length)]);
      this.receptionIdleTimer = 22 + Math.random() * 10;
    }

    this.receptionist.avatar.updateAnimation(dt, { seated: true, seatY: 0.46, atTable: true });
  }

  _updateIntern(dt, presenceList) {
    const st = this.internState;
    const someoneOnSofa = (presenceList || []).some(
      (p) => typeof p.seatId === 'string' && p.seatId.startsWith('sofa-')
    );

    if (someoneOnSofa) st.loungeEmptySeconds = 0;
    else st.loungeEmptySeconds += dt;

    if (st.talkFreezeTimer > 0) {
      st.talkFreezeTimer = Math.max(0, st.talkFreezeTimer - dt);
      st.moving = false;
      this.intern.avatar.root.position.set(st.x, 0, st.z);
      this.intern.avatar.root.rotation.y = st.rotY;
      this.intern.avatar.updateAnimation(dt, {
        moving: false,
        seated: false,
        hasCoffee: st.hasCoffee,
        hasSnack: st.hasSnack,
        washing: false,
        watering: false,
      });
      return;
    }

    if (st.taskType === 'idle' || st.taskType === 'patrol') {
      if (someoneOnSofa && !this.tableItems.hasInternServedLounge()) {
        st.watering = false;
        this._startServeLoungeTask();
      } else if (!someoneOnSofa && st.loungeEmptySeconds >= 3.5 && this.tableItems.getLoungeItems().length > 0) {
        st.watering = false;
        this._startClearLoungeAndWashTask();
      } else {
        const expired = this.tableItems.getExpiredDeskCoffees(Date.now(), st.forceDisposeRequested);
        if (expired.length > 0) {
          st.watering = false;
          this._startDisposeCoffeeTask(expired[0]);
        } else {
          st.forceDisposeRequested = false;
          if (st.taskType === 'idle' && st.waitTimer <= 0) {
            this._startNextPatrolTask();
          }
        }
      }
    }

    st.moving = false;
    if (st.waitTimer > 0) {
      st.waitTimer = Math.max(0, st.waitTimer - dt);
    } else if (st.stepQueue.length > 0) {
      const step = st.stepQueue[0];
      if (step.type === 'walk') {
        this._stepAgentWalk(dt, st, step, 3.45);
      } else if (step.type === 'action') {
        st.stepQueue.shift();
        step.run?.();
      } else if (step.type === 'wait') {
        st.stepQueue.shift();
        st.waitTimer = step.seconds;
      }
    } else if (st.taskType !== 'idle') {
      st.taskType = 'idle';
      st.washing = false;
      st.watering = false;
      st.statusText = '巡視整理完成，隨時待命中 ✨';
      st.waitTimer = 1.6;
    }

    // 工讀生阿凱全程執行個人空間防重疊推離，絕不與玩家或同事穿模疊站！
    this._applyPersonalSpace(st, 'npc-intern', dt);

    this.intern.avatar.root.position.set(st.x, 0, st.z);
    this.intern.avatar.root.rotation.y = st.rotY;
    this.intern.avatar.updateAnimation(dt, {
      moving: st.moving,
      seated: false,
      hasCoffee: st.hasCoffee,
      hasSnack: st.hasSnack,
      washing: st.washing,
      watering: st.watering,
    });
  }

  _startServeLoungeTask() {
    const st = this.internState;
    st.taskType = 'serve_lounge';
    st.washing = false;
    st.watering = false;
    st.statusText = '正在茶水間為沙發區貴賓泡咖啡與準備點心 ☕🍪';
    this._setInternBubble('歡迎貴賓入座沙發！馬上為您現煮咖啡並端點心過去 ☕🍪');

    st.stepQueue = [
      { type: 'walk', target: INTERACTABLES.coffeeMachine.standPos, lookAt: INTERACTABLES.coffeeMachine.lookAt },
      { type: 'action', run: () => { this._setInternBubble('☕ 現磨手沖咖啡沖煮中...'); this.sound?.playCoffee(); } },
      { type: 'wait', seconds: 1.3 },
      { type: 'action', run: () => { st.hasCoffee = true; } },
      { type: 'walk', target: INTERACTABLES.snackBar.standPos, lookAt: INTERACTABLES.snackBar.lookAt },
      { type: 'action', run: () => { st.hasSnack = true; this._setInternBubble('🍪 拿好了手作餅乾馬卡龍，馬上端去橢圓沙發桌！'); this.sound?.playSnack?.(); } },
      { type: 'wait', seconds: 0.6 },
      { type: 'walk', target: INTERACTABLES.loungeTableService.standPos, lookAt: INTERACTABLES.loungeTableService.lookAt },
      {
        type: 'action',
        run: () => {
          st.hasCoffee = false;
          st.hasSnack = false;
          if (!this.tableItems.hasInternServedLounge()) {
            this.tableItems.placeItem({ kind: 'coffee', zone: 'lounge', pos: LOUNGE_SERVICE_SPOTS.coffee, standPos: INTERACTABLES.loungeTableService.standPos, servedByIntern: true });
            this.tableItems.placeItem({ kind: 'snack', zone: 'lounge', pos: LOUNGE_SERVICE_SPOTS.snack, standPos: INTERACTABLES.loungeTableService.standPos, servedByIntern: true });
          }
          this.intern.avatar.triggerEmote('wave');
          this._setInternBubble('貴賓請慢用熱咖啡與手作點心，點擊桌上即可取用 ✨');
          this.onToast?.('🧑‍🔧 工讀生阿凱已將咖啡與點心端至沙發區橢圓長桌招待貴賓！');
        },
      },
      { type: 'wait', seconds: 1.4 },
    ];
  }

  _startClearLoungeAndWashTask() {
    const st = this.internState;
    st.taskType = 'clear_lounge';
    st.washing = false;
    st.watering = false;
    st.statusText = '正在收拾沙發長桌並前往水槽洗杯子 🧽';
    this._setInternBubble('貴賓離開了，我來收拾橢圓桌並把杯盤洗乾淨 🧽');

    st.stepQueue = [
      { type: 'walk', target: INTERACTABLES.loungeTableService.standPos, lookAt: INTERACTABLES.loungeTableService.lookAt },
      {
        type: 'action',
        run: () => {
          this.tableItems.getLoungeItems().forEach((it) => this.tableItems.removeItem(it.id));
          st.hasCoffee = true;
          st.hasSnack = true;
          this._setInternBubble('收好桌上的杯盤了，拿去流理台洗一洗 🧼');
        },
      },
      { type: 'wait', seconds: 0.6 },
      { type: 'walk', target: INTERACTABLES.pantrySink.standPos, lookAt: INTERACTABLES.pantrySink.lookAt },
      {
        type: 'action',
        run: () => {
          st.hasCoffee = false;
          st.hasSnack = false;
          st.washing = true;
          st.statusText = '正在茶水間流理台清洗杯盤 🧼';
          this._setInternBubble('🧼 正在流理台仔細清洗咖啡杯與點心盤...');
          this.sound?.playWash?.();
        },
      },
      { type: 'wait', seconds: 2.6 },
      {
        type: 'action',
        run: () => {
          st.washing = false;
          this._setInternBubble('杯盤洗好放上瀝水架了，茶水間乾乾淨淨 ✨');
          this.onToast?.('🧼 工讀生阿凱已收完沙發桌並洗好杯盤！');
        },
      },
      { type: 'wait', seconds: 1.2 },
    ];
  }

  _startDisposeCoffeeTask(coffeeItem) {
    const st = this.internState;
    st.taskType = 'dispose_coffee';
    st.washing = false;
    st.watering = false;
    st.statusText = '正在回收桌邊久置咖啡並分類丟入垃圾桶 🗑️';
    this._setInternBubble('這杯桌邊咖啡放很久冷掉囉，我來幫忙收去垃圾桶 🗑️');

    let nearestBin = TRASH_BINS[0];
    let minD = Infinity;
    TRASH_BINS.forEach((bin) => {
      const d = Math.hypot(bin.pos.x - coffeeItem.pos.x, bin.pos.z - coffeeItem.pos.z);
      if (d < minD) { minD = d; nearestBin = bin; }
    });

    const targetItemId = coffeeItem.id;
    st.stepQueue = [
      { type: 'walk', target: coffeeItem.standPos, lookAt: coffeeItem.pos },
      {
        type: 'action',
        run: () => {
          if (!this.tableItems.getItem(targetItemId)) {
            st.stepQueue = [];
            this._setInternBubble('咦，主人已經自己喝完收走囉 👍');
            return;
          }
          this.tableItems.removeItem(targetItemId);
          st.hasCoffee = true;
          this._setInternBubble(`拿去${nearestBin.label}分類丟掉囉 🗑️`);
        },
      },
      { type: 'wait', seconds: 0.45 },
      { type: 'walk', target: nearestBin.standPos, lookAt: nearestBin.pos },
      {
        type: 'action',
        run: () => {
          st.hasCoffee = false;
          this.sound?.playTrash?.();
          this._setInternBubble('已分類丟進垃圾桶，桌面恢復整齊 ✨');
          this.onToast?.(`🗑️ 工讀生阿凱已將久置桌邊咖啡投入${nearestBin.label}`);
        },
      },
      { type: 'wait', seconds: 1.0 },
    ];
  }

  _startNextPatrolTask() {
    const st = this.internState;
    st.taskType = 'patrol';
    const spot = PATROL_POINTS[st.patrolIdx % PATROL_POINTS.length];
    st.patrolIdx += 1;
    st.statusText = spot.msg;

    if (spot.isWatering) {
      st.stepQueue = [
        { type: 'walk', target: spot.pos, lookAt: spot.lookAt },
        { type: 'action', run: () => { st.watering = true; this._setInternBubble(spot.msg); this.sound?.playWash?.(); } },
        { type: 'wait', seconds: 3.4 },
        { type: 'action', run: () => { st.watering = false; this._setInternBubble('植物澆完水囉，葉片綠意盎然 ✨'); } },
      ];
    } else {
      st.stepQueue = [
        { type: 'walk', target: spot.pos, lookAt: spot.lookAt },
        { type: 'action', run: () => { this._setInternBubble(spot.msg); } },
        { type: 'wait', seconds: 2.8 },
      ];
    }
  }
}
