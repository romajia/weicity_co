/**
 * Three.js 0.170.0 極速高質感場景管理器 (SceneManager)
 * - 白天溫潤柔和奶油原木採光 ⇄ 夜間明亮溫馨工作室暖白吊燈照明（徹底解決夜間太黑與臉黑問題！）
 * - 極致效能調校：
 *   1. 鎖定 DPR ≤ 1.15，高解析筆電／平板 GPU 零像素填充瓶頸
 *   2. 靜態場景陰影僅在初始化與日夜過渡時繪製（桌機模式）；手機端關閉 Shadow Pass 與 PBR 著色器，避免行動 GPU 崩潰白屏
 *   3. 完整 webglcontextlost / webglcontextrestored 偵測與恢復提示機制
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

    const w = container.clientWidth || window.innerWidth || 1;
    const h = container.clientHeight || window.innerHeight || 1;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 110);
    this.camera.position.set(0, 12.5, 16.5);

    this.renderer = this._createSafeRenderer();
    const maxDpr = this.isMobile ? 1.0 : 1.15;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = this.isMobile ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;

    // 手機端關閉即時 ShadowMap（人物已有接觸影盤），大幅降低首幀著色器編譯與 GPU 記憶體開銷
    this.renderer.shadowMap.enabled = !this.isMobile;
    if (!this.isMobile) {
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
    }
    container.appendChild(this.renderer.domElement);

    // 手機端略過高記憶體開銷的 PMREMGenerator 環境貼圖，避免行動 GPU 觸發 webglcontextlost
    if (!this.isMobile) {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const roomEnv = new RoomEnvironment();
        this.envRT = pmrem.fromScene(roomEnv, 0.04);
        this.scene.environment = this.envRT.texture;
        this.scene.environmentIntensity = 0.42;
        roomEnv.dispose();
        pmrem.dispose();
      } catch (err) {
        console.warn('[SceneManager] 略過環境貼圖初始化：', err);
      }
    }

    this.targetNight = 0;
    this.nightBlend = 0;
    this.nightCallbacks = [];

    this._setupLights();
    this._bindContextEvents();
    this._onResize = () => this.handleResize();
    window.addEventListener('resize', this._onResize, { passive: true });
  }

  _createSafeRenderer() {
    const primaryOpts = {
      antialias: !this.isMobile,
      powerPreference: this.isMobile ? 'default' : 'high-performance',
      precision: this.isMobile ? 'mediump' : 'highp',
      stencil: false,
      depth: true,
      preserveDrawingBuffer: false,
      failIfMajorPerformanceCaveat: false,
    };
    try {
      return new THREE.WebGLRenderer(primaryOpts);
    } catch (primaryErr) {
      console.warn('[SceneManager] 標準 WebGL 初始化失敗，嘗試降階模式：', primaryErr);
      return new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'default',
        precision: 'mediump',
        stencil: false,
        depth: true,
        preserveDrawingBuffer: false,
        failIfMajorPerformanceCaveat: false,
      });
    }
  }

  /**
   * 行動裝置首幀降載最佳化：
   * 1. 將高開銷 PBR MeshStandardMaterial 轉為輕量 MeshLambertMaterial，大幅減少著色器編譯時間與 VRAM
   * 2. 關閉 CanvasTexture 的 Mipmap 生成，節省約 33% 貼圖顯存並避免首幀 GPU 超時崩潰
   */
  optimizeSceneForMobile() {
    if (!this.isMobile) return;
    const matMap = new Map();
    const optimizedTextures = new Set();

    const optimizeTex = (tex) => {
      if (!tex || optimizedTextures.has(tex)) return;
      optimizedTextures.add(tex);
      if (tex.isCanvasTexture) {
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = 1;
        tex.needsUpdate = true;
      }
    };

    const convertMaterial = (mat) => {
      if (!mat) return mat;
      optimizeTex(mat.map);
      optimizeTex(mat.emissiveMap);

      if (!mat.isMeshStandardMaterial) return mat;
      if (matMap.has(mat)) return matMap.get(mat);

      const lambert = new THREE.MeshLambertMaterial({
        color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
        map: mat.map || null,
        emissive: mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000),
        emissiveMap: mat.emissiveMap || null,
        emissiveIntensity: mat.emissiveIntensity ?? 1,
        transparent: Boolean(mat.transparent),
        opacity: mat.opacity ?? 1,
        side: mat.side,
        depthWrite: mat.depthWrite,
        depthTest: mat.depthTest,
        visible: mat.visible,
        fog: mat.fog,
      });
      lambert.name = mat.name;
      lambert.userData = { ...mat.userData };
      matMap.set(mat, lambert);
      mat.dispose();
      return lambert;
    };

    this.scene.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = false;
      obj.receiveShadow = false;
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map(convertMaterial);
      } else if (obj.material) {
        obj.material = convertMaterial(obj.material);
      }
    });
  }

  _bindContextEvents() {
    const canvas = this.renderer.domElement;

    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.isContextLost = true;
      console.warn('[SceneManager] WebGL context lost，已暫停渲染並等待恢復...');
      this._showContextLostBanner();
    }, false);

    canvas.addEventListener('webglcontextrestored', () => {
      this.isContextLost = false;
      this._hideContextLostBanner();
      if (this.renderer.shadowMap.enabled) {
        this.renderer.shadowMap.needsUpdate = true;
      }
      this.handleResize();
      console.info('[SceneManager] WebGL context restored');
    }, false);
  }

  _showContextLostBanner() {
    if (this._contextLostBanner) {
      this._contextLostBanner.style.display = 'flex';
      return;
    }
    const banner = document.createElement('div');
    banner.id = 'webgl-context-lost-banner';
    banner.style.cssText = [
      'position:fixed',
      'left:50%',
      'top:50%',
      'transform:translate(-50%,-50%)',
      'z-index:9999',
      'display:flex',
      'flex-direction:column',
      'align-items:center',
      'gap:10px',
      'padding:18px 22px',
      'border-radius:16px',
      'background:rgba(251,246,236,0.96)',
      'border:1px solid #D6C3A8',
      'box-shadow:0 10px 30px rgba(60,44,30,0.16)',
      'color:#5C4636',
      'font-family:"Noto Sans TC",sans-serif',
      'font-size:14px',
      'text-align:center',
      'max-width:84vw',
    ].join(';');
    banner.innerHTML =
      '<div style="font-weight:700;">3D 畫面暫時中斷，正在嘗試恢復中…</div>' +
      '<div style="font-size:12px;opacity:0.8;">若幾秒內未自動恢復，請點擊下方按鈕重新載入。</div>' +
      '<button type="button" style="margin-top:4px;padding:8px 16px;border:none;border-radius:999px;background:#8F6849;color:#FFFDF8;font-weight:600;cursor:pointer;">重新載入畫面</button>';
    const btn = banner.querySelector('button');
    if (btn) btn.addEventListener('click', () => window.location.reload());
    document.body.appendChild(banner);
    this._contextLostBanner = banner;
  }

  _hideContextLostBanner() {
    if (this._contextLostBanner) {
      this._contextLostBanner.style.display = 'none';
    }
  }

  _setupLights() {
    // 1. 全室柔和漫射環境補光（手機端略為提高補光以補償略過的 IBL 環境貼圖）
    const baseHemiIntensity = this.isMobile ? 1.12 : 0.96;
    this._dayHemiIntensity = baseHemiIntensity;
    this._nightHemiIntensity = this.isMobile ? 0.72 : 0.58;
    this.hemiLight = new THREE.HemisphereLight(0xFFF6E8, 0xCBB59B, baseHemiIntensity);
    this.hemiLight.position.set(0, 16, 0);
    this.scene.add(this.hemiLight);

    // 2. 主日光／夜間室內頂光方向光源
    this.dirLight = new THREE.DirectionalLight(0xFFF3DE, 1.08);
    this.dirLight.position.set(8, 19, 11);
    this.dirLight.castShadow = !this.isMobile;
    if (!this.isMobile) {
      this.dirLight.shadow.mapSize.set(1024, 1024);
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
    const gl = this.renderer.getContext?.();
    if (this.isContextLost || gl?.isContextLost?.()) {
      if (!this.isContextLost) {
        this.isContextLost = true;
        this._showContextLostBanner();
      }
      return;
    }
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
    const maxDpr = this.isMobile ? 1.0 : 1.15;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(w, h);
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }
}
