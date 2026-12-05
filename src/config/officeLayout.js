/**
 * WEiCiTY_CO 虛擬辦公室 3D 空間座標、座位、空位飲品／點心槽、超級電腦、檔案櫃連結與團隊編制配置
 */

export const OFFICE_BOUNDS = {
  width: 26,
  depth: 18,
  wallHeight: 4.2,
  minX: -12.35,
  maxX: 12.35,
  minZ: -8.35,
  maxZ: 8.35,
};

// 目前公司 2 位真人 BOSS 帳號
export const BOSS_ACCOUNTS = [
  { username: 'maja', label: 'maja', role: '創辦人 BOSS', avatarId: 'male' },
  { username: 'ezlife', label: 'ezlife', role: '共同創辦人 BOSS', avatarId: 'male' },
];

export const SPAWN_POINT = { x: -7.4, z: 7.0, rotY: Math.PI };

export const THEME_PALETTE = {
  day: {
    // 黃金平衡：溫潤柔和奶油燕麥日光（清爽明亮卻不刺眼反白）
    background: 0xE8DFCF,
    fogColor: 0xE8DFCF,
    wallCream: 0xF2EADA,
    wallTrim: 0xDFCBB2,
    woodLight: 0xD8BC98,
    woodMid: 0xC19D77,
    woodDark: 0x8F6B4A,
    sage: 0x739780,
  },
  night: {
    background: 0x1A202C,
    fogColor: 0x1B212E,
  },
};

export const DESK_ISLANDS = [
  { id: 'island-north', label: '北區創作島', centerX: -6.0, centerZ: -5.4, width: 7.2, depth: 1.8 },
  { id: 'island-south', label: '南區研發島', centerX: -6.0, centerZ: 0.2, width: 7.2, depth: 1.8 },
];

