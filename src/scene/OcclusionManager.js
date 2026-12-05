/**
 * 高效能 Raycaster 牆面與玻璃隔間遮擋半透明化管理器 (OcclusionManager)
 * - 優化 1：射線檢測節流至每 65ms（約 15Hz），大幅減少每幀幾何 Raycast CPU 負荷
 * - 優化 2：預先攤平快取各群組 Mesh，零 traverse()、零每幀 Vector3 GC，僅在透明度變化時寫入材質
 */

import * as THREE from 'three';

export class OcclusionManager {
  constructor(camera, occludableGroups) {
    this.camera = camera;
    this.groups = occludableGroups || [];
    this.raycaster = new THREE.Raycaster();
    this.dirVec = new THREE.Vector3();
    this.targetVec1 = new THREE.Vector3();
    this.targetVec2 = new THREE.Vector3();

    this.rayMeshes = [];
    this.groupEntries = [];
    this.occludedSet = new Set();
    this.rayCooldown = 0;

    this.groups.forEach((group) => {
      const fadeMeshes = [];
      group.traverse((child) => {
        if (child.isMesh && child.material && !child.userData.skipOcclusion) {
          fadeMeshes.push(child);
          // 只用尺寸較大的牆板／玻璃面參與射線測試，忽略微小裝飾提升 4x 檢測速度
          const geo = child.geometry;
          if (!geo.boundingSphere) geo.computeBoundingSphere();
          if ((geo.boundingSphere?.radius || 0) >= 0.45) {
            this.rayMeshes.push(child);
          }
        }
      });
      this.groupEntries.push({
        group,
        fadeMeshes,
        curScale: 1.0,
      });
    });
  }

  update(dt, playerPosition) {
    if (!playerPosition || this.rayMeshes.length === 0) return;

    this.rayCooldown -= dt;
    if (this.rayCooldown <= 0) {
      this.rayCooldown = 0.065;
      this.occludedSet.clear();

      this.targetVec1.set(playerPosition.x, 1.05, playerPosition.z);
      this.targetVec2.set(playerPosition.x * 0.45, 0.85, playerPosition.z * 0.45);
      const targets = [this.targetVec1, this.targetVec2];

      for (let i = 0; i < 2; i += 1) {
        const target = targets[i];
        this.dirVec.subVectors(target, this.camera.position);
        const dist = this.dirVec.length();
        if (dist < 0.5) continue;
        this.dirVec.multiplyScalar(1 / dist);

        this.raycaster.set(this.camera.position, this.dirVec);
        this.raycaster.far = dist - 0.35;

        const hits = this.raycaster.intersectObjects(this.rayMeshes, false);
        for (let h = 0; h < hits.length; h += 1) {
          const owner = hits[h].object.userData.occludableOwner;
          if (owner) this.occludedSet.add(owner);
        }
      }
    }

    const speed = Math.min(1, dt * 12);
    for (let i = 0; i < this.groupEntries.length; i += 1) {
      const entry = this.groupEntries[i];
      const targetScale = this.occludedSet.has(entry.group) ? 0.16 : 1.0;
      if (Math.abs(targetScale - entry.curScale) < 0.003) continue;

      entry.curScale += (targetScale - entry.curScale) * speed;
      if (Math.abs(targetScale - entry.curScale) < 0.004) entry.curScale = targetScale;

      const isFading = entry.curScale < 0.985;
      const meshes = entry.fadeMeshes;
      for (let m = 0; m < meshes.length; m += 1) {
        const child = meshes[m];
        const baseOpacity = child.userData.baseOpacity ?? 1;
        const baseTransparent = Boolean(child.userData.baseTransparent);
        const mat = child.material;
        mat.opacity = Math.min(baseOpacity, baseOpacity * entry.curScale);
        mat.transparent = isFading || baseTransparent;
        mat.depthWrite = !isFading && !baseTransparent;
      }
    }
  }
}
