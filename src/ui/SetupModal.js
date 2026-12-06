/**
 * 歡迎進入與角色造型視窗 (SetupModal)
 * - 預設為「👋 訪客入場（免登入）」：大部份來賓無須登入即可一鍵進入參觀體驗
 * - 內部人員可切換「🔐 BOSS／員工登入」：支援兩位創辦人 BOSS（maja / ezlife）與團隊員工帳號登入
 * - 造型精簡為「🧑 男生造型」與「👩 女生造型」兩款高質感選項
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
    this.staffAccountInput = document.getElementById('input-staff-account');
    this.staffRoleSelect = document.getElementById('select-staff-role');
    this.staffErrorEl = document.getElementById('setup-staff-error');

    this.guestNameInput = document.getElementById('input-guest-name');
    this.guestErrorEl = document.getElementById('setup-guest-error');

    this.gridEl = document.getElementById('avatar-preset-grid');
    this.saveBtn = document.getElementById('btn-save-profile');

    // 大部份來賓為免登入訪客，預設聚焦於 guest 模式！
    this.loginMode = 'guest'; // 'guest' | 'boss'
    this.selectedIdentity = {
      nickname: BOSS_ACCOUNTS[0].username,
      role: BOSS_ACCOUNTS[0].role,
    };
    this.useCustomStaffInput = false;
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

  _updateSubmitButtonAppearance() {
    if (!this.saveBtn) return;
    if (this.loginMode === 'guest') {
      this.saveBtn.textContent = this.allowCancel
        ? '👋 儲存訪客造型並返回 ✨'
        : '👋 免登入・以訪客身分進入辦公室 ✨';
      this.saveBtn.className = 'w-full px-6 py-2.5 rounded-xl bg-sage-600 hover:bg-sage-500 text-white text-sm font-extrabold shadow-md transition active:scale-95';
    } else {
      this.saveBtn.textContent = this.allowCancel
        ? '🔐 儲存 BOSS／員工身分 ✨'
        : '🔐 以 BOSS／員工身分登入進入 ✨';
      this.saveBtn.className = 'w-full px-6 py-2.5 rounded-xl bg-wood-600 hover:bg-wood-700 text-white text-sm font-extrabold shadow-md transition active:scale-95';
    }
  }

  _setLoginMode(mode) {
    this.loginMode = mode === 'boss' ? 'boss' : 'guest';
    this.modeButtons.forEach((btn) => {
      btn.classList.toggle('active-login-mode', btn.dataset.loginMode === this.loginMode);
    });
    this.bossPanel?.classList.toggle('hidden', this.loginMode !== 'boss');
    this.guestPanel?.classList.toggle('hidden', this.loginMode !== 'guest');
    this.guestErrorEl?.classList.add('hidden');
    this.staffErrorEl?.classList.add('hidden');
    this._updateSubmitButtonAppearance();
  }

  _renderIdentityCards() {
    if (!this.bossGridEl) return;
    this.bossGridEl.innerHTML = '';

    // 1. 創辦人 BOSS：maja & ezlife
    BOSS_ACCOUNTS.forEach((boss) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.identityKey = `boss:${boss.username}`;
      const isSelected = !this.useCustomStaffInput &&
        this.selectedIdentity.nickname.toLowerCase() === boss.username.toLowerCase();
      btn.className = `identity-card p-2.5 rounded-2xl border text-left transition flex flex-col gap-0.5 ${
        isSelected
          ? 'border-wood-500 bg-amber-100/90 ring-2 ring-wood-400/40'
          : 'border-cream-300 bg-white hover:bg-amber-50/70'
      }`;
      btn.innerHTML = `
        <div class="text-sm font-extrabold text-wood-800">👑 ${boss.username}</div>
        <div class="text-[11px] font-semibold text-wood-600">${boss.role}</div>
      `;
      btn.addEventListener('click', () => {
        this.useCustomStaffInput = false;
        if (this.staffAccountInput) this.staffAccountInput.value = '';
        this.selectedIdentity = { nickname: boss.username, role: boss.role };
        this._renderIdentityCards();
      });
      this.bossGridEl.appendChild(btn);
    });

    // 2. 後台已綁定真人同仁快捷按鈕
    const humans = this.roster.filter((r) => r.mode === 'human' && r.humanAccount);
    if (this.humanStaffSection && this.humanStaffListEl) {
      if (humans.length > 0) {
        this.humanStaffSection.classList.remove('hidden');
        this.humanStaffListEl.innerHTML = '';
        humans.forEach((h) => {
          const isSelected = !this.useCustomStaffInput &&
            this.selectedIdentity.nickname.toLowerCase() === h.humanAccount.toLowerCase();
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `px-2.5 py-1.5 rounded-xl border text-xs font-bold transition ${
            isSelected
              ? 'bg-sage-500 text-white border-sage-600 shadow-sm'
              : 'bg-white hover:bg-sage-400/20 border-sage-400/50 text-wood-800'
          }`;
          btn.textContent = `🧑‍💼 ${h.humanAccount}（${h.jobTitle}）`;
          btn.addEventListener('click', () => {
            this.useCustomStaffInput = false;
            if (this.staffAccountInput) this.staffAccountInput.value = h.humanAccount;
            if (this.staffRoleSelect) this.staffRoleSelect.value = h.jobTitle;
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
      btn.className = 'avatar-card text-left p-3 rounded-2xl border border-cream-300 bg-white hover:bg-cream-100 flex items-center gap-2.5';

      const swatch = document.createElement('div');
      swatch.className = 'w-10 h-10 rounded-2xl flex items-center justify-center text-xl shadow-inner border border-black/5 shrink-0';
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

    this.staffAccountInput?.addEventListener('input', () => {
      const val = this.staffAccountInput.value.trim();
      this.useCustomStaffInput = val.length > 0;
      this.staffErrorEl?.classList.add('hidden');
      this._renderIdentityCards();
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
      this.staffErrorEl?.classList.add('hidden');

      let payload;
      if (this.loginMode === 'guest') {
        const rawGuest = (this.guestNameInput?.value || '').trim();
        const lower = rawGuest.toLowerCase();
        // 訪客不可冒充 BOSS 名稱（maja / ezlife）
        if (BOSS_ACCOUNTS.some((b) => b.username === lower)) {
          if (this.guestErrorEl) {
            this.guestErrorEl.textContent = '「maja」與「ezlife」為 BOSS 專屬帳號，請切換至右上方「🔐 BOSS／員工登入」！';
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
        const typedStaff = (this.staffAccountInput?.value || '').trim();
        if (typedStaff) {
          const matchedBoss = BOSS_ACCOUNTS.find((b) => b.username === typedStaff.toLowerCase());
          const matchedRoster = this.roster.find(
            (r) => r.mode === 'human' && r.humanAccount && r.humanAccount.toLowerCase() === typedStaff.toLowerCase()
          );
          if (matchedBoss) {
            payload = {
              nickname: matchedBoss.username,
              role: matchedBoss.role,
              avatarId: this.selectedAvatarId,
              isGuest: false,
            };
          } else if (matchedRoster) {
            payload = {
              nickname: matchedRoster.humanAccount,
              role: matchedRoster.jobTitle,
              avatarId: this.selectedAvatarId,
              isGuest: false,
            };
          } else {
            payload = {
              nickname: typedStaff.slice(0, 16),
              role: this.staffRoleSelect?.value || '團隊同仁',
              avatarId: this.selectedAvatarId,
              isGuest: false,
            };
          }
        } else {
          payload = {
            nickname: this.selectedIdentity.nickname,
            role: this.selectedIdentity.role,
            avatarId: this.selectedAvatarId,
            isGuest: false,
          };
        }
      }

      // 先收起手機虛擬鍵盤並立即關閉視窗，確保任何行動瀏覽器皆絕不卡住！
      this.guestNameInput?.blur?.();
      this.staffAccountInput?.blur?.();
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

    const humans = this.roster.filter((r) => r.mode === 'human' && r.humanAccount);
    const prevNick = (profile?.nickname || '').trim();
    const prevRole = (profile?.role || '').trim();
    const matchedBoss = BOSS_ACCOUNTS.find((b) => b.username === prevNick.toLowerCase());
    const matchedHuman = humans.find((h) => h.humanAccount.toLowerCase() === prevNick.toLowerCase());

    this.useCustomStaffInput = false;
    if (this.staffAccountInput) this.staffAccountInput.value = '';

    if (matchedBoss) {
      this.selectedIdentity = { nickname: matchedBoss.username, role: matchedBoss.role };
      this._setLoginMode('boss');
    } else if (matchedHuman) {
      this.selectedIdentity = { nickname: matchedHuman.humanAccount, role: matchedHuman.jobTitle };
      this._setLoginMode('boss');
    } else if (profile && prevNick && prevRole && prevRole !== '來訪貴賓') {
      // 先前以員工身分登入
      this.useCustomStaffInput = true;
      if (this.staffAccountInput) this.staffAccountInput.value = prevNick;
      if (this.staffRoleSelect) this.staffRoleSelect.value = prevRole;
      this._setLoginMode('boss');
    } else {
      // 首次進入或一般訪客：預設停在「👋 訪客入場（免登入）」，一鍵直接進場！
      if (this.guestNameInput) {
        this.guestNameInput.value = (prevNick && prevNick !== '貴賓訪客') ? prevNick : '';
      }
      this._setLoginMode('guest');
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
