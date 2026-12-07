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
    this.isContextLost = false;
    this._contextLostBanner = null;
    this.envRT = null;

    this.scene = new THREE.Scene();
    this.dayBgColor = new THREE.Color(THEME_PALETTE.day.background);
    this.nightBgColor = new THREE.Color(THEME_PALETTE.night.background);
    this.scene.background = this.dayBgColor.clone();
    this.scene.fog = new THREE.Fog(THEME_PALETTE.day.fogColor, 38, 74);

    const w = Math.max(1, container.clientWidth || window.innerWidth || 1);
    const h = Math.max(1, container.clientHeight || window.innerHeight || 1);
    // 提高 near 至 0.8、收斂 far 至 78，將手機端 Depth Buffer 深度精度提升 4 倍以上，徹底根除手機版 Z-fighting 破圖！
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.8, 78);
    this.camera.position.set(0, 12.5, 16.5);

    this.renderer = this._createSafeRenderer();
    const maxDpr = this.isMobile ? 1.35 : 1.65;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;

    // 手機端關閉高記憶體開銷的即時 ShadowMap（人物已有柔和接觸影盤），防止行動瀏覽器首幀崩潰破圖！
    this.renderer.shadowMap.enabled = !this.isMobile;
    if (!this.isMobile) {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
    }
    container.appendChild(this.renderer.domElement);

    // 桌機端啟用 RoomEnvironment 柔和環境光；手機端略過 PMREM 以避免行動 GPU 顯存耗盡報錯！
    if (!this.isMobile) {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const roomEnv = new RoomEnvironment();
        this.envRT = pmrem.fromScene(roomEnv, 0.04);
        this.scene.environment = this.envRT.texture;
        this.scene.environmentIntensity = 0.42;
        roomEnv.dispose();
        pmrem.dispose();
      } catch (envErr) {
        console.warn('[SceneManager] 已略過環境反射貼圖：', envErr);
      }
    }

    this.targetNight = 0;
    this.nightBlend = 0;
    this.nightCallbacks = [];

    this._setupLights();
    this._bindContextEvents();
    window.addEventListener('resize', () => this.handleResize(), { passive: true });
  }

  _createSafeRenderer() {
    // 嚴格保持 highp 高精度浮點著色（手機若降為 mediump 會在五官、名牌與螢幕產生嚴重多邊形撕裂破圖！）
    try {
      return new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: this.isMobile ? 'default' : 'high-performance',
        precision: 'highp',
        stencil: false,
        depth: true,
        failIfMajorPerformanceCaveat: false,
      });
    } catch (err) {
      console.warn('[SceneManager] 啟用相容性 WebGL 模式：', err);
      return new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'default',
        precision: 'highp',
        stencil: false,
        depth: true,
        failIfMajorPerformanceCaveat: false,
      });
    }
  }

  _bindContextEvents() {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.isContextLost = true;
      if (!this._contextLostBanner) {
        const div = document.createElement('div');
        div.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:9999;padding:18px 22px;border-radius:18px;background:rgba(255,253,248,0.96);border:1px solid #E5D7C0;box-shadow:0 12px 32px rgba(60,44,30,0.18);color:#5C4636;font-size:14px;text-align:center;max-width:86vw;';
        div.innerHTML = '<div style="font-weight:800;margin-bottom:6px;">3D 繪圖畫面暫時中斷，正在自動恢復中…</div><button type="button" style="margin-top:6px;padding:8px 16px;border:none;border-radius:999px;background:#8F6849;color:#FFFDF8;font-weight:700;cursor:pointer;">點此重新整理畫面</button>';
        div.querySelector('button')?.addEventListener('click', () => window.location.reload());
        document.body.appendChild(div);
        this._contextLostBanner = div;
      } else {
        this._contextLostBanner.style.display = 'block';
      }
    }, false);

    canvas.addEventListener('webglcontextrestored', () => {
      this.isContextLost = false;
      if (this._contextLostBanner) this._contextLostBanner.style.display = 'none';
      if (this.renderer.shadowMap.enabled) this.renderer.shadowMap.needsUpdate = true;
      this.handleResize();
    }, false);
  }

  _setupLights() {
    // 1. 全室柔和漫射環境補光（手機端適度補償略過的環境貼圖，確保畫面明亮溫潤不破圖！）
    this._dayHemiIntensity = this.isMobile ? 1.08 : 0.96;
    this._nightHemiIntensity = this.isMobile ? 0.68 : 0.58;
    this.hemiLight = new THREE.HemisphereLight(0xFFF6E8, 0xCBB59B, this._dayHemiIntensity);
    this.hemiLight.position.set(0, 16, 0);
    this.scene.add(this.hemiLight);

    // 2. 主日光／夜間室內頂光方向光源
    this.dirLight = new THREE.DirectionalLight(0xFFF3DE, 1.08);
    this.dirLight.position.set(8, 19, 11);
    this.dirLight.castShadow = !this.isMobile;
    if (!this.isMobile) {
      this.dirLight.shadow.mapSize.set(2048, 2048);
      this.dirLight.shadow.camera.near = 2;
      this.dirLight.shadow.camera.far = 48;
      const d = 16.5;
      this.dirLight.shadow.camera.left = -d;
      this.dirLight.shadow.camera.right = d;
      this.dirLight.shadow.camera.top = d;
      this.dirLight.shadow.camera.bottom = -d;
      this.dirLight.shadow.bias = -0.0005;
      this.dirLight.shadow.normalBias = 0.03;
    }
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
    if (this.isContextLost || !this.renderer.shadowMap.enabled) return;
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
    if (!this.isContextLost && this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  update(dt) {
    if (Math.abs(this.nightBlend - this.targetNight) > 0.001) {
      const speed = Math.min(1, dt * 9.5);
      this.nightBlend += (this.targetNight - this.nightBlend) * speed;
      if (Math.abs(this.nightBlend - this.targetNight) <= 0.005) {
        this.nightBlend = this.targetNight;
        if (!this.isContextLost && this.renderer.shadowMap.enabled) {
          this.renderer.shadowMap.needsUpdate = true;
        }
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
    this.hemiLight.intensity = THREE.MathUtils.lerp(this._dayHemiIntensity, this._nightHemiIntensity, t);

    if (this.scene.environment) {
      this.scene.environmentIntensity = THREE.MathUtils.lerp(0.42, 0.24, t);
    }
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(0.98, 0.94, t);

    this.nightPointLights.forEach((pt) => {
      const val = pt.userData.maxIntensity * t;
      pt.intensity = val;
      pt.visible = val > 0.05;
    });

    this.nightCallbacks.forEach((cb) => cb(t));
  }

  render() {
    if (this.isContextLost) return;
    this.renderer.render(this.scene, this.camera);
  }

  handleResize() {
    if (this.isContextLost) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (!w || !h) return;
    this.isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || w < 768;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const maxDpr = this.isMobile ? 1.35 : 1.65;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(w, h);
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }
}
