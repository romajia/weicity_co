/**
 * 主介面 HUD 與互動狀態協調器 (UIManager)
 * - 已移除底部咖啡／點心快捷鈕（鼓勵走進茶水間真實互動取用）
 * - 加入在線名單 DOM Dirty Check 避免走路期間反覆重建名單節點造成卡頓
 */

import { WORK_STATUSES } from '../config/avatars.js';
import { CAMERA_PRESETS, CAMERA_CYCLE_ORDER, SEAT_MAP } from '../config/officeLayout.js';

export class UIManager {
  constructor(callbacks) {
    this.cb = callbacks;

    this.syncBadge = document.getElementById('sync-mode-badge');
    this.onlineCountEl = document.getElementById('online-count');
    this.dailyVisitCountEl = document.getElementById('daily-visit-count');
    this.checkinCountEl = document.getElementById('checkin-count');
    this.renderCapNote = document.getElementById('render-cap-note');

    this.onlineDrawer = document.getElementById('online-drawer');
    this.onlineListBody = document.getElementById('online-list-body');
    this.btnOnlineList = document.getElementById('btn-online-list');
    this.btnCloseOnline = document.getElementById('btn-close-online');
    this.btnTopCheckin = document.getElementById('btn-top-checkin');

    this.camButtons = Array.from(document.querySelectorAll('.cam-btn'));
    this.btnCamCycle = document.getElementById('btn-cam-cycle');
    this.camCycleLabel = document.getElementById('cam-cycle-label');

    this.btnDayNight = document.getElementById('btn-day-night');
    this.dayNightIcon = document.getElementById('day-night-icon');
    this.dayNightLabel = document.getElementById('day-night-label');

    this.btnLofi = document.getElementById('btn-lofi');
    this.btnMute = document.getElementById('btn-mute');
    this.btnProfile = document.getElementById('btn-profile');
    this.btnAdmin = document.getElementById('btn-admin');

    this.statusPills = Array.from(document.querySelectorAll('.status-pill'));
    this.emoteBtns = Array.from(document.querySelectorAll('.emote-btn'));
    this.btnOpenChat = document.getElementById('btn-open-chat');
    this.btnOpenWhiteboard = document.getElementById('btn-open-whiteboard');

    this.receptionModal = document.getElementById('reception-modal');
    this.btnCloseReception = document.getElementById('btn-close-reception');
    this.internModal = document.getElementById('intern-modal');
    this.btnCloseIntern = document.getElementById('btn-close-intern');
    this.internStatusText = document.getElementById('intern-status-text');
    this.internItemsCount = document.getElementById('intern-items-count');
    this.btnInternCleanupNow = document.getElementById('btn-intern-cleanup-now');
    this.btnInternWaterNow = document.getElementById('btn-intern-water-now');

    this.driveModal = document.getElementById('drive-modal');
    this.btnCloseDrive = document.getElementById('btn-close-drive');
    this.superPcModal = document.getElementById('superpc-modal');
    this.btnCloseSuperPc = document.getElementById('btn-close-superpc');

    this.contextBar = document.getElementById('context-action-bar');
    this.contextText = document.getElementById('context-action-text');
    this.btnContextPrimary = document.getElementById('btn-context-primary');
    this.btnContextSecondary = document.getElementById('btn-context-secondary');

    this.toastContainer = document.getElementById('toast-container');

    this.openOverlayCount = 0;
    this.onlineDrawerOpen = false;
    this.currentCam = 'front';
    this.lastOnlineSig = '';

    this._bindEvents();
  }

