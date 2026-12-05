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

    // 跨部門互動與偶爾起身休息排程計時器（同時間最多 1 位工位 NPC 走動，維持滿幀極速！）
    this.staffSocialCooldown = 10;
    this.scriptCursor = 0;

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
            moving: false,
            mode: 'work', // work | walk_chat | walk_break | returning
            stepQueue: [],
            waitTimer: 0,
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
        staff.avatar.dispose?.();
        this.staffNpcs.delete(seatId);
      }
    }
  }

  /**
   * BOSS 或玩家點擊某位工位 NPC 聊他的專業領域
   */
  interactWithStaffNpc(seatId, visitorName = 'BOSS', visitorPos = null) {
    const staff = this.staffNpcs.get(seatId);
    if (!staff) return null;

    const line = staff.bossLines[staff.lineIdx % staff.bossLines.length];
    staff.lineIdx += 1;

    // 若站在旁邊聊天，微微轉身面向 BOSS 並親切揮手
    if (!staff.seated && visitorPos) {
      staff.rotY = Math.atan2(visitorPos.x - staff.x, visitorPos.z - staff.z);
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
    };
  }

  /**
   * 若真人 BOSS 想坐到某位 NPC 的位子，NPC 貼心禮讓起身去休息一下
   */
  askStaffToYieldSeat(seatId) {
    const staff = this.staffNpcs.get(seatId);
    if (!staff || !staff.seated) return;
    const seat = SEAT_MAP[seatId];
    if (!seat) return;
    staff.seated = false;
    staff.x = seat.exitPos.x;
    staff.z = seat.exitPos.z;
    staff.mode = 'walk_break';
    staff.bubble = { text: 'BOSS 請坐！我先去茶水間走走伸個懶腰 ☕', ts: Date.now() };
    staff.stepQueue = [
      { type: 'walk', target: { x: 9.6, z: 4.5 }, lookAt: { x: 11.8, z: 4.5 } },
      { type: 'wait', seconds: 8.0 },
    ];
  }

  getStaffNpcStandPos(seatId) {
    const staff = this.staffNpcs.get(seatId);
    const seat = SEAT_MAP[seatId];
    if (!staff) return seat?.exitPos || { x: 0, z: 0 };
    if (staff.seated && seat) return seat.exitPos;
    return this.collision.findNearestWalkable(staff.x, staff.z + 0.9);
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

  update(dt, { localPos, presenceList }) {
    this._frameParity = !this._frameParity;
    this._updateReceptionist(dt, localPos);
    this._updateIntern(dt, presenceList);
    const anyStaffMoving = this._updateStaffNpcs(dt, presenceList);
    return Boolean(this.internState.moving || anyStaffMoving);
  }

  // ==================== 12 席專業員工 NPC AI 更新 ====================

  _updateStaffNpcs(dt, presenceList) {
    const humanOccupiedSeats = new Set((presenceList || []).map((p) => p.seatId).filter(Boolean));
    let anyWalking = false;

    this.staffNpcs.forEach((staff) => {
      if (staff.mode !== 'work') anyWalking = true;
    });

    // 定期觸發跨部門 NPC 聊工作，或偶爾 1 位起身走動休息（同時間最多 1 位走動不搶效能）
    if (!anyWalking && this.staffNpcs.size > 0) {
      this.staffSocialCooldown -= dt;
      if (this.staffSocialCooldown <= 0) {
        this.staffSocialCooldown = 16 + Math.random() * 10;
        if (Math.random() < 0.72) {
          this._triggerCrossDeptChat(humanOccupiedSeats);
        } else {
          this._triggerShortBreak(humanOccupiedSeats);
        }
      }
    }

    let anyActuallyMoved = false;
    this.staffNpcs.forEach((staff) => {
      const seat = SEAT_MAP[staff.seatId];
      staff.moving = false;

      if (staff.mode === 'work') {
        if (humanOccupiedSeats.has(staff.seatId)) {
          staff.seated = false;
        } else if (seat && !staff.seated) {
          staff.x = seat.x;
          staff.z = seat.z;
          staff.rotY = seat.rotY;
          staff.seated = true;
        }
        staff.typingPulse += dt;
        // 坐著辦公的靜態 NPC 採 30Hz 隔幀更新骨骼動畫（視覺完全流暢、省一半 CPU 計算！）
        if (this._frameParity || staff.avatar.emoteTimer > 0) {
          const isTyping = staff.seated && (Math.sin(staff.typingPulse * 0.7) > -0.25);
          staff.avatar.root.position.set(staff.x, 0, staff.z);
          staff.avatar.root.rotation.y = staff.rotY;
          staff.avatar.updateAnimation(this._frameParity ? dt * 2 : dt, {
            moving: false,
            seated: staff.seated,
            seatY: seat?.seatY ?? 0.46,
            typing: isTyping,
          });
        }
        return;
      }

      // 執行走動／聊工作／休息佇列
      if (staff.waitTimer > 0) {
        staff.waitTimer = Math.max(0, staff.waitTimer - dt);
      } else if (staff.stepQueue.length > 0) {
        const step = staff.stepQueue[0];
        if (step.type === 'walk') {
          this._stepAgentWalk(dt, staff, step, 3.4);
          if (staff.moving) anyActuallyMoved = true;
        } else if (step.type === 'action') {
          staff.stepQueue.shift();
          step.run?.();
        } else if (step.type === 'wait') {
          staff.stepQueue.shift();
          staff.waitTimer = step.seconds;
        }
      } else {
        if (seat && !humanOccupiedSeats.has(staff.seatId)) {
          staff.x = seat.x;
          staff.z = seat.z;
          staff.rotY = seat.rotY;
          staff.seated = true;
          staff.mode = 'work';
        } else {
          staff.waitTimer = 3.0;
        }
      }

      staff.avatar.root.position.set(staff.x, 0, staff.z);
      staff.avatar.root.rotation.y = staff.rotY;
      staff.avatar.updateAnimation(dt, {
        moving: staff.moving,
        seated: staff.seated,
        seatY: seat?.seatY ?? 0.46,
      });
    });
    return anyActuallyMoved;
  }

  _triggerCrossDeptChat(humanOccupiedSeats) {
    // 輪流挑一組兩位皆為在座 NPC 的跨部門專業對話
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
        speaker.x = fromSeat.exitPos.x;
        speaker.z = fromSeat.exitPos.z;
        speaker.mode = 'walk_chat';
        speaker.bubble = { text: `去找 ${listener.npcName}（${listener.jobTitle}）討論一下工作 💬`, ts: Date.now() };

        speaker.stepQueue = [
          { type: 'walk', target: toSeat.exitPos, lookAt: { x: toSeat.x, z: toSeat.z } },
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
              listener.avatar.triggerEmote('like');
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
              }
              speaker.mode = 'work';
            },
          },
        ];
        return;
      }
    }
  }

  _triggerShortBreak(humanOccupiedSeats) {
    const candidates = Array.from(this.staffNpcs.values()).filter((s) => s.mode === 'work' && s.seated);
    if (candidates.length === 0) return;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    const fromSeat = SEAT_MAP[picked.seatId];
    if (!fromSeat) return;

    picked.seated = false;
    picked.x = fromSeat.exitPos.x;
    picked.z = fromSeat.exitPos.z;
    picked.mode = 'walk_break';
    picked.bubble = { text: '起身走走伸個懶腰，去茶水間喘口氣 ☕', ts: Date.now() };

    picked.stepQueue = [
      { type: 'walk', target: { x: 9.8, z: 4.1 }, lookAt: { x: 11.8, z: 4.1 } },
      {
        type: 'action',
        run: () => {
          picked.bubble = { text: '休息 1 分鐘充電完畢，回位子繼續衝！✨', ts: Date.now() };
        },
      },
      { type: 'wait', seconds: 3.2 },
      { type: 'walk', target: fromSeat.exitPos, lookAt: { x: fromSeat.x, z: fromSeat.z } },
      {
        type: 'action',
        run: () => {
          if (!humanOccupiedSeats.has(picked.seatId)) {
            picked.x = fromSeat.x;
            picked.z = fromSeat.z;
            picked.rotY = fromSeat.rotY;
            picked.seated = true;
          }
          picked.mode = 'work';
        },
      },
    ];
  }

  _stepAgentWalk(dt, agent, step, speed) {
    if (!step.path) {
      step.path = this.collision.findPath(agent.x, agent.z, step.target.x, step.target.z);
      if (step.path.length === 0) {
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
        agent.x = resolved.x;
        agent.z = resolved.z;
        const targetRot = Math.atan2(dx, dz);
        agent.rotY = lerpAngle(agent.rotY, targetRot, Math.min(1, dt * 14));
        agent.moving = true;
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

    this.receptionist.avatar.updateAnimation(dt, { seated: true, seatY: 0.46 });
  }

  _updateIntern(dt, presenceList) {
    const st = this.internState;
    const someoneOnSofa = (presenceList || []).some(
      (p) => typeof p.seatId === 'string' && p.seatId.startsWith('sofa-')
    );

    if (someoneOnSofa) st.loungeEmptySeconds = 0;
    else st.loungeEmptySeconds += dt;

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
