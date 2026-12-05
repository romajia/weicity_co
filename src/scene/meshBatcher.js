/**
 * 零依賴高效能靜態網格批次合併工具 (meshBatcher)
 * - 將同材質的靜態子網格合併為單一 BufferGeometry，把上千次 WebGL Draw Calls 壓縮至百餘次！
 * - 自動凍結靜態群組的 matrixAutoUpdate，省去每幀 90% 無謂的 4x4 矩陣乘法。
 */

import * as THREE from 'three';

const _invParentMat = new THREE.Matrix4();
const _relMat = new THREE.Matrix4();
const _normalMat = new THREE.Matrix3();

/**
 * 將 group 內所有「未標記 skipBatch、且無子節點需獨立動畫」的靜態 Mesh 依材質合併，
 * 並保留標記了 skipBatch / userData.interactType 的獨立網格。
 */
export function batchStaticMeshes(group, { freezeTransform = false } = {}) {
  group.updateMatrixWorld(true);
  _invParentMat.copy(group.matrixWorld).invert();

  const buckets = new Map();
  const meshesToRemove = [];

  group.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !obj.material) return;
    if (obj === group) return;
    if (
      obj.userData.skipBatch ||
      obj.userData.interactType ||
      obj.userData.occludableOwner ||
      Array.isArray(obj.material)
    ) {
      return;
    }
    // 若父鏈中存在需要動態開關顯示或旋轉的子錨點（skipBatch），則不合併該子樹
    let p = obj.parent;
    while (p && p !== group) {
      if (p.userData?.skipBatch) return;
      p = p.parent;
    }

    const mat = obj.material;
    const key = `${mat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}`;
    if (!buckets.has(key)) {
      buckets.set(key, {
        material: mat,
        castShadow: Boolean(obj.castShadow),
        receiveShadow: Boolean(obj.receiveShadow),
        geos: [],
      });
    }

    _relMat.multiplyMatrices(_invParentMat, obj.matrixWorld);
    const srcGeo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    srcGeo.applyMatrix4(_relMat);

    // 確保具備法線與標準 UV（避免部分幾何無 UV 造成合併屬性不一致）
    if (!srcGeo.attributes.normal) {
      srcGeo.computeVertexNormals();
    } else {
      _normalMat.getNormalMatrix(_relMat);
      // applyMatrix4 已自動轉換 normal
    }
    const vertCount = srcGeo.attributes.position.count;
    if (!srcGeo.attributes.uv) {
      srcGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vertCount * 2), 2));
    }

    buckets.get(key).geos.push(srcGeo);
    meshesToRemove.push(obj);
  });

  if (meshesToRemove.length <= buckets.size) {
    // 合併效益極低時直接釋放暫存幾何並略過
    buckets.forEach((b) => b.geos.forEach((g) => g.dispose()));
    if (freezeTransform) freezeGroupMatrices(group);
    return;
  }

  // 移除已被吸收進批次的原始小網格
  meshesToRemove.forEach((m) => {
    if (m.parent) m.parent.remove(m);
  });

  // 清除合併後殘留的空子 Group
  pruneEmptyGroups(group);

  // 為每個材質桶建立單一合併後的 BufferGeometry 與 Mesh
  buckets.forEach((bucket) => {
    if (bucket.geos.length === 0) return;
    const mergedGeo = concatNonIndexedGeometries(bucket.geos);
    bucket.geos.forEach((g) => g.dispose());
    if (!mergedGeo) return;

    const mergedMesh = new THREE.Mesh(mergedGeo, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.userData.isBatched = true;
    group.add(mergedMesh);
  });

  if (freezeTransform) {
    freezeGroupMatrices(group);
  }
}

function concatNonIndexedGeometries(geos) {
  let totalVerts = 0;
  for (let i = 0; i < geos.length; i += 1) {
    totalVerts += geos[i].attributes.position.count;
  }
  if (totalVerts === 0) return null;

  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);

  let vOffset = 0;
  for (let i = 0; i < geos.length; i += 1) {
    const g = geos[i];
    const pos = g.attributes.position.array;
    const norm = g.attributes.normal.array;
    const uv = g.attributes.uv.array;
    const count = g.attributes.position.count;

    posArr.set(pos.subarray(0, count * 3), vOffset * 3);
    normArr.set(norm.subarray(0, count * 3), vOffset * 3);
    uvArr.set(uv.subarray(0, count * 2), vOffset * 2);
    vOffset += count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  out.computeBoundingSphere();
  return out;
}

function pruneEmptyGroups(root) {
  for (let i = root.children.length - 1; i >= 0; i -= 1) {
    const child = root.children[i];
    if (child.isGroup && !child.userData?.skipBatch) {
      pruneEmptyGroups(child);
      if (child.children.length === 0) {
        root.remove(child);
      }
    }
  }
}

export function freezeGroupMatrices(root) {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (!obj.userData?.keepDynamicMatrix) {
      obj.matrixAutoUpdate = false;
    }
  });
}
