/**
 * 管理員安全後台彈窗 (AdminModal)
 * - 📊 上線人數統計儀表板（每日 / 每週 / 每月 / 每年 / 總計＋近 7 日長條圖）
 * - 👥 團隊編制管理（將 12 席 NPC 切換為真人帳號與職稱，或切回 NPC）
 * - 📢 公佈欄多則公告完整 CRUD（新增、修改、刪除、置頂）
 * - 🎙️ 會議連結、清空白板、加鹽 SHA-256 密碼變更與最高權限帳號管理
 */

import { DEFAULT_STAFF_ROSTER } from '../config/officeLayout.js';

export class AdminModal {
  constructor({ authService, syncService, onToast, onVisibilityChange }) {
    this.auth = authService;
    this.sync = syncService;
    this.onToast = onToast;
    this.onVisibilityChange = onVisibilityChange;

    this.modalEl = document.getElementById('admin-modal');
    this.closeBtn = document.getElementById('btn-close-admin');
    this.loginForm = document.getElementById('admin-login-form');
    this.userInput = document.getElementById('admin-user-input');
    this.passInput = document.getElementById('admin-pass-input');
    this.loginError = document.getElementById('admin-login-error');

    this.dashboard = document.getElementById('admin-dashboard');
    this.currentUserEl = document.getElementById('admin-current-user');
    this.currentRoleEl = document.getElementById('admin-current-role');
    this.logoutBtn = document.getElementById('btn-admin-logout');

    // 4 大分類分頁按鈕與區塊
    this.tabButtons = Array.from(document.querySelectorAll('.admin-tab'));
    this.tabPanes = Array.from(document.querySelectorAll('.admin-pane'));
    this.activeTab = 'stats';

    // 上線人數統計儀表板 DOM
    this.statDaily = document.getElementById('stat-daily');
    this.statWeekly = document.getElementById('stat-weekly');
    this.statMonthly = document.getElementById('stat-monthly');
    this.statYearly = document.getElementById('stat-yearly');
    this.statTotal = document.getElementById('stat-total');
    this.todayVisitorsEl = document.getElementById('admin-today-visitors');
    this.statBarsEl = document.getElementById('stat-7day-bars');

    // 團隊編制管理（NPC 轉真人帳號與職稱）
    this.rosterListEl = document.getElementById('admin-roster-list');

    // 公佈欄多則公告管理欄位
    this.annModeLabel = document.getElementById('admin-ann-mode-label');
    this.annTitleInput = document.getElementById('admin-announcement-title');
    this.announcementInput = document.getElementById('admin-announcement-input');
    this.annPinnedCheckbox = document.getElementById('admin-announcement-pinned');
    this.cancelEditAnnBtn = document.getElementById('btn-cancel-edit-ann');
    this.saveAnnBtn = document.getElementById('btn-save-announcement');
    this.annListEl = document.getElementById('admin-announcements-list');

    this.meetingLinkInput = document.getElementById('admin-meeting-link-input');
    this.saveLinkBtn = document.getElementById('btn-save-meeting-link');
    this.clearWbBtn = document.getElementById('btn-clear-whiteboard');

    this.oldPassInput = document.getElementById('admin-old-pass');
    this.newPassInput = document.getElementById('admin-new-pass');
    this.changePassBtn = document.getElementById('btn-change-password');

    this.superSection = document.getElementById('superadmin-accounts-section');
    this.accountsListEl = document.getElementById('admin-accounts-list');
    this.newAdminUserInput = document.getElementById('new-admin-username');
    this.newAdminPassInput = document.getElementById('new-admin-password');
    this.newAdminRoleType = document.getElementById('new-admin-role-type');
    this.newAdminJobTitle = document.getElementById('new-admin-jobtitle');
    this.addAdminBtn = document.getElementById('btn-add-admin');

    this.editingAnnId = null;
    this.isOpen = false;
    this._bindEvents();
  }

