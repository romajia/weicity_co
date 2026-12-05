/**
 * 高效能精品 3D 家具、設備與互動設施建置器 (FurnitureBuilder)
 * - 12 席超大高對比懸立式「職務名牌」（支援後台轉真人即時更新職稱）
 * - 最靠近共享白板的會議席 M8 升級為「⚡ 超級電腦工作站」（曲面雙屏＋發光主機塔）
 * - 多功能事務印表機蓋子下方搭載「翠綠色雷射掃描光束」動態掃描特效
 * - 服務台綠色方塊改造為「雙環活頁立體月曆」
 * - 沙發區橢圓長桌移除方形雜誌，沙發採高效柔感毛布（Bouclé）
 */

import * as THREE from 'three';
import { DESK_ISLANDS, SEATS, INTERACTABLES, TRASH_BINS } from '../config/officeLayout.js';
import { batchStaticMeshes } from './meshBatcher.js';

function createMonitorScreenTexture(index) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  // 柔和護眼羊皮紙螢幕色調，不反白刺眼
  ctx.fillStyle = '#EFE7D8';
  ctx.fillRect(0, 0, 256, 160);

  ctx.fillStyle = '#DFD1BC';
  ctx.fillRect(0, 0, 256, 22);
  ['#E06D6D', '#E6B458', '#72B376'].forEach((c, idx) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(14 + idx * 14, 11, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#E5D8C5';
  ctx.fillRect(0, 22, 54, 138);

  const themeAccent = ['#6B8F78', '#A87D59', '#6B88A3'][index % 3];
  ctx.fillStyle = themeAccent;
  ctx.fillRect(68, 34, 112, 16);

  ctx.fillStyle = '#C6B69F';
  for (let i = 0; i < 4; i += 1) {
    ctx.fillRect(68, 60 + i * 20, 140 - (i % 2) * 36, 10);
  }
  ctx.fillStyle = '#DFCCB2';
  ctx.fillRect(194, 34, 48, 96);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSuperComputerScreenTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#0E1C2F');
  grad.addColorStop(1, '#143248');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // 科技網格線
  ctx.strokeStyle = 'rgba(72, 232, 200, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 512; x += 24) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
  }
  for (let y = 0; y < 256; y += 24) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
  }

  ctx.fillStyle = '#48E8C8';
  ctx.font = 'bold 30px "Noto Sans TC", sans-serif';
  ctx.fillText('⚡ WEiCiTY SUPER PC', 24, 52);

  ctx.fillStyle = '#A8F5E5';
  ctx.font = 'bold 18px "Noto Sans TC", sans-serif';
  ctx.fillText('AI 核心專案資料庫・點擊開啟雲端專案', 24, 86);

  // 模擬數據波形與進度條
  ctx.strokeStyle = '#38F29C';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let x = 24; x <= 488; x += 16) {
    const y = 165 + Math.sin(x * 0.045) * 28 + Math.cos(x * 0.09) * 10;
    if (x === 24) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = 'rgba(72, 232, 200, 0.25)';
  ctx.fillRect(24, 212, 464, 18);
  ctx.fillStyle = '#48E8C8';
  ctx.fillRect(24, 212, 370, 18);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDeskCalendarTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 224;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#FFFDF9';
  ctx.fillRect(0, 0, 256, 224);

  // 頂部鼠尾草綠月份標題條
  ctx.fillStyle = '#5F876F';
  ctx.fillRect(0, 0, 256, 56);

  const now = new Date();
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const headerText = `${now.getFullYear()} ${months[now.getMonth()]}`;

  ctx.fillStyle = '#FFFDF9';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(headerText, 128, 38);

  // 星期列
  const days = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  ctx.font = 'bold 14px system-ui, sans-serif';
  days.forEach((d, idx) => {
    ctx.fillStyle = idx === 0 || idx === 6 ? '#C97B6C' : '#7D6E61';
    ctx.fillText(d, 26 + idx * 34, 78);
  });

  // 日期網格與紅圈標記今天
  const today = now.getDate();
  ctx.font = 'bold 15px system-ui, sans-serif';
  for (let day = 1; day <= 30; day += 1) {
    const col = (day + 1) % 7;
    const row = Math.floor((day + 1) / 7);
    const x = 26 + col * 34;
    const y = 104 + row * 26;
    if (day === today) {
      ctx.fillStyle = '#E06D5E';
      ctx.beginPath();
      ctx.arc(x, y - 5, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFDF9';
    } else {
      ctx.fillStyle = '#4A3F37';
    }
    ctx.fillText(String(day), x, y);
  }

  ctx.strokeStyle = '#DFD3C0';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 220);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowDiscTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255, 214, 142, 0.85)');
  grad.addColorStop(0.45, 'rgba(255, 198, 115, 0.32)');
  grad.addColorStop(1, 'rgba(255, 198, 115, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBoucleFabricTextures() {
  const mapC = document.createElement('canvas');
  mapC.width = 128;
  mapC.height = 128;
  const mctx = mapC.getContext('2d');

  const bumpC = document.createElement('canvas');
  bumpC.width = 128;
  bumpC.height = 128;
  const bctx = bumpC.getContext('2d');

  mctx.fillStyle = '#E8DECE';
  mctx.fillRect(0, 0, 128, 128);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 128, 128);

  for (let i = 0; i < 1400; i += 1) {
    const x = (i * 53) % 128;
    const y = (i * 97 + Math.floor(i / 4)) % 128;
    const r = 1.0 + (i % 3) * 0.5;
    mctx.fillStyle = i % 3 === 0 ? '#EFE7D8' : i % 3 === 1 ? '#DDD0BC' : '#E5DAC8';
    mctx.beginPath();
    mctx.arc(x, y, r, 0, Math.PI * 2);
    mctx.fill();

    const bv = i % 2 === 0 ? 185 : 95;
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  const mapTex = new THREE.CanvasTexture(mapC);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.wrapS = THREE.RepeatWrapping;
  mapTex.wrapT = THREE.RepeatWrapping;
  mapTex.repeat.set(3.2, 2.2);

  const bumpTex = new THREE.CanvasTexture(bumpC);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(3.2, 2.2);

  return { mapTex, bumpTex };
}

/**
 * 超醒目大號職務名牌高解析繪製（512x180，遠看一眼清楚辨識！）
 */
function drawDeskNameplateCanvas(canvas, { jobTitle, seatNo, isHuman = false, accountName = '' }) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  ctx.fillStyle = '#FFFDF9';
  ctx.fillRect(0, 0, W, H);

  // 頂部高對比色帶（真人已報到為暖焦糖色，NPC 代理為質感鼠尾草綠）
  ctx.fillStyle = isHuman ? '#B67B52' : '#567E66';
  ctx.fillRect(0, 0, W, 52);

  ctx.strokeStyle = '#9B7453';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, W - 10, H - 10);

  ctx.fillStyle = '#FFFDF9';
  ctx.font = 'bold 26px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  const topLabel = isHuman && accountName ? `${seatNo}・真人 ${accountName}` : `${seatNo}・WEiCiTY_CO`;
  ctx.fillText(topLabel, W / 2, 36);

  ctx.fillStyle = '#2F251E';
  ctx.font = '900 54px "Noto Sans TC", sans-serif';
  ctx.fillText(jobTitle || seatNo, W / 2, 134);
}

export class FurnitureBuilder {
  constructor(scene) {
    this.realScene = scene;
    // 將所有靜態家具集中掛載於此容器，建置完成後一次批次合併為極少數 Draw Calls 並凍結矩陣！
    this.scene = new THREE.Group();
    this.scene.name = 'furniture-static-root';
    this.realScene.add(this.scene);

    this.interactableMeshes = [];
    this.lampGlowMaterials = [];
    this.lampPoolMeshes = [];
    this.screenMaterials = [];

    this.whiteboardCanvas = null;
    this.whiteboardTex = null;
    this.bulletinCanvas = null;
    this.bulletinTex = null;

    this.seatRings = new Map();
    this.deskNameplates = new Map(); // seatId -> { canvas, tex }

    // 共用輕量材質快取與隱形單一 HitBox 材質（大幅減少 300+ 重複材質並加速射線檢測 10 倍！）
    this._lambertCache = new Map();
    this._hitBoxMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this._sharedChairGeos = null;
    this._sharedPlantGeo = new THREE.SphereGeometry(0.046, 6, 5, 0, Math.PI * 2, 0, Math.PI * 0.55);

    // 影印機綠色掃描光束狀態
    this.printerScanBeam = null;
    this.printerScanGlow = null;
    this.printerScanTimer = 0;
    this.superPcLedMat = null;
    this.animTime = 0;
  }

