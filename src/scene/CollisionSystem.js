/**
 * 完整桌椅碰撞與 A* 自動避障尋路系統 (CollisionSystem)
 * - 處理 AABB 碰撞與滑牆移動（WASD / 虛擬搖桿）
 * - 建置網格地圖提供高速 8 方向 A* 尋路與路徑直線化平滑
 * - 保證所有起身點與互動站立點皆位於安全可行走區域
 */

import { OFFICE_BOUNDS, STATIC_COLLIDERS, SEAT_MAP } from '../config/officeLayout.js';

const ASTAR_DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
];

export class CollisionSystem {
  constructor() {
    this.playerRadius = 0.34;
    this.colliders = STATIC_COLLIDERS.map((c) => ({ ...c }));

    // 網格 A* 尋路設定与預分配緩衝區（零執行期 GC 記憶體分配！）
    this.cellSize = 0.45;
    this.originX = -OFFICE_BOUNDS.width / 2;
    this.originZ = -OFFICE_BOUNDS.depth / 2;
    this.cols = Math.ceil(OFFICE_BOUNDS.width / this.cellSize);
    this.rows = Math.ceil(OFFICE_BOUNDS.depth / this.cellSize);
    const total = this.cols * this.rows;
    this.grid = new Uint8Array(total);
    this._gScore = new Float32Array(total);
    this._fScore = new Float32Array(total);
    this._cameFrom = new Int32Array(total);
    this._closed = new Uint8Array(total);
    this._inOpen = new Uint8Array(total);

    this._bakeWalkableGrid();
  }

  _bakeWalkableGrid() {
    // 尋路網格保留比實際移動碰撞半徑多 0.08m 安全護欄，徹底避免貼角卡點
    const navRadius = this.playerRadius + 0.08;
    for (let r = 0; r < this.rows; r += 1) {
      for (let c = 0; c < this.cols; c += 1) {
        const { x, z } = this._cellToWorld(c, r);
        const blocked = this.isPointBlocked(x, z, navRadius);
        this.grid[r * this.cols + c] = blocked ? 1 : 0;
      }
    }
  }

