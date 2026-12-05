/**
 * 桌面咖啡與點心放置／點擊拾取／持久化保存／30 分鐘過期追蹤管理器 (TableItemManager)
 * - 共用幾何與材質快取，並以單一隱形圓球 hitProxy 提供非遞迴極速射線檢測
 * - 凍結桌面靜態物品矩陣（matrixAutoUpdate = false），消除每幀多餘運算
 */

import * as THREE from 'three';
import { createCoffeeCupMesh, createSnackPlateMesh } from './AvatarFactory.js';

export const COFFEE_EXPIRE_MS = 30 * 60 * 1000;
const TABLE_ITEMS_STORAGE_KEY = 'weicity_table_items_v2';

let _ringGeo = null;
let _snackRingMat = null;
let _coffeeRingMat = null;
let _hitGeo = null;
let _hitMat = null;

function ensureSharedTableAssets() {
  if (_ringGeo) return;
  _ringGeo = new THREE.RingGeometry(0.085, 0.115, 14);
  _snackRingMat = new THREE.MeshBasicMaterial({
    color: 0xD99A6C,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  _coffeeRingMat = new THREE.MeshBasicMaterial({
    color: 0x6E927B,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  _hitGeo = new THREE.SphereGeometry(0.16, 8, 6);
  _hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
}

export class TableItemManager {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map();
    ensureSharedTableAssets();
    this._restoreFromStorage();
  }

  _persistToStorage() {
    const serialized = Array.from(this.items.values()).map((it) => ({
      id: it.id,
      kind: it.kind,
      zone: it.zone,
      seatId: it.seatId,
      ownerUid: it.ownerUid,
      placedAt: it.placedAt,
      servedByIntern: it.servedByIntern,
      pos: it.pos,
      standPos: it.standPos,
    }));
    try {
      localStorage.setItem(TABLE_ITEMS_STORAGE_KEY, JSON.stringify(serialized));
    } catch {
      // 忽略配額例外
    }
  }

  _restoreFromStorage() {
    try {
      const raw = localStorage.getItem(TABLE_ITEMS_STORAGE_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return;
      arr.forEach((rec) => {
        if (rec?.pos) this._spawnMeshEntry(rec, false);
      });
    } catch {
      // 忽略損壞快取
    }
  }

  placeItem({ kind, zone, seatId = null, ownerUid = null, pos, standPos, servedByIntern = false }) {
    const id = `ti_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    return this._spawnMeshEntry({
      id,
      kind,
      zone,
      seatId,
      ownerUid,
      placedAt: Date.now(),
      servedByIntern,
      pos: { ...pos },
      standPos: standPos ? { ...standPos } : { x: pos.x, z: pos.z },
    }, true);
  }

  _spawnMeshEntry(rec, shouldPersist) {
    const group = new THREE.Group();
    const prop = rec.kind === 'snack' ? createSnackPlateMesh() : createCoffeeCupMesh();
    group.add(prop);

    const ring = new THREE.Mesh(_ringGeo, rec.kind === 'snack' ? _snackRingMat : _coffeeRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.004;
    group.add(ring);

    const label = rec.kind === 'snack'
      ? (rec.servedByIntern ? '點擊享用貴賓手作點心 🍪' : '點擊拿起桌上的點心 🍪')
      : (rec.servedByIntern ? '點擊拿起貴賓招待咖啡 ☕' : '點擊拿起桌上的咖啡 ☕');

    const hitSphere = new THREE.Mesh(_hitGeo, _hitMat);
    hitSphere.position.y = 0.09;
    hitSphere.userData = {
      interactType: 'tableItem',
      tableItemId: rec.id,
      interactLabel: label,
    };
    group.add(hitSphere);

    group.position.set(rec.pos.x, rec.pos.y, rec.pos.z);
    group.updateMatrixWorld(true);
    group.traverse((obj) => {
      obj.matrixAutoUpdate = false;
    });
    this.scene.add(group);

    const entry = { ...rec, mesh: group, hitProxy: hitSphere };
    this.items.set(rec.id, entry);
    if (shouldPersist) this._persistToStorage();
    return entry;
  }

  getItem(id) {
    return this.items.get(id) || null;
  }

  removeItem(id) {
    const entry = this.items.get(id);
    if (!entry) return null;
    this.scene.remove(entry.mesh);
    const disposedGeos = new Set();
    entry.mesh.traverse((child) => {
      if (
        child.isMesh &&
        child.geometry &&
        child.geometry !== _ringGeo &&
        child.geometry !== _hitGeo &&
        !disposedGeos.has(child.geometry)
      ) {
        child.geometry.dispose();
        disposedGeos.add(child.geometry);
      }
    });
    this.items.delete(id);
    this._persistToStorage();
    return entry;
  }

  getInteractableProxies() {
    const out = [];
    this.items.forEach((it) => {
      if (it.hitProxy) out.push(it.hitProxy);
    });
    return out;
  }

  getExpiredDeskCoffees(now = Date.now(), forceAll = false) {
    const out = [];
    this.items.forEach((item) => {
      if (item.kind !== 'coffee') return;
      if (item.zone !== 'desk' && item.zone !== 'meeting') return;
      if (forceAll || now - item.placedAt >= COFFEE_EXPIRE_MS) {
        out.push(item);
      }
    });
    return out;
  }

  getLoungeItems() {
    const out = [];
    this.items.forEach((it) => {
      if (it.zone === 'lounge') out.push(it);
    });
    return out;
  }

  hasInternServedLounge() {
    for (const it of this.items.values()) {
      if (it.zone === 'lounge' && it.servedByIntern) return true;
    }
    return false;
  }
}