// 12 席預設專業員工編制（每位 NPC 皆擁有獨一無二的專屬造型 avatarId：髮色、髮型、穿搭與配件完全差異化！）
export const DEFAULT_STAFF_ROSTER = [
  {
    seatId: 'desk-01', mode: 'npc', npcName: 'Leo', jobTitle: '創意總監', avatarId: 'director', humanAccount: '',
    specialty: '品牌視覺策略與美學定調',
    partnerSeatId: 'desk-03',
    bossLines: [
      'BOSS 早安！我正在調整新一季的品牌奶油木質視覺定調，晚點發簡報給您過目！',
      'BOSS，我們把整體設計規範的色票與字級系統收斂完了，質感提升很多 ✨',
      '剛剛跟視覺設計師討論過主視覺延伸物，想聽聽 BOSS 對提案方向的看法！',
    ],
  },
  {
    seatId: 'desk-02', mode: 'npc', npcName: 'Mia', jobTitle: 'UI/UX 設計師', avatarId: 'designer', humanAccount: '',
    specialty: '互動流程與使用者體驗',
    partnerSeatId: 'desk-08',
    bossLines: [
      'BOSS 您好！我剛完成新版行動端互動原型，點擊動線比之前順暢 40%！',
      'BOSS，使用者測試的回饋都整理進設計稿了，這週可以交付給前端切版 🎨',
      '正在整理元件庫的無障礙對比度與微互動細節，隨時歡迎 BOSS 來檢視！',
    ],
  },
  {
    seatId: 'desk-03', mode: 'npc', npcName: 'Chloe', jobTitle: '視覺設計師', avatarId: 'illustrator', humanAccount: '',
    specialty: '平面排版、插畫與動態視覺',
    partnerSeatId: 'desk-01',
    bossLines: [
      'BOSS 嗨！本週的社群主視覺與角色立繪都完稿囉，配色超溫馨！',
      '我正在精修品牌字體與印刷物打樣細節，等等把檔案放進雲端檔案櫃 📁',
      'BOSS，這個奶油色插畫系列大受好評，我們可以延伸成周邊文創品喔 ✨',
    ],
  },
  {
    seatId: 'desk-04', mode: 'npc', npcName: 'Kevin', jobTitle: '專案經理 PM', avatarId: 'pm', humanAccount: '',
    specialty: '專案排程、需求收斂與跨團隊協作',
    partnerSeatId: 'desk-07',
    bossLines: [
      'BOSS 報告！目前本週 Sprint 進度超前 15%，所有里程碑都在時程內 📋',
      '我剛把會議室共享白板的待辦清單排好優先級了，風險項目都已排除！',
      'BOSS，下週客戶提案的時程表已經同步給研發與設計團隊確認完畢！',
    ],
  },
  {
    seatId: 'desk-05', mode: 'npc', npcName: 'Nina', jobTitle: '品牌行銷', avatarId: 'marketing', humanAccount: '',
    specialty: '社群經營、投放成效與品牌曝光',
    partnerSeatId: 'desk-06',
    bossLines: [
      'BOSS 您看！這波貼文自然觸及率成長了 32%，粉絲互動非常熱烈 📣',
      '我正在規劃下個月的跨界聯名活動企劃，等主編文案定稿就一起提報給 BOSS！',
      '剛分析完官網轉換漏斗，預約諮詢按鈕的點擊率明顯提升了喔 ✨',
    ],
  },
  {
    seatId: 'desk-06', mode: 'npc', npcName: 'Yuna', jobTitle: '文創主編', avatarId: 'editor', humanAccount: '',
    specialty: '品牌故事、策展文案與專訪編輯',
    partnerSeatId: 'desk-05',
    bossLines: [
      'BOSS 好！新一期工作室專訪文章已經潤稿完成，文字節奏很溫暖 📖',
      '正在發想品牌宣言與展覽導覽手冊文案，希望能傳達我們重視細節的精神！',
      '剛跟行銷夥伴對完發布檔期，這週四中午就會正式上架新專題囉 ✨',
    ],
  },
  {
    seatId: 'desk-07', mode: 'npc', npcName: 'Max', jobTitle: '全端工程師', avatarId: 'engineer', humanAccount: '',
    specialty: '系統架構、即時同步與雲端部署',
    partnerSeatId: 'desk-04',
    bossLines: [
      'BOSS 早！我剛重構完核心同步與渲染管線，整體效能跟順暢度拉滿了 💻',
      '雲端 Realtime Database 的增量同步與安全規則都測試通過，零 Console 錯誤！',
      'BOSS，系統監控與上線統計儀表板也接好了，隨時可以在後台查看數據 📊',
    ],
  },
  {
    seatId: 'desk-08', mode: 'npc', npcName: 'Ray', jobTitle: '前端工程師', avatarId: 'casual', humanAccount: '',
    specialty: 'WebGL 3D 互動與介面動畫效能',
    partnerSeatId: 'desk-02',
    bossLines: [
      'BOSS 嗨！我剛把手機與電腦版的排版細節跟 3D 畫面幀率又最佳化了一輪 ⚡',
      '剛跟 Mia 對完設計系統的間距與微互動動畫，寫完就可以直接推上 GitHub Pages！',
      '正在排查渲染陰影與著色器耗能，目標讓中階手機也能穩跑流暢幀率！',
    ],
  },
  {
    seatId: 'desk-09', mode: 'npc', npcName: 'Sam', jobTitle: '後端工程師', avatarId: 'backend', humanAccount: '',
    specialty: 'API 設計、資料安全與雜湊認證',
    partnerSeatId: 'desk-07',
    bossLines: [
      'BOSS 您好！後台管理員的加鹽 SHA-256 驗證與工作階段安全檢查都穩妥沒問題 🔐',
      '資料庫規則已加上長度與型別防呆驗證，可以放心對外開放團隊使用！',
      '正在整理每日／每週／每月上線次數的統計聚合邏輯，資料精準零遺漏！',
    ],
  },
  {
    seatId: 'desk-10', mode: 'npc', npcName: 'Eva', jobTitle: '產品企劃', avatarId: 'planner', humanAccount: '',
    specialty: '產品路線圖、競品分析與用戶訪談',
    partnerSeatId: 'desk-04',
    bossLines: [
      'BOSS！我整理了 5 位種子用戶的深度訪談筆記，大家都超愛這個虛擬辦公室互動 ✨',
      '下一季產品路線圖草案已放在超級電腦專案資料夾裡，歡迎 BOSS 隨時檢閱！',
      '正在規劃團隊協作新功能的需求規格書，預計明天跟工程團隊開規格評審！',
    ],
  },
  {
    seatId: 'desk-11', mode: 'npc', npcName: 'Owen', jobTitle: '商務開發 BD', avatarId: 'bd', humanAccount: '',
    specialty: '客戶提案、異業合作與商務拓展',
    partnerSeatId: 'desk-10',
    bossLines: [
      'BOSS 好消息！有兩家文創品牌對我們的整合方案很有興趣，已透過服務台預約下週洽談 🤝',
      '正在準備企業方案的報價與合作亮點簡報，目標本季再拿兩個旗艦案！',
      '剛剛跟潛在合作夥伴介紹我們的 3D 虛擬工作室，對方覺得超有創意！',
    ],
  },
  {
    seatId: 'desk-12', mode: 'npc', npcName: 'Tina', jobTitle: '空間設計師', avatarId: 'architect', humanAccount: '',
    specialty: '空間動線、軟裝陳列與照明氛圍',
    partnerSeatId: 'desk-01',
    bossLines: [
      'BOSS 您看！我們把沙發換成蓬鬆毛布配橢圓長桌，整個休憩區變得超溫馨放鬆 🛋️',
      '正在調整夜間加班模式的暖黃檯燈色溫與光影層次，讓大家加班也有好心情！',
      '大門入口動線跟植栽比例都微調完成了，視覺通透又舒服 ✨',
    ],
  },
];

