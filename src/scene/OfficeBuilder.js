/**
 * 精緻奶油白現代木質文創建築建置器 (OfficeBuilder)
 * - 淺橡木溫潤拼花木地板、奶油白護牆線板與木質飾條
 * - 南側挑高雙開木框玻璃入口大門＋WEiCiTY_CO 發光門楣招牌
 * - 北側全景落地窗（柔紗落地窗簾＋日夜星空都市窗景平滑過渡）
 * - 玻璃會議室透明隔間、即時轉動壁鐘、迎賓與休憩地毯、西牆開放書櫃與琴葉榕綠植
 */

import * as THREE from 'three';
import { OFFICE_BOUNDS } from '../config/officeLayout.js';
import { batchStaticMeshes, freezeGroupMatrices } from './meshBatcher.js';

function createWoodFloorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');

  // 北歐刷白暖橡木底色（降低色塊跳動反差，呈現細膩溫潤的高級木地板質感！）
  ctx.fillStyle = '#E3D3BA';
  ctx.fillRect(0, 0, 1024, 1024);

  const plankH = 64;
  const plankW = 342;
  const tones = ['#E6D7BF', '#E0CEB4', '#E8DAC3', '#DFCCB0', '#E4D4BB', '#E2D1B7'];

  for (let row = 0; row < 16; row += 1) {
    const y = row * plankH;
    const offset = ((row * 137) % plankW);
    for (let col = -1; col < 4; col += 1) {
      const x = col * plankW + offset - plankW;
      const baseTone = tones[(row * 5 + col + 11) % tones.length];
      ctx.fillStyle = baseTone;
      ctx.fillRect(x, y, plankW, plankH);

      // 板材柔和自然深淺漸層光澤
      const sheen = ctx.createLinearGradient(x, y, x + plankW, y + plankH);
      sheen.addColorStop(0, 'rgba(255, 250, 240, 0.14)');
      sheen.addColorStop(0.5, 'rgba(165, 125, 86, 0.04)');
      sheen.addColorStop(1, 'rgba(255, 250, 240, 0.10)');
      ctx.fillStyle = sheen;
      ctx.fillRect(x, y, plankW, plankH);

      // 細膩天然橡木山形木紋與絲紋
      ctx.strokeStyle = 'rgba(136, 98, 64, 0.095)';
      ctx.lineWidth = 1.1;
      for (let g = 7; g < plankH; g += 9) {
        const wave = ((row + col) % 2 === 0 ? 1 : -1) * 2.4;
        ctx.beginPath();
        ctx.moveTo(x, y + g);
        ctx.bezierCurveTo(
          x + plankW * 0.33, y + g + wave,
          x + plankW * 0.66, y + g - wave,
          x + plankW, y + g
        );
        ctx.stroke();
      }

      // 極細緻微倒角拼縫線（柔和不搶眼）
      ctx.strokeStyle = 'rgba(120, 88, 58, 0.13)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x + 0.5, y + 0.5, plankW - 1, plankH - 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.repeat.set(6.8, 4.8);
  return tex;
}

function createWindowBackdropTexture(isNight) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 320);
  if (isNight) {
    grad.addColorStop(0, '#10182C');
    grad.addColorStop(0.55, '#1D2C4B');
    grad.addColorStop(1, '#2D3C5C');
  } else {
    // 柔和溫潤莫蘭迪藍天與暖砂地平線（去除過曝反白感）
    grad.addColorStop(0, '#88B6D2');
    grad.addColorStop(0.58, '#BFD5E0');
    grad.addColorStop(1, '#E6DBC9');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 320);

  if (isNight) {
    ctx.fillStyle = '#FFF7D6';
    for (let i = 0; i < 75; i += 1) {
      const sx = ((i * 157) % 990) + 15;
      const sy = ((i * 73) % 145) + 12;
      const r = (i % 3 === 0) ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(855, 70, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF1C1';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(865, 64, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#17233E';
    ctx.fill();
  } else {
    const sunGrad = ctx.createRadialGradient(840, 72, 8, 840, 72, 98);
    sunGrad.addColorStop(0, 'rgba(255, 250, 224, 0.95)');
    sunGrad.addColorStop(1, 'rgba(255, 250, 224, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(740, 0, 200, 180);

    const drawCloud = (cx, cy, s) => {
      ctx.fillStyle = 'rgba(255, 253, 249, 0.9)';
      ctx.beginPath();
      ctx.arc(cx, cy, 24 * s, 0, Math.PI * 2);
      ctx.arc(cx + 22 * s, cy - 8 * s, 28 * s, 0, Math.PI * 2);
      ctx.arc(cx + 48 * s, cy, 22 * s, 0, Math.PI * 2);
      ctx.fill();
    };
    drawCloud(120, 82, 1.0);
    drawCloud(410, 62, 0.85);
    drawCloud(670, 96, 0.95);
  }

  const buildings = [
    [10, 90, 145], [108, 72, 180], [186, 84, 130], [278, 66, 195],
    [352, 92, 150], [452, 74, 210], [534, 88, 155], [630, 76, 190],
    [714, 96, 140], [818, 78, 185], [904, 110, 160],
  ];
  buildings.forEach(([x, w, h], bIdx) => {
    ctx.fillStyle = isNight ? '#151F36' : '#CBD8E2';
    ctx.fillRect(x, 320 - h, w, h);

    const rows = Math.floor((h - 28) / 22);
    const cols = Math.floor((w - 16) / 16);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const lit = ((bIdx * 7 + r * 5 + c * 3) % 4) !== 0;
        ctx.fillStyle = isNight
          ? (lit ? 'rgba(255, 214, 136, 0.85)' : 'rgba(42, 57, 88, 0.48)')
          : 'rgba(255, 253, 248, 0.45)';
        ctx.fillRect(x + 10 + c * 16, 320 - h + 14 + r * 22, 9, 12);
      }
    }
  });

  ctx.fillStyle = isNight ? '#1B2D2A' : '#A6C2AE';
  for (let tx = 20; tx < 1024; tx += 64) {
    ctx.beginPath();
    ctx.arc(tx, 315, 26 + (tx % 13), 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createArtTexture(variant) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  // 外層厚磅米白卡紙襯框與內凹陰影線
  ctx.fillStyle = '#FBF7EE';
  ctx.fillRect(0, 0, 384, 480);
  ctx.fillStyle = '#F3EBE0';
  ctx.fillRect(46, 52, 292, 366);
  ctx.strokeStyle = '#DFD1BC';
  ctx.lineWidth = 3;
  ctx.strokeRect(46, 52, 292, 366);

  if (variant === 0) {
    // 現代北歐侘寂暖陽與尤加利植物畫作
    ctx.fillStyle = '#E5C39B';
    ctx.beginPath();
    ctx.arc(192, 178, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6B9479';
    ctx.beginPath();
    ctx.arc(224, 286, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4B382A';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(108, 376);
    ctx.bezierCurveTo(148, 280, 212, 188, 266, 112);
    ctx.stroke();
    [
      [148, 298, -0.6], [176, 250, 0.5], [204, 206, -0.5], [234, 162, 0.45],
    ].forEach(([lx, ly, rot]) => {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.fillStyle = '#3F6B52';
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  } else {
    // 文創建築拱門光影與陶罐靜物畫作
    ctx.fillStyle = '#D6A279';
    ctx.beginPath();
    ctx.arc(192, 198, 96, Math.PI, 0);
    ctx.lineTo(288, 358);
    ctx.lineTo(96, 358);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath();
    ctx.arc(226, 152, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#7E9E89';
    ctx.beginPath();
    ctx.ellipse(166, 318, 42, 54, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#8C7562';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WEiCiTY STUDIO GALLERY', 192, 446);

  ctx.strokeStyle = '#9B7453';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, 344, 440);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createRugTexture(style) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  if (style === 'welcome') {
    const rg = ctx.createRadialGradient(256, 256, 24, 256, 256, 252);
    rg.addColorStop(0, '#F4EBDC');
    rg.addColorStop(1, '#E5D6BE');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = '#B48E68';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(256, 256, 228, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(98, 134, 110, 0.52)';
    ctx.lineWidth = 5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(256, 256, 206, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#6E4E34';
    ctx.font = 'bold 34px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WEiCiTY_CO', 256, 244);
    ctx.fillStyle = '#587E66';
    ctx.font = 'bold 19px "Noto Sans TC", sans-serif';
    ctx.fillText('WELCOME TO STUDIO', 256, 282);
  } else if (style === 'runner') {
    // 辦公區中央走道北歐亞麻幾何編織長地毯
    ctx.fillStyle = '#EAE0CF';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(168, 132, 96, 0.16)';
    ctx.lineWidth = 2;
    for (let y = 8; y < 512; y += 10) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(110, 146, 123, 0.36)';
    ctx.lineWidth = 6;
    ctx.strokeRect(20, 28, 472, 456);
    ctx.strokeStyle = '#C7AE90';
    ctx.lineWidth = 12;
    ctx.strokeRect(8, 12, 496, 488);
  } else {
    // 沙發休憩區侘寂風菱格紋高質感羊毛地毯
    ctx.fillStyle = '#ECE2D1';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(170, 136, 102, 0.16)';
    ctx.lineWidth = 2.5;
    for (let i = 16; i < 512; i += 16) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // 北歐極簡幾何菱格暗紋
    ctx.strokeStyle = 'rgba(132, 104, 78, 0.22)';
    ctx.lineWidth = 3.5;
    for (let gx = 86; gx <= 426; gx += 170) {
      for (let gy = 86; gy <= 426; gy += 170) {
        ctx.beginPath();
        ctx.moveTo(gx, gy - 54);
        ctx.lineTo(gx + 54, gy);
        ctx.lineTo(gx, gy + 54);
        ctx.lineTo(gx - 54, gy);
        ctx.closePath();
        ctx.stroke();
      }
    }

    ctx.strokeStyle = 'rgba(110, 146, 123, 0.34)';
    ctx.lineWidth = 5;
    ctx.strokeRect(36, 36, 440, 440);

    ctx.strokeStyle = '#C5AE91';
    ctx.lineWidth = 16;
    ctx.strokeRect(18, 18, 476, 476);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class OfficeBuilder {
  constructor(scene) {
    this.scene = scene;
    this.floorMesh = null;
    this.occludableGroups = [];
    this.dayBackdropMat = null;
    this.nightBackdropMat = null;
    this.dayBackdropMesh = null;
    this.nightBackdropMesh = null;
    this.entranceSignMat = null;
    this.ceilingDiffuserMat = null;
    this.ceilingPoolMat = null;
    this.daySunPoolMat = null;
    this.staticDecorGroup = new THREE.Group();
    this.clockHands = null;
  }

  build() {
    this.scene.add(this.staticDecorGroup);
    this._buildFloorAndBase();
    this._buildOuterWallsAndEntrance();
    this._buildMeetingRoomGlass();
    this._buildDecorations();
    batchStaticMeshes(this.staticDecorGroup, { freezeTransform: true });

    return {
      floorMesh: this.floorMesh,
      occludableGroups: this.occludableGroups,
      updateNightBlend: (t) => this._updateWindowNight(t),
      updateClock: () => this._updateWallClock(),
    };
  }

  _registerOccludable(group, name) {
    group.name = name;
    group.userData.occludableGroup = true;
    // 先將牆體／隔間內同材質的靜態裝飾線條與立柱合併，減少 80% 牆面 Draw Calls！
    batchStaticMeshes(group);
    group.traverse((child) => {
      if (child.isMesh && child.material && !child.userData.skipOcclusion) {
        child.material = child.material.clone();
        child.userData.baseOpacity = child.material.opacity ?? 1;
        child.userData.baseTransparent = Boolean(child.material.transparent);
        child.userData.occludableOwner = group;
      }
    });
    freezeGroupMatrices(group);
    this.occludableGroups.push(group);
  }

  _buildFloorAndBase() {
    const { width, depth } = OFFICE_BOUNDS;
    const floorTex = createWoodFloorTexture();

    const floorGeo = new THREE.PlaneGeometry(width, depth);
    // 改用輕量 MeshLambertMaterial：零刺眼高光反白，且大幅減輕大面積地板 GPU 著色負載！
    const floorMat = new THREE.MeshLambertMaterial({ map: floorTex });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.name = 'office-floor';
    floor.userData.isWalkableFloor = true;
    this.scene.add(floor);
    this.floorMesh = floor;

    // 溫潤燕麥底座台階＋大門入口石材踏階（頂面預留 2.5cm 深度緩衝，徹底杜絕與地板邊緣深度閃爍！）
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(width + 1.0, 0.45, depth + 1.0),
      new THREE.MeshLambertMaterial({ color: 0xCFC0A9 })
    );
    slab.position.set(0, -0.25, 0);
    slab.receiveShadow = true;
    this.scene.add(slab);

    // 入口門外石材迎賓階梯
    const stepMat = new THREE.MeshLambertMaterial({ color: 0xDDD3C3 });
    const entryStep = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 1.15), stepMat);
    entryStep.position.set(-7.4, -0.04, depth / 2 + 0.85);
    entryStep.receiveShadow = true;
    this.scene.add(entryStep);

    // 入口處深棕迎賓蹭鞋墊
    const doormat = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.025, 0.65),
      new THREE.MeshLambertMaterial({ color: 0x84664B })
    );
    doormat.position.set(-7.4, 0.015, depth / 2 + 0.58);
    this.scene.add(doormat);
  }

  _buildOuterWallsAndEntrance() {
    const { width, depth, wallHeight } = OFFICE_BOUNDS;
    const wallThick = 0.28;
    const halfW = width / 2;
    const halfD = depth / 2;

    // 溫潤奶油拿鐵牆面色系＋輕量 Lambert 著色（視覺柔和明亮不刺眼，同時減少大量 PBR 運算！）
    const creamWallMat = new THREE.MeshLambertMaterial({ color: 0xF2EADA });
    const wainscotMat = new THREE.MeshLambertMaterial({ color: 0xE7DBC7 });
    const trimWoodMat = new THREE.MeshLambertMaterial({ color: 0xC49F78 });
    const frameMat = new THREE.MeshLambertMaterial({ color: 0xA28060 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xC69F66, roughness: 0.32, metalness: 0.62 });
    const curtainMat = new THREE.MeshLambertMaterial({ color: 0xF1E9DA, transparent: true, opacity: 0.88 });

    // ==================== 1. 北牆（全景落地窗＋柔紗落地窗簾） ====================
    const northGroup = new THREE.Group();
    const lowWall = new THREE.Mesh(new THREE.BoxGeometry(width + wallThick * 2, 0.68, wallThick), creamWallMat);
    lowWall.position.set(0, 0.34, -halfD - wallThick / 2);
    lowWall.castShadow = true;
    lowWall.receiveShadow = true;
    northGroup.add(lowWall);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.06, 0.34), trimWoodMat);
    sill.position.set(0, 0.70, -halfD - wallThick / 2 + 0.02);
    northGroup.add(sill);

    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(width + wallThick * 2, 0.52, wallThick), creamWallMat);
    topBeam.position.set(0, wallHeight - 0.26, -halfD - wallThick / 2);
    northGroup.add(topBeam);

    for (let x = -halfW; x <= halfW; x += 4.333) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, wallHeight - 1.2, 0.16), frameMat);
      mullion.position.set(x, 0.68 + (wallHeight - 1.2) / 2, -halfD - wallThick / 2);
      northGroup.add(mullion);
    }

    // 落地窗兩側柔紗裝飾窗簾柱
    [-halfW + 0.38, halfW - 0.38].forEach((cx) => {
      for (let f = 0; f < 3; f += 1) {
        const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, wallHeight - 0.6, 10), curtainMat);
        fold.position.set(cx + (cx < 0 ? f * 0.16 : -f * 0.16), wallHeight / 2 - 0.05, -halfD + 0.12);
        northGroup.add(fold);
      }
    });

    const winGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(width, wallHeight - 1.2),
      new THREE.MeshStandardMaterial({
        color: 0xE6F4FA,
        transparent: true,
        opacity: 0.2,
        roughness: 0.12,
        metalness: 0.1,
        depthWrite: false,
      })
    );
    winGlass.position.set(0, 0.68 + (wallHeight - 1.2) / 2, -halfD - 0.08);
    northGroup.add(winGlass);

    // 窗外日夜雙層全景窗景板（獨立於室內牆體遮擋半透明之外，保證日夜順利過渡）
    const dayTex = createWindowBackdropTexture(false);
    const nightTex = createWindowBackdropTexture(true);
    this.dayBackdropMat = new THREE.MeshBasicMaterial({ map: dayTex, transparent: true, opacity: 1 });
    this.nightBackdropMat = new THREE.MeshBasicMaterial({ map: nightTex, transparent: true, opacity: 0 });

    this.dayBackdropMesh = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.6, wallHeight - 0.4), this.dayBackdropMat);
    this.dayBackdropMesh.position.set(0, wallHeight / 2, -halfD - 0.54);
    this.dayBackdropMesh.userData.skipOcclusion = true;
    this.scene.add(this.dayBackdropMesh);

    this.nightBackdropMesh = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.6, wallHeight - 0.4), this.nightBackdropMat);
    this.nightBackdropMesh.position.set(0, wallHeight / 2, -halfD - 0.48);
    this.nightBackdropMesh.visible = false;
    this.nightBackdropMesh.userData.skipOcclusion = true;
    this.scene.add(this.nightBackdropMesh);

    this.scene.add(northGroup);
    this._registerOccludable(northGroup, 'wall-north');

    // ==================== 2. 西牆（含奶油線板護牆板、文創掛畫、即時壁鐘） ====================
    const westGroup = new THREE.Group();
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallHeight, depth + wallThick), creamWallMat);
    westWall.position.set(-halfW - wallThick / 2, wallHeight / 2, 0);
    westWall.receiveShadow = true;
    westGroup.add(westWall);

    // 半腰奶油護牆板＋原木腰線＋立體踢腳板＋原木格柵造型背牆
    const westBaseboard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, depth), trimWoodMat);
    westBaseboard.position.set(-halfW + 0.04, 0.05, 0);
    westGroup.add(westBaseboard);

    const westWainscot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.15, depth), wainscotMat);
    westWainscot.position.set(-halfW + 0.025, 0.575, 0);
    westGroup.add(westWainscot);

    const westChairRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, depth), trimWoodMat);
    westChairRail.position.set(-halfW + 0.04, 1.16, 0);
    westGroup.add(westChairRail);

    // 西牆畫廊區溫潤直向木格柵飾板
    for (let sz = -5.35; sz <= -1.45; sz += 0.18) {
      if (Math.abs(sz - (-4.3)) < 0.62 || Math.abs(sz - (-2.4)) < 0.62) continue;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.35, 0.055), trimWoodMat);
      slat.position.set(-halfW + 0.022, 2.42, sz);
      westGroup.add(slat);
    }

    const westTopTrim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, depth + wallThick), trimWoodMat);
    westTopTrim.position.set(-halfW - wallThick / 2, wallHeight + 0.05, 0);
    westGroup.add(westTopTrim);

    // 裝飾掛畫＋畫框上方精品黃銅畫燈
    [-4.3, -2.4].forEach((zPos, i) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.32, 1.06), frameMat);
      frame.position.set(-halfW + 0.04, 2.45, zPos);
      westGroup.add(frame);
      const art = new THREE.Mesh(
        new THREE.PlaneGeometry(0.94, 1.18),
        new THREE.MeshStandardMaterial({
          map: createArtTexture(i),
          roughness: 0.6,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -2,
        })
      );
      art.rotation.y = Math.PI / 2;
      art.position.set(-halfW + 0.092, 2.45, zPos);
      westGroup.add(art);

      const picLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.52, 8), brassMat);
      picLamp.rotation.x = Math.PI / 2;
      picLamp.position.set(-halfW + 0.16, 3.20, zPos);
      westGroup.add(picLamp);
    });

    // 文創即時壁掛時鐘（西牆中段上方）
    const clockGroup = this._createWallClock();
    clockGroup.position.set(-halfW + 0.06, 2.75, 1.35);
    clockGroup.rotation.y = Math.PI / 2;
    westGroup.add(clockGroup);

    this.scene.add(westGroup);
    this._registerOccludable(westGroup, 'wall-west');

    // ==================== 3. 東牆（護牆板＋頂木線條） ====================
    const eastGroup = new THREE.Group();
    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallHeight, depth + wallThick), creamWallMat);
    eastWall.position.set(halfW + wallThick / 2, wallHeight / 2, 0);
    eastWall.receiveShadow = true;
    eastGroup.add(eastWall);

    const eastBaseboard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, depth), trimWoodMat);
    eastBaseboard.position.set(halfW - 0.04, 0.05, 0);
    eastGroup.add(eastBaseboard);

    const eastWainscot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.15, depth), wainscotMat);
    eastWainscot.position.set(halfW - 0.025, 0.575, 0);
    eastGroup.add(eastWainscot);

    const eastChairRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, depth), trimWoodMat);
    eastChairRail.position.set(halfW - 0.04, 1.16, 0);
    eastGroup.add(eastChairRail);

    // 東牆茶水休憩區直向溫潤木格柵造型牆
    for (let sz = 1.6; sz <= 8.2; sz += 0.22) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.35, 0.06), trimWoodMat);
      slat.position.set(halfW - 0.022, 2.42, sz);
      eastGroup.add(slat);
    }

    const eastTopTrim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, depth + wallThick), trimWoodMat);
    eastTopTrim.position.set(halfW + wallThick / 2, wallHeight + 0.05, 0);
    eastGroup.add(eastTopTrim);

    this.scene.add(eastGroup);
    this._registerOccludable(eastGroup, 'wall-east');

    // ==================== 4. 南側迎賓牆＋挑高雙開木框玻璃大門（X = -7.4 開口） ====================
    const southGroup = new THREE.Group();
    const doorCenterX = -7.4;
    const doorHalfW = 1.35; // 總門寬 2.7m
    const doorLeftEdge = doorCenterX - doorHalfW; // -8.75
    const doorRightEdge = doorCenterX + doorHalfW; // -6.05
    const wallZ = halfD + wallThick / 2;

    // 左段矮牆 (-13.14 ~ -8.75)
    const leftLen = doorLeftEdge - (-halfW - wallThick);
    const leftLow = new THREE.Mesh(new THREE.BoxGeometry(leftLen, 0.96, wallThick), creamWallMat);
    leftLow.position.set(-halfW - wallThick + leftLen / 2, 0.48, wallZ);
    leftLow.receiveShadow = true;
    southGroup.add(leftLow);

    const leftCap = new THREE.Mesh(new THREE.BoxGeometry(leftLen, 0.09, wallThick + 0.08), trimWoodMat);
    leftCap.position.set(-halfW - wallThick + leftLen / 2, 0.99, wallZ);
    southGroup.add(leftCap);

    // 右段矮牆 (-6.05 ~ +13.14)
    const rightLen = (halfW + wallThick) - doorRightEdge;
    const rightLow = new THREE.Mesh(new THREE.BoxGeometry(rightLen, 0.96, wallThick), creamWallMat);
    rightLow.position.set(doorRightEdge + rightLen / 2, 0.48, wallZ);
    rightLow.receiveShadow = true;
    southGroup.add(rightLow);

    const rightCap = new THREE.Mesh(new THREE.BoxGeometry(rightLen, 0.09, wallThick + 0.08), trimWoodMat);
    rightCap.position.set(doorRightEdge + rightLen / 2, 0.99, wallZ);
    southGroup.add(rightCap);

    // 雙開木框玻璃入口大門拱門（高度 2.85m）
    const doorH = 2.85;
    [doorLeftEdge, doorRightEdge].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, doorH, 0.34), frameMat);
      post.position.set(px, doorH / 2, wallZ);
      post.castShadow = true;
      southGroup.add(post);
    });

    const header = new THREE.Mesh(new THREE.BoxGeometry(doorHalfW * 2 + 0.36, 0.24, 0.36), frameMat);
    header.position.set(doorCenterX, doorH + 0.1, wallZ);
    header.castShadow = true;
    southGroup.add(header);

    // 微微敞開的雙開玻璃迎賓門扇（採用高效 MeshStandardMaterial 提升幀率）
    const doorGlassMat = new THREE.MeshStandardMaterial({
      color: 0xE6F4F7,
      transparent: true,
      opacity: 0.3,
      roughness: 0.12,
      metalness: 0.1,
      depthWrite: false,
    });
    const buildDoorLeaf = (hingeX, dir) => {
      const leaf = new THREE.Group();
      const leafW = 1.18;
      const pane = new THREE.Mesh(new THREE.BoxGeometry(leafW, doorH - 0.16, 0.05), doorGlassMat);
      pane.position.set(dir * leafW / 2, (doorH - 0.16) / 2 + 0.04, 0);
      leaf.add(pane);

      // 木框上下橫條與側邊條
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.1, 0.07), frameMat);
      topBar.position.set(dir * leafW / 2, doorH - 0.12, 0);
      leaf.add(topBar);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.16, 0.07), frameMat);
      botBar.position.set(dir * leafW / 2, 0.08, 0);
      leaf.add(botBar);
      const edgeBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, doorH - 0.12, 0.07), frameMat);
      edgeBar.position.set(dir * (leafW - 0.04), (doorH - 0.12) / 2 + 0.04, 0);
      leaf.add(edgeBar);

      // 黃銅門把
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), brassMat);
      handle.position.set(dir * (leafW - 0.14), 1.18, 0.07);
      leaf.add(handle);

      leaf.position.set(hingeX, 0, wallZ);
      // 略向外微開 28 度呈現迎賓大門視覺
      leaf.rotation.y = dir * 0.46;
      return leaf;
    };
    southGroup.add(buildDoorLeaf(doorLeftEdge + 0.08, 1));
    southGroup.add(buildDoorLeaf(doorRightEdge - 0.08, -1));

    // 大門上方 WEiCiTY_CO 發光奶油門楣招牌
    const entryCanvas = document.createElement('canvas');
    entryCanvas.width = 512;
    entryCanvas.height = 112;
    const ectx = entryCanvas.getContext('2d');
    ectx.fillStyle = '#FBF6EC';
    ectx.fillRect(0, 0, 512, 112);
    ectx.strokeStyle = '#9B7453';
    ectx.lineWidth = 8;
    ectx.strokeRect(4, 4, 504, 104);
    ectx.fillStyle = '#5C4636';
    ectx.font = 'bold 34px "Noto Sans TC", sans-serif';
    ectx.textAlign = 'center';
    ectx.fillText('WEiCiTY_CO STUDIO', 256, 52);
    ectx.fillStyle = '#6E927B';
    ectx.font = 'bold 21px "Noto Sans TC", sans-serif';
    ectx.fillText('入口大門 ・ MAIN ENTRANCE', 256, 86);

    const entryTex = new THREE.CanvasTexture(entryCanvas);
    entryTex.colorSpace = THREE.SRGBColorSpace;
    entryTex.anisotropy = 4;
    this.entranceSignMat = new THREE.MeshStandardMaterial({
      map: entryTex,
      emissiveMap: entryTex,
      emissive: new THREE.Color(0xFFF6E0),
      emissiveIntensity: 0.18,
      roughness: 0.4,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    const entrySignFrame = new THREE.Mesh(new THREE.BoxGeometry(2.90, 0.60, 0.14), frameMat);
    entrySignFrame.position.set(doorCenterX, doorH + 0.5, wallZ);
    southGroup.add(entrySignFrame);

    const entrySignFront = new THREE.Mesh(new THREE.PlaneGeometry(2.80, 0.50), this.entranceSignMat);
    entrySignFront.position.set(doorCenterX, doorH + 0.5, wallZ + 0.078);
    southGroup.add(entrySignFront);

    const entrySignBack = new THREE.Mesh(new THREE.PlaneGeometry(2.80, 0.50), this.entranceSignMat);
    entrySignBack.rotation.y = Math.PI;
    entrySignBack.position.set(doorCenterX, doorH + 0.5, wallZ - 0.078);
    southGroup.add(entrySignBack);

    this.scene.add(southGroup);
    this._registerOccludable(southGroup, 'wall-south');
  }

  _createWallClock() {
    const g = new THREE.Group();
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.06, 28),
      new THREE.MeshStandardMaterial({ color: 0xB8936E, roughness: 0.55 })
    );
    rim.rotation.x = Math.PI / 2;
    g.add(rim);

    const face = new THREE.Mesh(
      new THREE.CircleGeometry(0.31, 32),
      new THREE.MeshStandardMaterial({
        color: 0xFFFDF8,
        roughness: 0.4,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      })
    );
    face.position.z = 0.036;
    g.add(face);

    // 12 顆立體胡桃木刻度條（徹底消除平面貼合閃爍！）
    const tickMat = new THREE.MeshBasicMaterial({ color: 0x7D5C40 });
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const isMajor = i % 3 === 0;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(isMajor ? 0.020 : 0.012, isMajor ? 0.044 : 0.026, 0.008), tickMat);
      tick.position.set(Math.sin(a) * 0.245, Math.cos(a) * 0.245, 0.043);
      tick.rotation.z = -a;
      g.add(tick);
    }

    const hourPivot = new THREE.Group();
    hourPivot.userData.skipBatch = true;
    hourPivot.userData.keepDynamicMatrix = true;
    hourPivot.position.z = 0.050;
    const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.15, 0.008), new THREE.MeshBasicMaterial({ color: 0x3D332B }));
    hourHand.position.y = 0.065;
    hourPivot.add(hourHand);
    g.add(hourPivot);

    const minPivot = new THREE.Group();
    minPivot.userData.skipBatch = true;
    minPivot.userData.keepDynamicMatrix = true;
    minPivot.position.z = 0.058;
    const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.22, 0.008), new THREE.MeshBasicMaterial({ color: 0x6E927B }));
    minHand.position.y = 0.095;
    minPivot.add(minHand);
    g.add(minPivot);

    const centerPin = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.014, 12), new THREE.MeshBasicMaterial({ color: 0xB8936E }));
    centerPin.rotation.x = Math.PI / 2;
    centerPin.position.z = 0.064;
    g.add(centerPin);

    this.clockHands = { hourPivot, minPivot };
    this._updateWallClock();
    return g;
  }

  _updateWallClock() {
    if (!this.clockHands) return;
    const now = new Date();
    const mins = now.getMinutes() + now.getSeconds() / 60;
    const hours = (now.getHours() % 12) + mins / 60;
    this.clockHands.hourPivot.rotation.z = -(hours / 12) * Math.PI * 2;
    this.clockHands.minPivot.rotation.z = -(mins / 60) * Math.PI * 2;
  }

  _buildMeetingRoomGlass() {
    const h = 3.25;
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x6E6259, roughness: 0.45, metalness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xE7F4F6,
      transparent: true,
      opacity: 0.24,
      roughness: 0.12,
      metalness: 0.1,
      depthWrite: false,
    });
    const frostedStripeMat = new THREE.MeshStandardMaterial({
      color: 0xFAF6EE,
      transparent: true,
      opacity: 0.44,
      roughness: 0.6,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });

    const westGlassGroup = new THREE.Group();
    const westLen = 6.8;
    const westCenterZ = -5.6;

    const wGlass = new THREE.Mesh(new THREE.BoxGeometry(0.056, h - 0.18, westLen - 0.08), glassMat);
    wGlass.position.set(2.6, h / 2, westCenterZ);
    westGlassGroup.add(wGlass);

    const wStripe = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.32, westLen - 0.12), frostedStripeMat);
    wStripe.position.set(2.6, 1.15, westCenterZ);
    westGlassGroup.add(wStripe);

    const wTopRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 9.4), frameMat);
    wTopRail.position.set(2.6, h, -4.3);
    westGlassGroup.add(wTopRail);

    const wBottomRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, westLen), frameMat);
    wBottomRail.position.set(2.6, 0.045, westCenterZ);
    westGlassGroup.add(wBottomRail);

    [-8.95, -5.6, -2.22, 0.38].forEach((z) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, 0.1), frameMat);
      post.position.set(2.6, h / 2, z);
      westGlassGroup.add(post);
    });

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 96;
    const sctx = signCanvas.getContext('2d');
    sctx.fillStyle = '#FBF6EC';
    sctx.fillRect(0, 0, 512, 96);
    sctx.strokeStyle = '#9B7453';
    sctx.lineWidth = 8;
    sctx.strokeRect(4, 4, 504, 88);
    sctx.fillStyle = '#5C4636';
    sctx.font = 'bold 34px "Noto Sans TC", sans-serif';
    sctx.textAlign = 'center';
    sctx.fillText('玻璃會議室・MEETING ROOM', 256, 61);
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    signTex.anisotropy = 4;
    const signFaceMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 2.24), frameMat);
    signBox.position.set(2.6, h + 0.22, -0.9);
    westGlassGroup.add(signBox);

    const signFront = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 0.38), signFaceMat);
    signFront.rotation.y = -Math.PI / 2;
    signFront.position.set(2.552, h + 0.22, -0.9);
    westGlassGroup.add(signFront);

    const signBack = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 0.38), signFaceMat);
    signBack.rotation.y = Math.PI / 2;
    signBack.position.set(2.648, h + 0.22, -0.9);
    westGlassGroup.add(signBack);

    this.scene.add(westGlassGroup);
    this._registerOccludable(westGlassGroup, 'glass-meeting-west');

    const southGlassGroup = new THREE.Group();
    const southLen = 10.4;
    const southCenterX = 7.8;

    const sGlass = new THREE.Mesh(new THREE.BoxGeometry(southLen - 0.08, h - 0.18, 0.056), glassMat);
    sGlass.position.set(southCenterX, h / 2, 0.4);
    southGlassGroup.add(sGlass);

    const sStripe = new THREE.Mesh(new THREE.BoxGeometry(southLen - 0.12, 0.32, 0.082), frostedStripeMat);
    sStripe.position.set(southCenterX, 1.15, 0.4);
    southGlassGroup.add(sStripe);

    const sTop = new THREE.Mesh(new THREE.BoxGeometry(southLen, 0.1, 0.11), frameMat);
    sTop.position.set(southCenterX, h, 0.4);
    southGlassGroup.add(sTop);

    const sBottom = new THREE.Mesh(new THREE.BoxGeometry(southLen, 0.09, 0.11), frameMat);
    sBottom.position.set(southCenterX, 0.045, 0.4);
    southGlassGroup.add(sBottom);

    [5.2, 7.8, 10.4, 12.95].forEach((x) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, 0.1), frameMat);
      post.position.set(x, h / 2, 0.4);
      southGlassGroup.add(post);
    });

    this.scene.add(southGlassGroup);
    this._registerOccludable(southGlassGroup, 'glass-meeting-south');
  }

  _buildDecorations() {
    // 1. 入口迎賓圓形地毯（啟用 polygonOffset 防止手機端地板深度閃爍破圖）
    const welcomeRug = new THREE.Mesh(
      new THREE.CircleGeometry(1.95, 32),
      new THREE.MeshLambertMaterial({
        map: createRugTexture('welcome'),
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      })
    );
    welcomeRug.rotation.x = -Math.PI / 2;
    welcomeRug.position.set(-7.4, 0.014, 6.8);
    welcomeRug.receiveShadow = true;
    welcomeRug.userData.isWalkableFloor = true;
    welcomeRug.matrixAutoUpdate = false;
    welcomeRug.updateMatrix();
    this.scene.add(welcomeRug);

    // 2. 茶水休憩區奶油菱格編織大地毯
    const loungeRug = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 4.7),
      new THREE.MeshLambertMaterial({
        map: createRugTexture('lounge'),
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      })
    );
    loungeRug.rotation.x = -Math.PI / 2;
    loungeRug.position.set(6.2, 0.014, 5.1);
    loungeRug.receiveShadow = true;
    loungeRug.userData.isWalkableFloor = true;
    loungeRug.matrixAutoUpdate = false;
    loungeRug.updateMatrix();
    this.scene.add(loungeRug);

    // 2b. 辦公雙島之間北歐亞麻編織走道長地毯（豐富中央地面層次且完全可行走！）
    const runnerRug = new THREE.Mesh(
      new THREE.PlaneGeometry(7.6, 1.32),
      new THREE.MeshLambertMaterial({
        map: createRugTexture('runner'),
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      })
    );
    runnerRug.rotation.x = -Math.PI / 2;
    runnerRug.position.set(-6.0, 0.014, -2.6);
    runnerRug.receiveShadow = true;
    runnerRug.userData.isWalkableFloor = true;
    runnerRug.matrixAutoUpdate = false;
    runnerRug.updateMatrix();
    this.scene.add(runnerRug);

    // 2c. 北窗日間溫暖陽光灑落光暈帶（白天呈現通透自然採光層次，夜間平滑淡出）
    const sunC = document.createElement('canvas');
    sunC.width = 256;
    sunC.height = 128;
    const sctx = sunC.getContext('2d');
    const sGrad = sctx.createLinearGradient(0, 0, 0, 128);
    sGrad.addColorStop(0, 'rgba(255, 248, 226, 0.34)');
    sGrad.addColorStop(0.55, 'rgba(255, 244, 214, 0.14)');
    sGrad.addColorStop(1, 'rgba(255, 244, 214, 0)');
    sctx.fillStyle = sGrad;
    [14, 98, 182].forEach((sx) => sctx.fillRect(sx, 0, 62, 128));
    const sunTex = new THREE.CanvasTexture(sunC);
    sunTex.colorSpace = THREE.SRGBColorSpace;
    this.daySunPoolMat = new THREE.MeshBasicMaterial({
      map: sunTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    [-6.2, 6.8].forEach((wx) => {
      const sunPatch = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.8), this.daySunPoolMat);
      sunPatch.rotation.x = -Math.PI / 2;
      sunPatch.position.set(wx, 0.019, -7.4);
      sunPatch.userData.skipBatch = true;
      this.scene.add(sunPatch);
    });

    // 3. 西牆中段精緻開放木書櫃
    this._buildWestBookshelf(-12.42, -3.2);

    // 4. 四角落大型琴葉榕植栽（共用材質批次合併！）
    this._sharedPlantMats = {
      coaster: new THREE.MeshLambertMaterial({ color: 0xC6A27C }),
      pot: new THREE.MeshLambertMaterial({ color: 0xF2E9DB }),
      pebble: new THREE.MeshLambertMaterial({ color: 0xD8CEBD }),
      soil: new THREE.MeshLambertMaterial({ color: 0x624A38 }),
      trunk: new THREE.MeshLambertMaterial({ color: 0x826045 }),
      leafDark: new THREE.MeshLambertMaterial({ color: 0x4A7D58, side: THREE.DoubleSide }),
      leafMid: new THREE.MeshLambertMaterial({ color: 0x649970, side: THREE.DoubleSide }),
      leafLight: new THREE.MeshLambertMaterial({ color: 0x80B38A, side: THREE.DoubleSide }),
    };
    [
      [-12.0, -8.1, 1.15],
      [-12.0, 8.45, 0.98],
      [1.05, -8.05, 1.12],
      [12.1, 8.35, 1.0],
    ].forEach(([x, z, scale]) => {
      this._buildTallPlant(x, z, scale);
    });

    // 5. 全室 5 座現代原木暖白主吊燈＋夜間地面柔和光池（徹底照亮夜間辦公空間！）
    this._buildCeilingLights();
  }

  _buildCeilingLights() {
    // 採無天花板俯視娃娃屋視角：保留夜間地面柔暖光池（移除懸浮半空的吊燈外罩，避免拉近鏡頭時擋住畫面！）
    const gc = document.createElement('canvas');
    gc.width = 128;
    gc.height = 128;
    const gctx = gc.getContext('2d');
    const grad = gctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255, 224, 166, 0.55)');
    grad.addColorStop(0.5, 'rgba(255, 212, 145, 0.22)');
    grad.addColorStop(1, 'rgba(255, 212, 145, 0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 128, 128);
    const poolTex = new THREE.CanvasTexture(gc);
    poolTex.colorSpace = THREE.SRGBColorSpace;

    this.ceilingPoolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const poolSpecs = [
      { x: -6.0, z: -5.4, w: 8.6, d: 4.8 },
      { x: -6.0, z: 0.2, w: 8.6, d: 4.8 },
      { x: 7.5, z: -4.3, w: 7.2, d: 4.6 },
      { x: -4.2, z: 5.6, w: 6.8, d: 6.8 },
      { x: 7.6, z: 4.8, w: 7.8, d: 7.8 },
    ];
    poolSpecs.forEach(({ x, z, w, d }) => {
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.ceilingPoolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, 0.021, z);
      pool.userData.skipBatch = true;
      this.scene.add(pool);
    });
  }

  _buildWestBookshelf(x, z) {
    const group = new THREE.Group();
    const woodMat = new THREE.MeshLambertMaterial({ color: 0xCCA882 });
    const darkWoodMat = new THREE.MeshLambertMaterial({ color: 0x9C7855 });
    const creamMat = new THREE.MeshLambertMaterial({ color: 0xEFE6D6 });
    const recessMat = new THREE.MeshLambertMaterial({ color: 0xDCD0BC });

    // 北歐木腳底座＋雙層開放式展示格文創矮書櫃
    [-1.42, 0, 1.42].forEach((lz) => {
      [-0.26, 0.26].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.020, 0.12, 8), darkWoodMat);
        leg.position.set(lx, 0.06, lz);
        group.add(leg);
      });
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.12, 3.3), creamMat);
    body.position.set(0, 0.68, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // 正面內凹雙層展示格與原木層板
    const recess = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.86, 2.98), recessMat);
    recess.position.set(0.36, 0.68, 0);
    group.add(recess);

    const midShelf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 3.02), woodMat);
    midShelf.position.set(0.35, 0.68, 0);
    group.add(midShelf);

    const topBoard = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.07, 3.42), woodMat);
    topBoard.position.set(0, 1.275, 0);
    group.add(topBoard);

    const bookColors = [0x6E927B, 0xD48C62, 0x6B88A6, 0xDEB068, 0xCC6F6F];
    const bookMats = bookColors.map((c) => new THREE.MeshLambertMaterial({ color: c }));
    for (let i = 0; i < 9; i += 1) {
      const h = 0.24 + (i % 3) * 0.05;
      const book = new THREE.Mesh(new THREE.BoxGeometry(0.22, h, 0.075), bookMats[i % bookMats.length]);
      book.position.set(0.05, 1.31 + h / 2, -1.25 + i * 0.16 + (i > 4 ? 0.55 : 0));
      group.add(book);
    }

    // 精緻陶瓷擴香瓶＋擴香竹枝
    const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.088, 0.20, 12), creamMat);
    diffuser.position.set(0.02, 1.41, 1.15);
    group.add(diffuser);
    [-0.08, 0, 0.09].forEach((tilt, rIdx) => {
      const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.24, 5), darkWoodMat);
      reed.position.set(0.02, 1.56, 1.15 + (rIdx - 1) * 0.015);
      reed.rotation.z = tilt;
      reed.rotation.x = (rIdx - 1) * 0.12;
      group.add(reed);
    });

    group.position.set(x, 0, z);
    this.staticDecorGroup.add(group);
  }

  _buildTallPlant(x, z, scale = 1) {
    const m = this._sharedPlantMats;
    const group = new THREE.Group();

    const coaster = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.33, 0.03, 14), m.coaster);
    coaster.position.y = 0.015;
    group.add(coaster);

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.56, 16), m.pot);
    pot.position.y = 0.30;
    pot.castShadow = true;
    pot.receiveShadow = true;
    group.add(pot);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.348, 0.026, 6, 16), m.pot);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.58;
    group.add(rim);

    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 12), m.soil);
    soil.position.y = 0.56;
    group.add(soil);

    const trunkMain = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.058, 1.15, 8), m.trunk);
    trunkMain.position.set(0, 1.11, 0);
    trunkMain.rotation.z = 0.05;
    group.add(trunkMain);

    const branches = [
      { bx: -0.14, by: 1.43, bz: 0.08, rz: 0.42, rx: 0.2, len: 0.48 },
      { bx: 0.15, by: 1.51, bz: -0.09, rz: -0.45, rx: -0.18, len: 0.46 },
      { bx: 0.05, by: 1.67, bz: 0.14, rz: -0.16, rx: 0.38, len: 0.42 },
      { bx: -0.08, by: 1.75, bz: -0.11, rz: 0.22, rx: -0.32, len: 0.38 },
    ];
    branches.forEach((b) => {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, b.len, 6), m.trunk);
      br.position.set(b.bx, b.by, b.bz);
      br.rotation.set(b.rx, 0, b.rz);
      group.add(br);
    });

    const leafGeo = new THREE.SphereGeometry(0.22, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const leafMats = [m.leafDark, m.leafMid, m.leafLight];
    const leafSpecs = [
      [0.0, 1.33, 0.28, 0.62, 0.0, 1.12, 0],
      [0.26, 1.37, 0.12, 0.55, 1.1, 1.08, 1],
      [-0.27, 1.35, 0.10, 0.58, -1.2, 1.1, 0],
      [0.18, 1.39, -0.24, 0.56, 2.3, 1.05, 1],
      [-0.20, 1.37, -0.22, 0.56, -2.4, 1.06, 0],
      [-0.12, 1.61, 0.24, 0.48, -0.45, 0.96, 1],
      [0.22, 1.65, 0.18, 0.46, 0.82, 0.95, 2],
      [0.28, 1.63, -0.14, 0.52, 1.9, 0.94, 1],
      [-0.28, 1.63, -0.12, 0.50, -1.9, 0.96, 2],
      [0.0, 1.61, -0.28, 0.48, Math.PI, 0.95, 1],
      [0.08, 1.89, 0.14, 0.34, 0.4, 0.78, 2],
      [-0.14, 1.91, 0.08, 0.32, -0.9, 0.76, 2],
      [0.14, 1.90, -0.12, 0.34, 2.2, 0.75, 1],
      [-0.08, 1.93, -0.14, 0.30, -2.5, 0.72, 2],
      [0.0, 2.03, 0.0, 0.18, 0.3, 0.68, 2],
    ];
    leafSpecs.forEach(([lx, ly, lz, tiltX, yawY, s, mIdx]) => {
      const holder = new THREE.Group();
      holder.position.set(lx, ly, lz);
      holder.rotation.y = yawY;

      const blade = new THREE.Mesh(leafGeo, leafMats[mIdx]);
      blade.scale.set(0.78 * s, 0.24 * s, 1.28 * s);
      blade.rotation.x = tiltX;
      holder.add(blade);
      group.add(holder);
    });

    group.scale.setScalar(scale);
    group.position.set(x, 0, z);
    this.staticDecorGroup.add(group);
  }

  _updateWindowNight(t) {
    if (this.dayBackdropMat && this.nightBackdropMat) {
      this.dayBackdropMat.opacity = 1 - t;
      this.nightBackdropMat.opacity = t;
      if (this.dayBackdropMesh) this.dayBackdropMesh.visible = (1 - t) > 0.01;
      if (this.nightBackdropMesh) this.nightBackdropMesh.visible = t > 0.01;
    }
    if (this.entranceSignMat) {
      this.entranceSignMat.emissiveIntensity = THREE.MathUtils.lerp(0.18, 0.65, t);
    }
    if (this.ceilingDiffuserMat) {
      this.ceilingDiffuserMat.emissiveIntensity = THREE.MathUtils.lerp(0.18, 0.85, t);
    }
    if (this.ceilingPoolMat) {
      this.ceilingPoolMat.opacity = t * 0.20;
    }
    if (this.daySunPoolMat) {
      this.daySunPoolMat.opacity = (1 - t) * 0.52;
    }
  }
}
