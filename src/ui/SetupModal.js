/**
 * 歡迎進入與角色造型視窗 (SetupModal)
 * - 僅開放兩位真人 BOSS（maja / ezlife）登入與「👋 訪客進入」模式
 *   （若管理後台曾將某工位轉為真人同仁，也會自動於 BOSS/團隊區列示）
 * - 造型精簡為「🧑 男生造型」與「👩 女生造型」兩款精緻選項
 */

import { PLAYER_AVATARS } from '../config/avatars.js';
import { BOSS_ACCOUNTS } from '../config/officeLayout.js';

function hexColor(num) {
  return `#${num.toString(16).padStart(6, '0')}`;
}

export class SetupModal {
  constructor({ onSave, onVisibilityChange }) {
    this.modalEl = document.getElementById('setup-modal');
    this.closeBtn = document.getElementById('btn-close-setup');
    this.formEl = document.getElementById('setup-form');

    this.modeButtons = Array.from(document.querySelectorAll('.login-mode-btn'));
    this.bossPanel = document.getElementById('setup-boss-panel');
    this.guestPanel = document.getElementById('setup-guest-panel');
    this.bossGridEl = document.getElementById('boss-identity-grid');
    this.humanStaffSection = document.getElementById('human-staff-section');
    this.humanStaffListEl = document.getElementById('human-staff-list');
    this.guestNameInput = document.getElementById('input-guest-name');
    this.guestErrorEl = document.getElementById('setup-guest-error');

    this.gridEl = document.getElementById('avatar-preset-grid');
    this.saveBtn = document.getElementById('btn-save-profile');

    this.loginMode = 'boss'; // 'boss' | 'guest'
    this.selectedIdentity = {
      nickname: BOSS_ACCOUNTS[0].username,
      role: BOSS_ACCOUNTS[0].role,
    };
    this.selectedAvatarId = PLAYER_AVATARS[0].id; // 'male' | 'female'
    this.allowCancel = false;
    this.roster = [];
    this.onSave = onSave;
    this.onVisibilityChange = onVisibilityChange;

    this._renderAvatarGrid();
    this._renderIdentityCards();
    this._bindEvents();
  }

  setRoster(roster) {
    this.roster = Array.isArray(roster) ? roster : [];
    this._renderIdentityCards();
  }

  _setLoginMode(mode) {
    this.loginMode = mode === 'guest' ? 'guest' : 'boss';
    this.modeButtons.forEach((btn) => {
      btn.classList.toggle('active-login-mode', btn.dataset.loginMode === this.loginMode);
    });
    this.bossPanel?.classList.toggle('hidden', this.loginMode !== 'boss');
    this.guestPanel?.classList.toggle('hidden', this.loginMode !== 'guest');
    this.guestErrorEl?.classList.add('hidden');
  }

  _renderIdentityCards() {
    if (!this.bossGridEl) return;
    this.bossGridEl.innerHTML = '';

    // 1. 僅限 2 位真人 BOSS：maja & ezlife
    BOSS_ACCOUNTS.forEach((boss) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.identityKey = `boss:${boss.username}`;
      const isSelected = this.selectedIdentity.nickname.toLowerCase() === boss.username.toLowerCase();
      btn.className = `identity-card p-3 rounded-2xl border text-left transition flex flex-col gap-0.5 ${
        isSelected
          ? 'border-wood-500 bg-amber-100/90 ring-2 ring-wood-400/40'
          : 'border-cream-300 bg-white hover:bg-amber-50/70'
      }`;
      btn.innerHTML = `
        <div class="text-sm font-extrabold text-wood-800">👑 ${boss.username}</div>
        <div class="text-[11px] font-semibold text-wood-600">${boss.role}</div>
      `;
      btn.addEventListener('click', () => {
        this.selectedIdentity = { nickname: boss.username, role: boss.role };
        this._renderIdentityCards();
      });
      this.bossGridEl.appendChild(btn);
    });

