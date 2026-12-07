/**
 * 精品 Q 版角色建模系統 (AvatarFactory)
 * 1. 無縫連體肩膀：軀幹頂部增設圓潤橫向連肩鎖骨結構 (shoulderYoke)，雙臂球型關節深嵌銜接，任何角度 0 縫隙 0 破圖！
 * 2. 全新溫潤靈動豆眼／杏眼：告別突兀白眼圈，採用柔和深邃漸層瞳色＋清透高光點＋3 款自然神態！
 * 3. 細緻雙色挑染圓滑髮束：高段數圓滑膠囊髮絲搭配頂部挑染光澤束；工讀生帽緣下方露出自然深栗棕鬢角與後頸短髮，與森林松綠棒球帽層次分明！
 * 4. 精準打字手位：入座打字時前傾並伸展前臂，雙手精準敲擊在電腦鍵盤鍵帽上！
 */

import * as THREE from 'three';
import { AVATAR_MAP, AVATAR_PRESETS, NPC_PRESETS } from '../config/avatars.js';
import { batchStaticMeshes } from './meshBatcher.js';

const faceOverlayCache = new Map();
const toonMatCache = new Map();
const realisticHairMatCache = new Map();
let sharedHairBumpTex = null;
let sharedHairGeos = null;
let sharedHitProxyGeo = null;
let sharedHitProxyMat = null;
let sharedShadowGeo = null;
let sharedShadowMat = null;

function getToonLitMat(colorHex, emissiveStrength = 0.12) {
  const key = `${colorHex}|${emissiveStrength}`;
  let mat = toonMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshLambertMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: emissiveStrength,
    });
    toonMatCache.set(key, mat);
  }
  return mat;
}

/**
 * 共用 512x512 擬真髮絲微凹凸紋理（讓每一束頭髮在光影下呈現真實髮絲立體溝槽！）
 */
