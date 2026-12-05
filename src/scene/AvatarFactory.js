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
 * 全新溫潤靈動 Q 版眼睛與五官（日式療癒盲盒／動森風圓潤深邃晶亮眼，無死白外圈！）
 */
function getFaceOverlayTexture(eyeStyle = 'gentle', isFemale = false) {
  const key = `${eyeStyle}|${isFemale ? 'F' : 'M'}`;
  if (faceOverlayCache.has(key)) return faceOverlayCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 278;

  // 1. 柔和蜜桃粉腮紅（自然暈染於臉頰兩側）
  const drawBlush = (bx, by) => {
    const g = ctx.createRadialGradient(bx, by, 4, bx, by, 58);
    g.addColorStop(0, 'rgba(248, 136, 134, 0.52)');
    g.addColorStop(0.6, 'rgba(248, 146, 144, 0.16)');
    g.addColorStop(1, 'rgba(248, 146, 144, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(bx, by, 58, 34, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(cx - 142, cy + 56);
  drawBlush(cx + 142, cy + 56);

  // 2. 細緻柔和眉毛
  ctx.strokeStyle = '#4E3629';
  ctx.lineWidth = 8.5;
  ctx.lineCap = 'round';
  const browTilt = eyeStyle === 'focused' ? 0.08 : 0;
  ctx.beginPath();
  ctx.arc(cx - 102, cy - 42, 44, Math.PI * (1.24 + browTilt), Math.PI * (1.76 + browTilt));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 102, cy - 42, 44, Math.PI * (1.24 - browTilt), Math.PI * (1.76 - browTilt));
  ctx.stroke();

  // 3. 療癒系溫潤深可可琥珀晶亮眼（無突兀白眼白，乾淨討喜耐看！）
  const drawCozyChibiEye = (ex, ey, isRight) => {
    const rx = eyeStyle === 'focused' ? 25 : 28;
    const ry = eyeStyle === 'cheerful' ? 36 : eyeStyle === 'focused' ? 31 : 34;

    // 柔和眼周立體微陰影襯底
    ctx.fillStyle = 'rgba(120, 76, 58, 0.16)';
    ctx.beginPath();
    ctx.ellipse(ex, ey - 2, rx + 5, ry + 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 主眼體：深濃濃縮咖啡 → 暖焦糖琥珀漸層
    const g = ctx.createLinearGradient(ex, ey - ry, ex, ey + ry);
    g.addColorStop(0, '#1C1311');
    g.addColorStop(0.62, '#34221C');
    g.addColorStop(1, '#7D4E38');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // 眼底暖琥珀微笑反光弧
    ctx.fillStyle = 'rgba(235, 172, 122, 0.55)';
    ctx.beginPath();
    ctx.ellipse(ex, ey + ry * 0.52, rx * 0.62, ry * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    // 清透圓潤主高光＋微星點副高光
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - rx * 0.34, ey - ry * 0.34, rx * 0.38, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(ex + rx * 0.32, ey + ry * 0.26, rx * 0.17, 0, Math.PI * 2);
    ctx.fill();

    // 柔和上眼瞼弧線（女角帶一抹精緻俏麗微翹眼尾）
    ctx.strokeStyle = '#211613';
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(ex, ey + 4, rx + 4, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    if (isFemale) {
      const dir = isRight ? 1 : -1;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(ex + dir * (rx + 1), ey - 10);
      ctx.quadraticCurveTo(ex + dir * (rx + 12), ey - 16, ex + dir * (rx + 16), ey - 23);
      ctx.stroke();
    }
  };
  drawCozyChibiEye(cx - 102, cy + 4, false);
  drawCozyChibiEye(cx + 102, cy + 4, true);

  // 4. 溫柔可愛微笑嘴型
  ctx.strokeStyle = '#B85D54';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  if (eyeStyle === 'cheerful') {
    ctx.fillStyle = '#EC827E';
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy + 68);
    ctx.quadraticCurveTo(cx, cy + 72, cx + 24, cy + 68);
    ctx.quadraticCurveTo(cx + 20, cy + 98, cx, cy + 98);
    ctx.quadraticCurveTo(cx - 20, cy + 98, cx - 24, cy + 68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy + 58, 25, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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

  _clearBodyModel() {
    const disposedGeos = new Set();
    this.bodyGroup.traverse((child) => {
      if (
        child.isMesh &&
        child.geometry &&
        child.geometry !== sharedShadowGeo &&
        child.geometry !== sharedHitProxyGeo &&
        !disposedGeos.has(child.geometry)
      ) {
        child.geometry.dispose();
        disposedGeos.add(child.geometry);
      }
    });
    while (this.bodyGroup.children.length > 0) {
      this.bodyGroup.remove(this.bodyGroup.children[0]);
    }
  }

  dispose() {
    this._clearBodyModel();
    this.parts = {};
    this.coffeeCup = null;
    this.snackPlate = null;
    this.wateringCan = null;
    this.shadowDisc = null;
    this.hitProxy = null;
  }

  buildModel(presetId) {
    this._clearBodyModel();

    const preset = NPC_PRESETS[presetId] || AVATAR_MAP[presetId] || AVATAR_PRESETS[0];
    this.presetId = preset.id;
    const isFemaleStyle = preset.id === 'female' || ['bob', 'bun', 'ponytail', 'twinBun'].includes(preset.hairStyle);

    // 自然適度次表面補光（臉蛋清透紅潤不黑臉，夜間也不會過度發亮！）
    const skinMat = getToonLitMat(preset.skin, 0.24);
    const hairMat = getToonLitMat(preset.hair, 0.10);
    const hairHiMat = getToonLitMat(preset.hairHighlight || preset.hair, 0.15);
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
        this.snackPivot.add(this.snackPivot);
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
      new THREE.SphereGeometry(0.272, 18, 14, Math.PI * 0.5 - 0.80, 1.60, 0.92, 1.32),
      new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false })
    );
    facePatch.scale.set(1.04, 0.97, 1.0);
    facePatch.userData.skipBatch = true;
    headGroup.add(facePatch);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), skinMat);
    nose.position.set(0, -0.026, 0.271);
    headGroup.add(nose);

    [-0.28, 0.28].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), skinMat);
      ear.scale.set(0.68, 1.0, 0.85);
      ear.position.set(ex, -0.018, 0.01);
      headGroup.add(ear);
    });

    if (preset.accessory === 'apronCap') {
      // ===== 工讀生專屬：森林松綠質感棒球帽＋帽緣下方自然深栗棕短髮（帽髮分明、精緻不禿頭！） =====
      // 1. 帽緣下方先鋪設整齊的深栗棕內層短髮：後頸漸層髮尾＋耳上清爽鬢角＋帽簷下微露碎瀏海
      const underBackHair = new THREE.Mesh(
        new THREE.SphereGeometry(0.279, 16, 10, Math.PI * 1.05, Math.PI * 0.90, Math.PI * 0.42, Math.PI * 0.24),
        hairMat
      );
      underBackHair.scale.set(1.04, 0.97, 1.02);
      underBackHair.position.set(0, 0.012, -0.006);
      headGroup.add(underBackHair);

      // 後頸 5 束柔順深栗棕髮尾（在松綠帽下緣自然探出，顏色對比清楚好看！）
      [-0.14, -0.07, 0, 0.07, 0.14].forEach((nx) => {
        const tuft = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.07, 5, 8), hairMat);
        tuft.position.set(nx, -0.075, -0.258 + Math.abs(nx) * 0.15);
        tuft.rotation.set(0.22, 0, nx * -0.4);
        headGroup.add(tuft);
      });

      // 兩側耳上自然短鬢角與額角碎髮（不擋耳、不擋眼）
      [-1, 1].forEach((side) => {
        const sideburn = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.085, 5, 8), hairMat);
        sideburn.position.set(side * 0.262, 0.072, 0.075);
        sideburn.rotation.set(-0.28, side * 0.15, side * -0.12);
        headGroup.add(sideburn);
      });
      [-0.08, 0.02, 0.10].forEach((fx, idx) => {
        const peekBang = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.065, 5, 8), idx === 1 ? hairHiMat : hairMat);
        peekBang.position.set(fx, 0.125, 0.238);
        peekBang.rotation.set(0.35, 0, 0.35 - idx * 0.25);
        headGroup.add(peekBang);
      });

      // 2. 森林松綠立體六片式棒球帽冠＋米白帽簷飾條与徽章
      const capCrown = new THREE.Mesh(
        new THREE.SphereGeometry(0.288, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.43),
        hatMat
      );
      capCrown.scale.set(1.05, 1.0, 1.03);
      capCrown.position.set(0, 0.038, -0.004);
      headGroup.add(capCrown);

      const capBackBand = new THREE.Mesh(
        new THREE.SphereGeometry(0.286, 16, 8, Math.PI * 1.08, Math.PI * 0.84, Math.PI * 0.38, Math.PI * 0.14),
        hatMat
      );
      capBackBand.scale.set(1.05, 0.98, 1.03);
      capBackBand.position.set(0, 0.034, -0.004);
      headGroup.add(capBackBand);

      // 帽前米白小圓徽章（文創質感跳色）
      const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.012, 12), hatTrimMat);
      emblem.rotation.x = Math.PI * 0.36;
      emblem.position.set(0, 0.205, 0.238);
      headGroup.add(emblem);

      const capBtn = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), hatTrimMat);
      capBtn.position.set(0, 0.318, -0.005);
      headGroup.add(capBtn);

      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.236, 0.246, 0.022, 16, 1, false, -Math.PI * 0.40, Math.PI * 0.80),
        hatMat
      );
      visor.position.set(0, 0.142, 0.135);
      visor.rotation.x = 0.06;
      headGroup.add(visor);

      const visorTrim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.244, 0.250, 0.010, 16, 1, false, -Math.PI * 0.40, Math.PI * 0.80),
        hatTrimMat
      );
      visorTrim.position.set(0, 0.136, 0.142);
      visorTrim.rotation.x = 0.06;
      headGroup.add(visorTrim);
    } else {
      // ===== 細緻圓滑多束層次髮型＋挑染光澤髮絲（無尖角多邊形感、無西瓜皮、後腦 100% 飽滿！） =====
      const topCrown = new THREE.Mesh(
        new THREE.SphereGeometry(0.288, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.36),
        hairMat
      );
      topCrown.scale.set(1.06, 1.02, 1.04);
      topCrown.position.set(0, 0.032, -0.005);
      headGroup.add(topCrown);

      const backSkullShell = new THREE.Mesh(
        new THREE.SphereGeometry(0.290, 20, 12, Math.PI * 1.02, Math.PI * 0.96, Math.PI * 0.28, Math.PI * 0.38),
        hairMat
      );
      backSkullShell.scale.set(1.06, 0.98, 1.05);
      backSkullShell.position.set(0, 0.022, -0.008);
      headGroup.add(backSkullShell);

      // 頭頂圓潤蓬鬆分線髮流＋挑染亮澤束（取代生硬三角錐，呈現絲滑髮流感！）
      [
        [-0.09, 0.272, 0.05, 0.068, 0.15, 0.18, 0.22, 1.26, hairMat],
        [0.09, 0.268, 0.04, 0.064, 0.14, 0.14, -0.22, -1.24, hairMat],
        [-0.03, 0.292, 0.08, 0.036, 0.13, 0.22, 0.12, 1.15, hairHiMat],
        [0.06, 0.286, 0.07, 0.032, 0.11, 0.18, -0.15, -1.12, hairHiMat],
      ].forEach(([cx0, cy0, cz0, r, len, rx, ry, rz, mat]) => {
        const wave = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 10), mat);
        wave.scale.set(1.0, 1.0, 0.72);
        wave.position.set(cx0, cy0, cz0);
        wave.rotation.set(rx, ry, rz);
        headGroup.add(wave);
      });

      // 柔順弧形呆毛（圓滑膠囊微彎，不尖刺）
      const ahoge = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.075, 5, 8), hairHiMat);
      ahoge.position.set(0.025, 0.335, 0.02);
      ahoge.rotation.set(-0.18, 0, -0.52);
      headGroup.add(ahoge);

      // 細緻 7 束圓滑斜分空氣瀏海（使用高段數橢圓柔順髮束＋挑染亮絲，自然貼合額頭弧度！）
      const bangLocks = [
        [-0.195, 0.158, 0.185, 0.044, 0.095, 0.34, -0.28, 0.46, hairMat],
        [-0.132, 0.182, 0.222, 0.048, 0.105, 0.28, -0.16, 0.34, hairMat],
        [-0.062, 0.195, 0.242, 0.036, 0.100, 0.25, -0.06, 0.26, hairHiMat],
        [-0.005, 0.198, 0.248, 0.050, 0.105, 0.24, 0.04, 0.18, hairMat],
        [0.068, 0.204, 0.242, 0.044, 0.092, 0.24, 0.12, -0.22, hairMat],
        [0.125, 0.192, 0.224, 0.034, 0.088, 0.28, 0.18, -0.34, hairHiMat],
        [0.182, 0.164, 0.192, 0.042, 0.092, 0.34, 0.26, -0.44, hairMat],
      ];
      bangLocks.forEach(([bx, by, bz, r, len, rx, ry, rz, mat]) => {
        const strand = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 10), mat);
        strand.scale.set(1.05, 1.0, 0.56);
        strand.position.set(bx, by, bz);
        strand.rotation.set(rx, ry, rz);
        headGroup.add(strand);
      });

      // 兩側耳上柔順鬢髮束（完整露出雙耳）
      [-1, 1].forEach((side) => {
        const temple = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.105, 6, 8), hairMat);
        temple.scale.set(0.72, 1.0, 1.08);
        temple.position.set(side * 0.256, 0.112, 0.078);
        temple.rotation.set(-0.36, side * 0.2, side * -0.16);
        headGroup.add(temple);
      });

      // 專屬後髮造型（高辨識度剪影！）
      if (preset.hairStyle === 'bob') {
        const bobAngles = [-0.94, -0.68, -0.44, -0.22, 0, 0.22, 0.44, 0.68, 0.94];
        bobAngles.forEach((ang, idx) => {
          const rad = 0.258;
          const lx = Math.sin(ang) * rad * 1.06;
          const lz = -Math.cos(ang) * rad - 0.015;
          const mat = idx === 2 || idx === 6 ? hairHiMat : hairMat;
          const tuft = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.155, 6, 10), mat);
          tuft.scale.set(1.05, 1.0, 0.80);
          tuft.position.set(lx, -0.016 - (idx % 2) * 0.006, lz);
          tuft.rotation.set(-0.18, -ang, Math.sin(ang) * 0.14);
          headGroup.add(tuft);
        });
      } else if (preset.hairStyle === 'twinBun') {
        // 俏皮雙丸子頭（Chloe 專屬高辨識度剪影！）
        [-0.20, 0.20].forEach((bx) => {
          const bun = new THREE.Mesh(new THREE.SphereGeometry(0.108, 12, 10), hairMat);
          bun.position.set(bx, 0.245, -0.12);
          headGroup.add(bun);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.018, 6, 12), accentMat);
          ring.position.set(bx * 0.86, 0.21, -0.105);
          ring.rotation.set(0.45, bx > 0 ? 0.5 : -0.5, 0);
          headGroup.add(ring);
        });
      } else if (preset.hairStyle === 'bun') {
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.128, 14, 12), hairMat);
        bun.position.set(0, 0.235, -0.215);
        headGroup.add(bun);
        const hiStreak = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 6, 12, Math.PI), hairHiMat);
        hiStreak.position.set(0, 0.25, -0.215);
        headGroup.add(hiStreak);
        const hairTie = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.022, 6, 12), accentMat);
        hairTie.position.set(0, 0.19, -0.19);
        hairTie.rotation.x = 0.72;
        headGroup.add(hairTie);
      } else if (preset.hairStyle === 'ponytail') {
        const tailUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.076, 0.16, 6, 10), hairMat);
        tailUpper.position.set(0, 0.145, -0.27);
        tailUpper.rotation.set(0.55, 0, 0);
        headGroup.add(tailUpper);
        const tailLower = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.13, 6, 10), hairHiMat);
        tailLower.position.set(0, 0.035, -0.335);
        tailLower.rotation.set(0.28, 0, 0);
        headGroup.add(tailLower);
        const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.02, 6, 12), accentMat);
        ribbon.position.set(0, 0.21, -0.23);
        ribbon.rotation.x = 0.65;
        headGroup.add(ribbon);
      } else if (preset.hairStyle === 'fluffy') {
        [
          [-0.14, 0.255, 0.02, 0.102, hairMat],
          [0, 0.28, 0.04, 0.112, hairHiMat],
          [0.14, 0.255, 0.02, 0.102, hairMat],
          [-0.12, 0.11, -0.235, 0.095, hairMat],
          [0.12, 0.11, -0.235, 0.095, hairMat],
          [0, 0.07, -0.255, 0.098, hairHiMat],
        ].forEach(([fx, fy, fz, r, mat]) => {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
          puff.position.set(fx, fy, fz);
          headGroup.add(puff);
        });
      } else {
        // short / parted 圓潤層次後頸髮束（不用尖角 Cone，呈現乾淨服貼層次！）
        [-0.16, -0.08, 0, 0.08, 0.16].forEach((nx, i) => {
          const napeLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.085, 5, 8), i === 2 ? hairHiMat : hairMat);
          napeLock.scale.set(1.0, 1.0, 0.72);
          napeLock.position.set(nx, -0.048, -0.258 + Math.abs(nx) * 0.18);
          napeLock.rotation.set(0.20, 0, (i - 2) * -0.08);
          headGroup.add(napeLock);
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
      targetBodyZ = isTypingNow ? 0.14 : 0.08;
      lHipX = -Math.PI * 0.47;
      rHipX = -Math.PI * 0.47;
      lKneeX = Math.PI * 0.47;
      rKneeX = Math.PI * 0.47;

      if (isTypingNow) {
        // 雙臂前伸內聚，雙手手掌直接落於桌面機械鍵盤鍵帽上方輕快敲擊！
        const tFast = this.animTime * 20;
        lArmX = -1.29 + Math.sin(tFast) * 0.09;
        rArmX = -1.29 + Math.cos(tFast + 0.7) * 0.09;
        lArmZ = -0.17;
        rArmZ = 0.17;
        headPitch = 0.12 + Math.sin(this.animTime * 7) * 0.028;
      } else {
        lArmX = -0.52 + Math.sin(this.animTime * 3.5) * 0.03;
        rArmX = -0.52 + Math.cos(this.animTime * 3.5) * 0.03;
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
      lArmZ = -0.16;
      rArmZ = 0.16;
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
        lArmZ = -0.32 + Math.abs(Math.sin(t * 1.2)) * 0.26;
        if (!hasCoffee) {
          rArmX = -1.1;
          rArmZ = 0.32 - Math.abs(Math.sin(t * 1.2)) * 0.26;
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
