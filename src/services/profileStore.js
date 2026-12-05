/**
 * 個人檔案、偏好設定與分頁工作階段 ID 管理
 * 所有個人設定存於 localStorage；單一分頁的連線 ID 存於 sessionStorage 以支援同瀏覽器雙分頁多人測試
 */

import { AVATAR_PRESETS } from '../config/avatars.js';

const PROFILE_KEY = 'weicity_office_profile_v1';
const PREFS_KEY = 'weicity_office_prefs_v1';
const SESSION_UID_KEY = 'weicity_office_tab_uid_v1';

export function getTodayDateKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

let _memorySessionUid = null;

export function getOrCreateSessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_UID_KEY);
    if (!id) {
      const rand = Math.random().toString(36).slice(2, 8);
      id = `u_${Date.now().toString(36)}_${rand}`;
      sessionStorage.setItem(SESSION_UID_KEY, id);
    }
    return id;
  } catch {
    if (!_memorySessionUid) {
      _memorySessionUid = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    }
    return _memorySessionUid;
  }
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.nickname !== 'string' || !parsed.nickname.trim()) {
      return null;
    }
    const validAvatar = AVATAR_PRESETS.some((a) => a.id === parsed.avatarId)
      ? parsed.avatarId
      : AVATAR_PRESETS[0].id;
    return {
      nickname: parsed.nickname.trim().slice(0, 16),
      role: (parsed.role || '創意夥伴').trim().slice(0, 20),
      avatarId: validAvatar,
      status: parsed.status || 'available',
    };
  } catch {
    return null;
  }
}

export function saveProfile(profile) {
  const clean = {
    nickname: (profile.nickname || '夥伴').trim().slice(0, 16),
    role: (profile.role || '創意夥伴').trim().slice(0, 20),
    avatarId: profile.avatarId || AVATAR_PRESETS[0].id,
    status: profile.status || 'available',
  };
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(clean));
  } catch {
    // 忽略隱私模式配額錯誤
  }
  return clean;
}

export function loadPrefs() {
  const defaults = {
    muted: false,
    lofi: false,
    nightMode: false,
    cameraPreset: 'front',
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export function savePrefs(partial) {
  const merged = { ...loadPrefs(), ...partial };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(merged));
  } catch {
    // 忽略儲存例外
  }
  return merged;
}
