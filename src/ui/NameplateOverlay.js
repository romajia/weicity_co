/**
 * 高效能 3D 角色頭頂名牌與氣泡對話 2D 投影覆蓋層 (NameplateOverlay)
 * - 支援 showPill 控制：NPC 平時完全隱藏頭頂白框（畫面清爽不凌亂），僅於滑鼠移至身上時才浮現！
 * - 同時跳過無須顯示的 NPC 3D→2D 矩陣投影與 DOM transform，每幀省下約 90% 覆蓋層排版開銷！
 */

import * as THREE from 'three';
import { WORK_STATUSES } from '../config/avatars.js';

export class NameplateOverlay {
  constructor(layerEl) {
    this.layerEl = layerEl;
    this.entries = new Map();
    this._projVec = new THREE.Vector3();
  }

  _ensureEntry(uid, isLocal) {
    let entry = this.entries.get(uid);
    if (entry) return entry;

    const el = document.createElement('div');
    el.className = 'avatar-nameplate';
    el.style.display = 'none';

    const bubbleEl = document.createElement('div');
    bubbleEl.className = 'nameplate-bubble hidden';
    el.appendChild(bubbleEl);

    const pillEl = document.createElement('div');
    pillEl.className = `nameplate-pill ${isLocal ? 'is-local' : ''}`;

    const statusEl = document.createElement('span');
    statusEl.className = 'text-xs leading-none';

    const nameEl = document.createElement('span');
    nameEl.className = 'nameplate-name';

    const roleEl = document.createElement('span');
    roleEl.className = 'nameplate-role';

    pillEl.append(statusEl, nameEl, roleEl);
    el.appendChild(pillEl);

    this.layerEl.appendChild(el);
    entry = {
      el,
      pillEl,
      bubbleEl,
      statusEl,
      nameEl,
      roleEl,
      cache: { status: '', name: '', role: null, bubble: '', isEmote: false, showPill: true, active: false },
    };
    this.entries.set(uid, entry);
    return entry;
  }

  update(camera, renderedPlayers) {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const now = Date.now();
    const activeIds = new Set();

    for (let i = 0; i < renderedPlayers.length; i += 1) {
      const p = renderedPlayers[i];
      activeIds.add(p.uid);

      const showPill = p.showPill !== false;
      const bubble = p.bubble;
      const showBubble = Boolean(bubble && bubble.text && now - (bubble.ts || 0) < 5200);

      // 若頭頂白框與氣泡皆不需顯示（例如一般未懸停的 NPC），完全略過 DOM 與 3D 投影計算！
      if (!showPill && !showBubble) {
        const existing = this.entries.get(p.uid);
        if (existing && existing.cache.active) {
          existing.cache.active = false;
          existing.el.style.display = 'none';
        }
        continue;
      }

      const entry = this._ensureEntry(p.uid, p.isLocal);
      const c = entry.cache;

      if (c.showPill !== showPill) {
        c.showPill = showPill;
        entry.pillEl.style.display = showPill ? '' : 'none';
      }

      if (showPill) {
        const statusMeta = WORK_STATUSES[p.status] || WORK_STATUSES.available;
        if (c.status !== statusMeta.emoji) {
          c.status = statusMeta.emoji;
          entry.statusEl.textContent = statusMeta.emoji;
        }

        const nick = p.nickname || '夥伴';
        if (c.name !== nick) {
          c.name = nick;
          entry.nameEl.textContent = nick;
        }

        const role = p.role || '';
        if (c.role !== role) {
          c.role = role;
          if (role) {
            entry.roleEl.textContent = role;
            entry.roleEl.style.display = '';
          } else {
            entry.roleEl.style.display = 'none';
          }
        }
      }

      const nextBubbleText = showBubble ? bubble.text : '';
      const nextIsEmote = showBubble && Boolean(bubble.isEmote);
      if (c.bubble !== nextBubbleText || c.isEmote !== nextIsEmote) {
        c.bubble = nextBubbleText;
        c.isEmote = nextIsEmote;
        if (showBubble) {
          entry.bubbleEl.textContent = nextBubbleText;
          entry.bubbleEl.classList.remove('hidden');
          entry.bubbleEl.classList.toggle('emote-bubble', nextIsEmote);
        } else {
          entry.bubbleEl.classList.add('hidden');
        }
      }

      p.avatar.getHeadWorldPosition(this._projVec);
      this._projVec.project(camera);

      if (this._projVec.z > 1 || this._projVec.z < -1) {
        if (c.active) {
          c.active = false;
          entry.el.style.display = 'none';
        }
        continue;
      }

      const sx = (this._projVec.x * 0.5 + 0.5) * width;
      const sy = (-this._projVec.y * 0.5 + 0.5) * height - 10;

      if (sx < -120 || sx > width + 120 || sy < -60 || sy > height + 60) {
        if (c.active) {
          c.active = false;
          entry.el.style.display = 'none';
        }
        continue;
      }

      if (!c.active) {
        c.active = true;
        entry.el.style.display = 'flex';
      }
      entry.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }

    for (const [uid, entry] of this.entries.entries()) {
      if (!activeIds.has(uid)) {
        entry.el.remove();
        this.entries.delete(uid);
      }
    }
  }
}