function getSharedHairBumpMap() {
  if (sharedHairBumpTex) return sharedHairBumpTex;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 1600; i += 1) {
    const x0 = ((i * 73) % 520) - 4;
    const phase = (i * 0.41) % (Math.PI * 2);
    const amp = 1.8 + (i % 3) * 0.9;
    const lum = i % 2 === 0 ? 215 : 48;
    ctx.strokeStyle = `rgba(${lum},${lum},${lum},0.42)`;
    ctx.lineWidth = 0.8 + (i % 3) * 0.45;
    ctx.beginPath();
    for (let y = 0; y <= 512; y += 32) {
      const x = x0 + Math.sin(y * 0.0245 + phase) * amp;
      if (y === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  sharedHairBumpTex = tex;
  return tex;
}

/**
 * 生成如真人秀髮般柔順的 512x512 多層次髮絲材質（含髮根深色層次、1800 根自然髮流與天使光圈絲滑高光！）
 */
function getRealisticHairMaterial(baseHex, highlightHex) {
  const hiHex = highlightHex || baseHex;
  const key = `${baseHex}|${hiHex}|v3`;
  if (realisticHairMatCache.has(key)) return realisticHairMatCache.get(key);

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  const baseCol = new THREE.Color(baseHex);
  const hiCol = new THREE.Color(hiHex);
  // 提升暗部溫潤度（不壓成死黑油亮感），呈現沙龍級柔順絲緞髮色
  const darkCol = baseCol.clone().multiplyScalar(0.75);
  const midDarkCol = baseCol.clone().multiplyScalar(0.88);
  const warmLiftCol = baseCol.clone().lerp(hiCol, 0.55);
  const sheenCol = hiCol.clone().lerp(new THREE.Color(0xFFF5E8), 0.36);

  const toCss = (col, alpha = 1) => {
    const r = Math.round(Math.min(255, Math.max(0, col.r * 255)));
    const g = Math.round(Math.min(255, Math.max(0, col.g * 255)));
    const b = Math.round(Math.min(255, Math.max(0, col.b * 255)));
    return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
  };

  // 底色溫潤漸層（頭頂微深 → 中段飽滿柔亮 → 髮尾柔和收色）
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 512);
  bgGrad.addColorStop(0, toCss(darkCol));
  bgGrad.addColorStop(0.22, toCss(baseCol));
  bgGrad.addColorStop(0.55, toCss(warmLiftCol));
  bgGrad.addColorStop(0.84, toCss(baseCol));
  bgGrad.addColorStop(1, toCss(midDarkCol));
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 512);

  // 繪製 2,000 根細膩絲滑髮流纖維（降低深淺反差噪點，質感更細緻柔順）
  const palette = [
    toCss(darkCol, 0.36),
    toCss(midDarkCol, 0.34),
    toCss(baseCol, 0.48),
    toCss(warmLiftCol, 0.44),
    toCss(hiCol, 0.38),
    toCss(sheenCol, 0.22),
  ];

  for (let i = 0; i < 2000; i += 1) {
    const x0 = ((i * 53 + Math.floor(i / 7) * 17) % 524) - 6;
    const phase = (i * 0.37) % (Math.PI * 2);
    const waveAmp = 1.2 + (i % 4) * 0.55;
    ctx.strokeStyle = palette[i % palette.length];
    ctx.lineWidth = i % 6 === 5 ? 0.7 : 0.95 + (i % 3) * 0.35;
    ctx.beginPath();
    for (let y = 0; y <= 512; y += 28) {
      const x = x0 + Math.sin(y * 0.0245 + phase) * waveAmp;
      if (y === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // 柔和絲緞「天使光圈（Angel Ring）」光澤帶
  const sheenGrad = ctx.createLinearGradient(0, 128, 0, 262);
  sheenGrad.addColorStop(0, 'rgba(255,250,242,0)');
  sheenGrad.addColorStop(0.45, toCss(sheenCol, 0.24));
  sheenGrad.addColorStop(0.55, toCss(sheenCol, 0.26));
  sheenGrad.addColorStop(1, 'rgba(255,250,242,0)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 128, 512, 134);

  const mapTex = new THREE.CanvasTexture(c);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.wrapS = THREE.RepeatWrapping;
  mapTex.wrapT = THREE.ClampToEdgeWrapping;
  mapTex.anisotropy = 4;

  const specCol = hiCol.clone().lerp(new THREE.Color(0xFFEBD6), 0.20).multiplyScalar(0.30);
  const mat = new THREE.MeshPhongMaterial({
    map: mapTex,
    bumpMap: getSharedHairBumpMap(),
    bumpScale: 0.0085,
    specular: specCol,
    shininess: 24,
    emissive: baseCol,
    emissiveIntensity: 0.12,
  });

  realisticHairMatCache.set(key, mat);
  return mat;
}

/**
 * 建立由髮根自然豐盈過渡至柔和髮梢的精品髮束幾何體（12x12 高平滑度）
 */
function createCurvedHairLockGeo({
  width = 0.095,
  length = 0.16,
  thickness = 0.038,
  curveZ = 0.02,
  tipCurl = -0.015,
  swayX = 0,
} = {}) {
  const rows = 11;
  const cols = 12;
  const stride = cols + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r <= rows; r += 1) {
    const t = r / rows;
    const y = -length * t;
    const zCenter = curveZ * Math.pow(t, 1.28) + tipCurl * Math.pow(Math.max(0, t - 0.50) / 0.50, 2);
    const xCenter = swayX * Math.sin(t * Math.PI * 0.90);

    // 髮根寬厚無縫融合、中段飽滿柔順、髮梢自然圓潤收束（不呈尖刺狀也不呈生硬圓柱！）
    const widthProfile = Math.sin(Math.min(1, 0.34 + t * 0.32) * Math.PI) * (1 - 0.82 * Math.pow(t, 2.35));
    const depthProfile = 1 - 0.80 * Math.pow(t, 1.9);
    const hw = Math.max(0.0032, width * 0.5 * widthProfile);
    const hd = Math.max(0.0022, thickness * 0.5 * depthProfile);

    for (let c = 0; c <= cols; c += 1) {
      const u = c / cols;
      const phi = u * Math.PI * 2;
      positions.push(
        xCenter + Math.cos(phi) * hw,
        y,
        zCenter + Math.sin(phi) * hd
      );
      uvs.push(u, 1 - t);
    }
  }

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const a = r * stride + c;
      const b = (r + 1) * stride + c;
      const d = r * stride + (c + 1);
      const e = (r + 1) * stride + (c + 1);
      indices.push(a, d, b);
      indices.push(d, e, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function getSharedHairGeometries() {
  if (sharedHairGeos) return sharedHairGeos;
  sharedHairGeos = {
    // 豐盈柔順空氣瀏海與斜分瀏海束（彼此微幅重疊銜接，形成自然蓬鬆髮簾！）
    bangMain: createCurvedHairLockGeo({ width: 0.112, length: 0.132, thickness: 0.035, curveZ: 0.030, tipCurl: -0.015, swayX: 0.012 }),
    bangSide: createCurvedHairLockGeo({ width: 0.094, length: 0.142, thickness: 0.031, curveZ: 0.024, tipCurl: -0.014, swayX: -0.012 }),
    bangWispy: createCurvedHairLockGeo({ width: 0.078, length: 0.122, thickness: 0.026, curveZ: 0.024, tipCurl: -0.010, swayX: 0.008 }),
    // 臉側柔順修臉鬢髮束（自然向內微彎修飾臉型、完整露出雙耳）
    sideTendril: createCurvedHairLockGeo({ width: 0.082, length: 0.205, thickness: 0.034, curveZ: 0.018, tipCurl: -0.032, swayX: 0.008 }),
    shortSideburn: createCurvedHairLockGeo({ width: 0.068, length: 0.122, thickness: 0.028, curveZ: 0.010, tipCurl: -0.008 }),
    // 男生專屬後腦勺立體蓬鬆漸層髮束（向外微拱豐盈後腦輪廓，徹底告別呆板平頭圓球！）
    maleCrownTuft: createCurvedHairLockGeo({ width: 0.116, length: 0.165, thickness: 0.044, curveZ: 0.038, tipCurl: -0.012, swayX: 0.016 }),
    maleBackUpper: createCurvedHairLockGeo({ width: 0.122, length: 0.175, thickness: 0.046, curveZ: 0.032, tipCurl: -0.020, swayX: 0.012 }),
    maleBackMid: createCurvedHairLockGeo({ width: 0.106, length: 0.148, thickness: 0.040, curveZ: 0.022, tipCurl: -0.018, swayX: -0.010 }),
    maleNapeFeather: createCurvedHairLockGeo({ width: 0.086, length: 0.120, thickness: 0.032, curveZ: 0.014, tipCurl: -0.012 }),
    // 沙龍級層次短髮／C字內彎鮑伯／浪漫波浪／高馬尾流線髮束
    crownSweep: createCurvedHairLockGeo({ width: 0.135, length: 0.20, thickness: 0.040, curveZ: 0.032, tipCurl: -0.016, swayX: 0.018 }),
    shortLayer: createCurvedHairLockGeo({ width: 0.114, length: 0.165, thickness: 0.038, curveZ: 0.022, tipCurl: -0.016 }),
    bobCurl: createCurvedHairLockGeo({ width: 0.136, length: 0.256, thickness: 0.050, curveZ: 0.032, tipCurl: -0.065 }),
    waveLock: createCurvedHairLockGeo({ width: 0.120, length: 0.218, thickness: 0.045, curveZ: 0.036, tipCurl: 0.024, swayX: 0.022 }),
    ponytailMain: createCurvedHairLockGeo({ width: 0.146, length: 0.33, thickness: 0.075, curveZ: 0.072, tipCurl: 0.048, swayX: 0.010 }),
    ponytailPlume: createCurvedHairLockGeo({ width: 0.102, length: 0.285, thickness: 0.050, curveZ: 0.058, tipCurl: 0.040, swayX: -0.018 }),
  };
  return sharedHairGeos;
}

function getSharedHitProxyGeo() {
  if (!sharedHitProxyGeo) {
    sharedHitProxyGeo = new THREE.CylinderGeometry(0.36, 0.36, 1.62, 10);
  }
  return sharedHitProxyGeo;
}

function getSharedHitProxyMat() {
  if (!sharedHitProxyMat) {
    sharedHitProxyMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
  }
  return sharedHitProxyMat;
}

function getSharedShadowDisc() {
  if (!sharedShadowGeo) {
    sharedShadowGeo = new THREE.CircleGeometry(0.29, 16);
    sharedShadowMat = new THREE.MeshBasicMaterial({
      color: 0x3A2E25,
      transparent: true,
      opacity: 0.20,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
  }
  const mesh = new THREE.Mesh(sharedShadowGeo, sharedShadowMat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.028;
  mesh.userData.skipBatch = true;
  return mesh;
}

/**
 * 方案 B：動森療癒風・極簡呆萌黑豆眼（Animal Crossing / Cozy Studio 風）
 * - 無繁雜眼白、無厚重眼框與濃睫毛，任何俯視或遠近鏡頭皆清澈溫柔、呆萌百搭！
 * - 溫潤深焙可可直立小橢圓豆豆眼＋左上單顆晶亮白圓點＋蜜桃粉圓腮紅＋微笑小嘴 `◡`
 */
function getFaceOverlayTexture(eyeStyle = 'gentle', isFemale = false) {
  const key = `${eyeStyle}|${isFemale ? 'F' : 'M'}|bean_v1`;
  if (faceOverlayCache.has(key)) return faceOverlayCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256;
  // 補償 38° 俯視鏡頭透視壓縮，五官落於臉蛋最舒展可愛的黃金比例區
  const cy = 240;

  // 1. 溫柔蜜桃粉圓腮紅（柔霧漸層，襯托乾淨呆萌豆豆眼）
  const drawCozyBlush = (bx, by) => {
    const g = ctx.createRadialGradient(bx, by, 3, bx, by, 58);
    g.addColorStop(0, 'rgba(255, 130, 140, 0.55)');
    g.addColorStop(0.58, 'rgba(255, 145, 152, 0.22)');
    g.addColorStop(1, 'rgba(255, 145, 152, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(bx, by, 56, 35, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawCozyBlush(cx - 132, cy + 48);
  drawCozyBlush(cx + 132, cy + 48);

  // 2. 極簡純粹療癒直立小橢圓黑豆眼（溫潤深可可棕黑，絕不生硬死黑！）
  const beanRx = eyeStyle === 'cheerful' ? 25.5 : eyeStyle === 'focused' ? 23.5 : 24.5;
  const beanRy = eyeStyle === 'cheerful' ? 38.0 : eyeStyle === 'focused' ? 34.5 : 36.5;

  const drawCozyBeanEye = (ex, ey) => {
    // 柔和深濃縮可可色漸層豆眼本體
    const beanGrad = ctx.createLinearGradient(ex, ey - beanRy, ex, ey + beanRy);
    beanGrad.addColorStop(0, '#261815');
    beanGrad.addColorStop(0.72, '#32201B');
    beanGrad.addColorStop(1, '#4A3028');
    ctx.fillStyle = beanGrad;
    ctx.beginPath();
    ctx.ellipse(ex, ey, beanRx, beanRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // 左上單顆純白圓潤晶亮光點（動森療癒豆豆眼靈魂亮點！）
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(ex - 7.8, ey - 12.2, 9.2, 10.2, -0.1, 0, Math.PI * 2);
    ctx.fill();
  };

  drawCozyBeanEye(cx - 88, cy);
  drawCozyBeanEye(cx + 88, cy);

  // 3. 溫柔討喜迷你微笑弧 `◡`
  ctx.strokeStyle = '#B65E55';
  ctx.lineWidth = 6.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (eyeStyle === 'cheerful') {
    ctx.beginPath();
    ctx.arc(cx, cy + 52, 22, 0.14 * Math.PI, 0.86 * Math.PI);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy + 54, 19, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  faceOverlayCache.set(key, tex);
  return tex;
}

export function createCoffeeCupMesh() {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.038, 0.138, 10),
    getToonLitMat(0xFFFDF8, 0.15)
  );
  cup.position.y = 0.069;
  g.add(cup);

  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0505, 0.045, 0.058, 10),
    getToonLitMat(0xC69568, 0.12)
  );
  sleeve.position.y = 0.069;
  g.add(sleeve);

  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.055, 0.024, 10),
    getToonLitMat(0x4E3B2E, 0.1)
  );
  lid.position.y = 0.145;
  g.add(lid);

  batchStaticMeshes(g);
  return g;
}

export function createSnackPlateMesh() {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.09, 0.018, 12),
    getToonLitMat(0xFFFDF9, 0.15)
  );
  plate.position.y = 0.009;
  g.add(plate);

  const cookie = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.016, 8),
    getToonLitMat(0xC98D54, 0.12)
  );
  cookie.position.set(-0.032, 0.025, 0.015);
  g.add(cookie);

  const macaron = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 8, 6),
    getToonLitMat(0xE87A90, 0.15)
  );
  macaron.scale.set(1, 0.68, 1);
  macaron.position.set(0.034, 0.028, -0.016);
  g.add(macaron);

  batchStaticMeshes(g);
  return g;
}

function createWateringCanMesh() {
  const g = new THREE.Group();
  const canMat = getToonLitMat(0x3B9E7E, 0.14);
  const brassMat = getToonLitMat(0xE6B35A, 0.16);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.17, 10), canMat);
  body.position.y = 0.085;
  g.add(body);

  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 6, 10, Math.PI * 1.15), canMat);
  handle.position.set(0, 0.105, -0.082);
  handle.rotation.y = Math.PI / 2;
  g.add(handle);

  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.02, 0.22, 8), canMat);
  spout.position.set(0, 0.11, 0.145);
  spout.rotation.x = Math.PI * 0.36;
  g.add(spout);

  const rose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.038, 8), brassMat);
  rose.position.set(0, 0.165, 0.25);
  rose.rotation.x = -Math.PI * 0.14;
  g.add(rose);

  batchStaticMeshes(g);

  const drops = [];
  const dropMat = new THREE.MeshBasicMaterial({ color: 0x7EC8F2, transparent: true, opacity: 0.85 });
  const dropGeo = new THREE.SphereGeometry(0.013, 6, 6);
  for (let i = 0; i < 5; i += 1) {
    const drop = new THREE.Mesh(dropGeo, dropMat);
    drop.position.set((i % 3 - 1) * 0.018, 0.14, 0.27);
    drop.userData.phase = i / 5;
    drop.userData.skipBatch = true;
    g.add(drop);
    drops.push(drop);
  }
  g.userData.drops = drops;
  return g;
}

