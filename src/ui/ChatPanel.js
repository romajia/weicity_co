/**
 * 3 區域多人即時聊天室面板（辦公區 / 會議室 / 沙發區）(ChatPanel)
 * - 支援各區域獨立訊息紀錄持久化（網頁關閉後重新開啟紀錄完整保留）
 * - 雙分頁與雲端多人即時同步收訊與未讀紅點提醒
 */

const CHANNEL_EMPTY_HINT = {
  office: '💻 辦公區目前安靜無聲，快發一句招呼暖場吧 👋',
  meeting: '🤝 會議室頻道尚無訊息，可在這裡同步會議討論筆記 📝',
  lounge: '🛋️ 沙發休憩區閒聊頻道，喝杯咖啡配點心輕鬆聊 ☕🍪',
};

export class ChatPanel {
  constructor({ sessionId, onSend, onVisibilityChange }) {
    this.sessionId = sessionId;
    this.onSend = onSend;
    this.onVisibilityChange = onVisibilityChange;

    this.panelEl = document.getElementById('chat-panel');
    this.messagesEl = document.getElementById('chat-messages');
    this.formEl = document.getElementById('chat-form');
    this.inputEl = document.getElementById('chat-input');
    this.closeBtn = document.getElementById('btn-close-chat');
    this.unreadDot = document.getElementById('chat-unread-dot');
    this.tabs = Array.from(document.querySelectorAll('.chat-tab'));

    this.activeChannel = 'office';
    this.logs = { office: [], meeting: [], lounge: [] };
    this.unreadByChannel = { office: false, meeting: false, lounge: false };
    this.isOpen = false;

    this._bindEvents();
  }

  _bindEvents() {
    this.closeBtn.addEventListener('click', () => this.close());

    this.tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        this.switchChannel(tab.dataset.channel);
      });
    });

    this.formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.inputEl.value.trim();
      if (!text) return;
      this.inputEl.value = '';
      this.onSend?.(this.activeChannel, text);
    });
  }

  switchChannel(channel) {
    if (!['office', 'meeting', 'lounge'].includes(channel)) return;
    this.activeChannel = channel;
    this.unreadByChannel[channel] = false;
    this._syncTabVisuals();
    this._renderMessages();
  }

  setMessages(channel, messages) {
    if (!['office', 'meeting', 'lounge'].includes(channel)) return;
    this.logs[channel] = Array.isArray(messages) ? messages : [];
    if (this.isOpen && channel === this.activeChannel) {
      this._renderMessages();
    }
  }

  notifyIncoming(channel = 'office') {
    if (!this.isOpen) {
      this.unreadDot.classList.remove('hidden');
      this.unreadByChannel[channel] = true;
    } else if (channel !== this.activeChannel) {
      this.unreadByChannel[channel] = true;
    }
    this._syncTabVisuals();
  }

  _syncTabVisuals() {
    this.tabs.forEach((t) => {
      const ch = t.dataset.channel;
      t.classList.toggle('active-tab', ch === this.activeChannel);
      let dot = t.querySelector('.tab-unread-dot');
      if (this.unreadByChannel[ch] && ch !== this.activeChannel) {
        if (!dot) {
          dot = document.createElement('span');
          dot.className = 'tab-unread-dot absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-500';
          t.appendChild(dot);
        }
      } else if (dot) {
        dot.remove();
      }
    });
  }

  toggle(channel = null) {
    if (channel && channel !== this.activeChannel) {
      this.activeChannel = channel;
    }
    if (this.isOpen) this.close();
    else this.open();
  }

  open() {
    this.isOpen = true;
    this.unreadDot.classList.add('hidden');
    this.unreadByChannel[this.activeChannel] = false;
    this._syncTabVisuals();
    this.panelEl.classList.remove('hidden');
    this.panelEl.classList.add('flex');
    this._renderMessages();
    this.onVisibilityChange?.(true);
    setTimeout(() => this.inputEl.focus(), 60);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.panelEl.classList.add('hidden');
    this.panelEl.classList.remove('flex');
    this.onVisibilityChange?.(false);
  }

  _renderMessages() {
    const list = this.logs[this.activeChannel] || [];
    this.messagesEl.innerHTML = '';

    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'text-center text-xs text-wood-600/80 py-10 px-4';
      empty.textContent = CHANNEL_EMPTY_HINT[this.activeChannel] || '目前尚無訊息';
      this.messagesEl.appendChild(empty);
      return;
    }

    list.forEach((msg) => {
      const isMe = msg.uid === this.sessionId;
      const row = document.createElement('div');
      row.className = `flex flex-col ${isMe ? 'items-end' : 'items-start'}`;

      const meta = document.createElement('div');
      meta.className = 'flex items-center gap-1.5 text-[10px] text-wood-600 mb-0.5 px-1';
      const timeStr = new Date(msg.ts || Date.now()).toLocaleTimeString('zh-TW', {
        hour: '2-digit',
        minute: '2-digit',
      });
      meta.textContent = `${msg.nickname || '夥伴'}${msg.role ? `・${msg.role}` : ''}  ${timeStr}`;

      const bubble = document.createElement('div');
      bubble.className = isMe
        ? 'max-w-[82%] px-3 py-1.5 rounded-2xl rounded-br-sm bg-wood-500 text-white text-xs sm:text-sm leading-relaxed break-words shadow-sm'
        : 'max-w-[82%] px-3 py-1.5 rounded-2xl rounded-bl-sm bg-white border border-cream-300 text-wood-800 text-xs sm:text-sm leading-relaxed break-words shadow-sm';
      bubble.textContent = msg.text;

      row.append(meta, bubble);
      this.messagesEl.appendChild(row);
    });

    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }
}