  _bindEvents() {
    this.btnOnlineList.addEventListener('click', () => this.toggleOnlineDrawer());
    this.btnCloseOnline.addEventListener('click', () => this.closeOnlineDrawer());
    this.btnTopCheckin.addEventListener('click', () => this.cb.onOpenBulletin?.());

    this.camButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const cam = btn.dataset.cam;
        this.setCameraActive(cam);
        this.cb.onCameraPreset?.(cam);
      });
    });

    this.btnCamCycle.addEventListener('click', () => {
      const idx = CAMERA_CYCLE_ORDER.indexOf(this.currentCam);
      const next = CAMERA_CYCLE_ORDER[(idx + 1) % CAMERA_CYCLE_ORDER.length];
      this.setCameraActive(next);
      this.cb.onCameraPreset?.(next);
    });

    this.btnDayNight.addEventListener('click', () => this.cb.onToggleDayNight?.());
    this.btnLofi.addEventListener('click', () => this.cb.onToggleLofi?.());
    this.btnMute.addEventListener('click', () => this.cb.onToggleMute?.());
    this.btnProfile.addEventListener('click', () => this.cb.onOpenProfile?.());
    this.btnAdmin.addEventListener('click', () => this.cb.onOpenAdmin?.());

    this.statusPills.forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = btn.dataset.status;
        this.setWorkStatusActive(st);
        this.cb.onChangeStatus?.(st);
      });
    });

    this.emoteBtns.forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onTriggerEmote?.(btn.dataset.emote));
    });

    this.btnOpenChat.addEventListener('click', () => this.cb.onToggleChat?.());
    this.btnOpenWhiteboard.addEventListener('click', () => this.cb.onOpenWhiteboard?.());

    this.btnCloseReception?.addEventListener('click', () => this.closeReceptionModal());
    this.receptionModal?.addEventListener('click', (e) => {
      if (e.target === this.receptionModal) this.closeReceptionModal();
    });

    this.btnCloseIntern?.addEventListener('click', () => this.closeInternModal());
    this.internModal?.addEventListener('click', (e) => {
      if (e.target === this.internModal) this.closeInternModal();
    });
    this.btnInternCleanupNow?.addEventListener('click', () => {
      this.cb.onInternCleanupNow?.();
      this.closeInternModal();
    });
    this.btnInternWaterNow?.addEventListener('click', () => {
      this.cb.onInternWaterNow?.();
      this.closeInternModal();
    });

    this.btnCloseDrive?.addEventListener('click', () => this.closeDriveModal());
    this.driveModal?.addEventListener('click', (e) => {
      if (e.target === this.driveModal) this.closeDriveModal();
    });

    this.btnCloseSuperPc?.addEventListener('click', () => this.closeSuperPcModal());
    this.superPcModal?.addEventListener('click', (e) => {
      if (e.target === this.superPcModal) this.closeSuperPcModal();
    });
  }

  openDriveModal() {
    if (!this.driveModal) return;
    this.driveModal.classList.remove('hidden');
    this.driveModal.classList.add('flex');
    this.setOverlayState(true);
  }

  closeDriveModal() {
    if (!this.driveModal || this.driveModal.classList.contains('hidden')) return;
    this.driveModal.classList.add('hidden');
    this.driveModal.classList.remove('flex');
    this.setOverlayState(false);
  }

  openSuperPcModal() {
    if (!this.superPcModal) return;
    this.superPcModal.classList.remove('hidden');
    this.superPcModal.classList.add('flex');
    this.setOverlayState(true);
  }

  closeSuperPcModal() {
    if (!this.superPcModal || this.superPcModal.classList.contains('hidden')) return;
    this.superPcModal.classList.add('hidden');
    this.superPcModal.classList.remove('flex');
    this.setOverlayState(false);
  }

  openReceptionModal() {
    if (!this.receptionModal) return;
    this.receptionModal.classList.remove('hidden');
    this.receptionModal.classList.add('flex');
    this.setOverlayState(true);
  }

  closeReceptionModal() {
    if (!this.receptionModal || this.receptionModal.classList.contains('hidden')) return;
    this.receptionModal.classList.add('hidden');
    this.receptionModal.classList.remove('flex');
    this.setOverlayState(false);
  }

  openInternModal({ statusText, itemsCount }) {
    if (!this.internModal) return;
    if (this.internStatusText) this.internStatusText.textContent = statusText || '巡視整理辦公室中...';
    if (this.internItemsCount) this.internItemsCount.textContent = String(itemsCount ?? 0);
    this.internModal.classList.remove('hidden');
    this.internModal.classList.add('flex');
    this.setOverlayState(true);
  }

  closeInternModal() {
    if (!this.internModal || this.internModal.classList.contains('hidden')) return;
    this.internModal.classList.add('hidden');
    this.internModal.classList.remove('flex');
    this.setOverlayState(false);
  }

  setOverlayState(isOpen) {
    this.openOverlayCount = Math.max(0, this.openOverlayCount + (isOpen ? 1 : -1));
    const isSmall = window.innerWidth < 900;
    document.body.classList.toggle('hud-collapsed-mobile', isSmall && this.openOverlayCount > 0);
  }

  setSyncModeBadge(mode, errorHint = '') {
    if (!this.syncBadge) return;
    if (mode === 'firebase') {
      this.syncBadge.title = '已成功連線 Firebase Realtime Database 雲端即時同步';
      this.syncBadge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> 雲端即時連線';
    } else if (errorHint) {
      this.syncBadge.title = `Firebase 異常：${errorHint}`;
      this.syncBadge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-rose-500"></span> 本機模式（Firebase 未就緒）';
    } else {
      this.syncBadge.title = '尚未填入 src/config/firebaseConfig.js，目前為同瀏覽器雙分頁預覽模式';
      this.syncBadge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span> 本機雙分頁預覽';
    }
  }

  setCameraActive(camId) {
    this.currentCam = camId;
    this.camButtons.forEach((b) => b.classList.toggle('active-cam', b.dataset.cam === camId));
    if (this.camCycleLabel) {
      this.camCycleLabel.textContent = CAMERA_PRESETS[camId]?.label || '正面';
    }
  }

  setDayNightUI(isNight) {
    document.body.classList.toggle('night-theme', isNight);
    this.dayNightIcon.textContent = isNight ? '🌙' : '☀️';
    this.dayNightLabel.textContent = isNight ? '夜間暖燈' : '日間採光';
  }

  setAudioUI({ muted, lofi }) {
    this.btnMute.textContent = muted ? '🔇' : '🔊';
    this.btnLofi.classList.toggle('bg-sage-500', Boolean(lofi));
    this.btnLofi.classList.toggle('text-white', Boolean(lofi));
  }

  setWorkStatusActive(statusId) {
    this.statusPills.forEach((b) => b.classList.toggle('active-status', b.dataset.status === statusId));
  }

  updateCounts({ totalOnline, maxRemote, checkinCount, dailyVisits }) {
    this.onlineCountEl.textContent = String(totalOnline);
    if (this.dailyVisitCountEl && dailyVisits !== undefined) {
      this.dailyVisitCountEl.textContent = String(dailyVisits);
    }
    this.checkinCountEl.textContent = String(checkinCount);
    if (totalOnline - 1 > maxRemote) {
      this.renderCapNote.textContent = `同屏已啟用效能保護（3D 顯示最近 ${maxRemote} 位，名單顯示全部 ${totalOnline} 位）`;
    } else {
      this.renderCapNote.textContent = '點擊同事可敲肩提醒或前往身邊';
    }
  }

  updateOnlineList(presenceList, localUid) {
    // 僅於在線清單的人員／暱稱／狀態／座位變化時重建 DOM，消除走路重繪卡頓！
    const sig = presenceList
      .map((p) => `${p.uid}|${p.nickname}|${p.role}|${p.status}|${p.seatId || ''}`)
      .sort()
      .join(';');
    if (sig === this.lastOnlineSig) return;
    this.lastOnlineSig = sig;

    this.onlineListBody.innerHTML = '';
    const sorted = [...presenceList].sort((a, b) => {
      if (a.uid === localUid) return -1;
      if (b.uid === localUid) return 1;
      return (a.nickname || '').localeCompare(b.nickname || '', 'zh-Hant');
    });

    sorted.forEach((p) => {
      const st = WORK_STATUSES[p.status] || WORK_STATUSES.available;
      const isMe = p.uid === localUid;
      const seatLabel = p.seatId && SEAT_MAP[p.seatId] ? `・${SEAT_MAP[p.seatId].label}` : '';

      const item = document.createElement('div');
      item.className = 'p-2.5 rounded-2xl bg-white/90 border border-cream-300 flex items-center justify-between gap-2';

      const left = document.createElement('div');
      left.className = 'min-w-0';

      const nameRow = document.createElement('div');
      nameRow.className = 'flex items-center gap-1.5';
      const emojiSpan = document.createElement('span');
      emojiSpan.textContent = st.emoji;
      const nameSpan = document.createElement('span');
      nameSpan.className = 'text-xs font-extrabold text-wood-800 truncate';
      nameSpan.textContent = `${p.nickname || '夥伴'}${isMe ? '（我）' : ''}`;
      nameRow.append(emojiSpan, nameSpan);

      const subRow = document.createElement('div');
      subRow.className = 'text-[10.5px] text-wood-600 truncate mt-0.5';
      subRow.textContent = `${p.role || '創意夥伴'}・${st.label}${seatLabel}`;

      left.append(nameRow, subRow);
      item.appendChild(left);

      if (!isMe) {
        const nudgeBtn = document.createElement('button');
        nudgeBtn.type = 'button';
        nudgeBtn.className = 'px-2.5 py-1 rounded-xl bg-cream-200 hover:bg-wood-500 hover:text-white text-wood-700 text-[11px] font-bold transition shrink-0';
        nudgeBtn.textContent = '敲肩 👋';
        nudgeBtn.addEventListener('click', () => this.cb.onNudgePlayer?.(p));
        item.appendChild(nudgeBtn);
      }

      this.onlineListBody.appendChild(item);
    });
  }

  toggleOnlineDrawer() {
    if (this.onlineDrawerOpen) this.closeOnlineDrawer();
    else {
      this.onlineDrawerOpen = true;
      this.onlineDrawer.classList.remove('hidden');
      this.onlineDrawer.classList.add('flex');
      this.setOverlayState(true);
    }
  }

  closeOnlineDrawer() {
    if (!this.onlineDrawerOpen) return;
    this.onlineDrawerOpen = false;
    this.onlineDrawer.classList.add('hidden');
    this.onlineDrawer.classList.remove('flex');
    this.setOverlayState(false);
  }

  setSeatedContext(seat) {
    if (!seat) {
      this.contextBar.classList.add('hidden');
      this.contextBar.classList.remove('flex');
      return;
    }
    this.contextText.textContent = `目前入座：${seat.jobTitle ? `${seat.jobTitle}（${seat.label}）` : seat.label}`;
    this.btnContextPrimary.textContent = '起身離開';
    this.btnContextPrimary.onclick = () => this.cb.onStandUp?.();

    if (seat.type === 'desk') {
      this.btnContextSecondary.textContent = '⌨️ 敲鍵盤';
      this.btnContextSecondary.classList.remove('hidden');
      this.btnContextSecondary.onclick = () => this.cb.onDeskType?.();
    } else if (seat.type === 'meeting') {
      this.btnContextSecondary.textContent = '⌨️ 打會議筆記';
      this.btnContextSecondary.classList.remove('hidden');
      this.btnContextSecondary.onclick = () => this.cb.onDeskType?.();
    } else {
      this.btnContextSecondary.classList.add('hidden');
    }

    this.contextBar.classList.remove('hidden');
    this.contextBar.classList.add('flex');
  }

  showToast(message, type = 'info') {
    const el = document.createElement('div');
    const style = type === 'warn'
      ? 'bg-amber-600 text-white border border-amber-400/40'
      : 'bg-wood-800/95 text-cream-50 border border-cream-300/25';
    el.className = `toast-item px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold shadow-xl backdrop-blur-md text-center ${style}`;
    el.textContent = message;
    this.toastContainer.appendChild(el);

    setTimeout(() => {
      el.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      setTimeout(() => el.remove(), 320);
    }, 3200);
  }
}
