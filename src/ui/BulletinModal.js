/**
 * 公司公佈欄與上班打卡彈窗 (BulletinModal)
 * - 支援多則公告列表展示（置頂徽章、標題、內文、更新時間）與每日打卡統計
 */

export class BulletinModal {
  constructor({ onCheckIn, onVisibilityChange }) {
    this.modalEl = document.getElementById('bulletin-modal');
    this.closeBtn = document.getElementById('btn-close-bulletin');
    this.dateEl = document.getElementById('bulletin-date');
    this.annCountEl = document.getElementById('bulletin-ann-count');
    this.annListEl = document.getElementById('bulletin-announcements-list');
    this.checkinTotalEl = document.getElementById('bulletin-checkin-total');
    this.onlineTotalEl = document.getElementById('bulletin-online-total');
    this.myStatusEl = document.getElementById('bulletin-my-status');
    this.checkinBtn = document.getElementById('btn-do-checkin');
    this.listEl = document.getElementById('bulletin-checkin-list');

    this.onCheckIn = onCheckIn;
    this.onVisibilityChange = onVisibilityChange;
    this.isOpen = false;
    this.lastData = null;

    this._bindEvents();
  }

  _bindEvents() {
    this.closeBtn.addEventListener('click', () => this.close());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });
    this.checkinBtn.addEventListener('click', () => this.onCheckIn?.());
  }

  updateData(data) {
    this.lastData = data;
    if (this.isOpen) this._render();
  }

  open() {
    this.isOpen = true;
    this._render();
    this.modalEl.classList.remove('hidden');
    this.modalEl.classList.add('flex');
    this.onVisibilityChange?.(true);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.modalEl.classList.add('hidden');
    this.modalEl.classList.remove('flex');
    this.onVisibilityChange?.(false);
  }

  _render() {
    const data = this.lastData;
    if (!data) return;

    const todayStr = new Date().toLocaleDateString('zh-TW', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'short',
    });
    this.dateEl.textContent = todayStr;

    const anns = Array.isArray(data.announcements) ? data.announcements : [];
    if (this.annCountEl) this.annCountEl.textContent = `共 ${anns.length} 則公告`;

    if (this.annListEl) {
      this.annListEl.innerHTML = '';
      if (anns.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'rounded-2xl bg-cream-100 border border-cream-300 p-4 text-xs text-wood-600 text-center';
        empty.textContent = '目前尚無公司公告，請管理員從後台新增。';
        this.annListEl.appendChild(empty);
      } else {
        anns.forEach((ann) => {
          const card = document.createElement('div');
          card.className = `rounded-2xl border p-3.5 ${ann.pinned ? 'bg-amber-50/70 border-amber-200' : 'bg-cream-100 border-cream-300'}`;

          const top = document.createElement('div');
          top.className = 'flex items-center justify-between gap-2 mb-1';

          const title = document.createElement('div');
          title.className = 'text-xs sm:text-sm font-extrabold text-wood-800';
          title.textContent = `${ann.pinned ? '📌 ' : ''}${ann.title || '團隊公告'}`;

          const meta = document.createElement('span');
          meta.className = 'text-[10px] text-wood-500 shrink-0';
          meta.textContent = ann.updatedAt
            ? new Date(ann.updatedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
            : '';

          top.append(title, meta);

          const body = document.createElement('p');
          body.className = 'text-xs sm:text-sm text-wood-700 whitespace-pre-line leading-relaxed';
          body.textContent = ann.text || '';

          card.append(top, body);
          this.annListEl.appendChild(card);
        });
      }
    }

    const checkIns = data.checkIns || [];
    this.checkinTotalEl.textContent = String(checkIns.length);
    this.onlineTotalEl.textContent = String(data.onlineCount || 1);

    const myChecked = checkIns.some((c) => c.nickname === data.myNickname);
    if (myChecked) {
      this.myStatusEl.textContent = '✅ 您今日已完成上班打卡，祝工作順心！';
      this.checkinBtn.textContent = '已完成打卡 ✓';
      this.checkinBtn.disabled = true;
      this.checkinBtn.classList.add('opacity-65', 'cursor-not-allowed');
    } else {
      this.myStatusEl.textContent = '今天尚未打卡，點右側按鈕完成上班報到！';
      this.checkinBtn.textContent = '🔔 上班打卡';
      this.checkinBtn.disabled = false;
      this.checkinBtn.classList.remove('opacity-65', 'cursor-not-allowed');
    }

    this.listEl.innerHTML = '';
    if (checkIns.length === 0) {
      const span = document.createElement('span');
      span.className = 'text-xs text-wood-600/80';
      span.textContent = '今天還沒有同事打卡，搶當第一位早鳥夥伴吧！';
      this.listEl.appendChild(span);
    } else {
      checkIns.forEach((c) => {
        const tag = document.createElement('span');
        tag.className = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cream-200 text-wood-800 text-xs font-semibold';
        tag.textContent = `${c.nickname} (${c.time})`;
        this.listEl.appendChild(tag);
      });
    }
  }
}
