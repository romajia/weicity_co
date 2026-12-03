/**
 * Three.js 0.170.0 極速高質感場景管理器 (SceneManager)
 * - 白天溫潤柔和奶油原木採光 ⇄ 夜間明亮溫馨工作室暖白吊燈照明（徹底解決夜間太黑與臉黑問題！）
 * - 極致效能調校：
 *   1. 鎖定 DPR ≤ 1.15，高解析筆電／平板 GPU 零像素填充瓶頸
 *   2. 靜態場景陰影僅在初始化與日夜過渡時繪製（行走期間 0 Shadow Pass，角色使用輕量接觸影盤）
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { THEME_PALETTE } from '../config/officeLayout.js';

export class SceneManager {
  constructor(container) {
    this.container = container;
    this.isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth < 768;

    this.scene = new THREE.Scene();
    this.dayBgColor = new THREE.Color(THEME_PALETTE.day.background);
    this.nightBgColor = new THREE.Color(THEME_PALETTE.night.background);
    this.scene.background = this.dayBgColor.clone();
    this.scene.fog = new THREE.Fog(THEME_PALETTE.day.fogColor, 38, 74);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 110);
    this.camera.position.set(0, 12.5, 16.5);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isMobile,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });
    const maxDpr = this.isMobile ? 1.0 : 1.15;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // 靜態建築與家具陰影僅於啟動與日夜切換時繪製，平時走路 0 次陰影重繪！
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.42;
    roomEnv.dispose();
    pmrem.dispose();

    this.targetNight = 0;
    this.nightBlend = 0;
    this.nightCallbacks = [];

    this._setupLights();
    window.addEventListener('resize', () => this.handleResize(), { passive: true });
  }

  _setupLights() {
    // 1. 全室柔和漫射環境補光（夜間保持充足暖白漫射，工作空間與人物臉龐明亮清晰！）
    this.hemiLight = new THREE.HemisphereLight(0xFFF6E8, 0xCBB59B, 0.96);
    this.hemiLight.position.set(0, 16, 0);
    this.scene.add(this.hemiLight);

    // 2. 主日光／夜間室內頂光方向光源
    this.dirLight = new THREE.DirectionalLight(0xFFF3DE, 1.08);
    this.dirLight.position.set(8, 19, 11);
    this.dirLight.castShadow = true;
    const shadowSize = this.isMobile ? 512 : 1024;
    this.dirLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 48;
    const d = 16.5;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.03;
    this.scene.add(this.dirLight);

    // 3. 夜間天花板 3500K 柔和主吊燈（調校至與白天相近的自然舒適亮度，不過亮刺眼也不昏暗！）
    const poolCoords = this.isMobile
      ? [
          { x: -6.0, y: 3.35, z: -2.6, dist: 19.0, maxIntensity: 10.5 },
          { x: 6.8, y: 3.35, z: 0.5, dist: 19.0, maxIntensity: 10.0 },
        ]
      : [
          { x: -6.0, y: 3.35, z: -5.4, dist: 15.5, maxIntensity: 8.2 },
          { x: -6.0, y: 3.35, z: 0.2, dist: 15.5, maxIntensity: 8.2 },
          { x: -4.2, y: 3.35, z: 5.6, dist: 15.0, maxIntensity: 7.5 },
          { x: 7.5, y: 3.35, z: -4.3, dist: 15.5, maxIntensity: 8.2 },
          { x: 7.8, y: 3.35, z: 4.8, dist: 16.5, maxIntensity: 8.2 },
        ];

    this.nightPointLights = poolCoords.map((cfg) => {
      const pt = new THREE.PointLight(0xFFE2B8, 0, cfg.dist, 1.45);
      pt.position.set(cfg.x, cfg.y, cfg.z);
      pt.visible = false;
      pt.userData.maxIntensity = cfg.maxIntensity;
      this.scene.add(pt);
      return pt;
    });

    this._dayDirColor = new THREE.Color(0xFFF3DE);
    this._nightDirColor = new THREE.Color(0xAFC2E8);
    this._dayHemiSky = new THREE.Color(0xFFF6E8);
    this._dayHemiGround = new THREE.Color(0xCBB59B);
    this._nightHemiSky = new THREE.Color(0x8D9EC4);
    this._nightHemiGround = new THREE.Color(0x786350);
  }

  onNightUpdate(callback) {
    this.nightCallbacks.push(callback);
  }

  requestShadowUpdate() {
    this.renderer.shadowMap.needsUpdate = true;
  }

  setNightMode(isNight, instant = false) {
    this.targetNight = isNight ? 1 : 0;
    if (instant) {
      this.nightBlend = this.targetNight;
      this._applyLighting(this.nightBlend);
    } else {
      this.nightBlend += (this.targetNight - this.nightBlend) * 0.36;
      this._applyLighting(this.nightBlend);
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  update(dt) {
    if (Math.abs(this.nightBlend - this.targetNight) > 0.001) {
      const speed = Math.min(1, dt * 9.5);
      this.nightBlend += (this.targetNight - this.nightBlend) * speed;
      if (Math.abs(this.nightBlend - this.targetNight) <= 0.005) {
        this.nightBlend = this.targetNight;
        this.renderer.shadowMap.needsUpdate = true;
      }
      this._applyLighting(this.nightBlend);
    }
  }

  _applyLighting(t) {
    this.scene.background.copy(this.dayBgColor).lerp(this.nightBgColor, t);
    if (this.scene.fog) {
      this.scene.fog.color.copy(this.scene.background);
    }

    this.dirLight.color.copy(this._dayDirColor).lerp(this._nightDirColor, t);
    this.dirLight.intensity = THREE.MathUtils.lerp(1.08, 0.36, t);

    this.hemiLight.color.copy(this._dayHemiSky).lerp(this._nightHemiSky, t);
    this.hemiLight.groundColor.copy(this._dayHemiGround).lerp(this._nightHemiGround, t);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.96, 0.58, t);

    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.42, 0.24, t);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(0.98, 0.94, t);

    this.nightPointLights.forEach((pt) => {
      const val = pt.userData.maxIntensity * t;
      pt.intensity = val;
      pt.visible = val > 0.05;
    });

    this.nightCallbacks.forEach((cb) => cb(t));
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  handleResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || w < 768;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const maxDpr = this.isMobile ? 1.0 : 1.15;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.needsUpdate = true;
  }
}