  _getLambert(color) {
    let mat = this._lambertCache.get(color);
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({ color });
      this._lambertCache.set(color, mat);
    }
    return mat;
  }

  _addHitBox(parent, w, h, d, pos, data) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this._hitBoxMat);
    box.position.set(pos[0], pos[1], pos[2]);
    box.userData = { ...data, skipBatch: true };
    parent.add(box);
    this.interactableMeshes.push(box);
    return box;
  }

  build() {
    this._buildDeskIslands();
    this._buildMeetingArea();
    this._buildPantryAndLounge();
    this._buildBulletinWall();
    this._buildReceptionDesk();
    this._buildOfficeEquipment();
    this._buildTrashBins();

    // 將全辦公室 600+ 個靜態家具子網格依材質合併為約 25 個批次網格，並凍結靜態矩陣！
    batchStaticMeshes(this.scene, { freezeTransform: true });

    return {
      interactableMeshes: this.interactableMeshes,
      updateNightBlend: (t) => this._updateNightEmissives(t),
      updateAnimations: (dt) => this._updateDeviceAnimations(dt),
      triggerPrinterScan: (sec = 3.2) => { this.printerScanTimer = sec; },
      updateDeskNameplate: (seatId, info) => this._updateDeskNameplate(seatId, info),
      updateWhiteboardTexture: (items, meetingLink) => this._drawWhiteboard(items, meetingLink),
      updateBulletinTexture: (data) => this._drawBulletin(data),
      updateSeatOccupancy: (occupiedSeatIds) => this._updateSeatRings(occupiedSeatIds),
    };
  }

  /**
   * 自動量測物件世界包圍盒並建立單一極簡隱形 HitBox（讓原視覺網格可被 batchStaticMeshes 完整合併！）
   */
  _tagInteractable(obj, data) {
    obj.updateMatrixWorld(true);
    const bbox = new THREE.Box3().setFromObject(obj);
    if (bbox.isEmpty()) return;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    bbox.getSize(size);
    bbox.getCenter(center);

    const hitBox = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.12, size.x + 0.04), Math.max(0.08, size.y + 0.04), Math.max(0.12, size.z + 0.04)),
      this._hitBoxMat
    );
    hitBox.position.copy(center);
    hitBox.userData = { ...data, skipBatch: true };
    hitBox.matrixAutoUpdate = false;
    hitBox.updateMatrix();
    this.realScene.add(hitBox);
    this.interactableMeshes.push(hitBox);
  }

  _updateDeviceAnimations(dt) {
    this.animTime += dt;

    // 影印機蓋下翠綠色掃描光束來回掃描動畫！
    if (this.printerScanBeam) {
      if (this.printerScanTimer > 0) {
        this.printerScanTimer = Math.max(0, this.printerScanTimer - dt);
        this.printerScanBeam.visible = true;
        if (this.printerScanGlow) this.printerScanGlow.visible = true;
        // 在掃描平台內沿 Z 軸 (-0.34 ~ +0.34) 平滑來回掃描
        const sweep = Math.sin(this.animTime * 6.5) * 0.34;
        this.printerScanBeam.position.z = sweep;
        if (this.printerScanGlow) {
          this.printerScanGlow.position.z = sweep;
          this.printerScanGlow.material.opacity = 0.52 + Math.sin(this.animTime * 20) * 0.15;
        }
      } else {
        this.printerScanBeam.visible = false;
        if (this.printerScanGlow) this.printerScanGlow.visible = false;
      }
    }

    // 超級電腦主機呼吸光條
    if (this.superPcLedMat) {
      this.superPcLedMat.emissiveIntensity = 0.85 + Math.sin(this.animTime * 3.2) * 0.35;
    }
  }

  _updateDeskNameplate(seatId, { jobTitle, isHuman = false, accountName = '' }) {
    const entry = this.deskNameplates.get(seatId);
    if (!entry) return;
    const seat = SEATS.find((s) => s.id === seatId);
    drawDeskNameplateCanvas(entry.canvas, {
      jobTitle: jobTitle || seat?.jobTitle || seatId,
      seatNo: seat?.label || seatId,
      isHuman,
      accountName,
    });
    entry.tex.needsUpdate = true;
  }

  // ==================== 1. 員工工位區（12 席＋超大醒目職務名牌＋共用輕量材質＋精緻皮質桌墊） ====================

  _buildDeskIslands() {
    const woodTopMat = this._getLambert(0xCCA87E);
    const legMat = this._getLambert(0xE6DDD0);
    const dividerMat = new THREE.MeshLambertMaterial({
      color: 0xECE3D5,
      transparent: true,
      opacity: 0.88,
    });
    const dividerTrimMat = this._getLambert(0xA6815D);
    const matLeather = this._getLambert(0xC9B59D);
    const monitorBezelMat = this._getLambert(0x3B3530);
    const monitorStandMat = this._getLambert(0xC8BEB0);
    const kbBodyMat = this._getLambert(0xEDE4D6);
    const kbKeysMat = this._getLambert(0x524A44);
    const mouseMat = this._getLambert(0xD8CBB8);
    const postMat = this._getLambert(0x9E7A56);
    const penCupMat = this._getLambert(0xECE2D3);
    const coasterMat = this._getLambert(0xB38C66);
    const glowTex = createGlowDiscTexture();

    // 共用工位幾何體快取（避免重複建立 12 套完全相同的 BufferGeometry）
    const matGeo = new THREE.BoxGeometry(0.84, 0.008, 0.40);
    const mBaseGeo = new THREE.BoxGeometry(0.26, 0.018, 0.16);
    const mNeckGeo = new THREE.BoxGeometry(0.055, 0.18, 0.036);
    const mBezelGeo = new THREE.BoxGeometry(0.72, 0.42, 0.032);
    const mScreenGeo = new THREE.PlaneGeometry(0.67, 0.37);
    const kbGeo = new THREE.BoxGeometry(0.40, 0.022, 0.14);
    const kbKeysGeo = new THREE.BoxGeometry(0.36, 0.006, 0.105);
    const mouseGeo = new THREE.BoxGeometry(0.065, 0.022, 0.10);
    const postGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.20, 8);
    const signFrameGeo = new THREE.BoxGeometry(0.76, 0.27, 0.03);
    const signFaceGeo = new THREE.PlaneGeometry(0.72, 0.24);
    const penCupGeo = new THREE.CylinderGeometry(0.036, 0.032, 0.095, 8);
    const coasterGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.008, 12);

    DESK_ISLANDS.forEach((island) => {
      const group = new THREE.Group();

      const top = new THREE.Mesh(new THREE.BoxGeometry(island.width, 0.07, island.depth), woodTopMat);
      top.position.set(0, 0.74, 0);
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);

      [-3.3, 0, 3.3].forEach((lx) => {
        [-0.75, 0.75].forEach((lz) => {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 8), legMat);
          leg.position.set(lx, 0.36, lz);
          group.add(leg);
        });
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 1.54), legMat);
        bar.position.set(lx, 0.14, 0);
        group.add(bar);
      });

      const divider = new THREE.Mesh(new THREE.BoxGeometry(island.width - 0.16, 0.34, 0.045), dividerMat);
      divider.position.set(0, 0.94, 0);
      group.add(divider);

      const dividerCap = new THREE.Mesh(new THREE.BoxGeometry(island.width - 0.14, 0.04, 0.065), dividerTrimMat);
      dividerCap.position.set(0, 1.12, 0);
      group.add(dividerCap);

      group.position.set(island.centerX, 0, island.centerZ);
      this.scene.add(group);
    });

    const deskSeats = SEATS.filter((s) => s.type === 'desk');
    deskSeats.forEach((seat, idx) => {
      const dir = seat.side === 'north' ? -1 : 1;
      const station = new THREE.Group();

      // 可互動桌面感應區（單一隱形盒，點擊放下咖啡精準落在鍵盤外空位）
      this._addHitBox(station, 2.26, 0.04, 0.86, [0, 0.78, 0], {
        interactType: 'tableSurface',
        tableZone: 'desk',
        seatId: seat.id,
        drinkSpot: seat.drinkSpot,
        snackSpot: seat.snackSpot,
        standPos: seat.exitPos,
        interactLabel: `${seat.jobTitle}桌面（手持咖啡點擊可放桌上空位 ☕）`,
      });

      // 溫潤麂皮桌墊
      const matMesh = new THREE.Mesh(matGeo, matLeather);
      matMesh.position.set(-0.04 * dir, 0.78, dir * 0.12);
      station.add(matMesh);

      // 飲品區精緻原木杯墊（精準對應 drinkSpot 鍵盤外空位，視覺更有質感！）
      const coaster = new THREE.Mesh(coasterGeo, coasterMat);
      coaster.position.set(0.72 * dir, 0.78, dir * 0.18);
      station.add(coaster);

      // 極窄炭灰鋁框寬螢幕
      const base = new THREE.Mesh(mBaseGeo, monitorStandMat);
      base.position.set(0, 0.785, -dir * 0.16);
      station.add(base);

      const neck = new THREE.Mesh(mNeckGeo, monitorStandMat);
      neck.position.set(0, 0.87, -dir * 0.18);
      station.add(neck);

      const bezel = new THREE.Mesh(mBezelGeo, monitorBezelMat);
      bezel.position.set(0, 1.05, -dir * 0.15);
      station.add(bezel);

      const screenTex = createMonitorScreenTexture(idx);
      const screenMat = new THREE.MeshLambertMaterial({
        map: screenTex,
        emissiveMap: screenTex,
        emissive: new THREE.Color(0xFFF3DE),
        emissiveIntensity: 0.18,
      });
      this.screenMaterials.push(screenMat);

      const screen = new THREE.Mesh(mScreenGeo, screenMat);
      screen.position.set(0, 1.05, -dir * 0.131);
      if (dir === -1) screen.rotation.y = Math.PI;
      station.add(screen);

      // 精緻雙色機械鍵盤與無線滑鼠
      const kb = new THREE.Mesh(kbGeo, kbBodyMat);
      kb.position.set(-0.08 * dir, 0.794, dir * 0.14);
      station.add(kb);

      const kbKeys = new THREE.Mesh(kbKeysGeo, kbKeysMat);
      kbKeys.position.set(-0.08 * dir, 0.807, dir * 0.14);
      station.add(kbKeys);

      const mouse = new THREE.Mesh(mouseGeo, mouseMat);
      mouse.position.set(0.24 * dir, 0.793, dir * 0.15);
      station.add(mouse);

      // ===== 超醒目高質感「懸立式工位職務大名牌」 =====
      const npCanvas = document.createElement('canvas');
      npCanvas.width = 512;
      npCanvas.height = 180;
      drawDeskNameplateCanvas(npCanvas, { jobTitle: seat.jobTitle, seatNo: seat.label });
      const npTex = new THREE.CanvasTexture(npCanvas);
      npTex.colorSpace = THREE.SRGBColorSpace;
      this.deskNameplates.set(seat.id, { canvas: npCanvas, tex: npTex });

      [-0.24, 0.24].forEach((px) => {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(px, 1.22, -dir * 0.36);
        station.add(post);
      });

      const boardMat = new THREE.MeshLambertMaterial({
        map: npTex,
        emissiveMap: npTex,
        emissive: new THREE.Color(0xFFF7E8),
        emissiveIntensity: 0.1,
      });
      this.screenMaterials.push(boardMat);

      const signFrame = new THREE.Mesh(signFrameGeo, postMat);
      signFrame.position.set(0, 1.41, -dir * 0.36);
      station.add(signFrame);

      const frontFace = new THREE.Mesh(signFaceGeo, boardMat);
      frontFace.position.set(0, 1.41, -dir * 0.36 + 0.017);
      station.add(frontFace);

      const backFace = new THREE.Mesh(signFaceGeo, boardMat);
      backFace.rotation.y = Math.PI;
      backFace.position.set(0, 1.41, -dir * 0.36 - 0.017);
      station.add(backFace);

      // 桌面筆筒（置於遠端不佔飲品空地）
      const penCup = new THREE.Mesh(penCupGeo, penCupMat);
      penCup.position.set(-0.96 * dir, 0.822, -dir * 0.14);
      station.add(penCup);

      // 精緻小盆栽
      const miniPlant = this._createMiniDeskPlant(idx);
      miniPlant.position.set(0.88 * dir, 0.775, -dir * 0.20);
      station.add(miniPlant);

      // 奶油木質小檯燈
      const lamp = this._createDeskLamp(glowTex);
      lamp.position.set(-0.78 * dir, 0.775, -dir * 0.22);
      station.add(lamp);

      station.position.set(seat.x, 0, seat.deskCenter.z);
      this.scene.add(station);

      const chair = this._createOfficeChair(seat, idx % 2 === 0 ? 0xDDD0BE : 0xC6D4C9);
      this.scene.add(chair);
    });
  }

  _createMiniDeskPlant(variant) {
    const g = new THREE.Group();
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.055, 0.11, 8),
      this._getLambert(variant % 2 === 0 ? 0xEAE0D0 : 0xCFA17E)
    );
    pot.position.y = 0.055;
    g.add(pot);

    if (!this._leafMat1) {
      this._leafMat1 = new THREE.MeshLambertMaterial({ color: 0x568762, side: THREE.DoubleSide });
      this._leafMat2 = new THREE.MeshLambertMaterial({ color: 0x77A680, side: THREE.DoubleSide });
    }

    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      const h = new THREE.Group();
      h.position.set(Math.cos(a) * 0.03, 0.125, Math.sin(a) * 0.03);
      h.rotation.y = -a + Math.PI / 2;
      const blade = new THREE.Mesh(this._sharedPlantGeo, i % 2 === 0 ? this._leafMat1 : this._leafMat2);
      blade.scale.set(0.7, 0.35, 1.32);
      blade.rotation.x = 0.55;
      h.add(blade);
      g.add(h);
    }
    return g;
  }

  _createDeskLamp(glowTex) {
    const g = new THREE.Group();
    const baseMat = this._getLambert(0xBE9A74);
    const stemMat = this._getLambert(0x9E7A56);
    if (!this._sharedLampShadeMat) {
      this._sharedLampShadeMat = new THREE.MeshLambertMaterial({
        color: 0xF3EAD8,
        emissive: new THREE.Color(0xFFB764),
        emissiveIntensity: 0.05,
      });
      this.lampGlowMaterials.push(this._sharedLampShadeMat);
      this._sharedLampPoolMat = new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.lampPoolMeshes.push(this._sharedLampPoolMat);
      this._lampGeos = {
        base: new THREE.CylinderGeometry(0.085, 0.095, 0.024, 10),
        stem: new THREE.CylinderGeometry(0.014, 0.014, 0.34, 6),
        shade: new THREE.ConeGeometry(0.12, 0.14, 10, 1, false),
        pool: new THREE.PlaneGeometry(0.85, 0.85),
      };
    }

    const base = new THREE.Mesh(this._lampGeos.base, baseMat);
    base.position.y = 0.012;
    g.add(base);

    const stem = new THREE.Mesh(this._lampGeos.stem, stemMat);
    stem.position.y = 0.18;
    g.add(stem);

    const shade = new THREE.Mesh(this._lampGeos.shade, this._sharedLampShadeMat);
    shade.position.y = 0.36;
    g.add(shade);

    const pool = new THREE.Mesh(this._lampGeos.pool, this._sharedLampPoolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.012, 0);
    pool.userData.skipBatch = true;
    g.add(pool);

    return g;
  }

  _createOfficeChair(seat, fabricColor, interactive = true) {
    if (!this._sharedChairGeos) {
      this._sharedChairGeos = {
        leg: new THREE.BoxGeometry(0.04, 0.03, 0.28),
        pole: new THREE.CylinderGeometry(0.032, 0.038, 0.34, 8),
        cushion: new THREE.BoxGeometry(0.54, 0.09, 0.50),
        backSupport: new THREE.BoxGeometry(0.12, 0.38, 0.045),
        backrest: new THREE.BoxGeometry(0.50, 0.46, 0.085),
        armPost: new THREE.BoxGeometry(0.036, 0.19, 0.04),
        arm: new THREE.BoxGeometry(0.055, 0.04, 0.32),
        ring: new THREE.RingGeometry(0.33, 0.39, 14),
      };
    }
    const geos = this._sharedChairGeos;
    const group = new THREE.Group();
    const metalMat = this._getLambert(0xBEB5AA);
    const cushionMat = this._getLambert(fabricColor);
    const frameMat = this._getLambert(0xEAE2D6);

    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      const leg = new THREE.Mesh(geos.leg, metalMat);
      leg.position.set(Math.sin(a) * 0.13, 0.05, Math.cos(a) * 0.13);
      leg.rotation.y = a;
      group.add(leg);
    }

    const pole = new THREE.Mesh(geos.pole, metalMat);
    pole.position.y = 0.22;
    group.add(pole);

    const cushion = new THREE.Mesh(geos.cushion, cushionMat);
    cushion.position.set(0, 0.415, 0.02);
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    group.add(cushion);

    const backSupport = new THREE.Mesh(geos.backSupport, frameMat);
    backSupport.position.set(0, 0.62, -0.28);
    group.add(backSupport);

    const backrest = new THREE.Mesh(geos.backrest, cushionMat);
    backrest.position.set(0, 0.78, -0.265);
    group.add(backrest);

    [-0.305, 0.305].forEach((ax) => {
      const armPost = new THREE.Mesh(geos.armPost, frameMat);
      armPost.position.set(ax, 0.51, -0.06);
      group.add(armPost);
      const arm = new THREE.Mesh(geos.arm, frameMat);
      arm.position.set(ax, 0.61, -0.04);
      group.add(arm);
    });

    if (interactive && seat) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x7A9C86,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(geos.ring, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.015;
      ring.userData.skipBatch = true;
      group.add(ring);
      this.seatRings.set(seat.id, ringMat);

      // 每張椅子只註冊 1 個輕量 HitBox 進射線清單（取代原本 14 個子網格！）
      this._addHitBox(group, 0.72, 1.02, 0.68, [0, 0.52, -0.02], {
        interactType: 'seat',
        seatId: seat.id,
        interactLabel: `入座 ${seat.jobTitle ? `${seat.jobTitle}（${seat.label}）` : seat.label}`,
      });
    }

    if (seat) {
      group.position.set(seat.x, 0, seat.z);
      group.rotation.y = seat.rotY;
    }

    return group;
  }

  // ==================== 2. 玻璃會議室（7 台筆電 + 最靠近白板的 M8「⚡ 超級電腦工作站」！） ====================

  _buildMeetingArea() {
    const tableGroup = new THREE.Group();
    const topMat = new THREE.MeshStandardMaterial({ color: 0xCFAF8C, roughness: 0.56 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0xF5EFE4, roughness: 0.55 });

    const top = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.09, 1.9), topMat);
    top.position.set(0, 0.75, 0);
    top.castShadow = true;
    top.receiveShadow = true;
    tableGroup.add(top);

    this._tagInteractable(top, {
      interactType: 'tableSurface',
      tableZone: 'meeting',
      drinkSpot: { x: 7.5, y: 0.80, z: -4.3 },
      snackSpot: { x: 7.1, y: 0.80, z: -4.3 },
      standPos: { x: 7.5, z: -1.68 },
      interactLabel: '會議長桌（手持咖啡點擊可放回桌上空位 ☕）',
    });

    [-1.7, 1.7].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.72, 12), legMat);
      leg.position.set(lx, 0.36, 0);
      tableGroup.add(leg);
    });

    const plantL = this._createMiniDeskPlant(0);
    plantL.position.set(-0.75, 0.795, 0);
    tableGroup.add(plantL);

    const plantR = this._createMiniDeskPlant(1);
    plantR.position.set(0.75, 0.795, 0);
    tableGroup.add(plantR);

    tableGroup.position.set(7.5, 0, -4.3);
    this.scene.add(tableGroup);

    SEATS.filter((s) => s.type === 'meeting').forEach((seat) => {
      const chair = this._createOfficeChair(seat, seat.isSuperComputerSeat ? 0xC6D7D2 : 0xDFCEBA);
      this.scene.add(chair);

      if (seat.isSuperComputerSeat) {
        // ===== 最靠近共享白板的「⚡ 超級電腦工作站」（曲面寬螢幕＋發光鋁金主機塔＋專屬點擊連結） =====
        const superPc = this._createSuperComputerWorkstation();
        superPc.position.set(seat.laptopPos.x, seat.laptopPos.y, seat.laptopPos.z);
        superPc.rotation.y = seat.laptopPos.rotY;
        this.scene.add(superPc);
      } else if (seat.laptopPos) {
        const laptop = this._createDecorativeLaptop();
        laptop.position.set(seat.laptopPos.x, seat.laptopPos.y, seat.laptopPos.z);
        laptop.rotation.y = seat.laptopPos.rotY;
        this.scene.add(laptop);
      }
    });

    // 東牆互動共享白板
    this.whiteboardCanvas = document.createElement('canvas');
    this.whiteboardCanvas.width = 1024;
    this.whiteboardCanvas.height = 512;
    this.whiteboardTex = new THREE.CanvasTexture(this.whiteboardCanvas);
    this.whiteboardTex.colorSpace = THREE.SRGBColorSpace;

    const wbGroup = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xB8926E, roughness: 0.6 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.24, 4.44), frameMat);
    wbGroup.add(frame);

    const boardMat = new THREE.MeshStandardMaterial({
      map: this.whiteboardTex,
      emissiveMap: this.whiteboardTex,
      emissive: new THREE.Color(0xFFFDF8),
      emissiveIntensity: 0.14,
      roughness: 0.32,
    });
    this.screenMaterials.push(boardMat);

    const surface = new THREE.Mesh(new THREE.PlaneGeometry(4.24, 2.04), boardMat);
    surface.rotation.y = -Math.PI / 2;
    surface.position.set(-0.056, 0, 0);
    wbGroup.add(surface);

    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 2.6), frameMat);
    tray.position.set(-0.1, -1.12, 0);
    wbGroup.add(tray);

    wbGroup.position.set(
      INTERACTABLES.whiteboard.pos.x,
      INTERACTABLES.whiteboard.pos.y,
      INTERACTABLES.whiteboard.pos.z
    );
    this.scene.add(wbGroup);
    this._tagInteractable(wbGroup, {
      interactType: 'whiteboard',
      interactLabel: '開啟會議室共享白板 📝',
    });

    this._drawWhiteboard([], null);
  }

  _createSuperComputerWorkstation() {
    const g = new THREE.Group();
    const darkTitaniumMat = new THREE.MeshStandardMaterial({ color: 0x262F3C, roughness: 0.28, metalness: 0.62 });
    const brushedSilverMat = new THREE.MeshStandardMaterial({ color: 0xCFD5DC, roughness: 0.26, metalness: 0.58 });
    const mattePadMat = this._getLambert(0x383C42);
    this.superPcLedMat = new THREE.MeshStandardMaterial({
      color: 0x48E8C8,
      emissive: 0x34E4BE,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });

    // 深灰羊毛氈質感工作桌墊
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.008, 0.44), mattePadMat);
    pad.position.set(-0.08, 0.004, 0.04);
    g.add(pad);

    // ===== 1. 真正 3D 弧形超寬曲面螢幕（CylinderGeometry 64° 包覆弧面＋鋁合金 C 型支架） =====
    // 銀色髮絲紋金屬底座與微彎支撐臂
    const standBase = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.016, 0.20), brushedSilverMat);
    standBase.position.set(0.04, 0.014, -0.09);
    g.add(standBase);

    const standNeck = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.26, 0.032), brushedSilverMat);
    standNeck.position.set(0.04, 0.145, -0.155);
    standNeck.rotation.x = 0.12;
    g.add(standNeck);

    const vesaHub = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.036), darkTitaniumMat);
    vesaHub.position.set(0.04, 0.30, -0.145);
    g.add(vesaHub);

    // 弧形超寬螢幕核心參數：圓心在 +Z=0.60，半徑 R=0.72 → 螢幕中央位於 z=-0.12，左右兩翼明顯朝使用者 (+Z) 弧形包覆！
    const arcCenterZ = 0.60;
    const arcRadius = 0.72;
    const arcHalfAngle = 0.58; // 總展開角 ~66.5 度，寬度約 0.79m，弧深達 12cm！
    const screenH = 0.36;
    const screenY = 0.33;

    // 弧形螢幕背面鈦黑鋁殼
    const backShellGeo = new THREE.CylinderGeometry(
      arcRadius + 0.022, arcRadius + 0.022, screenH + 0.028, 22, 1, true,
      Math.PI - arcHalfAngle, arcHalfAngle * 2
    );
    const backShell = new THREE.Mesh(backShellGeo, darkTitaniumMat);
    backShell.position.set(0.04, screenY, arcCenterZ);
    backShell.material.side = THREE.DoubleSide;
    g.add(backShell);

    // 弧形螢幕頂部與底部超窄鋁金屬邊框弧條（勾勒明顯弧形輪廓）
    const rimGeo = new THREE.CylinderGeometry(
      arcRadius + 0.024, arcRadius + 0.024, 0.014, 22, 1, true,
      Math.PI - arcHalfAngle, arcHalfAngle * 2
    );
    const topRim = new THREE.Mesh(rimGeo, brushedSilverMat);
    topRim.position.set(0.04, screenY + screenH / 2 + 0.01, arcCenterZ);
    g.add(topRim);

    const botRim = new THREE.Mesh(rimGeo, this.superPcLedMat);
    botRim.position.set(0.04, screenY - screenH / 2 - 0.01, arcCenterZ);
    g.add(botRim);

    // 弧形發光超寬螢幕顯示面（內凹圓柱面 sin(PI-a)>0 在右側，需水平反轉貼圖 UV 讓文字由左至右正常顯示！）
    const scrTex = createSuperComputerScreenTexture();
    scrTex.wrapS = THREE.RepeatWrapping;
    scrTex.repeat.x = -1;
    scrTex.offset.x = 1;
    const scrMat = new THREE.MeshBasicMaterial({
      map: scrTex,
      side: THREE.BackSide,
    });
    const screenFaceGeo = new THREE.CylinderGeometry(
      arcRadius, arcRadius, screenH, 22, 1, true,
      Math.PI - arcHalfAngle + 0.015, (arcHalfAngle - 0.015) * 2
    );
    const screenFace = new THREE.Mesh(screenFaceGeo, scrMat);
    screenFace.position.set(0.04, screenY, arcCenterZ);
    g.add(screenFace);

    // ===== 2. 精品銀灰鋁合金 Mini PC（Mac Studio / NUC 風格精巧方盒主機，取代傳統大塔式機箱！） =====
    const miniPc = new THREE.Group();
    // 霧黑防滑進氣底座
    const miniBase = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.014, 0.195), darkTitaniumMat);
    miniBase.position.y = 0.007;
    miniPc.add(miniBase);

    // 銀色航太鋁合金機身（低矮方正 0.22 × 0.072 × 0.22）
    const miniBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.072, 0.22), brushedSilverMat);
    miniBody.position.y = 0.05;
    miniPc.add(miniBody);

    // 頂部內嵌霧黑鏡面玻璃蓋板
    const miniTopCap = new THREE.Mesh(new THREE.BoxGeometry(0.196, 0.008, 0.196), darkTitaniumMat);
    miniTopCap.position.y = 0.088;
    miniPc.add(miniTopCap);

    // 前面板深色 I/O 飾條（雙 USB-C 插槽＋發光青綠呼吸電源燈）
    const ioBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.018, 0.008), darkTitaniumMat);
    ioBar.position.set(-0.015, 0.036, 0.111);
    miniPc.add(ioBar);

    const powerLed = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.007, 0.01), this.superPcLedMat);
    powerLed.position.set(0.072, 0.036, 0.111);
    miniPc.add(powerLed);

    miniPc.position.set(-0.46, 0.008, 0.04);
    g.add(miniPc);

    // ===== 3. 無線鋁框低軸鍵盤與人體工學滑鼠 =====
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.016, 0.125), brushedSilverMat);
    kb.position.set(0.02, 0.016, 0.13);
    g.add(kb);
    const kbKeys = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.006, 0.095), darkTitaniumMat);
    kbKeys.position.set(0.02, 0.026, 0.13);
    g.add(kbKeys);

    const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.02, 0.098), darkTitaniumMat);
    mouse.position.set(0.27, 0.018, 0.14);
    g.add(mouse);

    // 單一高效點擊感應盒（點擊弧形螢幕或 Mini PC 皆可開啟超級電腦中樞！）
    this._addHitBox(g, 1.12, 0.56, 0.48, [-0.04, 0.28, 0.02], {
      interactType: 'superComputer',
      interactLabel: '⚡ 點擊開啟 WEiCiTY 超級電腦（弧形螢幕＋Mini PC）',
    });

    return g;
  }

  _createDecorativeLaptop() {
    if (!this._laptopCache) {
      const scrMat = new THREE.MeshLambertMaterial({
        color: 0xFAF6EE,
        emissive: new THREE.Color(0xFFF3D8),
        emissiveIntensity: 0.24,
      });
      this.screenMaterials.push(scrMat);
      this._laptopCache = {
        bodyMat: this._getLambert(0xEAE2D6),
        kbMat: this._getLambert(0x524A44),
        scrMat,
        baseGeo: new THREE.BoxGeometry(0.35, 0.016, 0.24),
        kbGeo: new THREE.BoxGeometry(0.28, 0.004, 0.11),
        lidGeo: new THREE.BoxGeometry(0.35, 0.23, 0.013),
        scrGeo: new THREE.PlaneGeometry(0.32, 0.195),
      };
    }
    const lc = this._laptopCache;
    const g = new THREE.Group();
    const base = new THREE.Mesh(lc.baseGeo, lc.bodyMat);
    base.position.y = 0.008;
    g.add(base);

    const kb = new THREE.Mesh(lc.kbGeo, lc.kbMat);
    kb.position.set(0, 0.017, -0.02);
    g.add(kb);

    const lid = new THREE.Mesh(lc.lidGeo, lc.bodyMat);
    lid.position.set(0, 0.12, -0.116);
    lid.rotation.x = -0.2;
    g.add(lid);

    const scr = new THREE.Mesh(lc.scrGeo, lc.scrMat);
    scr.position.set(0, 0.12, -0.107);
    scr.rotation.x = -0.2;
    g.add(scr);
    return g;
  }

  _drawWhiteboard(items = [], meetingLink = null) {
    if (!this.whiteboardCanvas) return;
    const ctx = this.whiteboardCanvas.getContext('2d');
    const W = 1024;
    const H = 512;

    ctx.fillStyle = '#FFFDF9';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#E5DAC8';
    for (let x = 32; x < W; x += 32) {
      for (let y = 96; y < H - 20; y += 32) {
        ctx.fillRect(x, y, 3, 3);
      }
    }

    ctx.fillStyle = '#F3ECE0';
    ctx.fillRect(0, 0, W, 82);
    ctx.fillStyle = '#5C4636';
    ctx.font = 'bold 34px "Noto Sans TC", sans-serif';
    ctx.fillText('📝 玻璃會議室・互動共享白板', 32, 53);

    ctx.fillStyle = '#6E927B';
    this._roundRect(ctx, W - 340, 20, 310, 44, 22);
    ctx.fill();
    ctx.fillStyle = '#FFFDF9';
    ctx.font = 'bold 21px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    const linkLabel = meetingLink?.url ? '🎙️ 點擊編輯白板 / 進入會議' : '點擊編輯便利貼與待辦';
    ctx.fillText(linkLabel, W - 185, 49);
    ctx.textAlign = 'left';

    const palette = {
      amber: { bg: '#FFF3C4', bar: '#E4B858' },
      sage: { bg: '#E3F1E8', bar: '#7EA58B' },
      sky: { bg: '#E3F0FA', bar: '#7CA5C9' },
      rose: { bg: '#FDE8E4', bar: '#DA8D82' },
    };

    const visible = items.slice(0, 6);
    if (visible.length === 0) {
      ctx.fillStyle = '#9D8C7D';
      ctx.font = '28px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('目前白板乾乾淨淨，點擊牆面新增第一張團隊待辦便利貼 ✨', W / 2, H / 2 + 28);
      ctx.textAlign = 'left';
    } else {
      visible.forEach((item, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const x = 36 + col * 324;
        const y = 104 + row * 192;
        const c = palette[item.color] || palette.amber;

        ctx.fillStyle = 'rgba(92, 70, 54, 0.08)';
        this._roundRect(ctx, x + 4, y + 6, 300, 168, 16);
        ctx.fill();

        ctx.fillStyle = c.bg;
        this._roundRect(ctx, x, y, 300, 168, 16);
        ctx.fill();

        ctx.fillStyle = c.bar;
        ctx.fillRect(x, y, 300, 14);

        ctx.fillStyle = item.done ? '#8C8279' : '#3D332B';
        ctx.font = 'bold 22px "Noto Sans TC", sans-serif';
        const prefix = item.done ? '☑ ' : '☐ ';
        this._drawWrappedText(ctx, prefix + item.text, x + 18, y + 48, 264, 30, 3);

        ctx.fillStyle = '#7D6E61';
        ctx.font = '17px "Noto Sans TC", sans-serif';
        ctx.fillText(`— ${item.author || '同事'}`, x + 18, y + 148);
      });
    }

    this.whiteboardTex.needsUpdate = true;
  }

  // ==================== 3. 茶水間、毛布沙發與清爽橢圓長桌（移除方形雜誌！） ====================

  _buildPantryAndLounge() {
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xFAF5EB, roughness: 0.72 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xD5B490, roughness: 0.58 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x524943, roughness: 0.4, metalness: 0.4 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xCCA776, roughness: 0.35, metalness: 0.55 });

    const pantry = new THREE.Group();
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.92, 5.6), creamMat);
    cabinet.position.set(11.98, 0.46, 4.8);
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    pantry.add(cabinet);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 5.72), woodMat);
    counterTop.position.set(11.94, 0.96, 4.8);
    counterTop.receiveShadow = true;
    pantry.add(counterTop);

    const shelf1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 4.4), woodMat);
    shelf1.position.set(12.6, 2.25, 4.8);
    pantry.add(shelf1);

    const shelf2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 4.4), woodMat);
    shelf2.position.set(12.6, 2.85, 4.8);
    pantry.add(shelf2);

    [3.1, 3.6, 4.2, 5.4, 6.0].forEach((z, idx) => {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.24, 10),
        new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? 0x8FAF9B : 0xD9B590, roughness: 0.45 })
      );
      jar.position.set(12.56, 2.4, z);
      pantry.add(jar);
    });

    const sink = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 0.92), darkMetalMat);
    sink.position.set(11.95, 1.0, 6.35);
    pantry.add(sink);

    const faucet = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 6, 12, Math.PI), brassMat);
    faucet.position.set(12.24, 1.18, 6.35);
    faucet.rotation.y = Math.PI / 2;
    pantry.add(faucet);

    const dishRack = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.06, 0.52),
      new THREE.MeshStandardMaterial({ color: 0xDFD6C7, roughness: 0.5 })
    );
    dishRack.position.set(11.95, 1.03, 7.12);
    pantry.add(dishRack);

    this.scene.add(pantry);

    // 互動義式咖啡機
    const coffeeMachine = new THREE.Group();
    const cmBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.54, 0.64),
      new THREE.MeshStandardMaterial({ color: 0xF5EFE3, roughness: 0.35, metalness: 0.15 })
    );
    cmBody.position.y = 0.27;
    coffeeMachine.add(cmBody);

    const cmFront = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.48), darkMetalMat);
    cmFront.position.set(-0.27, 0.36, 0);
    coffeeMachine.add(cmFront);

    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x7ED9A4, emissive: 0x7ED9A4, emissiveIntensity: 0.9 })
    );
    led.position.set(-0.31, 0.43, 0.16);
    coffeeMachine.add(led);

    const drip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.5), darkMetalMat);
    drip.position.set(-0.34, 0.02, 0);
    coffeeMachine.add(drip);

    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.042, 0.11, 10),
      new THREE.MeshStandardMaterial({ color: 0xFFFDF8, roughness: 0.35 })
    );
    cup.position.set(-0.34, 0.095, 0);
    coffeeMachine.add(cup);

    coffeeMachine.position.set(11.82, 1.0, 3.4);
    this.scene.add(coffeeMachine);
    this._tagInteractable(coffeeMachine, {
      interactType: 'coffeeMachine',
      interactLabel: '點擊走近倒一杯手沖咖啡 ☕',
    });

    // 互動免費點心零食吧
    const snackBar = new THREE.Group();
    const standPole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.36, 8), brassMat);
    standPole.position.set(0, 0.18, -0.12);
    snackBar.add(standPole);

    const tier1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.22, 0.024, 16),
      new THREE.MeshStandardMaterial({ color: 0xFFFDF9, roughness: 0.35 })
    );
    tier1.position.set(0, 0.04, -0.12);
    snackBar.add(tier1);

    const tier2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.15, 0.022, 14),
      new THREE.MeshStandardMaterial({ color: 0xFFFDF9, roughness: 0.35 })
    );
    tier2.position.set(0, 0.24, -0.12);
    snackBar.add(tier2);

    const snackColors = [0xD79A5E, 0xE6A7A0, 0x9BB89D, 0xE9C985];
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const treat = new THREE.Mesh(
        new THREE.SphereGeometry(0.052, 8, 6),
        new THREE.MeshStandardMaterial({ color: snackColors[i % snackColors.length], roughness: 0.72 })
      );
      treat.scale.set(1.1, 0.6, 1);
      treat.position.set(Math.cos(a) * 0.13, 0.08, -0.12 + Math.sin(a) * 0.13);
      snackBar.add(treat);
    }

    // 輕量透明零食罐（改用 MeshStandardMaterial 提升效能）
    const glassJar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.105, 0.26, 12),
      new THREE.MeshStandardMaterial({ color: 0xFFFDF9, transparent: true, opacity: 0.42, roughness: 0.15 })
    );
    glassJar.position.set(0.02, 0.13, 0.34);
    snackBar.add(glassJar);

    const jarLid = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12), woodMat);
    jarLid.position.set(0.02, 0.27, 0.34);
    snackBar.add(jarLid);

    const jarSnacks = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.088, 0.14, 10),
      new THREE.MeshStandardMaterial({ color: 0xD39C62, roughness: 0.85 })
    );
    jarSnacks.position.set(0.02, 0.08, 0.34);
    snackBar.add(jarSnacks);

    snackBar.position.set(11.82, 1.0, 4.95);
    this.scene.add(snackBar);
    this._tagInteractable(snackBar, {
      interactType: 'snackBar',
      interactLabel: '點擊走近取用免費手作點心零食 🍪',
    });

    // 柔暖溫潤毛布（Bouclé）蓬鬆舒適沙發組（溫潤燕麥色調不反白刺眼，改用高效 Lambert！）
    const { mapTex: boucleMap, bumpTex: boucleBump } = createBoucleFabricTextures();
    const boucleMainMat = new THREE.MeshLambertMaterial({
      color: 0xEFE6D8,
      map: boucleMap,
      bumpMap: boucleBump,
      bumpScale: 0.02,
    });
    const boucleCushionMat = new THREE.MeshLambertMaterial({
      color: 0xF3EBDE,
      map: boucleMap,
      bumpMap: boucleBump,
      bumpScale: 0.024,
    });

    this._buildSoftBoucleSofa({
      centerX: 6.65,
      centerZ: 3.35,
      width: 3.24,
      rotY: 0,
      seatIds: ['sofa-01', 'sofa-02', 'sofa-03'],
      mainMat: boucleMainMat,
      cushionMat: boucleCushionMat,
      addBlanket: true,
    });

    this._buildSoftBoucleSofa({
      centerX: 4.15,
      centerZ: 5.75,
      width: 2.24,
      rotY: Math.PI / 2,
      seatIds: ['sofa-04', 'sofa-05'],
      mainMat: boucleMainMat,
      cushionMat: boucleCushionMat,
      addBlanket: false,
    });

    // 淺橡木橢圓長桌（已拿掉原本的方形雜誌，只留清爽奶油花瓶！）
    const tableG = new THREE.Group();
    const ovalTop = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.04, 0.068, 28), woodMat);
    ovalTop.scale.set(1.0, 1.0, 0.51);
    ovalTop.position.y = 0.44;
    ovalTop.castShadow = true;
    ovalTop.receiveShadow = true;
    tableG.add(ovalTop);

    const lowerShelf = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 0.84, 0.032, 24),
      new THREE.MeshStandardMaterial({ color: 0xE2C7A6, roughness: 0.68 })
    );
    lowerShelf.scale.set(1.0, 1.0, 0.48);
    lowerShelf.position.y = 0.18;
    tableG.add(lowerShelf);

    [
      [-0.68, -0.28], [0.68, -0.28],
      [-0.68, 0.28], [0.68, 0.28],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.43, 10), woodMat);
      leg.position.set(lx, 0.215, lz);
      leg.rotation.z = lx > 0 ? 0.08 : -0.08;
      leg.rotation.x = lz > 0 ? -0.08 : 0.08;
      tableG.add(leg);
    });

    const vase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.08, 0.19, 12),
      new THREE.MeshStandardMaterial({ color: 0xFAF4E8, roughness: 0.38 })
    );
    vase.position.set(-0.56, 0.565, -0.04);
    tableG.add(vase);

    const miniGreens = this._createMiniDeskPlant(2);
    miniGreens.scale.setScalar(0.82);
    miniGreens.position.set(-0.56, 0.59, -0.04);
    tableG.add(miniGreens);

    tableG.position.set(6.75, 0, 5.75);
    this.scene.add(tableG);

    this._tagInteractable(ovalTop, {
      interactType: 'tableSurface',
      tableZone: 'lounge',
      drinkSpot: { x: 6.75, y: 0.475, z: 5.75 },
      snackSpot: { x: 6.45, y: 0.475, z: 5.75 },
      standPos: INTERACTABLES.loungeTableService.standPos,
      interactLabel: '沙發區橢圓長桌（手持咖啡點擊可放回桌上 ☕）',
    });
  }

  _buildSoftBoucleSofa({ centerX, centerZ, width, rotY, seatIds, mainMat, cushionMat, addBlanket }) {
    const group = new THREE.Group();
    const woodLegMat = new THREE.MeshStandardMaterial({ color: 0xA8825E, roughness: 0.62 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.22, 0.84), mainMat);
    base.position.set(0, 0.25, -0.02);
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const backFrame = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.50, 0.20), mainMat);
    backFrame.position.set(0, 0.61, -0.36);
    group.add(backFrame);

    const backRoll = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, width - 0.26, 6, 12), mainMat);
    backRoll.rotation.z = Math.PI / 2;
    backRoll.position.set(0, 0.84, -0.35);
    group.add(backRoll);

    [-width / 2 + 0.13, width / 2 - 0.13].forEach((ax) => {
      const armBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.84), mainMat);
      armBase.position.set(ax, 0.44, -0.02);
      group.add(armBase);

      const armTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.60, 6, 12), mainMat);
      armTop.rotation.x = Math.PI / 2;
      armTop.position.set(ax, 0.61, -0.02);
      group.add(armTop);
    });

    [-width / 2 + 0.22, width / 2 - 0.22].forEach((lx) => {
      [-0.30, 0.30].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.022, 0.15, 8), woodLegMat);
        leg.position.set(lx, 0.075, lz);
        group.add(leg);
      });
    });

    if (addBlanket) {
      const blanketMat = new THREE.MeshStandardMaterial({ color: 0x8BA895, roughness: 0.96 });
      const blanketTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.44), blanketMat);
      blanketTop.position.set(width / 2 - 0.13, 0.74, 0.04);
      group.add(blanketTop);
      const blanketDrape = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.42), blanketMat);
      blanketDrape.position.set(width / 2 + 0.02, 0.56, 0.04);
      group.add(blanketDrape);
    }

    const pillowColors = [0x89A894, 0xDFB089, 0xE6D3B8];
    const innerW = width - 0.50;
    const seatW = innerW / seatIds.length;

    seatIds.forEach((seatId, idx) => {
      const localX = -(innerW / 2) + seatW * (idx + 0.5);

      // 座墊前緣精準停在 Z = +0.38（配合坐點前移，讓膝蓋在沙發外側，雙腳 100% 不穿沙發！）
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(seatW - 0.04, 0.14, 0.62), cushionMat);
      cushion.position.set(localX, 0.41, 0.05);
      cushion.receiveShadow = true;
      group.add(cushion);

      const frontLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, Math.max(0.1, seatW - 0.16), 5, 10), cushionMat);
      frontLip.rotation.z = Math.PI / 2;
      frontLip.position.set(localX, 0.41, 0.35);
      group.add(frontLip);

      const backPillow = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 8), cushionMat);
      backPillow.scale.set((seatW - 0.08) / 0.46, 0.92, 0.42);
      backPillow.position.set(localX, 0.66, -0.24);
      backPillow.rotation.x = -0.14;
      group.add(backPillow);

      const seatMeta = SEATS.find((s) => s.id === seatId);
      this._tagInteractable(cushion, {
        interactType: 'seat',
        seatId,
        interactLabel: `坐上 ${seatMeta?.label || '毛布沙發'}（工讀生將為您奉茶 ☕）`,
      });

      if (idx === 0 || idx === seatIds.length - 1) {
        const throwPillow = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 10, 8),
          new THREE.MeshStandardMaterial({ color: pillowColors[idx % pillowColors.length], roughness: 0.95 })
        );
        throwPillow.scale.set(1.05, 0.95, 0.45);
        throwPillow.position.set(localX + (idx === 0 ? -0.26 : 0.26), 0.61, -0.15);
        throwPillow.rotation.set(-0.2, idx === 0 ? 0.32 : -0.32, idx === 0 ? 0.18 : -0.18);
        group.add(throwPillow);
      }
    });

    group.position.set(centerX, 0, centerZ);
    group.rotation.y = rotY;
    this.scene.add(group);
  }

  // ==================== 4. 入口服務台（綠色方塊改為精緻「雙環活頁立體月曆」！） ====================

  _buildReceptionDesk() {
    const cfg = INTERACTABLES.receptionDesk;
    const group = new THREE.Group();

    const creamMat = new THREE.MeshStandardMaterial({ color: 0xFAF5EC, roughness: 0.65 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xD2AF89, roughness: 0.58 });
    const slatMat = new THREE.MeshStandardMaterial({ color: 0xC19A74, roughness: 0.62 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xCCA776, roughness: 0.35, metalness: 0.55 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.92, 0.8), creamMat);
    body.position.set(0, 0.46, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    for (let sx = -1.2; sx <= 1.2; sx += 0.15) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.82, 0.03), slatMat);
      slat.position.set(sx, 0.46, 0.415);
      group.add(slat);
    }

    const kick = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.07, 0.84), brassMat);
    kick.position.set(0, 0.035, 0);
    group.add(kick);

    const lowerDesk = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.06, 0.82), woodMat);
    lowerDesk.position.set(0, 0.78, -0.05);
    group.add(lowerDesk);

    const upperCounter = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.08, 0.38), woodMat);
    upperCounter.position.set(0, 1.02, 0.24);
    upperCounter.receiveShadow = true;
    group.add(upperCounter);

    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 144;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(0, 0, 512, 144);
    ctx.strokeStyle = '#B68D6A';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 136);
    ctx.fillStyle = '#5C4636';
    ctx.font = 'bold 40px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WEiCiTY_CO 服務台', 256, 66);
    ctx.fillStyle = '#6E927B';
    ctx.font = 'bold 26px "Noto Sans TC", sans-serif';
    ctx.fillText('📅 點擊預約諮詢服務', 256, 112);

    const signTex = new THREE.CanvasTexture(c);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color(0xFFF6E2),
      emissiveIntensity: 0.2,
      roughness: 0.35,
    });
    this.screenMaterials.push(signMat);

    const signMesh = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.48, 0.05), signMat);
    signMesh.position.set(0, 0.56, 0.44);
    group.add(signMesh);

    const laptop = this._createDecorativeLaptop();
    laptop.position.set(-0.35, 0.81, -0.05);
    laptop.rotation.y = Math.PI;
    group.add(laptop);

    const bouquet = this._createMiniDeskPlant(2);
    bouquet.position.set(0.95, 1.06, 0.24);
    bouquet.scale.setScalar(1.25);
    group.add(bouquet);

    // ===== 服務台精緻「雙環活頁立體桌曆（月曆）」取代原本的綠色方塊！ =====
    const calGroup = new THREE.Group();
    const calTex = createDeskCalendarTexture();
    const calFaceMat = new THREE.MeshStandardMaterial({ map: calTex, roughness: 0.4 });
    const calStandMat = new THREE.MeshStandardMaterial({ color: 0xD2AF89, roughness: 0.6 });
    const ringMetalMat = new THREE.MeshStandardMaterial({ color: 0xC4C0B9, roughness: 0.3, metalness: 0.7 });

    // 倒三角立架後板與底座
    const calBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.14), calStandMat);
    calBase.position.set(0, 0.009, 0);
    calGroup.add(calBase);

    const calBack = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.26, 0.014), calStandMat);
    calBack.position.set(0, 0.13, -0.04);
    calBack.rotation.x = 0.24;
    calGroup.add(calBack);

    // 正面月曆白頁卡片（面向入口訪客 +Z）
    const calPage = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.26, 0.02), new THREE.MeshStandardMaterial({ color: 0xFFFDF8, roughness: 0.5 }));
    calPage.position.set(0, 0.135, 0.036);
    calPage.rotation.x = -0.22;
    calGroup.add(calPage);

    const calFront = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.25), calFaceMat);
    calFront.position.set(0, 0.136, 0.048);
    calFront.rotation.x = -0.22;
    calGroup.add(calFront);

    // 頂部 4 個銀色雙環活頁線圈
    [-0.10, -0.035, 0.035, 0.10].forEach((rx) => {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 12), ringMetalMat);
      coil.position.set(rx, 0.268, 0.0);
      coil.rotation.y = Math.PI / 2;
      calGroup.add(coil);
    });

    calGroup.position.set(-0.92, 1.06, 0.24);
    group.add(calGroup);

    group.position.set(cfg.pos.x, 0, cfg.pos.z);
    this.scene.add(group);
    this._tagInteractable(group, {
      interactType: 'receptionDesk',
      interactLabel: '入口服務台・點擊預約諮詢日曆 📅',
    });

    const npcChair = this._createOfficeChair(
      { id: 'npc-reception-chair', x: cfg.npcPos.x, z: cfg.npcPos.z, rotY: cfg.npcPos.rotY },
      0xC9DACF,
      false
    );
    this.scene.add(npcChair);
  }

  // ==================== 5. 辦公用品：事務印表機（蓋下綠色掃描光束！）& 檔案櫃 ====================

  _buildOfficeEquipment() {
    const printer = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xF4F0E8, roughness: 0.45 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x524A44, roughness: 0.45, metalness: 0.2 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.85 });

    const baseCab = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.56, 0.96), bodyMat);
    baseCab.position.y = 0.28;
    baseCab.castShadow = true;
    baseCab.receiveShadow = true;
    printer.add(baseCab);

    [0.18, 0.4].forEach((dy) => {
      const drawerHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 0.34), darkMat);
      drawerHandle.position.set(0.43, dy, 0);
      printer.add(drawerHandle);
    });

    const midCore = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.24, 0.88), darkMat);
    midCore.position.set(-0.08, 0.68, 0);
    printer.add(midCore);

    const paperStack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.26), paperMat);
    paperStack.position.set(0.26, 0.58, 0.05);
    printer.add(paperStack);

    // 掃描平台主機體
    const scanner = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.11, 1.0), bodyMat);
    scanner.position.y = 0.855;
    printer.add(scanner);

    // 掃描玻璃面
    const scanBed = new THREE.Mesh(
      new THREE.PlaneGeometry(0.64, 0.78),
      new THREE.MeshStandardMaterial({ color: 0x22303C, roughness: 0.15, metalness: 0.3 })
    );
    scanBed.rotation.x = -Math.PI / 2;
    scanBed.position.set(0.02, 0.913, 0);
    printer.add(scanBed);

    // 蓋子稍微抬起留光縫，讓翠綠色雷射掃描光束清晰耀眼！
    const adf = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.09, 0.90), new THREE.MeshStandardMaterial({ color: 0xEAE3D6, roughness: 0.48 }));
    adf.position.set(-0.04, 1.01, 0);
    adf.rotation.z = 0.07; // 前端微微留光縫
    printer.add(adf);

    // ===== 蓋子下方「翠綠色掃描光束」與柔綠光暈（獨立掛載於動態場景節點確保來回移動不被靜態矩陣凍結！） =====
    const scanFxGroup = new THREE.Group();
    scanFxGroup.position.set(INTERACTABLES.printerStation.pos.x, 0, INTERACTABLES.printerStation.pos.z);

    this.printerScanBeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.74, 0.026, 0.048),
      new THREE.MeshBasicMaterial({ color: 0x39FF88 })
    );
    this.printerScanBeam.position.set(0.06, 0.935, 0);
    this.printerScanBeam.visible = false;
    scanFxGroup.add(this.printerScanBeam);

    this.printerScanGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.82, 0.26),
      new THREE.MeshBasicMaterial({
        color: 0x2CF57A,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    this.printerScanGlow.rotation.x = -Math.PI / 2;
    this.printerScanGlow.position.set(0.08, 0.928, 0);
    this.printerScanGlow.visible = false;
    scanFxGroup.add(this.printerScanGlow);

    this.realScene.add(scanFxGroup);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.32), darkMat);
    panel.position.set(0.48, 0.90, 0.24);
    panel.rotation.z = -0.35;
    printer.add(panel);

    const statusLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x5CE19E, emissive: 0x5CE19E, emissiveIntensity: 0.95 })
    );
    statusLed.position.set(0.51, 0.92, 0.36);
    printer.add(statusLed);

    printer.position.set(INTERACTABLES.printerStation.pos.x, 0, INTERACTABLES.printerStation.pos.z);
    this.scene.add(printer);
    this._tagInteractable(printer, {
      interactType: 'printerStation',
      interactLabel: '點擊使用影印機（綠光掃描文件 🖨️）',
    });

    // 2 座多層檔案櫃（連結 Google Drive 團隊雲端資料夾）
    const cabinets = new THREE.Group();
    const cabCream = new THREE.MeshStandardMaterial({ color: 0xEFE7D8, roughness: 0.55 });
    const cabWood = new THREE.MeshStandardMaterial({ color: 0xCFAF8C, roughness: 0.6 });
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x8F7C6B, roughness: 0.35, metalness: 0.5 });
    const labelMat = new THREE.MeshStandardMaterial({ color: 0xFFFDF9, roughness: 0.4 });

    [-0.44, 0.44].forEach((cz, cIdx) => {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.48, 0.82), cabCream);
      cab.position.set(0, 0.74, cz);
      cab.castShadow = true;
      cab.receiveShadow = true;
      cabinets.add(cab);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.86), cabWood);
      cap.position.set(0, 1.51, cz);
      cabinets.add(cap);

      [0.26, 0.74, 1.22].forEach((dy) => {
        const front = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.74), new THREE.MeshStandardMaterial({ color: 0xFAF6EE, roughness: 0.6 }));
        front.position.set(0.39, dy, cz);
        cabinets.add(front);

        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.22), handleMat);
        handle.position.set(0.425, dy + 0.1, cz);
        cabinets.add(handle);

        const tag = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.08, 0.16), labelMat);
        tag.position.set(0.415, dy - 0.02, cz);
        cabinets.add(tag);
      });

      const folderColors = [0x7A9C86, 0xC69268, 0x8AA2B8, 0xDFB87B];
      for (let f = 0; f < 4; f += 1) {
        const folder = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.32, 0.09),
          new THREE.MeshStandardMaterial({ color: folderColors[(f + cIdx) % folderColors.length], roughness: 0.72 })
        );
        folder.position.set(0.04, 1.70, cz - 0.24 + f * 0.15);
        cabinets.add(folder);
      }
    });

    cabinets.position.set(INTERACTABLES.fileCabinets.pos.x, 0, INTERACTABLES.fileCabinets.pos.z);
    this.scene.add(cabinets);
    this._tagInteractable(cabinets, {
      interactType: 'fileCabinets',
      interactLabel: '開啟團隊雲端檔案櫃（Google Drive 📁）',
    });
  }

  // ==================== 6. 3 座分類垃圾桶 ====================

  _buildTrashBins() {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xF6F0E4, roughness: 0.55 });
    const lidMat = new THREE.MeshStandardMaterial({ color: 0xC9A47D, roughness: 0.6 });
    const innerMat = new THREE.MeshStandardMaterial({ color: 0x524841, roughness: 0.85 });

    TRASH_BINS.forEach((bin, idx) => {
      const g = new THREE.Group();

      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.54, 14), bodyMat);
      drum.position.y = 0.27;
      drum.castShadow = true;
      g.add(drum);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.028, 6, 16), lidMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.545;
      g.add(rim);

      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12), innerMat);
      hole.rotation.x = -Math.PI / 2;
      hole.position.y = 0.542;
      g.add(hole);

      const badge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.224, 0.212, 0.09, 14, 1, true, -0.5, 1.0),
        new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? 0x6E927B : 0xD29A63, roughness: 0.5 })
      );
      badge.position.y = 0.36;
      g.add(badge);

      g.position.set(bin.pos.x, 0, bin.pos.z);
      this.scene.add(g);
      this._tagInteractable(g, {
        interactType: 'trashBin',
        trashId: bin.id,
        interactLabel: `${bin.label}（點擊丟棄手中物品 🗑️）`,
      });
    });
  }

  // ==================== 7. 公司公佈欄 ====================

  _buildBulletinWall() {
    this.bulletinCanvas = document.createElement('canvas');
    this.bulletinCanvas.width = 1024;
    this.bulletinCanvas.height = 512;
    this.bulletinTex = new THREE.CanvasTexture(this.bulletinCanvas);
    this.bulletinTex.colorSpace = THREE.SRGBColorSpace;

    const boardGroup = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xB58F6B, roughness: 0.6 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.32, 4.7), frameMat);
    boardGroup.add(frame);

    const boardMat = new THREE.MeshStandardMaterial({
      map: this.bulletinTex,
      emissiveMap: this.bulletinTex,
      emissive: new THREE.Color(0xFFFDF8),
      emissiveIntensity: 0.14,
      roughness: 0.35,
    });
    this.screenMaterials.push(boardMat);

    const face = new THREE.Mesh(new THREE.PlaneGeometry(4.48, 2.1), boardMat);
    face.rotation.y = Math.PI / 2;
    face.position.set(0.056, 0, 0);
    boardGroup.add(face);

    boardGroup.position.set(
      INTERACTABLES.bulletinBoard.pos.x,
      INTERACTABLES.bulletinBoard.pos.y,
      INTERACTABLES.bulletinBoard.pos.z
    );
    this.scene.add(boardGroup);
    this._tagInteractable(boardGroup, {
      interactType: 'bulletinBoard',
      interactLabel: '檢視公司公佈欄與上班打卡 📋',
    });

    this._drawBulletin({
      announcements: [],
      onlineCount: 1,
      checkinCount: 0,
      dailyVisits: 1,
    });
  }

  _drawBulletin({ announcements = [], onlineCount, checkinCount, dailyVisits = 1 }) {
    if (!this.bulletinCanvas) return;
    const ctx = this.bulletinCanvas.getContext('2d');
    const W = 1024;
    const H = 512;

    ctx.fillStyle = '#FBF6EC';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#EFE3CF';
    ctx.fillRect(0, 0, W, 108);

    ctx.fillStyle = '#5C4636';
    ctx.font = 'bold 40px "Noto Sans TC", sans-serif';
    ctx.fillText('WEiCiTY_CO 虛擬辦公室公佈欄', 36, 62);

    ctx.fillStyle = '#8C7460';
    ctx.font = 'bold 20px "Noto Sans TC", sans-serif';
    ctx.fillText(`今日累計上線 ${dailyVisits} 人次・點擊檢視公告與上班打卡`, 38, 92);

    ctx.fillStyle = '#FFFDF9';
    this._roundRect(ctx, 36, 134, 610, 340, 24);
    ctx.fill();
    ctx.strokeStyle = '#E4D5BE';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#9B7453';
    ctx.font = 'bold 25px "Noto Sans TC", sans-serif';
    ctx.fillText(`📢 最新團隊公告（共 ${announcements.length} 則）`, 62, 180);

    if (announcements.length === 0) {
      ctx.fillStyle = '#8C7C6E';
      ctx.font = '24px "Noto Sans TC", sans-serif';
      ctx.fillText('目前尚無團隊公告，請管理員由後台新增 ✨', 62, 246);
    } else {
      const topTwo = announcements.slice(0, 2);
      topTwo.forEach((ann, idx) => {
        const y0 = 202 + idx * 130;
        ctx.fillStyle = idx === 0 ? '#FAF4E8' : '#F6F4EE';
        this._roundRect(ctx, 56, y0, 570, 114, 14);
        ctx.fill();

        ctx.fillStyle = '#5C4636';
        ctx.font = 'bold 22px "Noto Sans TC", sans-serif';
        const pinTag = ann.pinned ? '📌 ' : '• ';
        ctx.fillText((pinTag + (ann.title || '團隊公告')).slice(0, 24), 74, y0 + 34);

        ctx.fillStyle = '#4A3F37';
        ctx.font = '19px "Noto Sans TC", sans-serif';
        this._drawWrappedText(ctx, ann.text || '', 74, y0 + 66, 534, 28, 2);
      });
    }

    ctx.fillStyle = '#E8F2EC';
    this._roundRect(ctx, 678, 134, 310, 158, 24);
    ctx.fill();
    ctx.fillStyle = '#537660';
    ctx.font = 'bold 24px "Noto Sans TC", sans-serif';
    ctx.fillText('🟢 在線 / 今日上線', 706, 182);
    ctx.fillStyle = '#2F523D';
    ctx.font = 'bold 54px "Noto Sans TC", sans-serif';
    ctx.fillText(`${onlineCount ?? 1} / ${dailyVisits}`, 706, 256);

    ctx.fillStyle = '#F7EBDC';
    this._roundRect(ctx, 678, 316, 310, 158, 24);
    ctx.fill();
    ctx.fillStyle = '#8F6B4A';
    ctx.font = 'bold 24px "Noto Sans TC", sans-serif';
    ctx.fillText('🔔 今日累積打卡', 706, 364);
    ctx.fillStyle = '#5C4636';
    ctx.font = 'bold 58px "Noto Sans TC", sans-serif';
    ctx.fillText(`${checkinCount ?? 0} 人`, 706, 440);

    this.bulletinTex.needsUpdate = true;
  }

  _updateSeatRings(occupiedSeatIds) {
    this.seatRings.forEach((mat, seatId) => {
      if (occupiedSeatIds.has(seatId)) {
        mat.color.setHex(0xD98B73);
        mat.opacity = 0.42;
      } else {
        mat.color.setHex(0x8FAF9B);
        mat.opacity = 0.22;
      }
    });
  }

  _updateNightEmissives(t) {
    this.lampGlowMaterials.forEach((mat) => {
      mat.emissiveIntensity = THREE.MathUtils.lerp(0.06, 1.35, t);
    });
    this.lampPoolMeshes.forEach((mat) => {
      mat.opacity = THREE.MathUtils.lerp(0, 0.72, t);
    });
    this.screenMaterials.forEach((mat) => {
      mat.emissiveIntensity = THREE.MathUtils.lerp(0.16, 0.56, t);
    });
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  _drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const paragraphs = String(text).split('\n');
    let lineCount = 0;
    for (const para of paragraphs) {
      let line = '';
      for (const ch of para) {
        const test = line + ch;
        if (ctx.measureText(test).width > maxWidth && line) {
          ctx.fillText(line, x, y + lineCount * lineHeight);
          lineCount += 1;
          line = ch;
          if (lineCount >= maxLines) return;
        } else {
          line = test;
        }
      }
      if (line && lineCount < maxLines) {
        ctx.fillText(line, x, y + lineCount * lineHeight);
        lineCount += 1;
      }
      if (lineCount >= maxLines) return;
    }
  }
}