function buildDeskSeats() {
  const seats = [];
  const xOffsets = [-2.4, 0, 2.4];
  let idx = 1;

  DESK_ISLANDS.forEach((island) => {
    // 北側 3 席：椅子自然推近桌緣（centerZ - 1.08），打字時雙手精準落在鍵盤鍵帽上！
    xOffsets.forEach((dx) => {
      const x = Number((island.centerX + dx).toFixed(2));
      const seatZ = Number((island.centerZ - 1.08).toFixed(2));
      const exitZ = Number((island.centerZ - 2.15).toFixed(2));
      const deskSurfaceZ = Number((island.centerZ - 0.45).toFixed(2));
      const idNum = String(idx).padStart(2, '0');
      const roster = DEFAULT_STAFF_ROSTER[idx - 1];
      seats.push({
        id: `desk-${idNum}`,
        type: 'desk',
        zone: 'workspace',
        label: `工位 #${idNum}`,
        jobTitle: roster?.jobTitle || `工位 #${idNum}`,
        x,
        z: seatZ,
        seatY: 0.46,
        rotY: 0,
        exitPos: { x, z: exitZ },
        deskCenter: { x, z: deskSurfaceZ },
        drinkSpot: { x: Number((x - 0.72).toFixed(2)), y: 0.78, z: Number((deskSurfaceZ - 0.22).toFixed(2)) },
        snackSpot: { x: Number((x + 0.74).toFixed(2)), y: 0.78, z: Number((deskSurfaceZ - 0.22).toFixed(2)) },
        side: 'north',
        islandId: island.id,
      });
      idx += 1;
    });

    // 南側 3 席：椅子自然推近桌緣（centerZ + 1.08）
    xOffsets.forEach((dx) => {
      const x = Number((island.centerX + dx).toFixed(2));
      const seatZ = Number((island.centerZ + 1.08).toFixed(2));
      const exitZ = Number((island.centerZ + 2.15).toFixed(2));
      const deskSurfaceZ = Number((island.centerZ + 0.45).toFixed(2));
      const idNum = String(idx).padStart(2, '0');
      const roster = DEFAULT_STAFF_ROSTER[idx - 1];
      seats.push({
        id: `desk-${idNum}`,
        type: 'desk',
        zone: 'workspace',
        label: `工位 #${idNum}`,
        jobTitle: roster?.jobTitle || `工位 #${idNum}`,
        x,
        z: seatZ,
        seatY: 0.46,
        rotY: Math.PI,
        exitPos: { x, z: exitZ },
        deskCenter: { x, z: deskSurfaceZ },
        drinkSpot: { x: Number((x + 0.72).toFixed(2)), y: 0.78, z: Number((deskSurfaceZ + 0.22).toFixed(2)) },
        snackSpot: { x: Number((x - 0.74).toFixed(2)), y: 0.78, z: Number((deskSurfaceZ + 0.22).toFixed(2)) },
        side: 'south',
        islandId: island.id,
      });
      idx += 1;
    });
  });

  return seats;
}

