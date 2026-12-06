/**
 * 開始畫面與真人身分／造型選擇視窗 (SetupModal)
 * - 每次開啟網頁皆從此開始畫面選擇身分：
 *   1. 「👋 我是訪客（免登入）」：真人玩家操控角色參觀、入座沙發與即時聊天（絕非 NPC！）
 *   2. 「🔐 BOSS／員工」：創辦人 BOSS（maja / ezlife）與團隊同仁登入
 * - 造型卡片內建即時繪製的 Q 版「動森療癒豆豆眼」角色頭像預覽
 */

import { PLAYER_AVATARS } from '../config/avatars.js';
import { BOSS_ACCOUNTS } from '../config/officeLayout.js';

function drawAvatarPortraitCanvas(preset) {
  const canvas = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = 54;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  canvas.className = 'w-12 h-12 rounded-2xl shrink-0 border border-cream-300 shadow-inner bg-cream-100';

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const isFemale = preset.id === 'female';
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, isFemale ? '#FFF2EE' : '#EEF5FA');
  bg.addColorStop(1, '#F5EBDC');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = 27;

  // 後髮剪影
  ctx.fillStyle = isFemale ? '#5E3B29' : '#36251C';
  ctx.beginPath();
  ctx.ellipse(cx, cy + (isFemale ? 2 : -1), isFemale ? 18.5 : 17, isFemale ? 17.5 : 15.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 肩膀與白領
  ctx.fillStyle = isFemale ? '#D86475' : '#295686';
  ctx.beginPath();
  ctx.ellipse(cx, 51, 14, 9, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFDF9';
  ctx.beginPath();
  ctx.arc(cx, 43, 4.5, 0, Math.PI);
  ctx.fill();

  // 圓潤臉蛋
  ctx.fillStyle = '#FFE8D4';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 1, 15.2, 14.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // 粉嫩圓腮紅
  [-8.5, 8.5].forEach((bx) => {
    ctx.fillStyle = 'rgba(255, 132, 142, 0.48)';
    ctx.beginPath();
    ctx.ellipse(cx + bx, cy + 5.2, 3.6, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // 方案 B：動森療癒黑豆眼＋左上小白亮點
  [-5.8, 5.8].forEach((ex) => {
    ctx.fillStyle = '#2B1D19';
    ctx.beginPath();
    ctx.ellipse(cx + ex, cy + 2.2, 1.9, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx + ex - 0.55, cy + 1.35, 0.72, 0, Math.PI * 2);
    ctx.fill();
  });

  // 溫柔微笑小嘴
  ctx.strokeStyle = '#B86258';
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy + 5.0, 2.1, 0.16 * Math.PI, 0.84 * Math.PI);
  ctx.stroke();

  // 前額柔順層次瀏海＋天使光圈
  ctx.fillStyle = isFemale ? '#613D2B' : '#33241C';
  ctx.beginPath();
  ctx.moveTo(cx - 15.5, cy + 1);
  ctx.bezierCurveTo(cx - 16.5, cy - 16, cx + 16.5, cy - 16, cx + 15.5, cy + 1);
  ctx.quadraticCurveTo(cx + 9, cy - 2, cx + 3, cy - 0.5);
  ctx.quadraticCurveTo(cx - 3, cy - 3.5, cx - 8, cy - 0.8);
  ctx.quadraticCurveTo(cx - 12, cy - 2, cx - 15.5, cy + 1);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 232, 206, 0.38)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy - 3, 10.5, Math.PI * 1.22, Math.PI * 1.78);
  ctx.stroke();

  if (isFemale) {
    ctx.fillStyle = '#E0314B';
    ctx.beginPath();
    ctx.ellipse(cx - 12.2, cy - 5.2, 2.8, 1.8, -0.4, 0, Math.PI * 2);
    ctx.ellipse(cx - 8.2, cy - 6.6, 2.8, 1.8, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

export class SetupModal {
  constructor({ onSave, onVisibilityChange }) {
    this.modalEl = document.getElementById('setup-modal');
    this.titleEl = document.getElementById('setup-modal-title');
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
    this.guestPresetChips = Array.from(document.querySelectorAll('.guest-preset-chip'));
    this.guestErrorEl = document.getElementById('setup-guest-error');

    this.gridEl = document.getElementById('avatar-preset-grid');
    this.saveBtn = document.getElementById('btn-save-profile');

    // 預設聚焦於「真人訪客入場（免登入）」，讓所有來賓都能從開始畫面直覺選擇！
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
        ? '👋 儲存真人訪客設定並返回 ✨'
        : '👋 以真人訪客身分進入辦公室 ✨';
      this.saveBtn.className = 'w-full px-6 py-3 rounded-2xl bg-sage-600 hover:bg-sage-500 text-white text-sm font-extrabold shadow-md transition active:scale-95';
    } else {
      this.saveBtn.textContent = this.allowCancel
        ? '🔐 儲存 BOSS／員工身分 ✨'
        : '🔐 以 BOSS／員工身分進入辦公室 ✨';
      this.saveBtn.className = 'w-full px-6 py-3 rounded-2xl bg-wood-600 hover:bg-wood-700 text-white text-sm font-extrabold shadow-md transition active:scale-95';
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
      btn.className = 'avatar-card text-left p-2.5 sm:p-3 rounded-2xl border border-cream-300 bg-white hover:bg-cream-100 flex items-center gap-2.5';

      const portrait = drawAvatarPortraitCanvas(preset);

      const textWrap = document.createElement('div');
      textWrap.className = 'min-w-0';

      const nameEl = document.createElement('div');
      nameEl.className = 'text-xs sm:text-sm font-extrabold text-wood-800';
      nameEl.textContent = preset.name;

      const descEl = document.createElement('div');
      descEl.className = 'text-[10.5px] text-wood-600 leading-snug mt-0.5';
      descEl.textContent = preset.desc;

      textWrap.append(nameEl, descEl);
      btn.append(portrait, textWrap);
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

    this.guestPresetChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        if (this.guestNameInput) {
          this.guestNameInput.value = chip.dataset.guestPreset || '';
          this.guestErrorEl?.classList.add('hidden');
        }
      });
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
        if (BOSS_ACCOUNTS.some((b) => b.username === lower)) {
          if (this.guestErrorEl) {
            this.guestErrorEl.textContent = '「maja」與「ezlife」為 BOSS 專屬帳號，請點選右上方「🔐 BOSS／員工」登入！';
            this.guestErrorEl.classList.remove('hidden');
          }
          return;
        }
        const guestNick = rawGuest || '來訪貴賓';
        payload = {
          nickname: guestNick,
          role: '真人訪客',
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
    if (this.titleEl) {
      this.titleEl.textContent = allowCancel
        ? '切換真人身分與角色造型'
        : '歡迎蒞臨 WEiCiTY_CO 虛擬辦公室';
    }

    const humans = this.roster.filter((r) => r.mode === 'human' && r.humanAccount);
    const prevNick = (profile?.nickname || '').trim();
    const prevRole = (profile?.role || '').trim();
    const matchedBoss = BOSS_ACCOUNTS.find((b) => b.username === prevNick.toLowerCase());
    const matchedHuman = humans.find((h) => h.humanAccount.toLowerCase() === prevNick.toLowerCase());

    this.useCustomStaffInput = false;
    if (this.staffAccountInput) this.staffAccountInput.value = '';

    // 若是從遊戲內右上角「造型」按鈕打開，依目前身分顯示對應分頁；
    // 若是剛開啟網頁的「開始畫面」，預設聚焦「👋 我是訪客」（並貼心保留上次暱稱供快速選擇）！
    if (allowCancel && matchedBoss) {
      this.selectedIdentity = { nickname: matchedBoss.username, role: matchedBoss.role };
      this._setLoginMode('boss');
    } else if (allowCancel && matchedHuman) {
      this.selectedIdentity = { nickname: matchedHuman.humanAccount, role: matchedHuman.jobTitle };
      this._setLoginMode('boss');
    } else if (allowCancel && profile && profile.isGuest === false && prevNick) {
      this.useCustomStaffInput = true;
      if (this.staffAccountInput) this.staffAccountInput.value = prevNick;
      if (this.staffRoleSelect) this.staffRoleSelect.value = prevRole || '團隊同仁';
      this._setLoginMode('boss');
    } else {
      if (this.guestNameInput) {
        const wasGuestNick = (!matchedBoss && !matchedHuman && prevNick && prevNick !== '貴賓訪客' && prevNick !== '來訪貴賓')
          ? prevNick
          : '';
        this.guestNameInput.value = wasGuestNick;
      }
      this._setLoginMode('guest');
    }

    this._renderIdentityCards();
    this._selectAvatar(profile?.avatarId || 'female');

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