export class AvatarController {
  constructor({ uid, presetId, isLocal = false, npcType = null, seatId = null, interactLabel = null }) {
    this.uid = uid;
    this.isLocal = isLocal;
    this.npcType = npcType;
    this.seatId = seatId;
    this.customInteractLabel = interactLabel;
    this.presetId = presetId;

    this.root = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    this.parts = {};
    this.coffeeCup = null;
    this.snackPlate = null;
    this.wateringCan = null;
    this.shadowDisc = null;
    this.hitProxy = null;
    this.animTime = Math.random() * 10;
    this.emoteTimer = 0;
    this.typingTimer = 0;
    this.activeEmote = null;

    this.buildModel(presetId);
  }

  buildModel(presetId) {
    while (this.bodyGroup.children.length > 0) {
      this.bodyGroup.remove(this.bodyGroup.children[0]);
    }

    const preset = NPC_PRESETS[presetId] || AVATAR_MAP[presetId] || AVATAR_PRESETS[0];
    this.presetId = preset.id;
    const isFemaleStyle = preset.id === 'female' || ['bob', 'bun', 'ponytail', 'twinBun'].includes(preset.hairStyle);

    // 自然適度次表面補光＋2000 根擬真絲滑毛髮纖維＋同色系針織羅紋／奶白內搭分層材質！
    const skinMat = getToonLitMat(preset.skin, 0.24);
    const hairMat = getRealisticHairMaterial(preset.hair, preset.hairHighlight);
    const shirtMat = getToonLitMat(preset.shirt, 0.12);
    const shirtRibHex = new THREE.Color(preset.shirt).multiplyScalar(0.83).getHex();
    const shirtRibMat = getToonLitMat(shirtRibHex, 0.10);
    const innerTeeMat = getToonLitMat(0xFAF5EC, 0.16);
    const pantsMat = getToonLitMat(preset.pants, 0.10);
    const pantsCuffHex = new THREE.Color(preset.pants).multiplyScalar(0.88).getHex();
    const pantsCuffMat = getToonLitMat(pantsCuffHex, 0.10);
    const shoeMat = getToonLitMat(preset.shoes, 0.12);
    const suedeTrimHex = new THREE.Color(preset.shoes).lerp(new THREE.Color(0xD8CFC0), 0.32).getHex();
    const suedeTrimMat = getToonLitMat(suedeTrimHex, 0.12);
    const soleMat = getToonLitMat(0xFAF4EA, 0.16);
    const gumSoleMat = getToonLitMat(0xC69A6B, 0.10);
    const accentMat = getToonLitMat(preset.accent, 0.16);
    const hatMat = getToonLitMat(preset.hatColor || preset.accent, 0.16);
    const hatTrimMat = getToonLitMat(preset.trimColor || 0xFFFDF8, 0.18);

    this.shadowDisc = getSharedShadowDisc();
    this.bodyGroup.add(this.shadowDisc);

    // ==================== 雙段式修長腿部＋韓系復古德訓休閒潮鞋（無縫襪口、麂皮鞋頭、焦糖生膠底、立體鞋帶！） ====================
    const makeLeg = (x) => {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(x, 0.44, 0);

      const thighGroup = new THREE.Group();
      const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 8), pantsMat);
      thighGroup.add(hipBall);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.065, 0.21, 12), pantsMat);
      thigh.position.y = -0.105;
      thighGroup.add(thigh);
      batchStaticMeshes(thighGroup);
      hipPivot.add(thighGroup);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -0.205, 0);

      const lowerLegGroup = new THREE.Group();
      const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), pantsMat);
      lowerLegGroup.add(kneeBall);

      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.054, 0.165, 12), pantsMat);
      calf.position.y = -0.084;
      lowerLegGroup.add(calf);

      // 精緻反摺九分褲管口＋奶白羅紋中筒襪（無縫銜接鞋口，0 斷層！）
      const pantRoll = new THREE.Mesh(new THREE.TorusGeometry(0.053, 0.010, 8, 16), pantsCuffMat);
      pantRoll.rotation.x = Math.PI / 2;
      pantRoll.position.y = -0.164;
      lowerLegGroup.add(pantRoll);

      const crewSock = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.046, 0.048, 12), innerTeeMat);
      crewSock.position.y = -0.186;
      lowerLegGroup.add(crewSock);

      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(0, -0.212, 0.024);

      // 1. 焦糖生膠防滑大底（底緣切齊地面 y=0）
      const gumOutsole = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.078, 6, 14), gumSoleMat);
      gumOutsole.rotation.x = Math.PI / 2;
      gumOutsole.scale.set(1.06, 1.0, 0.18);
      gumOutsole.position.set(0, -0.017, 0.008);
      shoeGroup.add(gumOutsole);

      // 2. 圓潤奶油白復古微厚中底
      const midSole = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.080, 6, 14), soleMat);
      midSole.rotation.x = Math.PI / 2;
      midSole.scale.set(1.08, 1.0, 0.30);
      midSole.position.set(0, -0.004, 0.008);
      shoeGroup.add(midSole);

      // 3. 流線圓頭鞋面主體（告別生硬方塊感！）
      const vampUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.070, 8, 14), shoeMat);
      vampUpper.rotation.x = Math.PI / 2;
      vampUpper.scale.set(1.04, 1.0, 0.66);
      vampUpper.position.set(0, 0.022, 0.006);
      shoeGroup.add(vampUpper);

      // 4. 德訓鞋圓弧麂皮鞋頭拼接片
      const suedeToe = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 12, 8, 0, Math.PI, 0, Math.PI * 0.55),
        suedeTrimMat
      );
      suedeToe.scale.set(1.02, 0.54, 1.05);
      suedeToe.position.set(0, 0.010, 0.044);
      shoeGroup.add(suedeToe);

      // 5. 柔軟包覆鞋領滾邊與後跟撞色小拉片
      const shoeCollar = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.010, 8, 16), soleMat);
      shoeCollar.rotation.x = Math.PI / 2 + 0.08;
      shoeCollar.position.set(0, 0.046, -0.022);
      shoeGroup.add(shoeCollar);

      const heelTab = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.028, 0.014), accentMat);
      heelTab.position.set(0, 0.040, -0.072);
      heelTab.rotation.x = 0.15;
      shoeGroup.add(heelTab);

      // 6. 兩道精緻立體純白橫向鞋帶
      [0.020, 0.042].forEach((lz, lIdx) => {
        const lace = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.042, 4, 8), innerTeeMat);
        lace.rotation.z = Math.PI / 2;
        lace.position.set(0, 0.048 - lIdx * 0.007, lz);
        shoeGroup.add(lace);
      });

      lowerLegGroup.add(shoeGroup);
      batchStaticMeshes(lowerLegGroup);
      kneePivot.add(lowerLegGroup);

      hipPivot.add(kneePivot);
      this.bodyGroup.add(hipPivot);
      return { hip: hipPivot, knee: kneePivot };
    };

    const leftLegPair = makeLeg(-0.102);
    const rightLegPair = makeLeg(0.102);
    this.parts.leftHip = leftLegPair.hip;
    this.parts.leftKnee = leftLegPair.knee;
    this.parts.rightHip = rightLegPair.hip;
    this.parts.rightKnee = rightLegPair.knee;

    // ==================== 軀幹＋立體剪裁針織羅紋下襬＋假兩件內搭白邊（告別游泳圈下襬！） ====================
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.44, 0);

    const hipBase = new THREE.Mesh(new THREE.CylinderGeometry(0.174, 0.164, 0.11, 14), pantsMat);
    hipBase.scale.set(1.05, 1, 0.85);
    hipBase.position.y = 0.038;
    torsoGroup.add(hipBase);

    // 上半身圓潤胸廓＋自然順修微傘狀下擺剪裁
    const upperChest = new THREE.Mesh(new THREE.CapsuleGeometry(0.180, 0.19, 10, 16), shirtMat);
    upperChest.scale.set(1.06, 1.0, 0.86);
    upperChest.position.y = 0.275;
    torsoGroup.add(upperChest);

    const lowerDrape = new THREE.Mesh(new THREE.CylinderGeometry(0.180, 0.188, 0.145, 18), shirtMat);
    lowerDrape.scale.set(1.06, 1.0, 0.87);
    lowerDrape.position.y = 0.165;
    torsoGroup.add(lowerDrape);

    // 同色系深一階針織收口羅紋衣擺＋俐落微露奶油白內搭衣緣
    const ribHem = new THREE.Mesh(new THREE.CylinderGeometry(0.189, 0.185, 0.032, 18), shirtRibMat);
    ribHem.scale.set(1.06, 1.0, 0.87);
    ribHem.position.y = 0.084;
    torsoGroup.add(ribHem);

    const layeredTeeHem = new THREE.Mesh(new THREE.CylinderGeometry(0.184, 0.186, 0.018, 18), innerTeeMat);
    layeredTeeHem.scale.set(1.05, 1.0, 0.86);
    layeredTeeHem.position.y = 0.063;
    torsoGroup.add(layeredTeeHem);

    // 關鍵連肩鎖骨／斜方肌圓潤橫樑：由左肩 (-0.21) 橫貫至右肩 (+0.21)，與雙臂球型關節同心深嵌，100% 連體無縫！
    const shoulderYoke = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.235, 8, 12), shirtMat);
    shoulderYoke.rotation.z = Math.PI / 2;
    shoulderYoke.scale.set(1.0, 1.0, 0.94);
    shoulderYoke.position.set(0, 0.395, 0);
    torsoGroup.add(shoulderYoke);

    // 雙層穿搭背心／內搭細節（提升角色服飾差異感）
    if (preset.vestColor) {
      const innerMat = getToonLitMat(preset.vestColor, 0.14);
      const chestPanel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.024), innerMat);
      chestPanel.position.set(0, 0.30, 0.154);
      torsoGroup.add(chestPanel);
    }

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.072, 0.12, 10), skinMat);
    neck.position.y = 0.475;
    torsoGroup.add(neck);

    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.082, 0.014), innerTeeMat);
    badge.position.set(0.076, 0.295, 0.162);
    torsoGroup.add(badge);
    const badgeStripe = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.020, 0.016), accentMat);
    badgeStripe.position.set(0.076, 0.324, 0.163);
    torsoGroup.add(badgeStripe);

    if (preset.accessory === 'collar' || preset.accessory === 'hairBow' || preset.accessory === 'headband') {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.024, 8, 16), innerTeeMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.448;
      torsoGroup.add(collar);
    } else if (preset.accessory === 'scarf') {
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.042, 8, 16), accentMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 0.45;
      torsoGroup.add(scarf);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.19, 0.034), accentMat);
      tail.position.set(0.068, 0.32, 0.156);
      tail.rotation.z = -0.15;
      torsoGroup.add(tail);
    } else if (preset.accessory === 'tie') {
      const collarV = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.020, 8, 16), innerTeeMat);
      collarV.rotation.x = Math.PI / 2;
      collarV.position.y = 0.448;
      torsoGroup.add(collarV);
      const tie = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.20, 4), accentMat);
      tie.rotation.x = Math.PI;
      tie.position.set(0, 0.31, 0.166);
      torsoGroup.add(tie);
    } else if (preset.accessory === 'apronCap') {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.028), hatMat);
      apron.position.set(0, 0.20, 0.160);
      torsoGroup.add(apron);
      [-0.082, 0.082].forEach((sx) => {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.15, 0.024), hatMat);
        strap.position.set(sx, 0.39, 0.138);
        torsoGroup.add(strap);
      });
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.085, 0.020), hatTrimMat);
      pocket.position.set(0, 0.145, 0.176);
      torsoGroup.add(pocket);
    } else {
      for (let b = 0; b < 3; b += 1) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), innerTeeMat);
        btn.position.set(0, 0.34 - b * 0.075, 0.164);
        torsoGroup.add(btn);
      }
    }

    batchStaticMeshes(torsoGroup);
    this.bodyGroup.add(torsoGroup);
    this.parts.torso = torsoGroup;

    // ==================== 無縫球窩關節手臂＋精緻束口羅紋袖口＋立體拇指小手 ====================
    const makeArm = (x, isRight) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.835, 0);

      const armStatic = new THREE.Group();
      const offX = isRight ? 0.012 : -0.012;
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), shirtMat);
      armStatic.add(shoulder);

      // 順修微收錐形針織長袖
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.052, 0.195, 14), shirtMat);
      sleeve.position.set(offX, -0.118, 0);
      armStatic.add(sleeve);

      // 同色系羅紋束口袖＋微露奶油白襯衫內袖邊
      const ribCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.048, 0.032, 14), shirtRibMat);
      ribCuff.position.set(offX * 1.1, -0.228, 0);
      armStatic.add(ribCuff);

      const innerCuff = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0075, 6, 14), innerTeeMat);
      innerCuff.rotation.x = Math.PI / 2;
      innerCuff.position.set(offX * 1.15, -0.246, 0);
      armStatic.add(innerCuff);

      // 圓潤立體連指小手掌＋可愛小拇指
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.049, 12, 10), skinMat);
      hand.scale.set(0.92, 1.08, 0.82);
      hand.position.set(offX * 1.15, -0.292, 0.008);
      armStatic.add(hand);

      const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 8), skinMat);
      thumb.scale.set(0.85, 1.15, 0.85);
      thumb.position.set(offX * 1.15 + (isRight ? -0.034 : 0.034), -0.280, 0.026);
      thumb.rotation.z = isRight ? 0.45 : -0.45;
      armStatic.add(thumb);

      batchStaticMeshes(armStatic);
      pivot.add(armStatic);

      if (isRight) {
        this.coffeePivot = new THREE.Group();
        this.coffeePivot.userData.skipBatch = true;
        this.coffeePivot.position.set(0.014, -0.305, 0.055);
        this.coffeeCup = createCoffeeCupMesh();
        this.coffeeCup.position.set(0, -0.055, 0.035);
        this.coffeeCup.visible = false;
        this.coffeePivot.add(this.coffeeCup);
        pivot.add(this.coffeePivot);

        if (this.npcType === 'intern') {
          this.wateringPivot = new THREE.Group();
          this.wateringPivot.userData.skipBatch = true;
          this.wateringPivot.position.set(0.014, -0.305, 0.06);
          this.wateringCan = createWateringCanMesh();
          this.wateringCan.position.set(0, -0.07, 0.02);
          this.wateringCan.visible = false;
          this.wateringPivot.add(this.wateringCan);
          pivot.add(this.wateringPivot);
        }
      } else {
        this.snackPivot = new THREE.Group();
        this.snackPivot.userData.skipBatch = true;
        this.snackPivot.position.set(-0.014, -0.305, 0.065);
        this.snackPlate = createSnackPlateMesh();
        this.snackPlate.position.set(0, 0.0, 0.045);
        this.snackPlate.visible = false;
        this.snackPivot.add(this.snackPlate);
        pivot.add(this.snackPivot);
      }

      this.bodyGroup.add(pivot);
      return pivot;
    };
    this.parts.leftArm = makeArm(-0.192, false);
    this.parts.rightArm = makeArm(0.192, true);

    // ==================== 細緻雙色挑染髮絲＋溫潤靈動新眼睛＋工讀生帽下自然短髮 ====================
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.20, 0);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.268, 22, 18), skinMat);
    head.scale.set(1.04, 0.97, 1.0);
    headGroup.add(head);

    const faceTex = getFaceOverlayTexture(preset.eyeStyle || 'gentle', isFemaleStyle);
    const facePatch = new THREE.Mesh(
      new THREE.SphereGeometry(0.272, 22, 16, Math.PI * 0.5 - 0.80, 1.60, 0.90, 1.34),
      new THREE.MeshBasicMaterial({
        map: faceTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      })
    );
    facePatch.scale.set(1.04, 0.97, 1.0);
    facePatch.userData.skipBatch = true;
    headGroup.add(facePatch);

    // 小巧精緻微凸小鼻珠（不搶戲、不遮豆豆眼）
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), skinMat);
    nose.scale.set(1.1, 0.82, 0.65);
    nose.position.set(0, -0.020, 0.271);
    headGroup.add(nose);

    [-0.28, 0.28].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), skinMat);
      ear.scale.set(0.68, 1.0, 0.85);
      ear.position.set(ex, -0.018, 0.01);
      headGroup.add(ear);
    });

    const hGeos = getSharedHairGeometries();
    const wearsBeret = preset.accessory === 'beret';
    const wearsHeadphones = preset.accessory === 'headphones';

    // 共用「立體花瓣皺褶大腸髮圈（Scrunchie）」建構輔助（讓所有戴髮圈的丸子頭／雙丸子／高馬尾精緻度大升級！）
    const buildPlushScrunchie = (radius = 0.076, tube = 0.022, mat = accentMat) => {
      const sg = new THREE.Group();
      const core = new THREE.Mesh(new THREE.TorusGeometry(radius, tube * 0.78, 8, 18), mat);
      sg.add(core);
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 2;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(tube * 1.12, 8, 8), mat);
        puff.scale.set(1.15, 0.88, 0.92);
        puff.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
        puff.rotation.z = a;
        sg.add(puff);
      }
      return sg;
    };

    // 共用「立體男生後腦勺漸層剪裁」建構輔助（髮束半徑 > 髮殼 0.303，立體飽滿絕不扁平！）
    const addSculptedMaleBackHair = (includeCrownWhorl = true) => {
      if (includeCrownWhorl && !wearsHeadphones) {
        // 1. 頭頂髮旋蓬鬆立體抓髮層
        [-0.72, -0.36, 0, 0.36, 0.72].forEach((ang, idx) => {
          const tuft = new THREE.Mesh(hGeos.maleCrownTuft, hairMat);
          tuft.rotation.order = 'YXZ';
          tuft.position.set(Math.sin(ang) * 0.145, 0.278 - (idx % 2) * 0.008, -0.075 - Math.cos(ang) * 0.145);
          tuft.rotation.set(-0.38, Math.PI - ang, (idx - 2) * 0.05);
          headGroup.add(tuft);
        });
      }
      // 2. 後腦枕骨飽滿立體層次髮束（突出髮殼表面塑造自然男頭圓弧線條！）
      [-1.08, -0.82, -0.56, -0.28, 0, 0.28, 0.56, 0.82, 1.08].forEach((ang, idx) => {
        const upper = new THREE.Mesh(hGeos.maleBackUpper, hairMat);
        upper.rotation.order = 'YXZ';
        upper.position.set(Math.sin(ang) * 0.296, 0.186 - (idx % 2) * 0.010, -Math.cos(ang) * 0.294 - 0.006);
        upper.rotation.set(-0.15, Math.PI - ang, (idx % 2 === 0 ? 1 : -1) * 0.05);
        headGroup.add(upper);
      });
      // 3. 中段斜切銜接漸層髮束
      [-0.90, -0.60, -0.30, 0, 0.30, 0.60, 0.90].forEach((ang, idx) => {
        const mid = new THREE.Mesh(hGeos.maleBackMid, hairMat);
        mid.rotation.order = 'YXZ';
        mid.position.set(Math.sin(ang) * 0.288, 0.106 + (idx % 2) * 0.006, -Math.cos(ang) * 0.288 - 0.006);
        mid.rotation.set(-0.11, Math.PI - ang, 0);
        headGroup.add(mid);
      });
      // 4. 後頸俐落收尖層次髮尾
      [-0.58, -0.29, 0, 0.29, 0.58].forEach((ang) => {
        const nape = new THREE.Mesh(hGeos.maleNapeFeather, hairMat);
        nape.rotation.order = 'YXZ';
        nape.position.set(Math.sin(ang) * 0.268, 0.032, -Math.cos(ang) * 0.274 - 0.004);
        nape.rotation.set(-0.06, Math.PI - ang, 0);
        headGroup.add(nape);
      });
    };

    if (preset.accessory === 'apronCap') {
      // ===== 工讀生阿凱專屬：文創雙色拼接六片式棒球帽（松綠帽冠＋暖卡其彎帽舌＋立體男髮後腦勺！） =====
      const capBillMat = getToonLitMat(0xCFA577, 0.14);
      const capSeamMat = getToonLitMat(0x21523C, 0.10);

      const underBackHair = new THREE.Mesh(
        new THREE.SphereGeometry(0.282, 24, 12, Math.PI * 0.96, Math.PI * 1.08, Math.PI * 0.40, Math.PI * 0.30),
        hairMat
      );
      underBackHair.scale.set(1.05, 0.98, 1.04);
      underBackHair.position.set(0, 0.016, -0.006);
      headGroup.add(underBackHair);

      // 帽後露出自然立體男生漸層後髮（不再扁平！）
      [-0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78].forEach((ang, idx) => {
        const mid = new THREE.Mesh(hGeos.maleBackMid, hairMat);
        mid.rotation.order = 'YXZ';
        mid.scale.set(0.95, 0.82, 0.95);
        mid.position.set(Math.sin(ang) * 0.282, 0.102 - (idx % 2) * 0.005, -Math.cos(ang) * 0.284 - 0.005);
        mid.rotation.set(-0.10, Math.PI - ang, 0);
        headGroup.add(mid);
      });
      [-0.50, -0.25, 0, 0.25, 0.50].forEach((ang) => {
        const lock = new THREE.Mesh(hGeos.maleNapeFeather, hairMat);
        lock.rotation.order = 'YXZ';
        lock.position.set(Math.sin(ang) * 0.265, 0.028, -Math.cos(ang) * 0.270);
        lock.rotation.set(-0.06, Math.PI - ang, 0);
        headGroup.add(lock);
      });

      // 兩側耳前清爽男鬢角與帽舌下自然微露碎瀏海
      [-1, 1].forEach((side) => {
        const sideburn = new THREE.Mesh(hGeos.shortSideburn, hairMat);
        sideburn.rotation.order = 'YXZ';
        sideburn.scale.set(0.92, 0.86, 0.90);
        sideburn.position.set(side * 0.258, 0.108, 0.088);
        sideburn.rotation.set(-0.04, side * 1.18, 0);
        headGroup.add(sideburn);
      });
      [-0.082, 0.0, 0.082].forEach((fx, idx) => {
        const peekBang = new THREE.Mesh(hGeos.bangWispy, hairMat);
        peekBang.rotation.order = 'YXZ';
        peekBang.scale.set(0.86, 0.46, 0.72);
        peekBang.position.set(fx, 0.108, 0.246);
        peekBang.rotation.set(0.04, fx * 1.25, 0.12 - idx * 0.12);
        headGroup.add(peekBang);
      });

      // 貼合頭型的流線六片式棒球帽冠（移除突兀粗白圈，改為精緻車線與後調節釦帶！）
      const capGroup = new THREE.Group();
      capGroup.position.set(0, 0.032, -0.004);
      capGroup.rotation.x = -0.04;

      const capCrown = new THREE.Mesh(
        new THREE.SphereGeometry(0.289, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.46),
        hatMat
      );
      capCrown.scale.set(1.035, 1.00, 1.045);
      capGroup.add(capCrown);

      // 六片式帽冠立體車縫細壓線
      [0, Math.PI / 3, (Math.PI * 2) / 3].forEach((ry) => {
        const seam = new THREE.Mesh(
          new THREE.TorusGeometry(0.291, 0.0038, 6, 24, Math.PI * 0.88),
          capSeamMat
        );
        seam.rotation.y = ry;
        seam.rotation.z = Math.PI * 0.06;
        seam.scale.set(1.035, 1.00, 1.045);
        capGroup.add(seam);
      });

      // 正面極簡文創奶油織標小布章
      const patch = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.042, 0.014), hatTrimMat);
      patch.position.set(0, 0.168, 0.264);
      patch.rotation.x = -0.36;
      capGroup.add(patch);

      // 頂部同色包布小帽釦
      const capBtn = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 8), capBillMat);
      capBtn.scale.set(1, 0.55, 1);
      capBtn.position.set(0, 0.292, 0);
      capGroup.add(capBtn);

      // 背後精緻皮革調節帶與金屬小方釦
      const backStrap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.016), capBillMat);
      backStrap.position.set(0, 0.098, -0.288);
      capGroup.add(backStrap);

      // 弧形立體暖卡其棒球彎帽舌（向前自然延伸彎折，帥氣俐落！）
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.248, 0.268, 0.020, 26, 1, false, -Math.PI * 0.36, Math.PI * 0.72),
        capBillMat
      );
      visor.scale.set(0.96, 1.0, 1.18);
      visor.position.set(0, 0.106, 0.128);
      visor.rotation.x = 0.16;
      capGroup.add(visor);

      headGroup.add(capGroup);
    } else {
      // ===== 精品沙龍級柔順立體髮型（貝雷帽 360° 上緣＋後腦鬢邊全包覆零露白，同時正面臉蛋 100% 清爽不遮眼！） =====
      if (wearsBeret) {
        // 1. 額頭上緣至帽內 360° 環繞髮圈層（下緣停在 y ≈ 0.118 絕不遮臉，上緣收於 y ≈ 0.270 深入貝雷帽內不穿頂！）
        const beretUpperCrown = new THREE.Mesh(
          new THREE.SphereGeometry(0.287, 26, 14, 0, Math.PI * 2, Math.PI * 0.18, Math.PI * 0.23),
          hairMat
        );
        beretUpperCrown.scale.set(1.06, 1.01, 1.05);
        beretUpperCrown.position.set(0, 0.030, -0.006);
        headGroup.add(beretUpperCrown);

        // 2. 後腦與雙耳上方太陽穴包覆髮殼（phi 延伸至耳前 z ≈ +0.088，徹底消除帽緣兩側與後腦露白禿塊！）
        const beretBackShell = new THREE.Mesh(
          new THREE.SphereGeometry(0.289, 26, 14, Math.PI * 0.90, Math.PI * 1.20, Math.PI * 0.22, Math.PI * 0.46),
          hairMat
        );
        beretBackShell.scale.set(1.06, 0.99, 1.05);
        beretBackShell.position.set(0, 0.022, -0.008);
        headGroup.add(beretBackShell);
      } else {
        const topCrown = new THREE.Mesh(
          new THREE.SphereGeometry(0.287, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.41),
          hairMat
        );
        topCrown.scale.set(1.06, 1.04, 1.05);
        topCrown.position.set(0, 0.034, -0.006);
        headGroup.add(topCrown);

        const backSkullShell = new THREE.Mesh(
          new THREE.SphereGeometry(0.289, 26, 14, Math.PI * 0.92, Math.PI * 1.16, Math.PI * 0.25, Math.PI * 0.43),
          hairMat
        );
        backSkullShell.scale.set(1.06, 0.99, 1.05);
        backSkullShell.position.set(0, 0.022, -0.008);
        headGroup.add(backSkullShell);

        // 保留頭頂蓬鬆自然分線立體髮流束（包含戴髮箍角色，讓髮箍前後秀髮皆豐盈飽滿！）
        if (!wearsHeadphones) {
          [
            [-0.028, 0.288, 0.018, -0.20, -1.16, 0],
            [0.036, 0.286, 0.018, -0.20, 1.16, 0],
            [-0.055, 0.278, -0.042, -0.22, -1.84, 0],
            [0.055, 0.276, -0.042, -0.22, 1.84, 0],
          ].forEach(([cx0, cy0, cz0, rx, ry, rz]) => {
            const sweep = new THREE.Mesh(hGeos.crownSweep, hairMat);
            sweep.rotation.order = 'YXZ';
            sweep.position.set(cx0, cy0, cz0);
            sweep.rotation.set(rx, ry, rz);
            headGroup.add(sweep);
          });
        }
      }

      // 3. 豐盈柔順前額瀏海（戴貝雷帽時髮根緊密銜接帽緣內側，兩側過渡柔順自然！）
      const bangYOffset = wearsBeret ? -0.016 : 0;
      const bangScaleY = wearsBeret ? 0.78 : 0.84;
      if (preset.hairStyle === 'parted') {
        const partedLocks = [
          [-0.224, 0.204, 0.156, hGeos.bangSide, 0.04, -0.88, -0.12],
          [-0.160, 0.226, 0.190, hGeos.bangSide, 0.04, -0.58, -0.18],
          [-0.082, 0.244, 0.224, hGeos.bangMain, 0.04, -0.28, -0.24],
          [0.008, 0.248, 0.236, hGeos.bangMain, 0.04, 0.02, -0.26],
          [0.095, 0.242, 0.220, hGeos.bangWispy, 0.04, 0.34, 0.18],
          [0.162, 0.224, 0.190, hGeos.bangSide, 0.05, 0.60, 0.20],
          [0.224, 0.204, 0.156, hGeos.bangSide, 0.04, 0.88, 0.12],
        ];
        partedLocks.forEach(([bx, by, bz, geo, rx, ry, rz]) => {
          const lock = new THREE.Mesh(geo, hairMat);
          lock.rotation.order = 'YXZ';
          lock.scale.set(1.04, bangScaleY, 1.0);
          lock.position.set(bx, by + bangYOffset, bz);
          lock.rotation.set(rx, ry, rz);
          headGroup.add(lock);
        });
      } else {
        const airyBangs = [
          [-0.226, 0.202, 0.154, hGeos.bangSide, 0.04, -0.88, -0.08],
          [-0.168, 0.224, 0.188, hGeos.bangSide, 0.04, -0.60, -0.10],
          [-0.100, 0.242, 0.222, hGeos.bangMain, 0.04, -0.32, -0.08],
          [-0.032, 0.248, 0.236, hGeos.bangMain, 0.04, -0.08, -0.05],
          [0.034, 0.248, 0.236, hGeos.bangMain, 0.04, 0.08, -0.06],
          [0.102, 0.242, 0.222, hGeos.bangMain, 0.04, 0.32, 0.08],
          [0.168, 0.224, 0.188, hGeos.bangSide, 0.04, 0.60, 0.10],
          [0.226, 0.202, 0.154, hGeos.bangSide, 0.04, 0.88, 0.08],
        ];
        airyBangs.forEach(([bx, by, bz, geo, rx, ry, rz]) => {
          const lock = new THREE.Mesh(geo, hairMat);
          lock.rotation.order = 'YXZ';
          lock.scale.set(1.05, bangScaleY, 1.0);
          lock.position.set(bx, by + bangYOffset, bz);
          lock.rotation.set(rx, ry, rz);
          headGroup.add(lock);
        });
      }

      // 4. 兩側臉頰柔順修臉鬢髮束（加厚加順，戴帽女生耳前與臉側曲線柔美不突兀！）
      [-1, 1].forEach((side) => {
        const tendril = new THREE.Mesh(isFemaleStyle ? hGeos.sideTendril : hGeos.shortSideburn, hairMat);
        tendril.rotation.order = 'YXZ';
        tendril.position.set(side * 0.262, wearsBeret ? 0.156 : 0.152, 0.102);
        tendril.rotation.set(-0.04, side * 1.12, 0);
        headGroup.add(tendril);

        if (wearsBeret) {
          // 戴帽女生耳際與耳後雙束柔順內彎側髮，讓前鬢角與後髮自然過渡無斷層！
          [1.26, 1.46].forEach((absAng, sIdx) => {
            const ang = side * absAng;
            const rad = 0.275;
            const earBackLock = new THREE.Mesh(hGeos.bobCurl, hairMat);
            earBackLock.rotation.order = 'YXZ';
            earBackLock.scale.set(0.86, 0.84 - sIdx * 0.06, 0.88);
            earBackLock.position.set(Math.sin(ang) * rad * 1.04, 0.150 - sIdx * 0.006, -Math.cos(ang) * rad - 0.004);
            earBackLock.rotation.set(-0.06, Math.PI - ang, 0);
            headGroup.add(earBackLock);
          });
        }
      });

      // 5. 各角色專屬沙龍級後髮剪影
      if (preset.hairStyle === 'bob') {
        const bobAngles = [-1.14, -0.98, -0.82, -0.66, -0.50, -0.34, -0.18, 0, 0.18, 0.34, 0.50, 0.66, 0.82, 0.98, 1.14];
        bobAngles.forEach((ang, idx) => {
          const rad = 0.274;
          const lock = new THREE.Mesh(hGeos.bobCurl, hairMat);
          lock.rotation.order = 'YXZ';
          lock.position.set(
            Math.sin(ang) * rad * 1.05,
            (wearsBeret ? 0.148 : 0.142) - (idx % 2) * 0.005,
            -Math.cos(ang) * rad - 0.006
          );
          lock.rotation.set(-0.07, Math.PI - ang, 0);
          headGroup.add(lock);
        });
      } else if (preset.hairStyle === 'twinBun') {
        // 雙花苞丸子頭＋後腦柔順收攏髮流＋蓬鬆大腸髮圈
        [-0.84, -0.56, -0.28, 0, 0.28, 0.56, 0.84].forEach((ang) => {
          const backSweep = new THREE.Mesh(hGeos.shortLayer, hairMat);
          backSweep.rotation.order = 'YXZ';
          backSweep.scale.set(0.95, 0.85, 0.92);
          backSweep.position.set(Math.sin(ang) * 0.286, 0.145, -Math.cos(ang) * 0.286);
          backSweep.rotation.set(-0.08, Math.PI - ang, 0);
          headGroup.add(backSweep);
        });
        [-0.55, -0.28, 0, 0.28, 0.55].forEach((ang) => {
          const nape = new THREE.Mesh(hGeos.maleNapeFeather, hairMat);
          nape.rotation.order = 'YXZ';
          nape.position.set(Math.sin(ang) * 0.266, 0.030, -Math.cos(ang) * 0.272);
          nape.rotation.set(-0.06, Math.PI - ang, 0);
          headGroup.add(nape);
        });
        [-0.208, 0.208].forEach((bx) => {
          const bunGroup = new THREE.Group();
          bunGroup.position.set(bx, 0.246, -0.125);
          bunGroup.rotation.set(0.42, bx > 0 ? 0.46 : -0.46, 0);

          const bunCore = new THREE.Mesh(new THREE.SphereGeometry(0.104, 18, 14), hairMat);
          bunCore.scale.set(1.08, 1.04, 0.95);
          bunCore.position.z = -0.022;
          bunGroup.add(bunCore);

          for (let p = 0; p < 5; p += 1) {
            const pa = (p / 5) * Math.PI * 2;
            const twist = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), hairMat);
            twist.scale.set(1.25, 0.82, 0.85);
            twist.position.set(Math.cos(pa) * 0.052, Math.sin(pa) * 0.052, -0.028);
            twist.rotation.z = pa + 0.5;
            bunGroup.add(twist);
          }

          const scrunchie = buildPlushScrunchie(0.078, 0.020, accentMat);
          scrunchie.position.z = 0.018;
          bunGroup.add(scrunchie);
          headGroup.add(bunGroup);
        });
      } else if (preset.hairStyle === 'bun') {
        // 韓系立體花苞盤髮＋後腦柔順髮流＋蓬鬆大腸髮圈
        [-0.88, -0.58, -0.29, 0, 0.29, 0.58, 0.88].forEach((ang) => {
          const backSweep = new THREE.Mesh(hGeos.shortLayer, hairMat);
          backSweep.rotation.order = 'YXZ';
          backSweep.scale.set(0.95, 0.86, 0.92);
          backSweep.position.set(Math.sin(ang) * 0.286, 0.138, -Math.cos(ang) * 0.286);
          backSweep.rotation.set(-0.08, Math.PI - ang, 0);
          headGroup.add(backSweep);
        });
        [-0.60, -0.30, 0, 0.30, 0.60].forEach((ang) => {
          const nape = new THREE.Mesh(hGeos.maleNapeFeather, hairMat);
          nape.rotation.order = 'YXZ';
          nape.position.set(Math.sin(ang) * 0.266, 0.030, -Math.cos(ang) * 0.272);
          nape.rotation.set(-0.06, Math.PI - ang, 0);
          headGroup.add(nape);
        });
        if (wearsBeret) {
          // 戴貝雷帽女生專屬：法式柔順低花苞髮髻＋精緻髮圈，緊貼帽緣下方優雅不禿頭！
          const lowBunGroup = new THREE.Group();
          lowBunGroup.position.set(0, 0.068, -0.286);
          lowBunGroup.rotation.x = 0.16;

          const lowBun = new THREE.Mesh(new THREE.SphereGeometry(0.106, 18, 14), hairMat);
          lowBun.scale.set(1.14, 0.94, 0.98);
          lowBun.position.z = -0.022;
          lowBunGroup.add(lowBun);

          const lowScrunchie = buildPlushScrunchie(0.080, 0.019, accentMat);
          lowScrunchie.position.z = 0.018;
          lowBunGroup.add(lowScrunchie);
          headGroup.add(lowBunGroup);
        } else {
          const bunGroup = new THREE.Group();
          bunGroup.position.set(0, 0.236, -0.218);
          bunGroup.rotation.x = 0.68;

          const bun = new THREE.Mesh(new THREE.SphereGeometry(0.122, 20, 16), hairMat);
          bun.scale.set(1.08, 1.06, 0.96);
          bun.position.z = -0.028;
          bunGroup.add(bun);

          for (let p = 0; p < 6; p += 1) {
            const pa = (p / 6) * Math.PI * 2;
            const petal = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), hairMat);
            petal.scale.set(1.28, 0.82, 0.85);
            petal.position.set(Math.cos(pa) * 0.062, Math.sin(pa) * 0.062, -0.034);
            petal.rotation.z = pa + 0.45;
            bunGroup.add(petal);
          }

          const scrunchie = buildPlushScrunchie(0.092, 0.022, accentMat);
          scrunchie.position.z = 0.020;
          bunGroup.add(scrunchie);
          headGroup.add(bunGroup);
        }
      } else if (preset.hairStyle === 'ponytail') {
        // 俏麗蓬鬆高馬尾＋立體花瓣大腸髮圈＋多束躍動髮尾
        [-0.88, -0.58, -0.29, 0, 0.29, 0.58, 0.88].forEach((ang) => {
          const backSweep = new THREE.Mesh(hGeos.shortLayer, hairMat);
          backSweep.rotation.order = 'YXZ';
          backSweep.scale.set(0.95, 0.86, 0.92);
          backSweep.position.set(Math.sin(ang) * 0.286, 0.142, -Math.cos(ang) * 0.286);
          backSweep.rotation.set(-0.08, Math.PI - ang, 0);
          headGroup.add(backSweep);
        });
        [-0.62, -0.32, 0, 0.32, 0.62].forEach((ang) => {
          const nape = new THREE.Mesh(hGeos.maleNapeFeather, hairMat);
          nape.rotation.order = 'YXZ';
          nape.position.set(Math.sin(ang) * 0.266, 0.030, -Math.cos(ang) * 0.272);
          nape.rotation.set(-0.06, Math.PI - ang, 0);
          headGroup.add(nape);
        });

        const scrunchie = buildPlushScrunchie(0.064, 0.022, accentMat);
        scrunchie.position.set(0, 0.214, -0.244);
        scrunchie.rotation.x = 0.66;
        headGroup.add(scrunchie);

        const tailMain = new THREE.Mesh(hGeos.ponytailMain, hairMat);
        tailMain.rotation.order = 'YXZ';
        tailMain.position.set(0, 0.222, -0.262);
        tailMain.rotation.set(-0.52, Math.PI, 0);
        headGroup.add(tailMain);

        [-1, 1].forEach((s) => {
          const plume = new THREE.Mesh(hGeos.ponytailPlume, hairMat);
          plume.rotation.order = 'YXZ';
          plume.position.set(s * 0.034, 0.210, -0.258);
          plume.rotation.set(-0.44, Math.PI - s * 0.26, s * -0.14);
          headGroup.add(plume);
        });
      } else if (preset.hairStyle === 'fluffy') {
        const waveRing = [-1.02, -0.76, -0.50, -0.24, 0, 0.24, 0.50, 0.76, 1.02];
        waveRing.forEach((ang, idx) => {
          const wLock = new THREE.Mesh(hGeos.waveLock, hairMat);
          wLock.rotation.order = 'YXZ';
          wLock.position.set(Math.sin(ang) * 0.292, 0.168 + (idx % 2) * 0.014, -Math.cos(ang) * 0.292);
          wLock.rotation.set(-0.14, Math.PI - ang, (idx % 2 === 0 ? 1 : -1) * 0.07);
          headGroup.add(wLock);
        });
        [-0.64, -0.32, 0, 0.32, 0.64].forEach((ang) => {
          const lowerWave = new THREE.Mesh(hGeos.maleNapeFeather, hairMat);
          lowerWave.rotation.order = 'YXZ';
          lowerWave.position.set(Math.sin(ang) * 0.272, 0.042, -Math.cos(ang) * 0.276);
          lowerWave.rotation.set(-0.08, Math.PI - ang, 0);
          headGroup.add(lowerWave);
        });
        if (!wearsHeadphones) {
          [-0.46, 0, 0.46].forEach((ang, idx) => {
            const topWave = new THREE.Mesh(hGeos.waveLock, hairMat);
            topWave.rotation.order = 'YXZ';
            topWave.scale.set(0.94, 0.86, 0.92);
            topWave.position.set(Math.sin(ang) * 0.19, 0.256, -Math.cos(ang) * 0.20);
            topWave.rotation.set(-0.32, Math.PI - ang, (idx - 1) * 0.10);
            headGroup.add(topWave);
          });
        }
      } else {
        // 男生短髮（short）與油頭七三分（parted）：皆套用立體飽滿三段漸層男頭後腦勺！
        addSculptedMaleBackHair(true);
      }
    }

    // ==================== 頭部配件（精準貼合頭型、美型立體零破圖！） ====================
    if (preset.accessory === 'glasses' || preset.accessory === 'roundGlasses') {
      const gMat = getToonLitMat(preset.accessory === 'roundGlasses' ? 0x7A4F30 : 0x333942, 0.12);
      [-0.082, 0.082].forEach((gx) => {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.0082, 8, 18), gMat);
        rim.position.set(gx, 0.010, 0.277);
        headGroup.add(rim);
      });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.050, 0.009, 0.012), gMat);
      bridge.position.set(0, 0.015, 0.277);
      headGroup.add(bridge);
    } else if (preset.accessory === 'beret') {
      // 法式柔軟貼頭羊毛貝雷帽：微傾服貼包覆秀髮（0% 露頭皮禿塊、0% 穿頂！）
      const beretGroup = new THREE.Group();
      beretGroup.position.set(0.012, 0.208, -0.012);
      beretGroup.rotation.set(-0.06, 0, -0.075);

      const bandHex = new THREE.Color(preset.hatColor || preset.accent).multiplyScalar(0.76).getHex();
      const snugBand = new THREE.Mesh(
        new THREE.TorusGeometry(0.282, 0.022, 10, 28),
        getToonLitMat(bandHex, 0.10)
      );
      snugBand.rotation.x = Math.PI / 2;
      snugBand.scale.set(1.04, 1.03, 1.0);
      snugBand.position.y = -0.042;
      beretGroup.add(snugBand);

      const beretCrown = new THREE.Mesh(new THREE.SphereGeometry(0.302, 28, 20), hatMat);
      beretCrown.scale.set(1.12, 0.48, 1.11);
      beretCrown.position.set(0.010, 0.022, 0);
      beretGroup.add(beretCrown);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.042, 8), accentMat);
      stem.position.set(0.014, 0.168, 0);
      beretGroup.add(stem);

      headGroup.add(beretGroup);
    } else if (preset.accessory === 'headband') {
      // 法式寬版扭結布藝髮箍（服貼立體絲絨箍身＋頂部俏麗立體蝴蝶扭結！）
      const hbGroup = new THREE.Group();
      hbGroup.position.set(0, 0.032, 0.014);
      hbGroup.rotation.set(-0.12, 0, 0);

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.304, 0.024, 10, 28, Math.PI * 0.94), hatMat);
      band.rotation.z = Math.PI * 0.03;
      band.scale.set(1.0, 1.0, 1.48);
      hbGroup.add(band);

      const knotGroup = new THREE.Group();
      knotGroup.position.set(0.056, 0.318, 0.004);
      knotGroup.rotation.z = -0.18;

      const topKnot = new THREE.Mesh(new THREE.SphereGeometry(0.030, 10, 10), hatMat);
      topKnot.scale.set(1.12, 0.92, 1.18);
      knotGroup.add(topKnot);

      [-1, 1].forEach((s) => {
        const fold = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), hatMat);
        fold.scale.set(1.38, 0.84, 1.05);
        fold.position.set(s * 0.042, 0.004, 0);
        fold.rotation.z = s * -0.24;
        knotGroup.add(fold);
      });
      hbGroup.add(knotGroup);

      headGroup.add(hbGroup);
    } else if (preset.accessory === 'hairBow') {
      const bowGroup = new THREE.Group();
      bowGroup.position.set(-0.236, 0.214, 0.142);
      bowGroup.rotation.set(0.18, -0.58, 0.28);

      const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), hatMat);
      bowGroup.add(bowKnot);
      [-1, 1].forEach((s) => {
        const loop = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), hatMat);
        loop.scale.set(1.22, 0.82, 0.48);
        loop.position.set(s * 0.044, 0.006, 0);
        loop.rotation.z = s * -0.18;
        bowGroup.add(loop);

        const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.034, 4, 8), hatMat);
        tail.position.set(s * 0.024, -0.036, -0.004);
        tail.rotation.z = s * 0.36;
        bowGroup.add(tail);
      });
      headGroup.add(bowGroup);
    } else if (preset.accessory === 'headphones') {
      const hpMat = getToonLitMat(0x2A3644, 0.12);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.316, 0.021, 8, 22, Math.PI), hpMat);
      band.position.y = 0.036;
      headGroup.add(band);
      [-0.312, 0.312].forEach((ex) => {
        const earCup = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.052, 12), accentMat);
        earCup.rotation.z = Math.PI / 2;
        earCup.position.set(ex, 0.005, 0.01);
        headGroup.add(earCup);
      });
    }

    batchStaticMeshes(headGroup);
    this.bodyGroup.add(headGroup);
    this.parts.head = headGroup;

    const interactType = this.npcType === 'receptionist'
      ? 'receptionDesk'
      : this.npcType === 'intern'
        ? 'internNpc'
        : this.npcType === 'staffNpc'
          ? 'staffNpc'
          : 'player';

    const interactLabel = this.customInteractLabel || (
      this.npcType === 'receptionist'
        ? '與櫃檯行政小琳預約諮詢 📅'
        : this.npcType === 'intern'
          ? '查看工讀生阿凱執勤狀態 🧑‍🔧'
          : '點擊向同事打招呼 / 敲肩提醒 👋'
    );

    const hitProxy = new THREE.Mesh(getSharedHitProxyGeo(), getSharedHitProxyMat());
    hitProxy.position.y = 0.82;
    hitProxy.userData = {
      skipBatch: true,
      interactType,
      interactLabel,
      playerUid: this.uid,
      npcUid: this.npcType ? this.uid : null,
      staffSeatId: this.seatId || null,
    };
    this.bodyGroup.add(hitProxy);
    this.hitProxy = hitProxy;
  }

  triggerEmote(emoteId) {
    this.activeEmote = emoteId;
    this.emoteTimer = 2.4;
  }

  triggerTyping(seconds = 2.8) {
    this.typingTimer = Math.max(this.typingTimer, seconds);
  }

  setItems({ hasCoffee = false, hasSnack = false, watering = false } = {}) {
    if (this.coffeeCup) this.coffeeCup.visible = Boolean(hasCoffee && !watering);
    if (this.snackPlate) this.snackPlate.visible = Boolean(hasSnack);
    if (this.wateringCan) this.wateringCan.visible = Boolean(watering);
  }

  updateAnimation(dt, {
    moving = false,
    seated = false,
    seatY = 0.46,
    atTable = true,
    hasCoffee = false,
    hasSnack = false,
    washing = false,
    watering = false,
    typing = false,
  } = {}) {
    this.animTime += dt;
    if (this.typingTimer > 0) this.typingTimer = Math.max(0, this.typingTimer - dt);
    const isTypingNow = seated && (typing || this.typingTimer > 0);

    this.setItems({ hasCoffee, hasSnack, watering });

    const { leftHip, leftKnee, rightHip, rightKnee, leftArm, rightArm, head } = this.parts;
    if (!leftHip || !rightHip || !leftArm || !rightArm || !head) return;

    if (this.shadowDisc) this.shadowDisc.visible = !seated;

    let targetBodyY = 0;
    let targetBodyZ = 0;
    let lHipX = 0;
    let rHipX = 0;
    let lKneeX = 0;
    let rKneeX = 0;
    let lArmX = 0;
    let rArmX = 0;
    let lArmZ = 0.06;
    let rArmZ = -0.06;
    let headPitch = 0;

    if (seated) {
      targetBodyY = seatY - 0.39;
      lHipX = -Math.PI * 0.47;
      rHipX = -Math.PI * 0.47;
      lKneeX = Math.PI * 0.47;
      rKneeX = Math.PI * 0.47;

      if (isTypingNow) {
        // 抬高雙手打字角度 (-1.40 rad，手高 y ≈ 0.848 > 桌面 0.795)，精準敲在鍵盤上方、100% 絕不穿過桌面！
        targetBodyZ = 0.12;
        const tFast = this.animTime * 19;
        lArmX = -1.40 + Math.sin(tFast) * 0.048;
        rArmX = -1.40 + Math.cos(tFast + 0.7) * 0.048;
        lArmZ = 0.26;
        rArmZ = -0.26;
        headPitch = 0.10 + Math.sin(this.animTime * 6.5) * 0.022;
      } else if (atTable) {
        // 坐於會議桌／辦公桌未打字時，雙手自然輕放於桌面邊緣上方 (y ≈ 0.842)，絕不向下垂穿過桌面！
        targetBodyZ = 0.08;
        lArmX = -1.36 + Math.sin(this.animTime * 2.4) * 0.016;
        rArmX = -1.36 + Math.cos(this.animTime * 2.4) * 0.016;
        lArmZ = 0.22;
        rArmZ = -0.22;
      } else {
        // 坐於毛布沙發區（前方無高桌）時，雙手自然放鬆置於腿上
        targetBodyZ = 0.06;
        lArmX = -0.46 + Math.sin(this.animTime * 3.0) * 0.02;
        rArmX = -0.46 + Math.cos(this.animTime * 3.0) * 0.02;
        lArmZ = 0.10;
        rArmZ = -0.10;
      }
    } else if (moving) {
      const swing = Math.sin(this.animTime * 12.5);
      targetBodyY = Math.abs(swing) * 0.048;
      lHipX = swing * 0.54;
      rHipX = -swing * 0.54;
      lKneeX = Math.max(0, -swing) * 0.38;
      rKneeX = Math.max(0, swing) * 0.38;
      lArmX = -swing * 0.42;
      rArmX = swing * 0.42;
    } else {
      targetBodyY = Math.sin(this.animTime * 2.3) * 0.012;
    }

    if (hasCoffee && !watering) {
      rArmX = (seated && atTable) ? -1.44 : -0.92;
      rArmZ = -0.08;
    }
    if (hasSnack) {
      lArmX = (seated && atTable) ? -1.44 : -0.92;
      lArmZ = 0.08;
    }
    if (washing) {
      const washWave = Math.sin(this.animTime * 12);
      lArmX = -0.95 + washWave * 0.12;
      rArmX = -0.95 - washWave * 0.12;
      lArmZ = 0.22;
      rArmZ = -0.22;
    }
    if (watering) {
      const tilt = Math.sin(this.animTime * 4.2) * 0.12;
      rArmX = -1.18 + tilt;
      rArmZ = -0.06;
      headPitch = 0.12;
      if (this.wateringCan?.userData.drops) {
        const drops = this.wateringCan.userData.drops;
        for (let i = 0; i < drops.length; i += 1) {
          const drop = drops[i];
          const cycle = (this.animTime * 1.9 + drop.userData.phase) % 1;
          drop.position.y = 0.14 - cycle * 0.42;
          drop.position.z = 0.27 + cycle * 0.12;
          drop.scale.setScalar(1 - cycle * 0.45);
        }
      }
    }

    if (this.emoteTimer > 0) {
      this.emoteTimer = Math.max(0, this.emoteTimer - dt);
      const t = this.animTime * 10;
      if (this.activeEmote === 'cheers') {
        rArmX = -2.05 + Math.sin(t * 0.8) * 0.12;
        rArmZ = -0.10;
        if (!seated) targetBodyY += Math.abs(Math.sin(t * 0.7)) * 0.09;
      } else if (this.activeEmote === 'wave') {
        if (hasCoffee) {
          lArmX = -2.35;
          lArmZ = 0.28 - Math.sin(t) * 0.30;
        } else {
          rArmX = -2.35;
          rArmZ = -0.28 + Math.sin(t) * 0.30;
        }
      } else if (this.activeEmote === 'clap') {
        const clapPitch = (seated && atTable) ? -1.52 : -1.1;
        lArmX = clapPitch;
        lArmZ = 0.36 - Math.abs(Math.sin(t * 1.2)) * 0.24;
        if (!hasCoffee) {
          rArmX = clapPitch;
          rArmZ = -0.36 + Math.abs(Math.sin(t * 1.2)) * 0.24;
        }
      } else if (this.activeEmote === 'like') {
        if (hasCoffee) lArmX = -2.12;
        else rArmX = -2.12;
        if (!seated) targetBodyY += Math.abs(Math.sin(t * 0.7)) * 0.1;
      } else if (this.activeEmote === 'nudge') {
        if (!seated) targetBodyY += Math.abs(Math.sin(t * 0.9)) * 0.12;
      }
    }

    // 關鍵防穿桌硬體鎖：只要坐於會議桌／辦公桌前，雙臂抬角一律 <= -1.36 rad（手底 y >= 0.823 > 桌面 0.795），且入座瞬間立即抬手不掃過桌緣！
    if (seated && atTable) {
      lArmX = Math.min(lArmX, -1.36);
      rArmX = Math.min(rArmX, -1.36);
      if (leftArm.rotation.x > -1.30) leftArm.rotation.x = -1.34;
      if (rightArm.rotation.x > -1.30) rightArm.rotation.x = -1.34;
    }

    const lerpAmt = Math.min(1, dt * 16);
    this.bodyGroup.position.y += (targetBodyY - this.bodyGroup.position.y) * lerpAmt;
    this.bodyGroup.position.z += (targetBodyZ - this.bodyGroup.position.z) * lerpAmt;
    leftHip.rotation.x += (lHipX - leftHip.rotation.x) * lerpAmt;
    rightHip.rotation.x += (rHipX - rightHip.rotation.x) * lerpAmt;
    leftKnee.rotation.x += (lKneeX - leftKnee.rotation.x) * lerpAmt;
    rightKnee.rotation.x += (rKneeX - rightKnee.rotation.x) * lerpAmt;
    leftArm.rotation.x += (lArmX - leftArm.rotation.x) * lerpAmt;
    rightArm.rotation.x += (rArmX - rightArm.rotation.x) * lerpAmt;
    leftArm.rotation.z += (lArmZ - leftArm.rotation.z) * lerpAmt;
    rightArm.rotation.z += (rArmZ - rightArm.rotation.z) * lerpAmt;

    if (this.coffeePivot) {
      this.coffeePivot.rotation.x = -rightArm.rotation.x;
      this.coffeePivot.rotation.z = -rightArm.rotation.z;
    }
    if (this.snackPivot) {
      this.snackPivot.rotation.x = -leftArm.rotation.x;
      this.snackPivot.rotation.z = -leftArm.rotation.z;
    }
    if (this.wateringPivot && watering) {
      this.wateringPivot.rotation.x = -rightArm.rotation.x + 0.36;
      this.wateringPivot.rotation.z = -rightArm.rotation.z;
    }

    head.rotation.x += (headPitch - head.rotation.x) * lerpAmt;
    head.rotation.y = Math.sin(this.animTime * 1.1) * 0.045;
  }

  getHeadWorldPosition(targetVec) {
    return targetVec.set(
      this.root.position.x,
      this.root.position.y + this.bodyGroup.position.y + 1.64,
      this.root.position.z
    );
  }
}