    // 2. 若後台有把某席 NPC 轉成真人同仁，才顯示真人同仁登入選項（否則保持最純淨的 BOSS + 訪客畫面）
    const humans = this.roster.filter((r) => r.mode === 'human' && r.humanAccount);
    if (this.humanStaffSection && this.humanStaffListEl) {
      if (humans.length > 0) {
        this.humanStaffSection.classList.remove('hidden');
        this.humanStaffListEl.innerHTML = '';
        humans.forEach((h) => {
          const isSelected = this.selectedIdentity.nickname.toLowerCase() === h.humanAccount.toLowerCase();
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `px-2.5 py-1.5 rounded-xl border text-xs font-bold transition ${
            isSelected
              ? 'bg-sage-500 text-white border-sage-600 shadow-sm'
              : 'bg-white hover:bg-sage-400/20 border-sage-400/50 text-wood-800'
          }`;
          btn.textContent = `🧑 ${h.humanAccount}（${h.jobTitle}）`;
          btn.addEventListener('click', () => {
            this.selectedIdentity = { nickname: h.humanAccount, role: h.jobTitle };
            this._renderIdentityCards();
          });
          this.humanStaffListEl.appendChild(btn);
        });
      } else {
        this.humanStaffSection.classList.add('hidden');
      }
    }
  }

  _renderAvatarGrid() {
    this.gridEl.innerHTML = '';
    PLAYER_AVATARS.forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.avatarId = preset.id;
      btn.className = 'avatar-card text-left p-3.5 rounded-2xl border border-cream-300 bg-white hover:bg-cream-100 flex items-center gap-3';

      const swatch = document.createElement('div');
      swatch.className = 'w-11 h-11 rounded-2xl flex items-center justify-center text-2xl shadow-inner border border-black/5 shrink-0';
      swatch.style.background = `linear-gradient(135deg, ${hexColor(preset.shirt)} 55%, ${hexColor(preset.accent)} 100%)`;
      swatch.textContent = preset.emoji;

      const textWrap = document.createElement('div');
      textWrap.className = 'min-w-0';

      const nameEl = document.createElement('div');
      nameEl.className = 'text-sm font-extrabold text-wood-800';
      nameEl.textContent = preset.name;

      const descEl = document.createElement('div');
      descEl.className = 'text-[10.5px] text-wood-600 leading-snug mt-0.5';
      descEl.textContent = preset.desc;

      textWrap.append(nameEl, descEl);
      btn.append(swatch, textWrap);
      btn.addEventListener('click', () => this._selectAvatar(preset.id));
      this.gridEl.appendChild(btn);
    });
  }

  _selectAvatar(id) {
    const valid = PLAYER_AVATARS.some((a) => a.id === id) ? id : PLAYER_AVATARS[0].id;
    this.selectedAvatarId = valid;
    this.gridEl.querySelectorAll('.avatar-card').forEach((card) => {
      card.classList.toggle('selected', card.dataset.avatarId === valid);
    });
  }

  _bindEvents() {
    this.modeButtons.forEach((btn) => {
      btn.addEventListener('click', () => this._setLoginMode(btn.dataset.loginMode));
    });

    this.closeBtn.addEventListener('click', () => {
      if (this.allowCancel) this.close();
    });

    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl && this.allowCancel) {
        this.close();
      }
    });

    const handleConfirmEnter = (e) => {
      if (e) e.preventDefault();
      if (this.modalEl.classList.contains('hidden')) return;
      this.guestErrorEl?.classList.add('hidden');

      let payload;
      if (this.loginMode === 'guest') {
        const rawGuest = (this.guestNameInput?.value || '').trim();
        const lower = rawGuest.toLowerCase();
        // 訪客不可冒充 BOSS 名稱（maja / ezlife）
        if (BOSS_ACCOUNTS.some((b) => b.username === lower)) {
          if (this.guestErrorEl) {
            this.guestErrorEl.textContent = '「maja」與「ezlife」為 BOSS 專屬帳號，請切換至上方「👑 BOSS 登入」分頁！';
            this.guestErrorEl.classList.remove('hidden');
          }
          return;
        }
        const guestNick = rawGuest || '貴賓訪客';
        payload = {
          nickname: guestNick,
          role: '來訪貴賓',
          avatarId: this.selectedAvatarId,
          isGuest: true,
        };
      } else {
        payload = {
          nickname: this.selectedIdentity.nickname,
          role: this.selectedIdentity.role,
          avatarId: this.selectedAvatarId,
          isGuest: false,
        };
      }

      // 先收起手機虛擬鍵盤並立即關閉登入視窗，確保任何行動瀏覽器皆絕不卡在登入畫面！
      this.guestNameInput?.blur?.();
      this.close();
      try {
        this.onSave?.(payload);
      } catch (err) {
        console.error('[SetupModal] 儲存角色設定時發生非致命錯誤：', err);
      }
    };

    this.formEl.addEventListener('submit', handleConfirmEnter);
    this.saveBtn?.addEventListener('click', handleConfirmEnter);
  }

  open(profile = null, allowCancel = false) {
    this.allowCancel = allowCancel;
    this.closeBtn.classList.toggle('hidden', !allowCancel);
    this.saveBtn.textContent = allowCancel ? '儲存造型與身分 ✨' : '進入辦公室 ✨';

    const humans = this.roster.filter((r) => r.mode === 'human' && r.humanAccount);
    const prevNick = (profile?.nickname || '').trim();
    const matchedBoss = BOSS_ACCOUNTS.find((b) => b.username === prevNick.toLowerCase());
    const matchedHuman = humans.find((h) => h.humanAccount.toLowerCase() === prevNick.toLowerCase());

    if (matchedBoss) {
      this.selectedIdentity = { nickname: matchedBoss.username, role: matchedBoss.role };
      this._setLoginMode('boss');
    } else if (matchedHuman) {
      this.selectedIdentity = { nickname: matchedHuman.humanAccount, role: matchedHuman.jobTitle };
      this._setLoginMode('boss');
    } else if (profile && prevNick) {
      this._setLoginMode('guest');
      if (this.guestNameInput) {
        this.guestNameInput.value = prevNick === '貴賓訪客' ? '' : prevNick;
      }
    } else {
      this.selectedIdentity = { nickname: BOSS_ACCOUNTS[0].username, role: BOSS_ACCOUNTS[0].role };
      this._setLoginMode('boss');
    }

    this._renderIdentityCards();
    this._selectAvatar(profile?.avatarId || 'male');

    this.modalEl.classList.remove('hidden');
    this.modalEl.classList.add('flex');
    this.onVisibilityChange?.(true);
  }

  close() {
    this.modalEl.classList.add('hidden');
    this.modalEl.classList.remove('flex');
    this.onVisibilityChange?.(false);
  }
}