// 玻璃會議室 8 張會議椅（推近桌緣讓開會打字雙手可觸及筆電與超級電腦鍵盤）
function buildMeetingSeats() {
  const seats = [];
  const topXs = [6.0, 7.5, 9.0];
  let idx = 1;

  topXs.forEach((x) => {
    seats.push({
      id: `meet-0${idx}`,
      type: 'meeting',
      zone: 'meeting',
      label: `會議席 M${idx}`,
      x,
      z: -5.44,
      seatY: 0.46,
      rotY: 0,
      exitPos: { x, z: -6.58 },
      laptopPos: { x, y: 0.796, z: -4.96, rotY: Math.PI },
      drinkSpot: { x: Number((x - 0.44).toFixed(2)), y: 0.80, z: -4.95 },
      snackSpot: { x: Number((x + 0.44).toFixed(2)), y: 0.80, z: -4.95 },
    });
    idx += 1;
  });

  topXs.forEach((x) => {
    seats.push({
      id: `meet-0${idx}`,
      type: 'meeting',
      zone: 'meeting',
      label: `會議席 M${idx}`,
      x,
      z: -3.16,
      seatY: 0.46,
      rotY: Math.PI,
      exitPos: { x, z: -2.02 },
      laptopPos: { x, y: 0.796, z: -3.64, rotY: 0 },
      drinkSpot: { x: Number((x + 0.44).toFixed(2)), y: 0.80, z: -3.65 },
      snackSpot: { x: Number((x - 0.44).toFixed(2)), y: 0.80, z: -3.65 },
    });
    idx += 1;
  });

  seats.push({
    id: 'meet-07',
    type: 'meeting',
    zone: 'meeting',
    label: '會議席 M7',
    x: 4.90,
    z: -4.3,
    seatY: 0.46,
    rotY: Math.PI / 2,
    exitPos: { x: 3.78, z: -4.3 },
    laptopPos: { x: 5.42, y: 0.796, z: -4.3, rotY: -Math.PI / 2 },
    drinkSpot: { x: 5.44, y: 0.80, z: -3.82 },
    snackSpot: { x: 5.44, y: 0.80, z: -4.78 },
  });

  seats.push({
    id: 'meet-08',
    type: 'meeting',
    zone: 'meeting',
    label: '超級電腦席 M8',
    isSuperComputerSeat: true,
    x: 10.10,
    z: -4.3,
    seatY: 0.46,
    rotY: -Math.PI / 2,
    exitPos: { x: 11.25, z: -4.3 },
    laptopPos: { x: 9.52, y: 0.796, z: -4.3, rotY: Math.PI / 2 },
    drinkSpot: { x: 9.48, y: 0.80, z: -4.84 },
    snackSpot: { x: 9.48, y: 0.80, z: -3.76 },
  });

  return seats;
}

// 精準前移沙發坐點（+0.24m）：讓角色膝蓋位於沙發前緣外 10.5cm，小腿與鞋子 100% 垂在沙發外側絕不穿模！
function buildSofaSeats() {
  return [
    { id: 'sofa-01', type: 'sofa', zone: 'lounge', label: '沙發位 S1', x: 5.65, z: 3.68, seatY: 0.48, rotY: 0, exitPos: { x: 5.65, z: 4.58 }, drinkSpot: { x: 6.02, y: 0.475, z: 5.48 }, snackSpot: { x: 6.32, y: 0.475, z: 5.48 } },
    { id: 'sofa-02', type: 'sofa', zone: 'lounge', label: '沙發位 S2', x: 6.65, z: 3.68, seatY: 0.48, rotY: 0, exitPos: { x: 6.65, z: 4.58 }, drinkSpot: { x: 6.68, y: 0.475, z: 5.46 }, snackSpot: { x: 6.98, y: 0.475, z: 5.46 } },
    { id: 'sofa-03', type: 'sofa', zone: 'lounge', label: '沙發位 S3', x: 7.65, z: 3.68, seatY: 0.48, rotY: 0, exitPos: { x: 7.65, z: 4.58 }, drinkSpot: { x: 7.36, y: 0.475, z: 5.50 }, snackSpot: { x: 7.08, y: 0.475, z: 5.56 } },
    { id: 'sofa-04', type: 'sofa', zone: 'lounge', label: '側沙發 S4', x: 4.48, z: 5.25, seatY: 0.48, rotY: Math.PI / 2, exitPos: { x: 5.25, z: 5.25 }, drinkSpot: { x: 5.95, y: 0.475, z: 5.76 }, snackSpot: { x: 6.22, y: 0.475, z: 5.76 } },
    { id: 'sofa-05', type: 'sofa', zone: 'lounge', label: '側沙發 S5', x: 4.48, z: 6.25, seatY: 0.48, rotY: Math.PI / 2, exitPos: { x: 5.25, z: 6.25 }, drinkSpot: { x: 6.12, y: 0.475, z: 6.02 }, snackSpot: { x: 6.42, y: 0.475, z: 6.02 } },
  ];
}

