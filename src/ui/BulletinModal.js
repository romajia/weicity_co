/**
 * 公司公佈欄・員工上班打卡與今日參觀訪客（客戶來訪）彈窗 (BulletinModal)
 * - 客戶／訪客（isGuest === true）：免員工打卡，顯示親切來訪歡迎訊息
 * - BOSS／員工（isGuest === false）：提供「🔔 員工打卡」按鈕，並可清楚檢視今日所有來訪客戶名單與時間
 */

export class BulletinModal {
  constructor({ onCheckIn, onVisibilityChange }) {
    this.modalEl = document.getElementById('bulletin-modal');
    this.closeBtn = document.getElementById('btn-close-bulletin');
    this.dateEl = document.getElementById('bulletin-date');
    this.annCountEl = document.getElementById('bulletin-ann-count');
    this.annListEl = document.getElementById('bulletin-announcements-list');
    this.visitorTotalEl = document.getElementById('bulletin-visitor-total');
    this.checkinTotalEl = document.getElementById('bulletin-checkin-total');
    this.onlineTotalEl = document.getElementById('bulletin-online-total');
    this.myStatusEl = document.getElementById('bulletin-my-status');
    this.checkinBtn = document.getElementById('btn-do-checkin');
    this.visitorListEl = document.getElementById('bulletin-visitor-list');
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
          card.className = `rounded-2xl border p-3.5 ${ann.pinned ? 'bg-amber-50 border-amber-200' : 'bg-cream-100 border-cream-300'}`;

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

    const visitors = Array.isArray(data.visitors) ? data.visitors : [];
    const checkIns = Array.isArray(data.checkIns) ? data.checkIns : [];
    if (this.visitorTotalEl) this.visitorTotalEl.textContent = String(visitors.length);
    this.checkinTotalEl.textContent = String(checkIns.length);
    this.onlineTotalEl.textContent = String(data.onlineCount || 1);

    // 客戶／參觀訪客免打卡（隱藏員工打卡鈕）；BOSS 與員工才顯示上班打卡鈕！
    if (data.isGuest) {
      this.myStatusEl.textContent = '✨ 您目前為貴賓客戶（免員工打卡），系統已自動登記您的來訪歡迎紀錄！';
      this.checkinBtn.classList.add('hidden');
    } else {
      this.checkinBtn.classList.remove('hidden');
      const myChecked = checkIns.some((c) => c.nickname === data.myNickname);
      if (myChecked) {
        this.myStatusEl.textContent = '✅ 您今日已完成員工上班打卡，祝工作順心！';
        this.checkinBtn.textContent = '已完成打卡 ✓';
        this.checkinBtn.disabled = true;
        this.checkinBtn.classList.add('opacity-65', 'cursor-not-allowed');
      } else {
        this.myStatusEl.textContent = '今天尚未打卡，點右側按鈕完成員工上班報到！';
        this.checkinBtn.textContent = '🔔 員工打卡';
        this.checkinBtn.disabled = false;
        this.checkinBtn.classList.remove('opacity-65', 'cursor-not-allowed');
      }
    }

    // 1. 今日參觀訪客（客戶來訪清單）
    if (this.visitorListEl) {
      this.visitorListEl.innerHTML = '';
      if (visitors.length === 0) {
        const span = document.createElement('span');
        span.className = 'text-xs text-wood-600/85';
        span.textContent = '今天尚無外部客戶／訪客上線參觀。';
        this.visitorListEl.appendChild(span);
      } else {
        visitors.forEach((v) => {
          const tag = document.createElement('span');
          tag.className = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-sage-400 text-wood-800 text-xs font-bold shadow-sm';
          tag.textContent = `👋 ${v.nickname} (${v.time || '今日'})`;
          this.visitorListEl.appendChild(tag);
        });
      }
    }

    // 2. 今日已打卡員工清單
    this.listEl.innerHTML = '';
    if (checkIns.length === 0) {
      const span = document.createElement('span');
      span.className = 'text-xs text-wood-600/80';
      span.textContent = '今天還沒有員工打卡報到。';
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
