/**
 * 玻璃會議室互動共享白板彈窗 (WhiteboardModal)
 * - 支援全員即時新增、勾選完成、刪除待辦便利貼
 * - 支援一鍵開啟外部語音／視訊會議連結（如 Google Meet / Discord）
 */

const COLOR_STYLES = {
  amber: 'bg-amber-50 border-amber-200',
  sage: 'bg-emerald-50/90 border-emerald-200',
  sky: 'bg-sky-50 border-sky-200',
  rose: 'bg-rose-50 border-rose-200',
};

export class WhiteboardModal {
  constructor({ onAdd, onToggle, onDelete, onVisibilityChange }) {
    this.modalEl = document.getElementById('whiteboard-modal');
    this.closeBtn = document.getElementById('btn-close-whiteboard');
    this.formEl = document.getElementById('whiteboard-form');
    this.inputEl = document.getElementById('whiteboard-input');
    this.colorEl = document.getElementById('whiteboard-color');
    this.listEl = document.getElementById('whiteboard-list');
    this.linkLabelEl = document.getElementById('meeting-link-label');
    this.linkBtnEl = document.getElementById('btn-join-meeting-link');

    this.onAdd = onAdd;
    this.onToggle = onToggle;
    this.onDelete = onDelete;
    this.onVisibilityChange = onVisibilityChange;

    this.items = [];
    this.meetingLink = null;
    this.isOpen = false;

    this._bindEvents();
  }

  _bindEvents() {
    this.closeBtn.addEventListener('click', () => this.close());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });

    this.formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.inputEl.value.trim();
      if (!text) return;
      this.inputEl.value = '';
      this.onAdd?.(text, this.colorEl.value);
    });
  }

  updateData(items, meetingLink) {
    this.items = Array.isArray(items) ? items : [];
    this.meetingLink = meetingLink || null;
    this._render();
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
    const url = this.meetingLink?.url || '';
    if (url) {
      this.linkLabelEl.textContent = this.meetingLink.label || url;
      this.linkBtnEl.href = url;
      this.linkBtnEl.classList.remove('opacity-50', 'pointer-events-none');
    } else {
      this.linkLabelEl.textContent = '尚未設定（請管理員於後台設定）';
      this.linkBtnEl.href = '#';
      this.linkBtnEl.classList.add('opacity-50', 'pointer-events-none');
    }

    this.listEl.innerHTML = '';
    if (this.items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'col-span-full text-center py-12 text-xs text-wood-600/80';
      empty.textContent = '白板目前還沒有便利貼，快在上方寫下第一項待辦事項吧 ✨';
      this.listEl.appendChild(empty);
      return;
    }

    this.items.forEach((item) => {
      const card = document.createElement('div');
      const colorCls = COLOR_STYLES[item.color] || COLOR_STYLES.amber;
      card.className = `rounded-2xl border p-3.5 shadow-sm flex flex-col justify-between gap-2.5 transition ${colorCls} ${item.done ? 'opacity-70' : ''}`;

      const top = document.createElement('div');
      top.className = 'flex items-start gap-2.5';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = Boolean(item.done);
      checkbox.className = 'mt-0.5 w-4 h-4 accent-wood-600 rounded cursor-pointer shrink-0';
      checkbox.addEventListener('change', () => this.onToggle?.(item.id));

      const textEl = document.createElement('p');
      textEl.className = `text-xs sm:text-sm font-semibold text-wood-800 leading-relaxed break-words flex-1 ${item.done ? 'line-through text-wood-600' : ''}`;
      textEl.textContent = item.text;

      top.append(checkbox, textEl);

      const foot = document.createElement('div');
      foot.className = 'flex items-center justify-between text-[11px] text-wood-600 pt-1 border-t border-black/5';

      const authorEl = document.createElement('span');
      authorEl.textContent = `貼上者：${item.author || '同事'}`;

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'px-2 py-0.5 rounded-lg hover:bg-rose-100 text-rose-600 font-bold transition';
      delBtn.textContent = '刪除';
      delBtn.addEventListener('click', () => this.onDelete?.(item.id));

      foot.append(authorEl, delBtn);
      card.append(top, foot);
      this.listEl.appendChild(card);
    });
  }
}