export const SEATS = [
  ...buildDeskSeats(),
  ...buildMeetingSeats(),
  ...buildSofaSeats(),
];

export const SEAT_MAP = Object.fromEntries(SEATS.map((s) => [s.id, s]));

export const LOUNGE_SERVICE_SPOTS = {
  coffee: { x: 7.25, y: 0.475, z: 5.92 },
  snack: { x: 6.72, y: 0.475, z: 5.95 },
};

export const TRASH_BINS = [
  { id: 'trash-office', label: '辦公區分類垃圾桶', pos: { x: -1.5, z: -8.15 }, standPos: { x: -1.5, z: -7.1 } },
  { id: 'trash-meeting', label: '會議室垃圾桶', pos: { x: 3.25, z: -8.3 }, standPos: { x: 3.8, z: -7.4 } },
  { id: 'trash-pantry', label: '茶水間分類垃圾桶', pos: { x: 10.65, z: 7.95 }, standPos: { x: 9.75, z: 7.6 } },
];

export const PLANT_STATIONS = [
  { id: 'plant-nw', label: '西北琴葉榕', pos: { x: -12.0, z: -8.1 }, standPos: { x: -10.85, z: -7.55 } },
  { id: 'plant-mid-north', label: '北窗琴葉榕', pos: { x: 1.05, z: -8.05 }, standPos: { x: 1.05, z: -6.85 } },
  { id: 'plant-sw', label: '入口琴葉榕', pos: { x: -12.0, z: 8.35 }, standPos: { x: -10.8, z: 7.6 } },
  { id: 'plant-se', label: '茶水間龜背芋', pos: { x: 12.1, z: 8.35 }, standPos: { x: 10.95, z: 7.5 } },
];

export const INTERACTABLES = {
  whiteboard: {
    id: 'whiteboard',
    label: '互動共享白板',
    pos: { x: 12.8, y: 2.1, z: -4.3 },
    standPos: { x: 11.45, z: -4.3 },
    lookAt: { x: 12.8, z: -4.3 },
  },
  superComputer: {
    id: 'superComputer',
    label: '⚡ WEiCiTY_CO 超級電腦',
    pos: { x: 9.52, y: 0.95, z: -4.3 },
    standPos: { x: 11.3, z: -4.3 },
    lookAt: { x: 9.52, z: -4.3 },
    projectUrl: 'https://drive.google.com/drive/project/1HpAfDrOv17qJDSQ7waDKKEvSNg6amBQr?project=1HpAfDrOv17qJDSQ7waDKKEvSNg6amBQr',
  },
  coffeeMachine: {
    id: 'coffeeMachine',
    label: '義式咖啡機',
    pos: { x: 11.82, y: 1.25, z: 3.4 },
    standPos: { x: 10.35, z: 3.4 },
    lookAt: { x: 11.82, z: 3.4 },
  },
  snackBar: {
    id: 'snackBar',
    label: '免費點心零食吧',
    pos: { x: 11.82, y: 1.15, z: 4.95 },
    standPos: { x: 10.35, z: 4.95 },
    lookAt: { x: 11.82, z: 4.95 },
  },
  pantrySink: {
    id: 'pantrySink',
    label: '茶水間流理台水槽',
    pos: { x: 11.95, y: 1.0, z: 6.35 },
    standPos: { x: 10.35, z: 6.35 },
    lookAt: { x: 11.95, z: 6.35 },
  },
  bulletinBoard: {
    id: 'bulletinBoard',
    label: '公司公佈欄與上班打卡',
    pos: { x: -12.82, y: 2.15, z: 4.9 },
    standPos: { x: -11.1, z: 4.9 },
    lookAt: { x: -12.82, z: 4.9 },
  },
  receptionDesk: {
    id: 'receptionDesk',
    label: '入口服務台・預約諮詢',
    pos: { x: -3.2, y: 1.05, z: 6.0 },
    standPos: { x: -3.2, z: 7.38 },
    lookAt: { x: -3.2, z: 5.5 },
    npcPos: { x: -3.2, z: 5.08, rotY: 0 },
    calendarUrl: 'https://calendar.app.google/cAiGCMsuSghBFGtT9',
  },
  printerStation: {
    id: 'printerStation',
    label: '多功能事務印表機',
    pos: { x: -12.2, y: 0.9, z: -0.25 },
    standPos: { x: -10.85, z: -0.25 },
    lookAt: { x: -12.2, z: -0.25 },
  },
  fileCabinets: {
    id: 'fileCabinets',
    label: '團隊檔案資料櫃（Google Drive）',
    pos: { x: -12.35, y: 1.2, z: -6.15 },
    standPos: { x: -10.9, z: -6.15 },
    lookAt: { x: -12.35, z: -6.15 },
    driveUrl: 'https://drive.google.com/drive/folders/1Qu3BopFbUuOg2tgDowzHv4Na0_yPftr0',
  },
  loungeTableService: {
    id: 'loungeTableService',
    standPos: { x: 8.38, z: 5.75 },
    lookAt: { x: 6.75, z: 5.75 },
  },
};

