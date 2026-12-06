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
  const key = `${baseHex}|${hiHex}`;
  if (realisticHairMatCache.has(key)) return realisticHairMatCache.get(key);

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  const baseCol = new THREE.Color(baseHex);
  const hiCol = new THREE.Color(hiHex);
  const darkCol = baseCol.clone().multiplyScalar(0.62);
  const midDarkCol = baseCol.clone().multiplyScalar(0.80);
  const sheenCol = hiCol.clone().lerp(new THREE.Color(0xFFF6EA), 0.34);

  const toCss = (col, alpha = 1) => {
    const r = Math.round(Math.min(255, Math.max(0, col.r * 255)));
    const g = Math.round(Math.min(255, Math.max(0, col.g * 255)));
    const b = Math.round(Math.min(255, Math.max(0, col.b * 255)));
    return alpha < 1 ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
  };

  // 底色漸層（髮根微深 → 中段飽滿原色 → 髮尾柔和漸層）
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 512);
  bgGrad.addColorStop(0, toCss(darkCol));
  bgGrad.addColorStop(0.18, toCss(baseCol));
  bgGrad.addColorStop(0.78, toCss(baseCol));
  bgGrad.addColorStop(1, toCss(midDarkCol));
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 512);

  // 繪製 1,800 根細膩自然流動毛髮纖維（深淺交織呈現真實毛髮層次感）
  const palette = [
    toCss(darkCol, 0.56),
    toCss(midDarkCol, 0.50),
    toCss(baseCol, 0.62),
    toCss(hiCol, 0.54),
    toCss(sheenCol, 0.30),
  ];

  for (let i = 0; i < 1800; i += 1) {
    const x0 = ((i * 59 + Math.floor(i / 7) * 13) % 524) - 6;
    const phase = (i * 0.37) % (Math.PI * 2);
    const waveAmp = 1.6 + (i % 4) * 0.75;
    ctx.strokeStyle = palette[i % palette.length];
    ctx.lineWidth = i % 5 === 4 ? 0.75 : 1.05 + (i % 3) * 0.4;
    ctx.beginPath();
    for (let y = 0; y <= 512; y += 28) {
      const x = x0 + Math.sin(y * 0.0245 + phase) * waveAmp;
      if (y === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // 真人秀髮特有的橫向絲緞「天使光圈（Angel Ring）」柔順光澤帶
  const sheenGrad = ctx.createLinearGradient(0, 130, 0, 250);
  sheenGrad.addColorStop(0, 'rgba(255,250,242,0)');
  sheenGrad.addColorStop(0.45, toCss(sheenCol, 0.28));
  sheenGrad.addColorStop(0.55, toCss(sheenCol, 0.32));
  sheenGrad.addColorStop(1, 'rgba(255,250,242,0)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 130, 512, 120);

  const mapTex = new THREE.CanvasTexture(c);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.wrapS = THREE.RepeatWrapping;
  mapTex.wrapT = THREE.ClampToEdgeWrapping;

  const specCol = hiCol.clone().lerp(new THREE.Color(0xFFEBD6), 0.25).multiplyScalar(0.42);
  const mat = new THREE.MeshPhongMaterial({
    map: mapTex,
    bumpMap: getSharedHairBumpMap(),
    bumpScale: 0.015,
    specular: specCol,
    shininess: 32,
    emissive: baseCol,
    emissiveIntensity: 0.09,
  });

  realisticHairMatCache.set(key, mat);
  return mat;
}

/**
 * 建立由髮根自然彎曲收尖至髮梢的擬真流線髮束幾何體（UV 嚴格順著髮絲生長方向排列！）
 */
function createCurvedHairLockGeo({
  width = 0.085,
  length = 0.16,
  thickness = 0.036,
  curveZ = 0.02,
  tipCurl = -0.015,
  swayX = 0,
} = {}) {
  const rows = 9;
  const cols = 10;
  const stride = cols + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r <= rows; r += 1) {
    const t = r / rows;
    const y = -length * t;
    const zCenter = curveZ * Math.pow(t, 1.3) + tipCurl * Math.pow(Math.max(0, t - 0.52) / 0.48, 2);
    const xCenter = swayX * Math.sin(t * Math.PI * 0.92);

    // 髮根自然銜接、中段豐盈、髮尾收攏為細緻羽毛尖端（告別香腸圓柱感！）
    const widthProfile = Math.sin(Math.min(1, 0.28 + t * 0.34) * Math.PI) * (1 - 0.90 * Math.pow(t, 2.15));
    const depthProfile = 1 - 0.86 * Math.pow(t, 1.75);
    const hw = Math.max(0.0025, width * 0.5 * widthProfile);
    const hd = Math.max(0.0018, thickness * 0.5 * depthProfile);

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
    // 輕盈斜分羽毛瀏海束
    bangMain: createCurvedHairLockGeo({ width: 0.095, length: 0.135, thickness: 0.032, curveZ: 0.032, tipCurl: -0.014, swayX: 0.016 }),
    bangSide: createCurvedHairLockGeo({ width: 0.076, length: 0.145, thickness: 0.028, curveZ: 0.026, tipCurl: -0.012, swayX: -0.014 }),
    bangWispy: createCurvedHairLockGeo({ width: 0.056, length: 0.120, thickness: 0.022, curveZ: 0.024, tipCurl: -0.008, swayX: 0.010 }),
    // 臉側修飾鬢髮束（柔順貼臉頰、完整露出雙耳）
    sideTendril: createCurvedHairLockGeo({ width: 0.068, length: 0.185, thickness: 0.030, curveZ: 0.014, tipCurl: -0.022, swayX: 0.008 }),
    shortSideburn: createCurvedHairLockGeo({ width: 0.056, length: 0.115, thickness: 0.024, curveZ: 0.008, tipCurl: -0.006 }),
    // 沙龍級層次短髮／鮑伯內彎／微捲波浪／高馬尾流線髮束
    crownSweep: createCurvedHairLockGeo({ width: 0.125, length: 0.21, thickness: 0.042, curveZ: 0.036, tipCurl: -0.018, swayX: 0.022 }),
    shortLayer: createCurvedHairLockGeo({ width: 0.096, length: 0.155, thickness: 0.034, curveZ: 0.018, tipCurl: -0.014 }),
    bobCurl: createCurvedHairLockGeo({ width: 0.112, length: 0.245, thickness: 0.042, curveZ: 0.026, tipCurl: -0.052 }),
    waveLock: createCurvedHairLockGeo({ width: 0.104, length: 0.205, thickness: 0.040, curveZ: 0.032, tipCurl: 0.022, swayX: 0.024 }),
    ponytailMain: createCurvedHairLockGeo({ width: 0.132, length: 0.31, thickness: 0.068, curveZ: 0.065, tipCurl: 0.042, swayX: 0.012 }),
    ponytailPlume: createCurvedHairLockGeo({ width: 0.088, length: 0.27, thickness: 0.044, curveZ: 0.052, tipCurl: 0.036, swayX: -0.018 }),
  };
  return sharedHairGeos;
}

function getSharedHitProxyGeo() {
  if (!sharedHitProxyGeo) {
    sharedHitProxyGeo = new THREE.CylinderGeometry(0.38, 0.38, 1.56, 8);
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
    sharedShadowGeo = new THREE.CircleGeometry(0.29, 14);
    sharedShadowMat = new THREE.MeshBasicMaterial({
      color: 0x3A2E25,
      transparent: true,
      opacity: 0.20,
      depthWrite: false,
    });
  }
  const mesh = new THREE.Mesh(sharedShadowGeo, sharedShadowMat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.014;
  mesh.userData.skipBatch = true;
  return mesh;
}

/**
 * 超可愛晶亮寶石漸層萌系大眼與柔和五官（精緻盲盒公仔風：圓潤水汪大眼＋星點高光＋柔霧蜜桃腮紅！）
 */
function getFaceOverlayTexture(eyeStyle = 'gentle', isFemale = false) {
  const key = `${eyeStyle}|${isFemale ? 'F' : 'M'}|v8`;
  if (faceOverlayCache.has(key)) return faceOverlayCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256;
  // 將五官重心上提至球面赤道黃金視角區（cy = 230），補償俯視鏡頭透視壓縮，正面俯看依然圓潤超大超可愛！
  const cy = 230;

  // 依神態搭配溫暖寶石虹膜色系（琥珀焦糖／玫瑰可可／深海榛果）
  const irisTheme = eyeStyle === 'cheerful'
    ? { top: '#261316', mid: '#783B42', glow: '#FFAB94', rim: '#221013' }
    : eyeStyle === 'focused'
      ? { top: '#182030', mid: '#3B5678', glow: '#9AD0F5', rim: '#141B28' }
      : { top: '#241510', mid: '#73462D', glow: '#F8B878', rim: '#1E110C' };

  // 1. 柔霧蜜桃粉腮紅＋可愛水光小亮點
  const drawCuteBlush = (bx, by, dir) => {
    const g = ctx.createRadialGradient(bx, by, 4, bx, by, 66);
    g.addColorStop(0, 'rgba(255, 128, 136, 0.54)');
    g.addColorStop(0.58, 'rgba(255, 146, 152, 0.20)');
    g.addColorStop(1, 'rgba(255, 146, 152, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(bx, by, 64, 38, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.beginPath();
    ctx.ellipse(bx - dir * 12, by - 7, 9.5, 4.8, dir * -0.25, 0, Math.PI * 2);
    ctx.fill();
  };
  drawCuteBlush(cx - 140, cy + 68, -1);
  drawCuteBlush(cx + 140, cy + 68, 1);

  // 2. 輕盈柔和自然弧形眉（拉高間距，表情開朗有神）
  ctx.strokeStyle = 'rgba(92, 58, 42, 0.78)';
  ctx.lineWidth = 6.8;
  ctx.lineCap = 'round';
  const browTilt = eyeStyle === 'focused' ? 0.04 : -0.02;
  ctx.beginPath();
  ctx.arc(cx - 96, cy - 64, 48, Math.PI * (1.26 + browTilt), Math.PI * (1.72 + browTilt));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 96, cy - 64, 48, Math.PI * (1.28 - browTilt), Math.PI * (1.74 - browTilt));
  ctx.stroke();

  // 3. 超萌縱向圓潤水汪寶石大眼（縱向拉高 eh = 62~66，俯角觀看時呈現完美圓潤大眼睛！）
  const drawSparklingCuteEye = (ex, ey, isRight) => {
    const dir = isRight ? 1 : -1;
    const ew = 46;
    const eh = eyeStyle === 'cheerful' ? 66 : eyeStyle === 'focused' ? 58 : 63;

    // (a) 柔和雙眼皮淺摺線
    ctx.strokeStyle = 'rgba(148, 98, 78, 0.32)';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(ex, ey - 10, ew + 2, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();

    // (b) 圓潤大拱形奶白眼底
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ex - ew, ey + 10);
    ctx.bezierCurveTo(ex - ew, ey - eh * 1.05, ex + ew, ey - eh * 1.05, ex + ew, ey + 10);
    ctx.bezierCurveTo(ex + ew * 0.82, ey + eh * 0.82, ex - ew * 0.82, ey + eh * 0.82, ex - ew, ey + 10);
    ctx.closePath();
    ctx.fillStyle = '#FFFDFB';
    ctx.fill();
    ctx.clip();

    // 上眼瞼柔和淡投影
    const lidShadow = ctx.createLinearGradient(ex, ey - eh, ex, ey - eh * 0.2);
    lidShadow.addColorStop(0, 'rgba(192, 160, 152, 0.50)');
    lidShadow.addColorStop(1, 'rgba(192, 160, 152, 0)');
    ctx.fillStyle = lidShadow;
    ctx.fillRect(ex - ew - 4, ey - eh - 4, (ew + 4) * 2, eh);

    // (c) 超大圓潤寶石漸層虹膜（佔滿眼眶 85%，水汪汪超萌！）
    const irX = 39.5;
    const irY = eh * 0.88;
    const iy = ey + 4;

    const irisGrad = ctx.createLinearGradient(ex, iy - irY, ex, iy + irY);
    irisGrad.addColorStop(0, irisTheme.top);
    irisGrad.addColorStop(0.50, irisTheme.mid);
    irisGrad.addColorStop(1, irisTheme.glow);
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(ex, iy, irX, irY, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = irisTheme.rim;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // 眼底月牙形寶石透光反光弧
    const crescentGrad = ctx.createRadialGradient(ex, iy + irY * 0.52, 3, ex, iy + irY * 0.42, irX * 0.9);
    crescentGrad.addColorStop(0, irisTheme.glow);
    crescentGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = crescentGrad;
    ctx.beginPath();
    ctx.ellipse(ex, iy + irY * 0.44, irX * 0.74, irY * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    // 中央深邃柔和圓瞳孔
    ctx.fillStyle = irisTheme.top;
    ctx.beginPath();
    ctx.ellipse(ex, iy - 2, 17, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // (d) 超醒目三點式晶亮水汪大高光（一眼就能看見靈動神采！）
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(ex - 14, iy - 19, 13.5, 12.0, -0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.beginPath();
    ctx.arc(ex + 14.5, iy + 16.5, 6.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(ex + 15.5, iy - 15.0, 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // (e) 圓潤柔和深可可上眼線弧（不過粗壓眼，凸顯清澈瞳色！）
    ctx.strokeStyle = '#281713';
    ctx.lineWidth = 9.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - dir * (ew - 1), ey + 8);
    ctx.bezierCurveTo(ex - dir * ew * 0.85, ey - eh * 1.04, ex + dir * ew * 0.88, ey - eh * 1.04, ex + dir * (ew + 2), ey + 6);
    ctx.stroke();

    // 眼尾精緻俏麗微翹睫毛
    ctx.lineWidth = isFemale ? 6.2 : 5.0;
    ctx.beginPath();
    ctx.moveTo(ex + dir * ew, ey - 6);
    ctx.quadraticCurveTo(ex + dir * (ew + 10), ey - 13, ex + dir * (ew + (isFemale ? 15 : 9)), ey - (isFemale ? 22 : 14));
    ctx.stroke();

    if (isFemale) {
      ctx.lineWidth = 4.8;
      ctx.beginPath();
      ctx.moveTo(ex + dir * (ew - 6), ey - 24);
      ctx.quadraticCurveTo(ex + dir * (ew + 4), ey - 32, ex + dir * (ew + 9), ey - 40);
      ctx.stroke();
    }
  };

  drawSparklingCuteEye(cx - 96, cy + 2, false);
  drawSparklingCuteEye(cx + 96, cy + 2, true);

  // 4. 甜美討喜微笑小嘴
  ctx.strokeStyle = '#BA5A52';
  ctx.lineWidth = 7.0;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (eyeStyle === 'cheerful') {
    const lipGrad = ctx.createLinearGradient(cx, cy + 76, cx, cy + 108);
    lipGrad.addColorStop(0, '#D96460');
    lipGrad.addColorStop(1, '#F79892');
    ctx.fillStyle = lipGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 23, cy + 78);
    ctx.quadraticCurveTo(cx, cy + 83, cx + 23, cy + 78);
    ctx.quadraticCurveTo(cx + 19, cy + 108, cx, cy + 108);
    ctx.quadraticCurveTo(cx - 19, cy + 108, cx - 23, cy + 78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy + 68, 24, 0.18 * Math.PI, 0.82 * Math.PI);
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

    // 自然適度次表面補光＋1800 根擬真絲滑毛髮纖維材質！
    const skinMat = getToonLitMat(preset.skin, 0.24);
    const hairMat = getRealisticHairMaterial(preset.hair, preset.hairHighlight);
    const shirtMat = getToonLitMat(preset.shirt, 0.12);
    const pantsMat = getToonLitMat(preset.pants, 0.10);
    const shoeMat = getToonLitMat(preset.shoes, 0.12);
    const soleMat = getToonLitMat(0xF6F0E6, 0.14);
    const accentMat = getToonLitMat(preset.accent, 0.16);
    const hatMat = getToonLitMat(preset.hatColor || preset.accent, 0.16);
    const hatTrimMat = getToonLitMat(preset.trimColor || 0xFFFDF8, 0.18);

    this.shadowDisc = getSharedShadowDisc();
    this.bodyGroup.add(this.shadowDisc);

    // ==================== 雙段式平滑腿部＋立體潮鞋 ====================
    const makeLeg = (x) => {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(x, 0.44, 0);

      const thighGroup = new THREE.Group();
      const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 8), pantsMat);
      thighGroup.add(hipBall);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.066, 0.21, 10), pantsMat);
      thigh.position.y = -0.105;
      thighGroup.add(thigh);
      batchStaticMeshes(thighGroup);
      hipPivot.add(thighGroup);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -0.205, 0);

      const lowerLegGroup = new THREE.Group();
      const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.066, 10, 8), pantsMat);
      lowerLegGroup.add(kneeBall);

      const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.056, 0.175, 10), pantsMat);
      calf.position.y = -0.088;
      lowerLegGroup.add(calf);

      const ankleCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.024, 10), soleMat);
      ankleCuff.position.y = -0.172;
      lowerLegGroup.add(ankleCuff);

      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(0, -0.215, 0.02);

      const soleMid = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.024, 0.16), soleMat);
      soleMid.position.set(0, -0.012, 0.005);
      shoeGroup.add(soleMid);

      const soleToe = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.024, 10), soleMat);
      soleToe.position.set(0, -0.012, 0.082);
      shoeGroup.add(soleToe);

      const soleHeel = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.024, 10), soleMat);
      soleHeel.position.set(0, -0.012, -0.065);
      shoeGroup.add(soleHeel);

      const upperBody = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.062, 0.145), shoeMat);
      upperBody.position.set(0, 0.028, 0.0);
      shoeGroup.add(upperBody);

      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.061, 10, 8), shoeMat);
      toeCap.scale.set(0.98, 0.62, 1.08);
      toeCap.position.set(0, 0.018, 0.074);
      shoeGroup.add(toeCap);

      const heelCup = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.06, 0.062, 10), shoeMat);
      heelCup.position.set(0, 0.028, -0.064);
      shoeGroup.add(heelCup);

      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.048, 0.032), accentMat);
      tongue.position.set(0, 0.056, 0.032);
      tongue.rotation.x = -0.32;
      shoeGroup.add(tongue);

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

    // ==================== 軀幹＋無縫連體肩膀橋接結構（徹底消除肩膀與身體脫節破圖！） ====================
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.44, 0);

    const hipBase = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.168, 0.12, 12), pantsMat);
    hipBase.scale.set(1.06, 1, 0.86);
    hipBase.position.y = 0.045;
    torsoGroup.add(hipBase);

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.184, 0.23, 8, 14), shirtMat);
    torso.scale.set(1.06, 1.0, 0.86);
    torso.position.y = 0.25;
    torsoGroup.add(torso);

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
      chestPanel.position.set(0, 0.30, 0.152);
      torsoGroup.add(chestPanel);
    }

    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.166, 0.022, 6, 12), accentMat);
    hem.scale.set(1.08, 0.86, 1);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.115;
    torsoGroup.add(hem);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.072, 0.12, 10), skinMat);
    neck.position.y = 0.475;
    torsoGroup.add(neck);

    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.088, 0.014), soleMat);
    badge.position.set(0.075, 0.295, 0.16);
    torsoGroup.add(badge);
    const badgeStripe = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.022, 0.016), accentMat);
    badgeStripe.position.set(0.075, 0.326, 0.16);
    torsoGroup.add(badgeStripe);

    if (preset.accessory === 'collar' || preset.accessory === 'hairBow' || preset.accessory === 'headband') {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.028, 6, 12), accentMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.448;
      torsoGroup.add(collar);
    } else if (preset.accessory === 'scarf') {
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.044, 8, 14), accentMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 0.45;
      torsoGroup.add(scarf);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.2, 0.036), accentMat);
      tail.position.set(0.068, 0.32, 0.154);
      tail.rotation.z = -0.15;
      torsoGroup.add(tail);
    } else if (preset.accessory === 'tie') {
      const tie = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.21, 4), accentMat);
      tie.rotation.x = Math.PI;
      tie.position.set(0, 0.31, 0.165);
      torsoGroup.add(tie);
    } else if (preset.accessory === 'apronCap') {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.03), hatMat);
      apron.position.set(0, 0.19, 0.158);
      torsoGroup.add(apron);
      [-0.082, 0.082].forEach((sx) => {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.15, 0.024), hatMat);
        strap.position.set(sx, 0.385, 0.136);
        torsoGroup.add(strap);
      });
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.02), hatTrimMat);
      pocket.position.set(0, 0.13, 0.174);
      torsoGroup.add(pocket);
    } else {
      for (let b = 0; b < 3; b += 1) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), accentMat);
        btn.position.set(0, 0.35 - b * 0.075, 0.162);
        torsoGroup.add(btn);
      }
    }

    batchStaticMeshes(torsoGroup);
    this.bodyGroup.add(torsoGroup);
    this.parts.torso = torsoGroup;

    // ==================== 無縫球窩關節手臂（內嵌於 ±0.192 肩窩處，零脫節＋手長適配打字觸鍵盤！） ====================
    const makeArm = (x, isRight) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.835, 0);

      const armStatic = new THREE.Group();
      // 加大圓潤肩球 (r=0.078) 與軀幹 shoulderYoke 同心重疊，任何旋轉角度皆平滑連體不破圖！
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), shirtMat);
      armStatic.add(shoulder);

      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.205, 6, 10), shirtMat);
      sleeve.position.set(isRight ? 0.012 : -0.012, -0.135, 0);
      armStatic.add(sleeve);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.034, 8), accentMat);
      cuff.position.set(isRight ? 0.014 : -0.014, -0.245, 0);
      armStatic.add(cuff);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
      hand.position.set(isRight ? 0.014 : -0.014, -0.302, 0.008);
      armStatic.add(hand);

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

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), skinMat);
    nose.position.set(0, -0.026, 0.272);
    headGroup.add(nose);

    [-0.28, 0.28].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), skinMat);
      ear.scale.set(0.68, 1.0, 0.85);
      ear.position.set(ex, -0.018, 0.01);
      headGroup.add(ear);
    });

    const hGeos = getSharedHairGeometries();

    if (preset.accessory === 'apronCap') {
      // ===== 工讀生專屬：森林松綠質感棒球帽＋帽緣下方擬真深栗棕流線毛髮（帽髮分明、自然不禿頭！） =====
      const underBackHair = new THREE.Mesh(
        new THREE.SphereGeometry(0.279, 20, 12, Math.PI * 1.04, Math.PI * 0.92, Math.PI * 0.40, Math.PI * 0.28),
        hairMat
      );
      underBackHair.scale.set(1.05, 0.97, 1.03);
      underBackHair.position.set(0, 0.014, -0.006);
      headGroup.add(underBackHair);

      // 後頸 7 束收尖羽毛層次真髮束（YXZ 旋轉序確保沿後腦弧度自然向外微順收尖）
      [-0.54, -0.36, -0.18, 0, 0.18, 0.36, 0.54].forEach((ang) => {
        const lock = new THREE.Mesh(hGeos.shortSideburn, hairMat);
        lock.rotation.order = 'YXZ';
        lock.position.set(Math.sin(ang) * 0.252, 0.005, -Math.cos(ang) * 0.256);
        lock.rotation.set(-0.08, Math.PI - ang, 0);
        headGroup.add(lock);
      });

      // 兩側耳前細緻修尖鬢角與帽簷下微露碎瀏海
      [-1, 1].forEach((side) => {
        const sideburn = new THREE.Mesh(hGeos.shortSideburn, hairMat);
        sideburn.rotation.order = 'YXZ';
        sideburn.position.set(side * 0.256, 0.118, 0.088);
        sideburn.rotation.set(-0.06, side * 1.18, 0);
        headGroup.add(sideburn);
      });
      [-0.075, 0.015, 0.095].forEach((fx, idx) => {
        const peekBang = new THREE.Mesh(hGeos.bangWispy, hairMat);
        peekBang.rotation.order = 'YXZ';
        peekBang.scale.set(0.88, 0.72, 0.85);
        peekBang.position.set(fx, 0.176, 0.232);
        peekBang.rotation.set(0.06, fx * 1.4, 0.22 - idx * 0.18);
        headGroup.add(peekBang);
      });

      const capCrown = new THREE.Mesh(
        new THREE.SphereGeometry(0.289, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.43),
        hatMat
      );
      capCrown.scale.set(1.05, 1.0, 1.03);
      capCrown.position.set(0, 0.038, -0.004);
      headGroup.add(capCrown);

      const capBackBand = new THREE.Mesh(
        new THREE.SphereGeometry(0.287, 18, 8, Math.PI * 1.08, Math.PI * 0.84, Math.PI * 0.38, Math.PI * 0.14),
        hatMat
      );
      capBackBand.scale.set(1.05, 0.98, 1.03);
      capBackBand.position.set(0, 0.034, -0.004);
      headGroup.add(capBackBand);

      const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.012, 12), hatTrimMat);
      emblem.rotation.x = Math.PI * 0.36;
      emblem.position.set(0, 0.205, 0.238);
      headGroup.add(emblem);

      const capBtn = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), hatTrimMat);
      capBtn.position.set(0, 0.318, -0.005);
      headGroup.add(capBtn);

      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.236, 0.246, 0.022, 18, 1, false, -Math.PI * 0.40, Math.PI * 0.80),
        hatMat
      );
      visor.position.set(0, 0.142, 0.135);
      visor.rotation.x = 0.06;
      headGroup.add(visor);

      const visorTrim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.244, 0.250, 0.010, 18, 1, false, -Math.PI * 0.40, Math.PI * 0.80),
        hatTrimMat
      );
      visorTrim.position.set(0, 0.136, 0.142);
      visorTrim.rotation.x = 0.06;
      headGroup.add(visorTrim);
    } else {
      // ===== 沙龍級擬真毛髮造型：全頭頂放射髮絲基底＋羽毛收尖瀏海＋多層次立體髮尾（零塑膠香腸感！） =====
      // 1. 飽滿天靈蓋與後腦髮絲基底（髮絲貼圖由頭頂分線自然向四周垂落）
      const topCrown = new THREE.Mesh(
        new THREE.SphereGeometry(0.285, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.40),
        hairMat
      );
      topCrown.scale.set(1.06, 1.03, 1.05);
      topCrown.position.set(0, 0.034, -0.006);
      headGroup.add(topCrown);

      const backSkullShell = new THREE.Mesh(
        new THREE.SphereGeometry(0.288, 24, 14, Math.PI * 1.01, Math.PI * 0.98, Math.PI * 0.25, Math.PI * 0.43),
        hairMat
      );
      backSkullShell.scale.set(1.06, 0.99, 1.05);
      backSkullShell.position.set(0, 0.022, -0.008);
      headGroup.add(backSkullShell);

      // 2. 頭頂蓬鬆微立體分線髮流層（由頂部分線向左右柔順弧形披覆貼合頭型）
      [
        [-0.03, 0.292, 0.02, -0.22, -1.18, 0],
        [0.04, 0.290, 0.02, -0.22, 1.18, 0],
        [-0.06, 0.282, -0.04, -0.24, -1.85, 0],
        [0.06, 0.280, -0.04, -0.24, 1.85, 0],
      ].forEach(([cx0, cy0, cz0, rx, ry, rz]) => {
        const sweep = new THREE.Mesh(hGeos.crownSweep, hairMat);
        sweep.rotation.order = 'YXZ';
        sweep.position.set(cx0, cy0, cz0);
        sweep.rotation.set(rx, ry, rz);
        headGroup.add(sweep);
      });

      // 3. 輕盈羽毛收尖斜分空氣瀏海（略微拉高讓整對水汪大眼與柔和眉毛完整綻放，額角無縫銜接鬢角！）
      if (preset.hairStyle === 'parted') {
        const partedLocks = [
          [-0.222, 0.205, 0.155, hGeos.bangSide, 0.04, -0.88, -0.14],
          [-0.165, 0.225, 0.186, hGeos.bangSide, 0.05, -0.60, -0.20],
          [-0.088, 0.246, 0.222, hGeos.bangMain, 0.04, -0.30, -0.28],
          [0.005, 0.252, 0.234, hGeos.bangMain, 0.04, 0.02, -0.32],
          [0.095, 0.244, 0.218, hGeos.bangWispy, 0.05, 0.34, 0.20],
          [0.165, 0.224, 0.188, hGeos.bangSide, 0.06, 0.62, 0.24],
          [0.222, 0.205, 0.155, hGeos.bangSide, 0.04, 0.88, 0.14],
        ];
        partedLocks.forEach(([bx, by, bz, geo, rx, ry, rz]) => {
          const lock = new THREE.Mesh(geo, hairMat);
          lock.rotation.order = 'YXZ';
          lock.scale.set(1.0, 0.86, 1.0);
          lock.position.set(bx, by, bz);
          lock.rotation.set(rx, ry, rz);
          headGroup.add(lock);
        });
      } else {
        const airyBangs = [
          [-0.224, 0.204, 0.154, hGeos.bangSide, 0.04, -0.90, -0.12],
          [-0.172, 0.224, 0.184, hGeos.bangSide, 0.05, -0.62, -0.16],
          [-0.105, 0.244, 0.220, hGeos.bangMain, 0.04, -0.34, -0.14],
          [-0.035, 0.252, 0.234, hGeos.bangWispy, 0.04, -0.10, -0.10],
          [0.032, 0.254, 0.234, hGeos.bangMain, 0.04, 0.10, -0.14],
          [0.105, 0.246, 0.220, hGeos.bangWispy, 0.05, 0.36, 0.14],
          [0.172, 0.226, 0.186, hGeos.bangSide, 0.05, 0.62, 0.18],
          [0.224, 0.204, 0.154, hGeos.bangSide, 0.04, 0.90, 0.12],
        ];
        airyBangs.forEach(([bx, by, bz, geo, rx, ry, rz]) => {
          const lock = new THREE.Mesh(geo, hairMat);
          lock.rotation.order = 'YXZ';
          lock.scale.set(1.0, 0.86, 1.0);
          lock.position.set(bx, by, bz);
          lock.rotation.set(rx, ry, rz);
          headGroup.add(lock);
        });
      }

      // 4. 兩側臉頰修飾鬢髮束（女性柔順修臉長鬢絲、男性俐落耳前收尖鬢角，皆不遮耳！）
      [-1, 1].forEach((side) => {
        const tendril = new THREE.Mesh(isFemaleStyle ? hGeos.sideTendril : hGeos.shortSideburn, hairMat);
        tendril.rotation.order = 'YXZ';
        tendril.position.set(side * 0.252, 0.145, 0.105);
        tendril.rotation.set(-0.05, side * 1.15, 0);
        headGroup.add(tendril);
      });

      // 5. 各角色專屬沙龍級後髮剪影（全採用 YXZ 徑向對齊，如真人秀髮自然服貼垂墜！）
      if (preset.hairStyle === 'bob') {
        const bobAngles = [-1.02, -0.84, -0.66, -0.48, -0.30, -0.15, 0, 0.15, 0.30, 0.48, 0.66, 0.84, 1.02];
        bobAngles.forEach((ang, idx) => {
          const rad = 0.264;
          const lock = new THREE.Mesh(hGeos.bobCurl, hairMat);
          lock.rotation.order = 'YXZ';
          lock.position.set(Math.sin(ang) * rad * 1.05, 0.132 - (idx % 2) * 0.008, -Math.cos(ang) * rad - 0.006);
          lock.rotation.set(-0.10, Math.PI - ang, 0);
          headGroup.add(lock);
        });
      } else if (preset.hairStyle === 'twinBun') {
        [-0.55, -0.28, 0, 0.28, 0.55].forEach((ang) => {
          const nape = new THREE.Mesh(hGeos.shortSideburn, hairMat);
          nape.rotation.order = 'YXZ';
          nape.position.set(Math.sin(ang) * 0.256, 0.02, -Math.cos(ang) * 0.262);
          nape.rotation.set(-0.08, Math.PI - ang, 0);
          headGroup.add(nape);
        });
        [-0.20, 0.20].forEach((bx) => {
          const bun = new THREE.Mesh(new THREE.SphereGeometry(0.106, 16, 12), hairMat);
          bun.scale.set(1.05, 0.96, 1.05);
          bun.position.set(bx, 0.245, -0.12);
          bun.rotation.z = bx * 0.8;
          headGroup.add(bun);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.018, 6, 14), accentMat);
          ring.position.set(bx * 0.86, 0.21, -0.105);
          ring.rotation.set(0.45, bx > 0 ? 0.5 : -0.5, 0);
          headGroup.add(ring);
        });
      } else if (preset.hairStyle === 'bun') {
        [-0.60, -0.30, 0, 0.30, 0.60].forEach((ang) => {
          const nape = new THREE.Mesh(hGeos.shortSideburn, hairMat);
          nape.rotation.order = 'YXZ';
          nape.position.set(Math.sin(ang) * 0.256, 0.02, -Math.cos(ang) * 0.262);
          nape.rotation.set(-0.08, Math.PI - ang, 0);
          headGroup.add(nape);
        });
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.126, 18, 14), hairMat);
        bun.scale.set(1.06, 0.95, 1.04);
        bun.position.set(0, 0.238, -0.215);
        headGroup.add(bun);
        const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.020, 6, 14), accentMat);
        hairTie.position.set(0, 0.192, -0.19);
        hairTie.rotation.x = 0.72;
        headGroup.add(hairTie);
      } else if (preset.hairStyle === 'ponytail') {
        [-0.62, -0.32, 0, 0.32, 0.62].forEach((ang) => {
          const nape = new THREE.Mesh(hGeos.shortSideburn, hairMat);
          nape.rotation.order = 'YXZ';
          nape.position.set(Math.sin(ang) * 0.256, 0.02, -Math.cos(ang) * 0.262);
          nape.rotation.set(-0.08, Math.PI - ang, 0);
          headGroup.add(nape);
        });
        const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.020, 6, 14), accentMat);
        ribbon.position.set(0, 0.205, -0.235);
        ribbon.rotation.x = 0.68;
        headGroup.add(ribbon);

        const tailMain = new THREE.Mesh(hGeos.ponytailMain, hairMat);
        tailMain.rotation.order = 'YXZ';
        tailMain.position.set(0, 0.21, -0.248);
        tailMain.rotation.set(-0.52, Math.PI, 0);
        headGroup.add(tailMain);

        [-1, 1].forEach((s) => {
          const plume = new THREE.Mesh(hGeos.ponytailPlume, hairMat);
          plume.rotation.order = 'YXZ';
          plume.position.set(s * 0.028, 0.20, -0.246);
          plume.rotation.set(-0.46, Math.PI - s * 0.22, s * -0.12);
          headGroup.add(plume);
        });
      } else if (preset.hairStyle === 'fluffy') {
        const waveRing = [-0.95, -0.68, -0.42, -0.16, 0.16, 0.42, 0.68, 0.95];
        waveRing.forEach((ang, idx) => {
          const wLock = new THREE.Mesh(hGeos.waveLock, hairMat);
          wLock.rotation.order = 'YXZ';
          wLock.position.set(Math.sin(ang) * 0.266, 0.140 + (idx % 2) * 0.016, -Math.cos(ang) * 0.266);
          wLock.rotation.set(-0.14, Math.PI - ang, (idx % 2 === 0 ? 1 : -1) * 0.08);
          headGroup.add(wLock);
        });
        [-0.45, 0, 0.45].forEach((ang, idx) => {
          const topWave = new THREE.Mesh(hGeos.waveLock, hairMat);
          topWave.rotation.order = 'YXZ';
          topWave.scale.set(0.92, 0.85, 0.9);
          topWave.position.set(Math.sin(ang) * 0.18, 0.245, -Math.cos(ang) * 0.19);
          topWave.rotation.set(-0.32, Math.PI - ang, (idx - 1) * 0.12);
          headGroup.add(topWave);
        });
      } else {
        [-0.84, -0.56, -0.28, 0, 0.28, 0.56, 0.84].forEach((ang) => {
          const upperLayer = new THREE.Mesh(hGeos.shortLayer, hairMat);
          upperLayer.rotation.order = 'YXZ';
          upperLayer.position.set(Math.sin(ang) * 0.264, 0.130, -Math.cos(ang) * 0.264);
          upperLayer.rotation.set(-0.10, Math.PI - ang, 0);
          headGroup.add(upperLayer);
        });
        [-0.52, -0.26, 0, 0.26, 0.52].forEach((ang) => {
          const napeTap = new THREE.Mesh(hGeos.shortSideburn, hairMat);
          napeTap.rotation.order = 'YXZ';
          napeTap.position.set(Math.sin(ang) * 0.252, 0.025, -Math.cos(ang) * 0.258);
          napeTap.rotation.set(-0.08, Math.PI - ang, 0);
          headGroup.add(napeTap);
        });
      }
    }

    // ==================== 頭部配件 ====================
    if (preset.accessory === 'glasses' || preset.accessory === 'roundGlasses') {
      const gMat = getToonLitMat(preset.accessory === 'roundGlasses' ? 0x6E472B : 0x2F353D, 0.12);
      [-0.086, 0.086].forEach((gx) => {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.0085, 6, 14), gMat);
        rim.position.set(gx, 0.002, 0.276);
        headGroup.add(rim);
      });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.01, 0.012), gMat);
      bridge.position.set(0, 0.008, 0.276);
      headGroup.add(bridge);
    } else if (preset.accessory === 'beret') {
      const beret = new THREE.Mesh(new THREE.SphereGeometry(0.255, 16, 12), hatMat);
      beret.scale.set(1.18, 0.42, 1.14);
      beret.position.set(0.045, 0.278, -0.015);
      beret.rotation.z = -0.18;
      headGroup.add(beret);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.028, 16), getToonLitMat(0x2B2120, 0.1));
      band.position.set(0.02, 0.215, -0.01);
      band.rotation.z = -0.12;
      headGroup.add(band);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.05, 6), accentMat);
      stem.position.set(0.07, 0.382, -0.015);
      stem.rotation.z = -0.18;
      headGroup.add(stem);
    } else if (preset.accessory === 'headband') {
      // 俏麗寬版彩色髮箍（Eva #10 專屬）
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.286, 0.024, 8, 18, Math.PI * 0.92), hatMat);
      band.position.set(0, 0.04, 0.02);
      band.rotation.set(-0.22, 0, Math.PI * 0.04);
      headGroup.add(band);
    } else if (preset.accessory === 'hairBow') {
      const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), hatMat);
      bowKnot.position.set(-0.215, 0.205, 0.115);
      headGroup.add(bowKnot);
      [-1, 1].forEach((s) => {
        const wing = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.036, 5, 8), hatMat);
        wing.position.set(-0.215 + s * 0.038, 0.205 + s * 0.012, 0.115);
        wing.rotation.set(0.2, 0, s * 1.15 - 0.3);
        headGroup.add(wing);
      });
    } else if (preset.accessory === 'headphones') {
      const hpMat = getToonLitMat(0x2A3644, 0.12);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.022, 6, 16, Math.PI), hpMat);
      band.position.y = 0.03;
      headGroup.add(band);
      [-0.302, 0.302].forEach((ex) => {
        const earCup = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.052, 10), accentMat);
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
      targetBodyZ = isTypingNow ? 0.16 : 0.08;
      lHipX = -Math.PI * 0.47;
      rHipX = -Math.PI * 0.47;
      lKneeX = Math.PI * 0.47;
      rKneeX = Math.PI * 0.47;

      if (isTypingNow) {
        // 雙臂自然前伸內聚 (+0.28 / -0.28)，雙手手掌精準落於桌面機械鍵盤鍵帽上敲擊！
        const tFast = this.animTime * 20;
        lArmX = -1.24 + Math.sin(tFast) * 0.085;
        rArmX = -1.24 + Math.cos(tFast + 0.7) * 0.085;
        lArmZ = 0.28;
        rArmZ = -0.28;
        headPitch = 0.12 + Math.sin(this.animTime * 7) * 0.028;
      } else {
        lArmX = -0.52 + Math.sin(this.animTime * 3.5) * 0.03;
        rArmX = -0.52 + Math.cos(this.animTime * 3.5) * 0.03;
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
      rArmX = -0.92;
      rArmZ = -0.08;
    }
    if (hasSnack) {
      lArmX = -0.92;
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
        lArmX = -1.1;
        lArmZ = 0.36 - Math.abs(Math.sin(t * 1.2)) * 0.24;
        if (!hasCoffee) {
          rArmX = -1.1;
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
