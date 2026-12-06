/**
 * 固定 4 方向視角切換與 OrbitControls 鏡頭控制器 (CameraController)
 * - 桌機：滑鼠右鍵拖曳旋轉鏡頭、滾輪縮放（左鍵保留給地板點擊尋路與物件互動）
 * - 支援「正面 / 左側 / 右側 / 上帝俯瞰全覽」平滑過渡
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA_PRESETS } from '../config/officeLayout.js';

export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.controls = new OrbitControls(camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.085;
    this.controls.enablePan = false;
    this.controls.minDistance = 6.5;
    this.controls.maxDistance = 32;
    this.controls.minPolarAngle = 0.2;
    this.controls.maxPolarAngle = Math.PI * 0.45;

    // 桌機：左鍵保留給點擊尋路與互動，右鍵拖曳旋轉鏡頭
    this.controls.mouseButtons = {
      LEFT: null,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };

    // 手機觸控：單指滑動旋轉、雙指縮放（輕點由 InteractionManager 判定）
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };

    this.currentPresetId = 'front';
    this.isTransitioning = false;
    this.desiredPos = new THREE.Vector3();
    this.desiredTarget = new THREE.Vector3();
    this.lastPlayerPos = null;

    // 使用者主動拖曳時立刻停止自動視角過渡動畫
    this.controls.addEventListener('start', () => {
      this.isTransitioning = false;
    });
  }

  setEnabled(enabled) {
    this.controls.enabled = Boolean(enabled);
  }

  setPreset(presetId, playerPos, instant = false) {
    const preset = CAMERA_PRESETS[presetId] || CAMERA_PRESETS.front;
    this.currentPresetId = preset.id;

    const baseTarget = preset.followPlayer && playerPos
      ? new THREE.Vector3(playerPos.x * 0.65, 0.9, playerPos.z * 0.65)
      : new THREE.Vector3(preset.fixedTarget.x, preset.fixedTarget.y, preset.fixedTarget.z);

    this.desiredTarget.copy(baseTarget);
    this.desiredPos.set(
      baseTarget.x + preset.offset.x,
      baseTarget.y + preset.offset.y,
      baseTarget.z + preset.offset.z
    );

    if (instant) {
      this.camera.position.copy(this.desiredPos);
      this.controls.target.copy(this.desiredTarget);
      this.isTransitioning = false;
      this.controls.update();
    } else {
      this.isTransitioning = true;
    }

    if (playerPos) {
      this.lastPlayerPos = { x: playerPos.x, z: playerPos.z };
    }
  }

  /**
   * 點擊任何人物時，平滑將鏡頭移至該角色的「正前方」黃金視角，讓使用者清楚正面面對角色！
   */
  focusCharacterFront(worldX, worldZ, faceRotY = 0) {
    const dist = 8.4;
    const height = 5.6;
    const camX = THREE.MathUtils.clamp(worldX + Math.sin(faceRotY) * dist, -14.5, 14.5);
    const camZ = THREE.MathUtils.clamp(worldZ + Math.cos(faceRotY) * dist, -10.5, 17.5);

    this.desiredTarget.set(worldX, 0.95, worldZ);
    this.desiredPos.set(camX, height, camZ);
    this.isTransitioning = true;
  }

  update(dt, playerPos) {
    const preset = CAMERA_PRESETS[this.currentPresetId] || CAMERA_PRESETS.front;

    if (this.isTransitioning) {
      const alpha = Math.min(1, dt * 6.0);
      this.camera.position.lerp(this.desiredPos, alpha);
      this.controls.target.lerp(this.desiredTarget, alpha);
      if (
        this.camera.position.distanceTo(this.desiredPos) < 0.08 &&
        this.controls.target.distanceTo(this.desiredTarget) < 0.08
      ) {
        this.isTransitioning = false;
      }
    } else if (preset.followPlayer && playerPos && this.lastPlayerPos) {
      // 柔和跟隨主角移動，同時完全保留使用者右鍵自訂旋轉角
      const dx = (playerPos.x - this.lastPlayerPos.x) * 0.65;
      const dz = (playerPos.z - this.lastPlayerPos.z) * 0.65;
      if (Math.abs(dx) > 0.0001 || Math.abs(dz) > 0.0001) {
        this.camera.position.x += dx;
        this.camera.position.z += dz;
        this.controls.target.x += dx;
        this.controls.target.z += dz;
      }
    }

    if (playerPos) {
      this.lastPlayerPos = { x: playerPos.x, z: playerPos.z };
    }

    this.controls.update();
  }
}