  _bindEvents() {
    this.closeBtn.addEventListener('click', () => this.close());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });

    this.loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      this.loginError.classList.add('hidden');
      const res = await this.auth.login(this.userInput.value, this.passInput.value);
      if (!res.ok) {
        this.loginError.textContent = res.error;
        this.loginError.classList.remove('hidden');
        return;
      }
      this.passInput.value = '';
      this.onToast?.(`歡迎回來，管理員 ${res.session.username}`);
      await this._renderState();
    });

    this.logoutBtn.addEventListener('click', () => {
      this.auth.logout();
      this.onToast?.('已安全登出管理員工作階段');
      this._renderState();
    });

    this.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._switchTab(btn.dataset.adminTab);
      });
    });

    this.cancelEditAnnBtn?.addEventListener('click', () => this._resetAnnEditor());

    this.saveAnnBtn.addEventListener('click', async () => {
      const session = this.auth.getSession();
      if (!session) return;
      const title = this.annTitleInput?.value.trim() || '團隊公告';
      const text = this.announcementInput.value.trim();
      const pinned = Boolean(this.annPinnedCheckbox?.checked);
      if (!text) {
        this.onToast?.('請輸入公告內容', 'warn');
        return;
      }

      if (this.editingAnnId) {
        await this.sync.editAnnouncement(this.editingAnnId, {
          title,
          text,
          pinned,
          updatedBy: session.username,
        });
        this.onToast?.('✏️ 已修改公告並同步至 3D 公佈欄！');
      } else {
        await this.sync.addAnnouncement({
          title,
          text,
          pinned,
          updatedBy: session.username,
        });
        this.onToast?.('📢 已新增公告並同步至 3D 公佈欄！');
      }
      this._resetAnnEditor();
      this._renderAnnouncementsList();
    });

    this.saveLinkBtn.addEventListener('click', async () => {
      const session = this.auth.getSession();
      if (!session) return;
      const url = this.meetingLinkInput.value.trim();
      if (url && !/^https?:\/\//i.test(url)) {
        this.onToast?.('連結須以 https:// 或 http:// 開頭', 'warn');
        return;
      }
      await this.sync.updateMeetingLink(url);
      this.onToast?.('🎙️ 會議室外部通話連結已儲存！');
    });

    this.clearWbBtn.addEventListener('click', async () => {
      const session = this.auth.getSession();
      if (!session) return;
      await this.sync.clearWhiteboard();
      this.onToast?.('🧹 已清空會議室共享白板');
    });

    this.changePassBtn.addEventListener('click', async () => {
      const res = await this.auth.changePassword(this.oldPassInput.value, this.newPassInput.value);
      if (!res.ok) {
        this.onToast?.(res.error, 'warn');
        return;
      }
      this.oldPassInput.value = '';
      this.newPassInput.value = '';
      this.onToast?.('🔑 密碼已以加鹽 SHA-256 更新完成！');
    });

    this.addAdminBtn.addEventListener('click', async () => {
      const roleType = this.newAdminRoleType?.value || 'staff';
      const jobTitle = this.newAdminJobTitle?.value || '';
      const res = await this.auth.upsertAccount(
        this.newAdminUserInput.value,
        this.newAdminPassInput.value,
        roleType,
        jobTitle
      );
      if (!res.ok) {
        this.onToast?.(res.error, 'warn');
        return;
      }
      this.newAdminUserInput.value = '';
      this.newAdminPassInput.value = '';
      if (this.newAdminJobTitle) this.newAdminJobTitle.value = '';
      this.onToast?.('🛡️ 已儲存帳號與密碼設定！');
      await this._renderAccounts();
    });
  }

  _renderVisitDashboard() {
    const analytics = this.sync.getVisitAnalytics();
    if (this.statDaily) this.statDaily.textContent = String(analytics.daily);
    if (this.statWeekly) this.statWeekly.textContent = String(analytics.weekly);
    if (this.statMonthly) this.statMonthly.textContent = String(analytics.monthly);
    if (this.statYearly) this.statYearly.textContent = String(analytics.yearly);
    if (this.statTotal) this.statTotal.textContent = String(analytics.total);

    if (this.todayVisitorsEl) {
      this.todayVisitorsEl.innerHTML = '';
      const visitors = this.sync.getTodayVisitors();
      if (visitors.length === 0) {
        const empty = document.createElement('span');
        empty.className = 'text-xs text-wood-500';
        empty.textContent = '今日尚無外部參觀訪客紀錄';
        this.todayVisitorsEl.appendChild(empty);
      } else {
        visitors.forEach((v) => {
          const chip = document.createElement('span');
          chip.className = 'px-2.5 py-1 rounded-full bg-[#EEF6F0] border border-sage-400 text-xs font-bold text-wood-800';
          chip.textContent = `👋 ${v.nickname} (${v.time || '今日'})`;
          this.todayVisitorsEl.appendChild(chip);
        });
      }
    }

    if (!this.statBarsEl) return;
    this.statBarsEl.innerHTML = '';
    const maxVal = Math.max(1, ...analytics.last7Days.map((d) => d.count));

    analytics.last7Days.forEach((d, idx) => {
      const col = document.createElement('div');
      col.className = 'flex-1 flex flex-col items-center gap-0.5 h-full justify-end';

      const val = document.createElement('span');
      val.className = 'text-[9px] font-bold text-wood-600';
      val.textContent = String(d.count);

      const bar = document.createElement('div');
      const pct = Math.max(12, Math.round((d.count / maxVal) * 100));
      bar.className = `w-full max-w-[26px] rounded-t-md transition-all ${idx === analytics.last7Days.length - 1 ? 'bg-sage-500' : 'bg-wood-400/75'}`;
      bar.style.height = `${Math.round(pct * 0.42)}px`;

      const lbl = document.createElement('span');
      lbl.className = 'text-[9px] text-wood-600';
      lbl.textContent = d.label;

      col.append(val, bar, lbl);
      this.statBarsEl.appendChild(col);
    });
  }

  _renderStaffRoster() {
    if (!this.rosterListEl) return;
    const roster = this.sync.getStaffRoster();
    this.rosterListEl.innerHTML = '';

    roster.forEach((item) => {
      const isHuman = item.mode === 'human';
      const row = document.createElement('div');
      row.className = `p-2.5 rounded-xl border text-xs space-y-2 ${isHuman ? 'bg-amber-50/75 border-amber-200' : 'bg-white border-cream-300'}`;

      const top = document.createElement('div');
      top.className = 'flex items-center justify-between gap-2';

      const title = document.createElement('div');
      title.className = 'font-extrabold text-wood-800';
      title.textContent = `${item.seatId.replace('desk-', '工位 #')}・${isHuman ? `🧑 真人 ${item.humanAccount}` : `🤖 NPC ${item.npcName}`}`;

      const badge = document.createElement('span');
      badge.className = isHuman
        ? 'px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold shrink-0'
        : 'px-2 py-0.5 rounded-full bg-sage-500/20 text-sage-600 text-[10px] font-bold shrink-0';
      badge.textContent = isHuman ? '已報到真人' : 'NPC 代理辦公中';

      top.append(title, badge);

      const controls = document.createElement('div');
      controls.className = 'grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center';

      const accInput = document.createElement('input');
      accInput.type = 'text';
      accInput.maxLength = 20;
      accInput.placeholder = '真人帳號名稱（如：alice）';
      accInput.value = item.humanAccount || '';
      accInput.className = 'sm:col-span-4 bg-white border border-cream-300 rounded-lg px-2 py-1 text-xs';

      const titleInput = document.createElement('input');
      titleInput.type = 'text';
      titleInput.maxLength = 16;
      titleInput.placeholder = '對應職稱';
      titleInput.value = item.jobTitle || '';
      titleInput.className = 'sm:col-span-4 bg-white border border-cream-300 rounded-lg px-2 py-1 text-xs';

      const btnWrap = document.createElement('div');
      btnWrap.className = 'sm:col-span-4 flex items-center gap-1 justify-end';

      const toHumanBtn = document.createElement('button');
      toHumanBtn.type = 'button';
      toHumanBtn.className = 'px-2.5 py-1 rounded-lg bg-wood-500 hover:bg-wood-600 text-white text-[11px] font-bold transition';
      toHumanBtn.textContent = isHuman ? '更新真人' : '轉為真人';
      toHumanBtn.addEventListener('click', async () => {
        const acc = accInput.value.trim();
        const jt = titleInput.value.trim() || item.jobTitle;
        if (!acc) {
          this.onToast?.('請輸入真人帳號名稱再轉換', 'warn');
          accInput.focus();
          return;
        }
        await this.sync.updateStaffSeat(item.seatId, {
          mode: 'human',
          humanAccount: acc,
          jobTitle: jt,
        });
        this.onToast?.(`🧑 已將 ${item.seatId.replace('desk-', '工位 #')} 轉為真人「${acc}（${jt}）」，NPC 已退場並更新 3D 桌牌！`);
        this._renderStaffRoster();
      });
      btnWrap.appendChild(toHumanBtn);

      if (isHuman) {
        const toNpcBtn = document.createElement('button');
        toNpcBtn.type = 'button';
        toNpcBtn.className = 'px-2 py-1 rounded-lg bg-cream-200 hover:bg-cream-300 text-wood-700 text-[11px] font-bold transition';
        toNpcBtn.textContent = '改回NPC';
        toNpcBtn.addEventListener('click', async () => {
          const defaultEntry = DEFAULT_STAFF_ROSTER.find((d) => d.seatId === item.seatId);
          const restoredTitle = defaultEntry?.jobTitle || item.jobTitle;
          await this.sync.updateStaffSeat(item.seatId, {
            mode: 'npc',
            humanAccount: '',
            jobTitle: restoredTitle,
          });
          this.onToast?.(`🤖 已將 ${item.seatId.replace('desk-', '工位 #')} 恢復為 NPC ${item.npcName}（${restoredTitle}）代理辦公`);
          this._renderStaffRoster();
        });
        btnWrap.appendChild(toNpcBtn);
      }

      controls.append(accInput, titleInput, btnWrap);
      row.append(top, controls);
      this.rosterListEl.appendChild(row);
    });
  }

  _resetAnnEditor() {
    this.editingAnnId = null;
    if (this.annTitleInput) this.annTitleInput.value = '';
    this.announcementInput.value = '';
    if (this.annPinnedCheckbox) this.annPinnedCheckbox.checked = false;
    if (this.annModeLabel) this.annModeLabel.textContent = '新增公告模式';
    this.saveAnnBtn.textContent = '新增公告並同步牆面';
    this.cancelEditAnnBtn?.classList.add('hidden');
  }

  _startEditAnnouncement(ann) {
    this.editingAnnId = ann.id;
    if (this.annTitleInput) this.annTitleInput.value = ann.title || '';
    this.announcementInput.value = ann.text || '';
    if (this.annPinnedCheckbox) this.annPinnedCheckbox.checked = Boolean(ann.pinned);
    if (this.annModeLabel) this.annModeLabel.textContent = `正在編輯：${ann.title || '公告'}`;
    this.saveAnnBtn.textContent = '儲存修改並同步牆面';
    this.cancelEditAnnBtn?.classList.remove('hidden');
    this.announcementInput.focus();
  }

  _renderAnnouncementsList() {
    if (!this.annListEl) return;
    const list = this.sync.getAnnouncements();
    this.annListEl.innerHTML = '';

    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'text-xs text-wood-600 py-3 text-center bg-white rounded-xl border border-cream-300';
      empty.textContent = '目前公佈欄尚無公告，請於上方表單新增。';
      this.annListEl.appendChild(empty);
      return;
    }

    list.forEach((ann) => {
      const card = document.createElement('div');
      card.className = 'p-2.5 rounded-xl bg-white border border-cream-300 flex items-start justify-between gap-2';

      const left = document.createElement('div');
      left.className = 'min-w-0 flex-1';

      const title = document.createElement('div');
      title.className = 'text-xs font-extrabold text-wood-800 truncate';
      title.textContent = `${ann.pinned ? '📌 ' : ''}${ann.title || '團隊公告'}`;

      const body = document.createElement('div');
      body.className = 'text-[11px] text-wood-600 line-clamp-2 mt-0.5 break-words';
      body.textContent = ann.text || '';

      left.append(title, body);

      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-1 shrink-0';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'px-2 py-1 rounded-lg bg-cream-200 hover:bg-cream-300 text-wood-700 text-[11px] font-bold transition';
      editBtn.textContent = '修改';
      editBtn.addEventListener('click', () => this._startEditAnnouncement(ann));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-bold transition';
      delBtn.textContent = '刪除';
      delBtn.addEventListener('click', async () => {
        if (this.editingAnnId === ann.id) this._resetAnnEditor();
        await this.sync.deleteAnnouncement(ann.id);
        this.onToast?.('🗑️ 已刪除該則公佈欄公告');
        this._renderAnnouncementsList();
      });

      actions.append(editBtn, delBtn);
      card.append(left, actions);
      this.annListEl.appendChild(card);
    });
  }

  async open() {
    this.isOpen = true;
    this._resetAnnEditor();
    await this._renderState();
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

  async _renderState() {
    const session = this.auth.getSession();
    if (!session) {
      this.loginForm.classList.remove('hidden');
      this.dashboard.classList.add('hidden');
      return;
    }

    this.loginForm.classList.add('hidden');
    this.dashboard.classList.remove('hidden');

    this.currentUserEl.textContent = session.username;
    this.currentRoleEl.textContent = session.role === 'superadmin' ? '最高管理員' : '一般管理員';
    this.meetingLinkInput.value = this.sync.shared?.meetingLink?.url || '';

    this._renderVisitDashboard();
    this._renderStaffRoster();
    this._renderAnnouncementsList();
    this._switchTab(this.activeTab);

    if (session.role === 'superadmin') {
      this.superSection.classList.remove('hidden');
      await this._renderAccounts();
    } else {
      this.superSection.classList.add('hidden');
    }
  }

  _switchTab(tabId) {
    const valid = ['stats', 'roster', 'comms', 'security'].includes(tabId) ? tabId : 'stats';
    this.activeTab = valid;
    this.tabButtons.forEach((btn) => {
      btn.classList.toggle('active-admin-tab', btn.dataset.adminTab === valid);
    });
    this.tabPanes.forEach((pane) => {
      pane.classList.toggle('hidden', pane.dataset.adminPane !== valid);
    });
  }

  async _renderAccounts() {
    const table = await this.auth.getAdminTable();
    const session = this.auth.getSession();
    this.accountsListEl.innerHTML = '';

    Object.values(table).forEach((acc) => {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-cream-300 text-xs';

      const info = document.createElement('div');
      info.className = 'flex items-center gap-2';
      const name = document.createElement('span');
      name.className = 'font-bold text-wood-800';
      name.textContent = acc.username;

      const badge = document.createElement('span');
      const roleMap = {
        superadmin: { text: '最高管理員', cls: 'bg-wood-600 text-white' },
        boss: { text: `👑 ${acc.jobTitle || 'BOSS'}`, cls: 'bg-amber-500 text-white' },
        admin: { text: '管理員', cls: 'bg-wood-400 text-white' },
        staff: { text: `🧑‍💼 ${acc.jobTitle || '員工'}`, cls: 'bg-sage-500 text-white' },
      };
      const rm = roleMap[acc.role] || roleMap.staff;
      badge.className = `px-2 py-0.5 rounded-full text-[10px] font-bold ${rm.cls}`;
      badge.textContent = rm.text;
      info.append(name, badge);

      row.appendChild(info);

      if (!['admin', 'maja', 'ezlife'].includes(acc.username) && acc.username !== session?.username) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold transition';
        delBtn.textContent = '移除';
        delBtn.addEventListener('click', async () => {
          const res = await this.auth.deleteAdmin(acc.username);
          if (!res.ok) this.onToast?.(res.error, 'warn');
          else {
            this.onToast?.(`已移除帳號 ${acc.username}`);
            await this._renderAccounts();
          }
        });
        row.appendChild(delBtn);
      }

      this.accountsListEl.appendChild(row);
    });
  }
}