export const STATIC_COLLIDERS = [
  { id: 'desk-island-north', minX: -9.65, maxX: -2.35, minZ: -6.35, maxZ: -4.45 },
  { id: 'desk-island-south', minX: -9.65, maxX: -2.35, minZ: -0.75, maxZ: 1.15 },

  { id: 'west-file-cabinets', minX: -12.9, maxX: -11.75, minZ: -7.1, maxZ: -5.2 },
  { id: 'west-shelf', minX: -12.9, maxX: -11.9, minZ: -4.95, maxZ: -1.45 },
  { id: 'west-printer', minX: -12.9, maxX: -11.6, minZ: -1.05, maxZ: 0.55 },

  { id: 'reception-desk', minX: -4.65, maxX: -1.75, minZ: 4.55, maxZ: 6.55 },

  { id: 'glass-meet-west', minX: 2.45, maxX: 2.75, minZ: -8.9, maxZ: -2.2 },
  { id: 'glass-meet-south', minX: 2.45, maxX: 12.9, minZ: 0.25, maxZ: 0.55 },
  { id: 'meeting-table', minX: 5.05, maxX: 9.95, minZ: -5.3, maxZ: -3.3 },

  { id: 'pantry-counter', minX: 11.1, maxX: 12.9, minZ: 1.9, maxZ: 7.75 },

  { id: 'sofa-main', minX: 5.0, maxX: 8.3, minZ: 2.85, maxZ: 3.85 },
  { id: 'sofa-corner-guard', minX: 3.65, maxX: 5.05, minZ: 2.85, maxZ: 4.65 },
  { id: 'sofa-side', minX: 3.65, maxX: 4.65, minZ: 4.6, maxZ: 6.9 },
  { id: 'coffee-table', minX: 5.68, maxX: 7.82, minZ: 5.18, maxZ: 6.32 },

  { id: 'trash-office', minX: -1.85, maxX: -1.15, minZ: -8.55, maxZ: -7.75 },
  { id: 'trash-meeting', minX: 2.9, maxX: 3.6, minZ: -8.65, maxZ: -7.95 },
  { id: 'trash-pantry', minX: 10.3, maxX: 11.0, minZ: 7.6, maxZ: 8.3 },

  { id: 'plant-nw', minX: -12.6, maxX: -11.4, minZ: -8.65, maxZ: -7.5 },
  { id: 'plant-sw', minX: -12.6, maxX: -11.4, minZ: 7.9, maxZ: 8.8 },
  { id: 'plant-mid-north', minX: 0.5, maxX: 1.6, minZ: -8.55, maxZ: -7.55 },
  { id: 'plant-se', minX: 11.55, maxX: 12.65, minZ: 7.95, maxZ: 8.75 },
];

export const CAMERA_PRESETS = {
  front: {
    id: 'front',
    label: '正面',
    offset: { x: 0, y: 12.5, z: 16.5 },
    followPlayer: true,
    fixedTarget: { x: 0, y: 0.8, z: 0 },
  },
  left: {
    id: 'left',
    label: '左側',
    offset: { x: -16.5, y: 11.8, z: 3.2 },
    followPlayer: true,
    fixedTarget: { x: 0, y: 0.8, z: 0 },
  },
  right: {
    id: 'right',
    label: '右側',
    offset: { x: 16.5, y: 11.8, z: 3.2 },
    followPlayer: true,
    fixedTarget: { x: 0, y: 0.8, z: 0 },
  },
  top: {
    id: 'top',
    label: '全覽',
    offset: { x: 0, y: 25.5, z: 5.2 },
    followPlayer: false,
    fixedTarget: { x: 0, y: 0, z: 0 },
  },
};

export const CAMERA_CYCLE_ORDER = ['front', 'left', 'right', 'top'];