  _worldToCell(x, z) {
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.originX) / this.cellSize)));
    const r = Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.originZ) / this.cellSize)));
    return { c, r };
  }

  _cellToWorld(c, r) {
    return {
      x: this.originX + (c + 0.5) * this.cellSize,
      z: this.originZ + (r + 0.5) * this.cellSize,
    };
  }

  isPointBlocked(x, z, radius = this.playerRadius) {
    if (
      x < OFFICE_BOUNDS.minX + radius * 0.3 ||
      x > OFFICE_BOUNDS.maxX - radius * 0.3 ||
      z < OFFICE_BOUNDS.minZ + radius * 0.3 ||
      z > OFFICE_BOUNDS.maxZ - radius * 0.3
    ) {
      return true;
    }

    for (let i = 0; i < this.colliders.length; i += 1) {
      const box = this.colliders[i];
      if (
        x + radius > box.minX &&
        x - radius < box.maxX &&
        z + radius > box.minZ &&
        z - radius < box.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * 自由移動時的滑牆碰撞解析（供 WASD 與手機虛擬搖桿使用）
   */
  resolveMove(curX, curZ, dx, dz) {
    let nextX = curX + dx;
    let nextZ = curZ + dz;

    if (!this.isPointBlocked(nextX, nextZ)) {
      return { x: nextX, z: nextZ, collided: false };
    }

    // 若起點本身位於推進桌緣的椅子碰撞邊界內（如會議室椅子剛起身），平滑導引脫離至最近安全可行走點，絕不原地卡死！
    if (this.isPointBlocked(curX, curZ)) {
      const escape = this.findNearestWalkable(curX, curZ);
      const ex = escape.x - curX;
      const ez = escape.z - curZ;
      const ed = Math.hypot(ex, ez);
      const stepLen = Math.max(0.08, Math.hypot(dx, dz));
      if (ed <= stepLen + 0.04) {
        return { x: escape.x, z: escape.z, collided: false };
      }
      return {
        x: curX + (ex / ed) * stepLen,
        z: curZ + (ez / ed) * stepLen,
        collided: false,
      };
    }

    // 嘗試沿 X 軸或 Z 軸單獨滑行
    const canX = !this.isPointBlocked(nextX, curZ);
    const canZ = !this.isPointBlocked(curX, nextZ);

    if (canX && !canZ) return { x: nextX, z: curZ, collided: true };
    if (canZ && !canX) return { x: curX, z: nextZ, collided: true };
    if (canX && canZ) {
      return Math.abs(dx) >= Math.abs(dz)
        ? { x: nextX, z: curZ, collided: true }
        : { x: curX, z: nextZ, collided: true };
    }

    return { x: curX, z: curZ, collided: true };
  }

  /**
   * 若座標落在障礙物內，尋找最近的可行走安全點
   */
  findNearestWalkable(worldX, worldZ) {
    if (!this.isPointBlocked(worldX, worldZ)) {
      return { x: worldX, z: worldZ };
    }
    const start = this._worldToCell(worldX, worldZ);
    for (let ring = 1; ring <= 10; ring += 1) {
      let best = null;
      let bestDist = Infinity;
      for (let dr = -ring; dr <= ring; dr += 1) {
        for (let dc = -ring; dc <= ring; dc += 1) {
          if (Math.abs(dr) !== ring && Math.abs(dc) !== ring) continue;
          const nc = start.c + dc;
          const nr = start.r + dr;
          if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;
          if (this.grid[nr * this.cols + nc] === 0) {
            const wp = this._cellToWorld(nc, nr);
            const d = Math.hypot(wp.x - worldX, wp.z - worldZ);
            if (d < bestDist) {
              bestDist = d;
              best = wp;
            }
          }
        }
      }
      if (best) return best;
    }
    return { x: -7.5, z: 5.5 };
  }

  /**
   * 取得某座位的安全起身位置（防卡死保證）
   */
  getSafeExitForSeat(seatId) {
    const seat = SEAT_MAP[seatId];
    if (!seat) return { x: -7.5, z: 5.5 };
    return this.findNearestWalkable(seat.exitPos.x, seat.exitPos.z);
  }

  /**
   * 網格 A* 自動避障尋路（重用預分配 TypedArray，零 GC！）
   */
  findPath(startX, startZ, targetX, targetZ) {
    const safeStart = this.findNearestWalkable(startX, startZ);
    const safeTarget = this.findNearestWalkable(targetX, targetZ);

    if (this._hasLineOfSight(safeStart.x, safeStart.z, safeTarget.x, safeTarget.z)) {
      return [safeTarget];
    }

    const sCell = this._worldToCell(safeStart.x, safeStart.z);
    const tCell = this._worldToCell(safeTarget.x, safeTarget.z);
    const startKey = sCell.r * this.cols + sCell.c;
    const goalKey = tCell.r * this.cols + tCell.c;
    if (startKey === goalKey) return [safeTarget];

    const gScore = this._gScore;
    const fScore = this._fScore;
    const cameFrom = this._cameFrom;
    const closed = this._closed;
    const inOpen = this._inOpen;
    gScore.fill(Infinity);
    fScore.fill(Infinity);
    cameFrom.fill(-1);
    closed.fill(0);
    inOpen.fill(0);

    gScore[startKey] = 0;
    fScore[startKey] = Math.hypot(tCell.c - sCell.c, tCell.r - sCell.r);

    const openList = [startKey];
    inOpen[startKey] = 1;

    const dirs = ASTAR_DIRS;

    let found = false;
    let iter = 0;
    const maxIter = 2400;

    while (openList.length > 0 && iter < maxIter) {
      iter += 1;
      // 取出 fScore 最小節點
      let bestIdx = 0;
      let current = openList[0];
      let bestF = fScore[current];
      for (let i = 1; i < openList.length; i += 1) {
        const k = openList[i];
        if (fScore[k] < bestF) {
          bestF = fScore[k];
          current = k;
          bestIdx = i;
        }
      }

      if (current === goalKey) {
        found = true;
        break;
      }

      openList[bestIdx] = openList[openList.length - 1];
      openList.pop();
      inOpen[current] = 0;
      closed[current] = 1;

      const cr = Math.floor(current / this.cols);
      const cc = current % this.cols;

      for (let d = 0; d < dirs.length; d += 1) {
        const [dc, dr, cost] = dirs[d];
        const nc = cc + dc;
        const nr = cr + dr;
        if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;
        const nKey = nr * this.cols + nc;
        if (closed[nKey] || this.grid[nKey] === 1) continue;

        // 防止斜切穿角
        if (dc !== 0 && dr !== 0) {
          if (this.grid[cr * this.cols + nc] === 1 || this.grid[nr * this.cols + cc] === 1) {
            continue;
          }
        }

        const tentativeG = gScore[current] + cost;
        if (tentativeG < gScore[nKey]) {
          cameFrom[nKey] = current;
          gScore[nKey] = tentativeG;
          fScore[nKey] = tentativeG + Math.hypot(tCell.c - nc, tCell.r - nr);
          if (!inOpen[nKey]) {
            openList.push(nKey);
            inOpen[nKey] = 1;
          }
        }
      }
    }

    if (!found) return [];

    // 回溯並轉世界座標
    const rawPath = [];
    let cur = goalKey;
    while (cur !== -1 && cur !== startKey) {
      const r = Math.floor(cur / this.cols);
      const c = cur % this.cols;
      rawPath.push(this._cellToWorld(c, r));
      cur = cameFrom[cur];
    }
    rawPath.reverse();
    if (rawPath.length > 0) {
      rawPath[rawPath.length - 1] = safeTarget;
    }

    return this._smoothPath(safeStart, rawPath);
  }

  _hasLineOfSight(x1, z1, x2, z2) {
    const navRadius = this.playerRadius + 0.08;
    const dist = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(2, Math.ceil(dist / 0.18));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      if (this.isPointBlocked(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t, navRadius)) {
        return false;
      }
    }
    return true;
  }

  _smoothPath(start, points) {
    if (points.length <= 2) return points;
    const result = [];
    let anchor = start;
    let idx = 0;

    while (idx < points.length) {
      let furthest = idx;
      for (let j = points.length - 1; j > idx; j -= 1) {
        if (this._hasLineOfSight(anchor.x, anchor.z, points[j].x, points[j].z)) {
          furthest = j;
          break;
        }
      }
      result.push(points[furthest]);
      anchor = points[furthest];
      idx = furthest + 1;
    }
    return result;
  }
}
