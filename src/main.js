import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import {
  ALL_DAYS,
  DIFFICULTIES,
  MAX_NUMERIC_VALUE,
  MOODS,
  WEEKDAYS,
  addDays,
  buildCSV,
  clampNumber,
  createCleanState,
  escapeHtml,
  evaluateAchievements,
  formatLongDate,
  formatMonthTitle,
  formatNumber,
  formatShortDate,
  getAchieved,
  getActiveMissions,
  getArchivedMissions,
  getCategoryBreakdown,
  getDayEntries,
  getDaySummary,
  getDayXP,
  getEarliestStartDate,
  getLast14DaysAnalytics,
  getMissionAnalytics,
  getMissionPR,
  getMissionXPForAmount,
  getQuickSteps,
  getScheduledMissionsForDate,
  getTotalXPInfo,
  getWeeklyProgress,
  isMissionScheduledOn,
  loadState,
  normalizeMission,
  normalizeState,
  parseDateKey,
  parseDecimal,
  popLastDayEntry,
  purgeMissionData,
  recordDayEntry,
  restoreMissionData,
  roundClean,
  saveState,
  toDateKey,
  uid
} from './data.js';
import { playComplete, playLevelUp, playTap, playTimerDone, unlockAudio } from './audio.js';
import { ART_PALETTE_SETS, buildLegendHTML, buildModernArtSVG, launchConfetti } from './art.js';
import { shareProgressCard } from './share.js';

const THEME_KEY = 'misiones_ejercicio_theme';
const REMINDER_SENT_KEY = 'misiones_ejercicio_last_reminder';
const RING_CIRCUMFERENCE = 2 * Math.PI * 40;

async function triggerHaptic(kind = 'light') {
  try {
    if (kind === 'success') await Haptics.notification({ type: NotificationType.Success });
    else if (kind === 'medium') await Haptics.impact({ style: ImpactStyle.Medium });
    else await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // Graceful no-op on web browsers
  }
}

// --- App Runtime State ---
let state = loadState();
let activeView = 'today';
let lastTodayKey = toDateKey(new Date());
let selectedDate = lastTodayKey;
const initDateObj = parseDateKey(selectedDate);
let calendarYear = initDateObj.getFullYear();
let calendarMonth = initDateObj.getMonth();
let statusFilter = 'all';
let categoryFilter = 'all';
let searchQuery = '';
let openMenuMissionId = null;
let lastCompletedId = null;
let lastKnownLevel = getTotalXPInfo(state).level;
let knownUnlockedBadges = new Set(evaluateAchievements(state).filter(a => a.unlocked).map(a => a.id));
let toastTimer = null;
let undoCallback = null;
let deferredInstallPrompt = null;
let noteSaveTimer = null;
let isSharing = false;
let lastFocusedBeforeModal = null;

// --- Drift-free Timestamp Timer State + Wake Lock ---
let timerMode = 'countdown';
let timerPresetSeconds = 60;
let timerRemainingMs = 60_000;
let timerElapsedMs = 0;
let timerRunning = false;
let timerLastTickMs = 0;
let timerInterval = null;
let wakeLockSentinel = null;

// --- DOM Refs ---
const els = {
  metaThemeColor: document.getElementById('meta-theme-color'),
  selectedDateLabel: document.getElementById('selected-date-label'),
  streakHeaderLabel: document.getElementById('streak-header-label'),
  btnPrevDay: document.getElementById('btn-prev-day'),
  btnToday: document.getElementById('btn-today'),
  btnNextDay: document.getElementById('btn-next-day'),
  btnOpenTimer: document.getElementById('btn-open-timer'),
  headerTimerPill: document.getElementById('header-timer-pill'),
  btnThemeToggle: document.getElementById('btn-theme-toggle'),
  iconSun: document.getElementById('icon-sun'),
  iconMoon: document.getElementById('icon-moon'),
  btnInstallPwa: document.getElementById('btn-install-pwa'),
  btnOpenModal: document.getElementById('btn-open-modal'),
  // Views
  viewToday: document.getElementById('view-today'),
  viewCalendar: document.getElementById('view-calendar'),
  viewProgress: document.getElementById('view-progress'),
  viewSettings: document.getElementById('view-settings'),
  // Overview & XP
  summaryRing: document.getElementById('summary-ring'),
  summaryPercent: document.getElementById('summary-percent'),
  summaryHeadline: document.getElementById('summary-headline'),
  summarySubtitle: document.getElementById('summary-subtitle'),
  statCompleted: document.getElementById('stat-completed'),
  statStreak: document.getElementById('stat-streak'),
  statWeekly: document.getElementById('stat-weekly'),
  weeklyDots: document.getElementById('weekly-dots'),
  levelCrest: document.getElementById('level-crest'),
  xpLevelNum: document.getElementById('xp-level-num'),
  xpRankName: document.getElementById('xp-rank-name'),
  xpTotalLabel: document.getElementById('xp-total-label'),
  xpShieldsLabel: document.getElementById('xp-shields-label'),
  xpDayBadge: document.getElementById('xp-day-badge'),
  xpCurrentLevel: document.getElementById('xp-current-level'),
  xpNextLevel: document.getElementById('xp-next-level'),
  xpToNext: document.getElementById('xp-to-next'),
  xpProgressbar: document.getElementById('xp-progressbar'),
  xpBarFill: document.getElementById('xp-bar-fill'),
  btnToggleRest: document.getElementById('btn-toggle-rest'),
  btnUseShield: document.getElementById('btn-use-shield'),
  // Today Controls & List
  searchMissions: document.getElementById('search-missions'),
  btnClearSearch: document.getElementById('btn-clear-search'),
  categoryFilter: document.getElementById('category-filter'),
  countAll: document.getElementById('count-all'),
  countPending: document.getElementById('count-pending'),
  countDone: document.getElementById('count-done'),
  countOther: document.getElementById('count-other'),
  btnResetDay: document.getElementById('btn-reset-day'),
  missionsList: document.getElementById('missions-list'),
  emptyState: document.getElementById('empty-state'),
  emptyTitle: document.getElementById('empty-title'),
  emptyDescription: document.getElementById('empty-description'),
  btnEmptyAdd: document.getElementById('btn-empty-add'),
  // Check-in & Mini Calendar
  moodSelector: document.getElementById('mood-selector'),
  dailyNoteInput: document.getElementById('daily-note-input'),
  checkinSavedTag: document.getElementById('checkin-saved-tag'),
  miniCalSubtitle: document.getElementById('mini-cal-subtitle'),
  miniCalendarStrip: document.getElementById('mini-calendar-strip'),
  // Full Calendar
  calMonthTitle: document.getElementById('cal-month-title'),
  btnCalPrev: document.getElementById('btn-cal-prev'),
  btnCalCurrent: document.getElementById('btn-cal-current'),
  btnCalNext: document.getElementById('btn-cal-next'),
  btnShareCard: document.getElementById('btn-share-card'),
  btnShareCardProg: document.getElementById('btn-share-card-prog'),
  calStatActive: document.getElementById('cal-stat-active'),
  calStatRest: document.getElementById('cal-stat-rest'),
  calStatMissed: document.getElementById('cal-stat-missed'),
  calStatRate: document.getElementById('cal-stat-rate'),
  calendarGrid: document.getElementById('calendar-grid'),
  calLegend: document.getElementById('cal-legend'),
  calDetailDate: document.getElementById('cal-detail-date'),
  calDetailStatus: document.getElementById('cal-detail-status'),
  calDetailXp: document.getElementById('cal-detail-xp'),
  calDetailMissions: document.getElementById('cal-detail-missions'),
  calDetailNote: document.getElementById('cal-detail-note'),
  btnCalGoToday: document.getElementById('btn-cal-go-today'),
  btnCalToggleRest: document.getElementById('btn-cal-toggle-rest'),
  btnCalUseShield: document.getElementById('btn-cal-use-shield'),
  palettePicker: document.getElementById('palette-picker'),
  // Progress
  progLevelVal: document.getElementById('prog-level-val'),
  progXpSub: document.getElementById('prog-xp-sub'),
  progStreakVal: document.getElementById('prog-streak-val'),
  progShieldsSub: document.getElementById('prog-shields-sub'),
  progDaysVal: document.getElementById('prog-days-val'),
  progBadgesSub: document.getElementById('prog-badges-sub'),
  progWeeklyVal: document.getElementById('prog-weekly-val'),
  trendAvgSubtitle: document.getElementById('trend-avg-subtitle'),
  trendChartContainer: document.getElementById('trend-chart-container'),
  categoryBars: document.getElementById('category-bars'),
  prList: document.getElementById('pr-list'),
  medalsSummarySub: document.getElementById('medals-summary-sub'),
  achievementsGrid: document.getElementById('achievements-grid'),
  // Settings
  settingWeeklyGoal: document.getElementById('setting-weekly-goal'),
  settingSound: document.getElementById('setting-sound'),
  settingSortPending: document.getElementById('setting-sort-pending'),
  settingReminderTime: document.getElementById('setting-reminder-time'),
  settingReminderEnabled: document.getElementById('setting-reminder-enabled'),
  reminderStatus: document.getElementById('reminder-status'),
  btnTestNotif: document.getElementById('btn-test-notif'),
  settingsPalettePicker: document.getElementById('settings-palette-picker'),
  archivedList: document.getElementById('archived-list'),
  btnExportJson: document.getElementById('btn-export-json'),
  btnExportCsv: document.getElementById('btn-export-csv'),
  btnImportJson: document.getElementById('btn-import-json'),
  inputImportFile: document.getElementById('input-import-file'),
  btnWipeAll: document.getElementById('btn-wipe-all'),
  // Mission Modal
  modal: document.getElementById('mission-modal'),
  modalBackdrop: document.getElementById('modal-backdrop'),
  modalTitle: document.getElementById('modal-title'),
  modalSubtitle: document.getElementById('modal-subtitle'),
  btnCloseModal: document.getElementById('btn-close-modal'),
  btnCancelModal: document.getElementById('btn-cancel-modal'),
  form: document.getElementById('mission-form'),
  fieldId: document.getElementById('field-id'),
  fieldName: document.getElementById('field-name'),
  fieldTarget: document.getElementById('field-target'),
  fieldUnit: document.getElementById('field-unit'),
  fieldAchieved: document.getElementById('field-achieved'),
  fieldCustomStep: document.getElementById('field-custom-step'),
  fieldCategory: document.getElementById('field-category'),
  fieldDifficulty: document.getElementById('field-difficulty'),
  fieldDaysPicker: document.getElementById('field-days-picker'),
  errorName: document.getElementById('error-name'),
  errorTarget: document.getElementById('error-target'),
  errorDays: document.getElementById('error-days'),
  // Timer Modal
  timerModal: document.getElementById('timer-modal'),
  timerBackdrop: document.getElementById('timer-backdrop'),
  btnCloseTimer: document.getElementById('btn-close-timer'),
  btnTimerMute: document.getElementById('btn-timer-mute'),
  timerSoundOn: document.getElementById('timer-sound-on'),
  timerSoundOff: document.getElementById('timer-sound-off'),
  timerReadout: document.getElementById('timer-readout'),
  timerProgressFill: document.getElementById('timer-progress-fill'),
  timerCustomInputs: document.getElementById('timer-custom-inputs'),
  timerInputMin: document.getElementById('timer-input-min'),
  timerInputSec: document.getElementById('timer-input-sec'),
  timerPresets: document.getElementById('timer-presets'),
  btnTimerStart: document.getElementById('btn-timer-start'),
  btnTimerReset: document.getElementById('btn-timer-reset'),
  timerMissionSelect: document.getElementById('timer-mission-select'),
  btnTimerLog: document.getElementById('btn-timer-log'),
  timerUnitHint: document.getElementById('timer-unit-hint'),
  // Toast
  toast: document.getElementById('toast'),
  toastMessage: document.getElementById('toast-message'),
  toastAction: document.getElementById('toast-action')
};

// --- Safe Persistence Wrapper (notifies on QuotaExceededError) ---
function persistState() {
  const res = saveState(state);
  if (!res.ok) {
    showToast('Espacio local lleno. Exporta un respaldo en Ajustes.');
  }
}

// --- PWA Service Worker with visible update prompt ---
try {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      showToast('Nueva versión disponible.', 'Actualizar', () => updateSW(true));
    }
  });
} catch {
  // Ignore in non-SW environments
}

// --- AudioContext unlock on first user gesture ---
document.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });

// --- Theme (updates <meta name="theme-color"> dynamically) ---
function applyTheme(theme, persist = true) {
  document.documentElement.setAttribute('data-theme', theme);
  els.iconSun.classList.toggle('hidden', theme !== 'dark');
  els.iconMoon.classList.toggle('hidden', theme === 'dark');
  if (els.metaThemeColor) {
    els.metaThemeColor.setAttribute('content', theme === 'dark' ? '#131416' : '#F6F3EC');
  }
  if (persist) {
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore
    }
  }
}

function initTheme() {
  let saved = null;
  try {
    saved = window.localStorage.getItem(THEME_KEY);
  } catch {
    saved = null;
  }
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(saved === 'dark' || saved === 'light' ? saved : (prefersDark ? 'dark' : 'light'), false);
}

// --- Toast (dismissible on tap) ---
function hideToast() {
  clearTimeout(toastTimer);
  els.toast.classList.add('hidden');
  undoCallback = null;
}

function showToast(message, actionLabel, onAction) {
  clearTimeout(toastTimer);
  els.toastMessage.textContent = message;
  if (actionLabel && onAction) {
    els.toastAction.textContent = actionLabel;
    els.toastAction.classList.remove('hidden');
    undoCallback = onAction;
  } else {
    els.toastAction.classList.add('hidden');
    undoCallback = null;
  }
  els.toast.classList.remove('hidden');
  toastTimer = setTimeout(hideToast, 4600);
}

// --- Body Scroll Lock & Modal Focus Trap ---
function syncBodyScrollLock() {
  const anyOpen = !els.modal.classList.contains('hidden') || !els.timerModal.classList.contains('hidden');
  document.body.style.overflow = anyOpen ? 'hidden' : '';
}

function trapFocusIn(container, e) {
  if (e.key !== 'Tab') return;
  const focusables = container.querySelectorAll(
    'button:not([disabled]):not(.hidden), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  );
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

// --- Android Back Button / Browser History Integration ---
function pushOverlayHistory(tag) {
  try {
    window.history.pushState({ overlay: tag }, '');
  } catch {
    // Ignore restricted history contexts
  }
}

window.addEventListener('popstate', () => {
  if (!els.modal.classList.contains('hidden')) {
    closeModal(false);
    return;
  }
  if (!els.timerModal.classList.contains('hidden')) {
    closeTimerModal(false);
    return;
  }
  if (openMenuMissionId) {
    openMenuMissionId = null;
    renderMissions();
    return;
  }
  if (activeView !== 'today') {
    switchView('today', false);
  }
});

// --- View Switching ---
function switchView(viewName, recordHistory = true) {
  if (activeView === viewName) return;
  if (recordHistory && viewName !== 'today' && activeView === 'today') {
    pushOverlayHistory(`view:${viewName}`);
  }
  activeView = viewName;
  openMenuMissionId = null;

  els.viewToday.classList.toggle('hidden', viewName !== 'today');
  els.viewCalendar.classList.toggle('hidden', viewName !== 'calendar');
  els.viewProgress.classList.toggle('hidden', viewName !== 'progress');
  els.viewSettings.classList.toggle('hidden', viewName !== 'settings');

  document.querySelectorAll('.nav-pill').forEach(btn => {
    const active = btn.getAttribute('data-nav') === viewName;
    btn.classList.toggle('nav-pill-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  document.querySelectorAll('.bottom-nav-btn').forEach(btn => {
    const active = btn.getAttribute('data-nav') === viewName;
    btn.classList.toggle('bottom-nav-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });

  triggerHaptic('light');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderAll();
}

// --- Progress Mutation ---
function evaluateNewlyUnlockedBadges(leveledUp) {
  const currentBadges = evaluateAchievements(state);
  const newlyUnlocked = currentBadges.filter(b => b.unlocked && !knownUnlockedBadges.has(b.id));
  knownUnlockedBadges = new Set(currentBadges.filter(b => b.unlocked).map(b => b.id));
  if (newlyUnlocked.length > 0 && !leveledUp) {
    if (newlyUnlocked.length === 1) {
      showToast(`¡Medalla desbloqueada: ${newlyUnlocked[0].title}!`);
    } else {
      const names = newlyUnlocked.map(b => b.title).join(', ');
      showToast(`¡${newlyUnlocked.length} medallas desbloqueadas: ${names}!`);
    }
    return true;
  }
  return false;
}

function updateMissionProgress(dateKey, missionId, nextValue, deltaForEntry = 0) {
  const mission = state.missions.find(m => m.id === missionId);
  if (!mission) return;

  const prevDayPerfect = getDaySummary(state, dateKey).isPerfect;
  const prevAchieved = getAchieved(state, dateKey, missionId);
  const prevPR = getMissionPR(state, missionId, dateKey).bestValue;
  const clamped = roundClean(clampNumber(nextValue, 0, MAX_NUMERIC_VALUE));

  if (!state.logs[dateKey]) state.logs[dateKey] = {};
  if (clamped > 0) {
    state.logs[dateKey][missionId] = clamped;
  } else {
    delete state.logs[dateKey][missionId];
  }

  if (clamped > 0 && state.restDays[dateKey]) {
    delete state.restDays[dateKey];
  }

  if (deltaForEntry > 0) {
    recordDayEntry(state, dateKey, missionId, deltaForEntry);
  } else if (clamped === 0 && state.entries[dateKey] && state.entries[dateKey][missionId]) {
    delete state.entries[dateKey][missionId];
  }

  persistState();

  const justCompletedMission = prevAchieved < mission.target && clamped >= mission.target;
  const newDayPerfect = getDaySummary(state, dateKey).isPerfect;
  const beatPR = clamped > 0 && prevPR > 0 && clamped > prevPR && prevAchieved <= prevPR;

  if (justCompletedMission) {
    lastCompletedId = missionId;
    playComplete(state.settings.soundEnabled);
    triggerHaptic('success');
  } else if (clamped > prevAchieved) {
    lastCompletedId = null;
    playTap(state.settings.soundEnabled);
    triggerHaptic('light');
  } else {
    lastCompletedId = null;
  }

  const prevLevel = lastKnownLevel;
  renderAll();

  const leveledUp = prevLevel !== null && lastKnownLevel > prevLevel;

  if (!prevDayPerfect && newDayPerfect) {
    launchConfetti(state.settings.artPalette);
    if (!leveledUp) showToast('¡Día perfecto completado! (+50 XP bono)');
    evaluateNewlyUnlockedBadges(true);
    return;
  }

  if (beatPR && !leveledUp) {
    showToast(`¡Nuevo Récord Personal en ${mission.name}: ${formatNumber(clamped)} ${mission.unit}!`);
    evaluateNewlyUnlockedBadges(true);
    return;
  }

  evaluateNewlyUnlockedBadges(leveledUp);
}

// --- Render Overview & XP ---
function renderHeaderAndOverview() {
  const summary = getDaySummary(state, selectedDate);
  const xpInfo = getTotalXPInfo(state);
  const dayXP = getDayXP(state, selectedDate);
  const weekly = getWeeklyProgress(state, selectedDate);
  const todayKey = toDateKey(new Date());

  if (lastKnownLevel !== null && xpInfo.level > lastKnownLevel) {
    els.levelCrest.classList.remove('animate-complete');
    void els.levelCrest.offsetWidth;
    els.levelCrest.classList.add('animate-complete');
    playLevelUp(state.settings.soundEnabled);
    triggerHaptic('success');
    launchConfetti(state.settings.artPalette);
    showToast(`¡Subiste a Nivel ${xpInfo.level} · ${xpInfo.rank}!`);
  }
  lastKnownLevel = xpInfo.level;

  els.selectedDateLabel.textContent = formatLongDate(selectedDate);
  const streakTxt = `${xpInfo.currentStreak} ${xpInfo.currentStreak === 1 ? 'día' : 'días'}`;
  els.streakHeaderLabel.textContent = `${streakTxt} de racha`;
  els.btnToday.classList.toggle('is-today', selectedDate === todayKey);

  const offset = RING_CIRCUMFERENCE * (1 - summary.percent / 100);
  els.summaryRing.style.strokeDashoffset = offset.toFixed(2);
  els.summaryRing.style.stroke = summary.isPerfect ? 'var(--success)' : 'var(--primary)';
  els.summaryPercent.textContent = `${summary.percent}%`;

  const restType = state.restDays[selectedDate];
  const activeCount = getActiveMissions(state).length;

  if (activeCount === 0) {
    els.summaryHeadline.textContent = 'Sin misiones configuradas';
    els.summarySubtitle.textContent = 'Añade tu primera misión diaria para empezar a ganar XP.';
  } else if (restType === 'freeze') {
    els.summaryHeadline.textContent = 'Día protegido con Escudo';
    els.summarySubtitle.textContent = 'Tu racha está a salvo hoy. Puedes entrenar igual si quieres.';
  } else if (restType === 'rest') {
    els.summaryHeadline.textContent = 'Día de descanso programado';
    els.summarySubtitle.textContent = 'Recuperarte también es parte del progreso; tu racha sigue intacta.';
  } else if (summary.total === 0) {
    els.summaryHeadline.textContent = 'Sin misiones programadas hoy';
    els.summarySubtitle.textContent = 'Tus misiones están asignadas a otros días de la semana.';
  } else if (summary.isPerfect) {
    els.summaryHeadline.textContent = '¡Todas las misiones completadas!';
    els.summarySubtitle.textContent = 'Día perfecto desbloqueado (+50 XP bono).';
  } else if (summary.percent >= 60) {
    els.summaryHeadline.textContent = 'Muy buen ritmo';
    els.summarySubtitle.textContent = `Te ${summary.pending === 1 ? 'falta 1 misión' : `faltan ${summary.pending} misiones`} para completar el 100%.`;
  } else if (summary.percent > 0) {
    els.summaryHeadline.textContent = 'En marcha';
    els.summarySubtitle.textContent = 'Cada avance suma XP y pinta tu calendario.';
  } else {
    els.summaryHeadline.textContent = 'Listo para empezar';
    els.summarySubtitle.textContent = `Tienes ${summary.total} ${summary.total === 1 ? 'misión programada' : 'misiones programadas'} para este día.`;
  }

  els.statCompleted.textContent = `${summary.completed} / ${summary.total}`;
  els.statStreak.textContent = streakTxt;
  els.statWeekly.textContent = `${weekly.activeDays} / ${weekly.goal} días`;

  els.weeklyDots.innerHTML = weekly.days.map(d => {
    const cls = d.isPerfect
      ? 'week-dot week-dot-perfect'
      : d.hasActivity
        ? 'week-dot week-dot-active'
        : d.restType
          ? 'week-dot week-dot-rest'
          : 'week-dot';
    return `<span class="${cls}" title="${escapeHtml(formatShortDate(d.dateKey))}"></span>`;
  }).join('');

  els.xpLevelNum.textContent = String(xpInfo.level);
  els.xpRankName.textContent = xpInfo.rank;
  els.xpTotalLabel.textContent = `${xpInfo.totalXP.toLocaleString('es-ES')} XP`;
  els.xpShieldsLabel.textContent = `${xpInfo.availableShields} ${xpInfo.availableShields === 1 ? 'escudo' : 'escudos'}`;
  els.xpDayBadge.textContent = `+${dayXP} XP día`;
  els.xpCurrentLevel.textContent = xpInfo.currentLevelXP.toLocaleString('es-ES');
  els.xpNextLevel.textContent = xpInfo.nextLevelXP.toLocaleString('es-ES');
  els.xpToNext.textContent = `Faltan ${xpInfo.xpToNext.toLocaleString('es-ES')} XP`;
  els.xpBarFill.style.width = `${xpInfo.percent}%`;
  els.xpProgressbar.setAttribute('aria-valuenow', String(xpInfo.percent));

  els.btnToggleRest.textContent = restType === 'freeze'
    ? 'Quitar escudo'
    : restType === 'rest'
      ? 'Quitar descanso'
      : 'Marcar descanso';

  const canUseShield = xpInfo.availableShields > 0 && restType !== 'freeze' && !summary.hasActivity && selectedDate <= todayKey;
  els.btnUseShield.classList.toggle('hidden', !canUseShield);
}

// --- Render Daily Check-in & Mini Calendar ---
function renderCheckinAndMiniCal() {
  const noteObj = state.notes[selectedDate] || { mood: '', text: '' };
  els.moodSelector.innerHTML = MOODS.map(m => `
    <button type="button" data-mood="${m.id}" aria-pressed="${noteObj.mood === m.id}" class="mood-btn ${noteObj.mood === m.id ? 'mood-btn-active' : ''}">
      <span aria-hidden="true">${m.symbol}</span>
      <span>${m.label}</span>
    </button>
  `).join('');

  if (document.activeElement !== els.dailyNoteInput) {
    els.dailyNoteInput.value = noteObj.text || '';
  }
  els.checkinSavedTag.textContent = `${(noteObj.text || '').length}/300`;

  const todayKey = toDateKey(new Date());
  const earliestStart = getEarliestStartDate(state);
  const selObj = parseDateKey(selectedDate);
  const selYear = selObj.getFullYear();
  const selMonth = selObj.getMonth();
  let monthPainted = 0;
  const daysInSelMonth = new Date(selYear, selMonth + 1, 0, 12, 0, 0).getDate();
  for (let d = 1; d <= daysInSelMonth; d++) {
    const dk = toDateKey(new Date(selYear, selMonth, d, 12, 0, 0));
    if (getDaySummary(state, dk).hasActivity) monthPainted++;
  }
  const monthName = selObj.toLocaleDateString('es-ES', { month: 'long' });
  els.miniCalSubtitle.textContent = `${monthPainted} ${monthPainted === 1 ? 'día pintado' : 'días pintados'} en ${monthName}`;

  const miniTiles = [];
  for (let i = 6; i >= 0; i--) {
    const dk = addDays(selectedDate, -i);
    const dObj = parseDateKey(dk);
    const s = getDaySummary(state, dk);
    const isFuture = dk > todayKey;
    let st = 'missed';
    if (isFuture && !s.hasActivity && !s.restType) st = 'future';
    else if (s.restType && !s.hasActivity) st = s.restType;
    else if (!earliestStart || dk < earliestStart) st = 'unstarted';
    else if (s.isPerfect) st = 'full';
    else if (s.hasActivity) st = 'partial';
    else if (s.total === 0) st = 'unstarted';

    const svg = buildModernArtSVG(st, dObj.getDate(), dObj.getMonth(), state.settings.artPalette);
    const painted = st === 'full' || st === 'partial';
    const hasNote = Boolean(state.notes[dk] && (state.notes[dk].mood || (state.notes[dk].text || '').trim()));
    miniTiles.push(`
      <button type="button" data-mini-day="${dk}" class="art-tile ${dk === selectedDate ? 'art-tile-selected' : ''} ${st === 'future' ? 'art-tile-future' : ''}" title="${escapeHtml(formatShortDate(dk))}">
        ${svg}
        ${hasNote ? '<span class="art-note-dot" aria-hidden="true"></span>' : ''}
        <span class="art-day-num tabular ${painted ? 'art-day-pill' : 'art-day-muted'}">${dObj.getDate()}</span>
      </button>
    `);
  }
  els.miniCalendarStrip.innerHTML = miniTiles.join('');
}

// --- Render Today Missions ---
function renderMissions() {
  const active = getActiveMissions(state);
  const query = searchQuery.trim().toLowerCase();
  els.btnClearSearch.classList.toggle('hidden', query.length === 0);

  let countAll = 0;
  let countPending = 0;
  let countDone = 0;
  let countOther = 0;

  for (const m of active) {
    if (categoryFilter !== 'all' && m.category !== categoryFilter) continue;
    if (query && !m.name.toLowerCase().includes(query)) continue;
    const scheduled = isMissionScheduledOn(m, selectedDate);
    if (!scheduled) {
      countOther++;
      continue;
    }
    countAll++;
    if (getAchieved(state, selectedDate, m.id) >= m.target) countDone++;
    else countPending++;
  }

  els.countAll.textContent = String(countAll);
  els.countPending.textContent = String(countPending);
  els.countDone.textContent = String(countDone);
  els.countOther.textContent = String(countOther);

  document.querySelectorAll('[data-filter]').forEach(btn => {
    const isAct = btn.getAttribute('data-filter') === statusFilter;
    btn.classList.toggle('tab-btn-active', isAct);
    btn.setAttribute('aria-selected', String(isAct));
  });

  let filtered = active.filter(m => {
    if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
    if (query && !m.name.toLowerCase().includes(query)) return false;
    const scheduled = isMissionScheduledOn(m, selectedDate);
    if (statusFilter === 'other') return !scheduled;
    if (!scheduled) return false;
    const isDone = getAchieved(state, selectedDate, m.id) >= m.target;
    if (statusFilter === 'pending' && isDone) return false;
    if (statusFilter === 'done' && !isDone) return false;
    return true;
  });

  if (state.settings.sortPendingFirst && statusFilter === 'all') {
    filtered = [...filtered].sort((a, b) => {
      const doneA = getAchieved(state, selectedDate, a.id) >= a.target ? 1 : 0;
      const doneB = getAchieved(state, selectedDate, b.id) >= b.target ? 1 : 0;
      return doneA - doneB;
    });
  }

  if (filtered.length === 0) {
    els.missionsList.innerHTML = '';
    els.emptyState.classList.remove('hidden');

    if (active.length === 0) {
      els.emptyTitle.textContent = 'Sin misiones por ahora';
      els.emptyDescription.textContent = 'Crea tu primera misión indicando el ejercicio, la meta diaria, dificultad y los días de la semana.';
      els.btnEmptyAdd.classList.remove('hidden');
    } else if (query) {
      els.emptyTitle.textContent = 'Sin resultados';
      els.emptyDescription.textContent = `No se encontraron misiones que coincidan con "${searchQuery}".`;
      els.btnEmptyAdd.classList.add('hidden');
    } else if (statusFilter === 'pending') {
      els.emptyTitle.textContent = 'No quedan misiones pendientes';
      els.emptyDescription.textContent = 'Completaste todas las misiones programadas para este día.';
      els.btnEmptyAdd.classList.add('hidden');
    } else if (statusFilter === 'done') {
      els.emptyTitle.textContent = 'Aún no hay misiones completadas';
      els.emptyDescription.textContent = 'Registra tu avance en cualquiera de tus ejercicios para verlas aquí.';
      els.btnEmptyAdd.classList.add('hidden');
    } else if (statusFilter === 'other') {
      els.emptyTitle.textContent = 'Sin misiones de otros días';
      els.emptyDescription.textContent = 'Todas tus misiones activas aplican hoy.';
      els.btnEmptyAdd.classList.add('hidden');
    } else {
      els.emptyTitle.textContent = 'Sin misiones programadas hoy';
      els.emptyDescription.textContent = 'Revisa la pestaña "Otros días" o añade una nueva misión.';
      els.btnEmptyAdd.classList.remove('hidden');
    }
    return;
  }

  els.emptyState.classList.add('hidden');

  const cardsHtml = filtered.map((m, visibleIdx) => {
    const achieved = getAchieved(state, selectedDate, m.id);
    const rawPercent = m.target > 0 ? Math.round((achieved / m.target) * 100) : 0;
    const barWidth = Math.min(100, rawPercent);
    const isDone = achieved >= m.target;
    const isBonus = achieved > m.target;
    const remaining = Math.max(0, roundClean(m.target - achieved));
    const steps = getQuickSteps(m);
    const popClass = lastCompletedId === m.id ? 'animate-complete' : '';
    const diff = DIFFICULTIES[m.difficulty] || DIFFICULTIES.medium;
    const missionXP = getMissionXPForAmount(m, achieved);
    const pr = getMissionPR(state, m.id);
    const isCurrentPR = achieved > 0 && pr.bestValue === achieved && pr.bestDate === selectedDate;
    const entries = getDayEntries(state, selectedDate, m.id);
    const isScheduled = isMissionScheduledOn(m, selectedDate);
    const menuOpen = openMenuMissionId === m.id;

    const statusBadge = isBonus
      ? `<span class="badge badge-success tabular">${rawPercent}% · +${missionXP} XP</span>`
      : isDone
        ? `<span class="badge badge-success tabular">
             <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
             +${missionXP} XP
           </span>`
        : `<span class="badge badge-neutral tabular">${missionXP > 0 ? `+${missionXP} XP · ` : ''}Faltan ${formatNumber(remaining)} ${escapeHtml(m.unit)}</span>`;

    const prBadge = isCurrentPR ? '<span class="badge badge-warning tabular">Récord hoy</span>' : '';
    const unscheduledBadge = !isScheduled ? '<span class="badge badge-neutral">No programada hoy</span>' : '';

    const scheduleText = m.days.length === 7
      ? 'Todos los días'
      : WEEKDAYS.filter(w => m.days.includes(w.day)).map(w => w.short).join(' ');

    const prMetaText = pr.bestValue > 0 && !isCurrentPR
      ? ` · PR: <strong class="tabular">${formatNumber(pr.bestValue)} ${escapeHtml(m.unit)}</strong>`
      : '';

    const hiddenEntriesCount = Math.max(0, entries.length - 5);
    const entriesHtml = entries.length > 0
      ? `<div class="mission-entries-strip">
           <span>Tandas (${entries.length}):</span>
           ${hiddenEntriesCount > 0 ? `<span class="entry-chip tabular">+${hiddenEntriesCount} más</span>` : ''}
           ${entries.slice(-5).map(e => `<span class="entry-chip tabular">+${formatNumber(e.amount)} · ${e.time}</span>`).join('')}
           <button type="button" data-action="undo-entry" data-id="${m.id}" class="btn-undo-entry" title="Deshacer la última tanda registrada">↩ Quitar última</button>
         </div>`
      : '';

    const quickStepButtons = steps.map(step => `
      <button type="button" data-action="delta" data-id="${m.id}" data-delta="${step}" class="btn-secondary btn-quick-step tabular" title="Sumar ${step} ${escapeHtml(m.unit)}">+${formatNumber(step)}</button>
    `).join('');

    const completeBtn = !isDone
      ? `<button type="button" data-action="complete" data-id="${m.id}" class="btn-primary btn-complete" title="Marcar meta como lograda">
           <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
           <span>Completar</span>
         </button>`
      : '';

    const menuHtml = menuOpen
      ? `<div class="card-menu" role="menu">
           ${!state.settings.sortPendingFirst && visibleIdx > 0 ? `<button type="button" role="menuitem" data-action="move-up" data-id="${m.id}" class="card-menu-item">↑ Subir prioridad</button>` : ''}
           ${!state.settings.sortPendingFirst && visibleIdx < filtered.length - 1 ? `<button type="button" role="menuitem" data-action="move-down" data-id="${m.id}" class="card-menu-item">↓ Bajar prioridad</button>` : ''}
           <button type="button" role="menuitem" data-action="edit" data-id="${m.id}" class="card-menu-item">Editar misión</button>
           <button type="button" role="menuitem" data-action="archive" data-id="${m.id}" class="card-menu-item">Archivar (mantener historial)</button>
           <button type="button" role="menuitem" data-action="delete" data-id="${m.id}" class="card-menu-item card-menu-danger">Eliminar misión</button>
         </div>`
      : '';

    return `
      <article class="surface-card mission-card ${isDone ? 'mission-card-done' : ''} ${popClass}">
        <div class="mission-head">
          <div class="mission-title-wrap">
            <div class="mission-title-row">
              <h3 class="mission-name">${escapeHtml(m.name)}</h3>
              <span class="badge badge-neutral">${escapeHtml(m.category)}</span>
              <span class="badge badge-primary">${diff.label}</span>
              ${unscheduledBadge}
              ${prBadge}
              ${statusBadge}
            </div>
            <p class="mission-target-copy">
              Meta: <strong class="tabular">${formatNumber(m.target)} ${escapeHtml(m.unit)}</strong>
              · ${escapeHtml(scheduleText)}${prMetaText}
            </p>
          </div>

          <div class="mission-head-actions">
            <button type="button" data-action="timer" data-id="${m.id}" title="Temporizador para esta misión" aria-label="Temporizador para ${escapeHtml(m.name)}" class="btn-icon-sm">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/></svg>
            </button>
            <button type="button" data-action="toggle-menu" data-id="${m.id}" aria-expanded="${menuOpen}" aria-haspopup="menu" title="Más opciones" aria-label="Opciones de ${escapeHtml(m.name)}" class="btn-icon-sm">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>
            </button>
            ${menuHtml}
          </div>
        </div>

        <div class="mission-progress-wrap">
          <div class="mission-progress-row">
            <span class="stat-label">
              Logrado:
              <span class="mission-achieved-num tabular">${formatNumber(achieved)}</span>
              <span class="tabular">/ ${formatNumber(m.target)} ${escapeHtml(m.unit)}</span>
            </span>
            <span class="mission-pct tabular ${isDone ? 'mission-pct-done' : ''}">${rawPercent}%</span>
          </div>
          <div class="progress-track" role="progressbar" aria-valuenow="${rawPercent}" aria-valuemin="0" aria-valuemax="100" aria-label="Progreso de ${escapeHtml(m.name)}">
            <div class="progress-fill" style="width:${barWidth}%; background-color:${isDone ? 'var(--success)' : 'var(--primary)'};"></div>
          </div>
        </div>

        ${entriesHtml}

        <div class="mission-controls">
          <div class="mission-input-group">
            <button type="button" data-action="delta" data-id="${m.id}" data-delta="${-steps[0]}" ${achieved <= 0 ? 'disabled' : ''} class="btn-secondary btn-step-minus tabular" title="Restar ${steps[0]} ${escapeHtml(m.unit)}" aria-label="Restar ${steps[0]} a ${escapeHtml(m.name)}">−</button>
            <label class="input-field inline-log-box">
              <span class="inline-log-label">Logrado</span>
              <input type="text" inputmode="decimal" value="${roundClean(achieved)}" data-action="set-input" data-id="${m.id}" aria-label="Cantidad lograda de ${escapeHtml(m.name)}" class="inline-log-input tabular" />
            </label>
          </div>

          <div class="mission-quick-group">
            ${quickStepButtons}
            ${completeBtn}
          </div>
        </div>
      </article>
    `;
  }).join('');

  els.missionsList.innerHTML = cardsHtml;
  lastCompletedId = null;
}

// --- Render Palette Picker Helper (shared by Calendar & Settings) ---
function renderPaletteOptions(container) {
  if (!container) return;
  container.innerHTML = Object.entries(ART_PALETTE_SETS).map(([id, pal]) => `
    <button type="button" data-palette="${id}" aria-pressed="${state.settings.artPalette === id}" class="palette-option ${state.settings.artPalette === id ? 'palette-option-active' : ''}">
      <span>${escapeHtml(pal.name)}</span>
      <span class="palette-swatches" aria-hidden="true">
        ${pal.swatches.map(c => `<span class="palette-dot" style="background-color:${c};"></span>`).join('')}
      </span>
    </button>
  `).join('');
}

// --- Render Full Calendar View ---
function renderCalendarView(restoreFocusKey = null) {
  const todayKey = toDateKey(new Date());
  const nowObj = new Date();
  const isCurrentMonth = calendarYear === nowObj.getFullYear() && calendarMonth === nowObj.getMonth();

  els.calMonthTitle.textContent = formatMonthTitle(calendarYear, calendarMonth);
  els.btnCalCurrent.classList.toggle('is-today', isCurrentMonth);

  const firstDay = new Date(calendarYear, calendarMonth, 1, 12, 0, 0);
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0, 12, 0, 0).getDate();
  const leadingBlanks = (firstDay.getDay() + 6) % 7;

  let activeDays = 0;
  let restDaysCount = 0;
  let missedDays = 0;
  const cells = [];

  for (let i = 0; i < leadingBlanks; i++) {
    cells.push('<div aria-hidden="true"></div>');
  }

  const earliestStart = getEarliestStartDate(state);
  const paletteId = state.settings.artPalette;

  for (let day = 1; day <= daysInMonth; day++) {
    const dk = toDateKey(new Date(calendarYear, calendarMonth, day, 12, 0, 0));
    const summary = getDaySummary(state, dk);
    const dayXP = getDayXP(state, dk);
    const isFuture = dk > todayKey;
    const isToday = dk === todayKey;
    const isSelected = dk === selectedDate;
    const hasNote = Boolean(state.notes[dk] && (state.notes[dk].mood || (state.notes[dk].text || '').trim()));

    let stateType = 'missed';
    let statusLabel = 'Sin ejercicio';

    if (isFuture && !summary.hasActivity && !summary.restType) {
      stateType = 'future';
      statusLabel = 'Próximo día';
    } else if (summary.restType && !summary.hasActivity) {
      stateType = summary.restType;
      statusLabel = summary.restType === 'freeze' ? 'Escudo de racha' : 'Día de descanso';
      restDaysCount++;
    } else if (!earliestStart || dk < earliestStart) {
      stateType = 'unstarted';
      statusLabel = 'Previo al inicio';
    } else if (summary.isPerfect) {
      stateType = 'full';
      statusLabel = `100% completado · +${dayXP} XP`;
      activeDays++;
    } else if (summary.hasActivity) {
      stateType = 'partial';
      statusLabel = `${summary.percent}% logrado · +${dayXP} XP`;
      activeDays++;
    } else if (summary.total === 0) {
      stateType = 'unstarted';
      statusLabel = 'Día sin misiones programadas';
    } else {
      stateType = 'missed';
      statusLabel = 'Sin ejercicio';
      if (dk <= todayKey) missedDays++;
    }

    const svgArt = buildModernArtSVG(stateType, day, calendarMonth, paletteId);
    const isPainted = stateType === 'full' || stateType === 'partial';

    cells.push(`
      <button
        type="button"
        data-cal-day="${dk}"
        title="${escapeHtml(formatShortDate(dk))} · ${escapeHtml(statusLabel)}${hasNote ? ' · Con nota' : ''}"
        aria-label="${escapeHtml(formatLongDate(dk))}: ${escapeHtml(statusLabel)}"
        aria-pressed="${isSelected}"
        class="art-tile ${isSelected ? 'art-tile-selected' : ''} ${stateType === 'future' ? 'art-tile-future' : ''}"
      >
        ${svgArt}
        ${hasNote ? '<span class="art-note-dot" aria-hidden="true"></span>' : ''}
        <span class="art-day-num tabular ${isPainted ? 'art-day-pill' : 'art-day-muted'} ${isToday ? 'art-day-today' : ''}">
          ${day}
        </span>
      </button>
    `);
  }

  els.calendarGrid.innerHTML = cells.join('');
  els.calLegend.innerHTML = buildLegendHTML(paletteId);

  if (restoreFocusKey) {
    const focusEl = els.calendarGrid.querySelector(`[data-cal-day="${restoreFocusKey}"]`);
    if (focusEl) focusEl.focus();
  }

  const denom = activeDays + missedDays;
  const rate = denom > 0 ? Math.round((activeDays / denom) * 100) : 0;
  els.calStatActive.textContent = String(activeDays);
  els.calStatRest.textContent = String(restDaysCount);
  els.calStatMissed.textContent = String(missedDays);
  els.calStatRate.textContent = `${rate}%`;

  // Selected Day Detail Card
  const selSummary = getDaySummary(state, selectedDate);
  const selXP = getDayXP(state, selectedDate);
  const xpInfo = getTotalXPInfo(state);
  const restType = state.restDays[selectedDate];

  els.calDetailDate.textContent = formatLongDate(selectedDate);
  els.calDetailXp.textContent = `+${selXP} XP`;
  els.calDetailStatus.textContent = restType === 'freeze'
    ? 'Día protegido con Escudo de Racha'
    : restType === 'rest'
      ? 'Día de descanso consciente'
      : selSummary.isPerfect
        ? '100% completado · Día perfecto'
        : selSummary.hasActivity
          ? `${selSummary.percent}% completado`
          : !earliestStart
            ? 'Añade tu primera misión para empezar'
            : selectedDate > todayKey
              ? 'Día futuro'
              : selectedDate < earliestStart
                ? 'Previo al inicio de tus misiones'
                : 'Sin ejercicio registrado';

  const dayLog = state.logs[selectedDate] || {};
  const missionMap = new Map(state.missions.map(m => [m.id, m]));
  const loggedIds = Object.keys(dayLog).filter(id => dayLog[id] > 0 && missionMap.has(id));
  const scheduled = getScheduledMissionsForDate(state, selectedDate);
  const displayMissions = Array.from(new Set([...scheduled.map(m => m.id), ...loggedIds]))
    .map(id => missionMap.get(id))
    .filter(Boolean);

  if (displayMissions.length === 0) {
    els.calDetailMissions.innerHTML = '<p class="muted-small">Sin misiones registradas en esta fecha.</p>';
  } else {
    els.calDetailMissions.innerHTML = displayMissions.map(m => {
      const val = getAchieved(state, selectedDate, m.id);
      const done = val >= m.target;
      return `
        <div class="cal-detail-item">
          <span>${escapeHtml(m.name)}</span>
          <strong class="tabular ${done ? 'mission-pct-done' : ''}">${formatNumber(val)} / ${formatNumber(m.target)} ${escapeHtml(m.unit)}</strong>
        </div>
      `;
    }).join('');
  }

  const noteObj = state.notes[selectedDate];
  if (noteObj && (noteObj.mood || (noteObj.text || '').trim())) {
    const moodObj = MOODS.find(m => m.id === noteObj.mood);
    const parts = [];
    if (moodObj) parts.push(`<strong>Energía: ${moodObj.label}</strong>`);
    if ((noteObj.text || '').trim()) parts.push(escapeHtml(noteObj.text));
    els.calDetailNote.innerHTML = parts.join(' — ');
    els.calDetailNote.classList.remove('hidden');
  } else {
    els.calDetailNote.classList.add('hidden');
  }

  els.btnCalToggleRest.textContent = restType === 'freeze'
    ? 'Quitar escudo (recuperar)'
    : restType === 'rest'
      ? 'Quitar descanso'
      : 'Día de descanso';

  const canUseCalShield = xpInfo.availableShields > 0 && restType !== 'freeze' && !selSummary.hasActivity && selectedDate <= todayKey;
  els.btnCalUseShield.classList.toggle('hidden', !canUseCalShield);

  renderPaletteOptions(els.palettePicker);
}

// --- Render Progress View ---
function renderProgressView() {
  const xpInfo = getTotalXPInfo(state);
  const weekly = getWeeklyProgress(state, toDateKey(new Date()));
  const achievements = evaluateAchievements(state);
  const unlockedCount = achievements.filter(a => a.unlocked).length;

  els.progLevelVal.textContent = `NV ${xpInfo.level} · ${xpInfo.rank}`;
  els.progXpSub.textContent = `${xpInfo.totalXP.toLocaleString('es-ES')} XP totales`;
  els.progStreakVal.textContent = `${xpInfo.currentStreak} / ${xpInfo.bestStreak} días`;
  els.progShieldsSub.textContent = `${xpInfo.availableShields} ${xpInfo.availableShields === 1 ? 'escudo disponible' : 'escudos disponibles'}`;
  els.progDaysVal.textContent = `${xpInfo.totalActiveDays} / ${xpInfo.totalPerfectDays}`;
  els.progBadgesSub.textContent = `${unlockedCount} / ${achievements.length} medallas`;
  els.progWeeklyVal.textContent = `${weekly.activeDays} / ${weekly.goal} días`;

  // 14-day interactive Trend Bar Chart
  const trend = getLast14DaysAnalytics(state);
  const activeTrend = trend.filter(d => d.hasActivity);
  const avg14 = activeTrend.length > 0
    ? Math.round(activeTrend.reduce((acc, d) => acc + d.percent, 0) / activeTrend.length)
    : 0;
  els.trendAvgSubtitle.textContent = activeTrend.length > 0
    ? `Promedio en días activos: ${avg14}% · Toca una barra para abrir ese día`
    : 'Toca una barra para ver ese día';

  els.trendChartContainer.innerHTML = `
    <div class="trend-bars">
      ${trend.map(day => {
        const h = day.hasActivity ? Math.max(8, Math.round((day.percent / 100) * 92)) : (day.restType ? 18 : 4);
        const bg = day.isPerfect
          ? 'var(--success)'
          : day.hasActivity
            ? 'var(--primary)'
            : day.restType
              ? 'color-mix(in srgb, var(--primary) 35%, transparent)'
              : 'color-mix(in srgb, var(--foreground) 12%, transparent)';
        const tip = `${formatShortDate(day.dateKey)}: ${day.hasActivity ? `${day.percent}% · +${day.xp} XP` : day.restType ? 'Descanso' : 'Sin actividad'}`;
        return `
          <button type="button" data-trend-day="${day.dateKey}" class="trend-col" title="${escapeHtml(tip)}" aria-label="${escapeHtml(tip)}">
            <div class="trend-bar-track">
              <div class="trend-bar-fill" style="height:${h}px; background-color:${bg};"></div>
            </div>
            <span class="trend-day-lbl tabular">${day.label}</span>
          </button>
        `;
      }).join('')}
    </div>
  `;

  // Category Breakdown
  const catResult = getCategoryBreakdown(state);
  if (catResult.total === 0) {
    els.categoryBars.innerHTML = '<p class="muted-small">Cuando registres tus primeros ejercicios verás aquí el equilibrio entre Fuerza, Cardio, Core y Movilidad.</p>';
  } else {
    const colors = ['#E85D4A', '#2D5BFF', '#25B88E', '#F4B942'];
    els.categoryBars.innerHTML = catResult.items.map((c, idx) => `
      <div class="cat-row">
        <div class="cat-row-head">
          <span>${c.category}</span>
          <span class="tabular muted-small">${c.count} ${c.count === 1 ? 'registro' : 'registros'} (${c.percent}%)</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${c.percent}%; background-color:${colors[idx % colors.length]};"></div>
        </div>
      </div>
    `).join('');
  }

  // PRs & Consistency
  const analytics = getMissionAnalytics(state);
  if (analytics.length === 0) {
    els.prList.innerHTML = '<p class="muted-small">Añade misiones y registra entrenamientos para ver tus récords personales y consistencia.</p>';
  } else {
    els.prList.innerHTML = analytics.map(item => `
      <div class="pr-row">
        <div>
          <strong>${escapeHtml(item.mission.name)}</strong>
          ${item.mission.archived ? '<span class="badge badge-neutral" style="margin-left:6px;">Archivada</span>' : ''}
          <div class="muted-small">${item.mission.category} · Meta: ${formatNumber(item.mission.target)} ${escapeHtml(item.mission.unit)}</div>
        </div>
        <div class="pr-metrics tabular">
          <span class="badge badge-warning">PR: ${item.pr.bestValue > 0 ? `${formatNumber(item.pr.bestValue)} ${escapeHtml(item.mission.unit)}` : '—'}</span>
          <span class="badge badge-neutral">Total: ${formatNumber(item.totalVolume)} ${escapeHtml(item.mission.unit)}</span>
          <span class="badge badge-success">Consistencia: ${item.consistency}%</span>
        </div>
      </div>
    `).join('');
  }

  // 12 Achievements Grid with mini progress bars
  els.medalsSummarySub.textContent = `${unlockedCount} de ${achievements.length} desbloqueadas`;
  els.achievementsGrid.innerHTML = achievements.map(a => `
    <div class="medal-card ${a.unlocked ? 'medal-unlocked' : ''}">
      <div class="medal-top">
        <span class="medal-title">${escapeHtml(a.title)}</span>
        <span class="badge ${a.unlocked ? 'badge-warning' : 'badge-neutral'} tabular">${a.unlocked ? 'Lograda' : a.progress}</span>
      </div>
      <p class="muted-small">${escapeHtml(a.desc)}</p>
      <div class="progress-track progress-track-thin" aria-hidden="true">
        <div class="progress-fill" style="width:${a.percent}%; background-color:${a.unlocked ? 'var(--warning)' : 'var(--primary)'};"></div>
      </div>
    </div>
  `).join('');
}

// --- Render Settings View ---
function renderSettingsView() {
  els.settingWeeklyGoal.value = String(state.settings.weeklyGoal || 5);
  els.settingSound.checked = Boolean(state.settings.soundEnabled);
  els.settingSortPending.checked = Boolean(state.settings.sortPendingFirst);
  els.settingReminderTime.value = state.settings.reminderTime || '19:00';
  els.settingReminderEnabled.checked = Boolean(state.settings.reminderEnabled);

  if (typeof Notification === 'undefined') {
    els.reminderStatus.textContent = 'Notificaciones web no disponibles en este entorno (puedes activarlas en la versión PWA en Chrome).';
  } else if (Notification.permission === 'denied') {
    els.reminderStatus.textContent = 'Permiso bloqueado en el navegador. Habilítalo en ajustes del sitio.';
  } else if (state.settings.reminderEnabled) {
    els.reminderStatus.textContent = `Activo cada día a partir de las ${state.settings.reminderTime}.`;
  } else {
    els.reminderStatus.textContent = 'Notificación local si tienes misiones pendientes.';
  }

  renderPaletteOptions(els.settingsPalettePicker);

  const archived = getArchivedMissions(state);
  if (archived.length === 0) {
    els.archivedList.innerHTML = '<p class="muted-small">No tienes misiones archivadas.</p>';
  } else {
    els.archivedList.innerHTML = archived.map(m => `
      <div class="archived-row">
        <div>
          <strong>${escapeHtml(m.name)}</strong>
          <div class="muted-small">${formatNumber(m.target)} ${escapeHtml(m.unit)} · ${escapeHtml(m.category)}</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button type="button" data-restore-id="${m.id}" class="btn-secondary btn-xs">Restaurar</button>
          <button type="button" data-purge-id="${m.id}" class="btn-ghost btn-xs btn-danger-hover">Borrar</button>
        </div>
      </div>
    `).join('');
  }
}

function syncCalendarToSelectedDate() {
  const d = parseDateKey(selectedDate);
  calendarYear = d.getFullYear();
  calendarMonth = d.getMonth();
}

function renderAll(restoreCalendarFocusKey = null) {
  renderHeaderAndOverview();
  if (activeView === 'today') {
    renderMissions();
    renderCheckinAndMiniCal();
  } else if (activeView === 'calendar') {
    renderCalendarView(restoreCalendarFocusKey);
  } else if (activeView === 'progress') {
    renderProgressView();
  } else if (activeView === 'settings') {
    renderSettingsView();
  }
}

// --- Midnight Rollover Watcher ---
function checkMidnightRollover() {
  const currentToday = toDateKey(new Date());
  if (currentToday !== lastTodayKey) {
    const wasOnYesterday = selectedDate === lastTodayKey;
    lastTodayKey = currentToday;
    if (wasOnYesterday) {
      selectedDate = currentToday;
      syncCalendarToSelectedDate();
    }
    renderAll();
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    checkMidnightRollover();
    if (timerRunning) {
      tickTimerNow();
      acquireWakeLock();
    }
  } else {
    releaseWakeLock();
  }
});

// --- Mission Modal ---
let modalSelectedDays = [...ALL_DAYS];

function renderModalDaysPicker() {
  els.fieldDaysPicker.innerHTML = WEEKDAYS.map(w => `
    <button type="button" data-pick-day="${w.day}" class="day-toggle ${modalSelectedDays.includes(w.day) ? 'day-toggle-active' : ''}" aria-pressed="${modalSelectedDays.includes(w.day)}">
      ${w.short}
    </button>
  `).join('');
}

function openModal(missionId) {
  openMenuMissionId = null;
  lastFocusedBeforeModal = document.activeElement;
  els.errorName.classList.add('hidden');
  els.errorTarget.classList.add('hidden');
  els.errorDays.classList.add('hidden');

  if (missionId) {
    const m = state.missions.find(item => item.id === missionId);
    if (!m) return;
    els.modalTitle.textContent = 'Editar misión';
    els.modalSubtitle.textContent = 'Actualiza el ejercicio, meta, dificultad o días programados.';
    els.fieldId.value = m.id;
    els.fieldName.value = m.name;
    els.fieldTarget.value = String(m.target);
    els.fieldUnit.value = m.unit;
    els.fieldCategory.value = m.category;
    els.fieldDifficulty.value = m.difficulty || 'medium';
    els.fieldCustomStep.value = m.customStep ? String(m.customStep) : '';
    els.fieldAchieved.value = String(getAchieved(state, selectedDate, m.id));
    modalSelectedDays = Array.isArray(m.days) && m.days.length > 0 ? [...m.days] : [...ALL_DAYS];
  } else {
    els.modalTitle.textContent = 'Nueva misión diaria';
    els.modalSubtitle.textContent = 'Configura el ejercicio, meta, dificultad y días de la semana.';
    els.fieldId.value = '';
    els.fieldName.value = '';
    els.fieldTarget.value = '';
    els.fieldUnit.value = 'reps';
    els.fieldCategory.value = 'Fuerza';
    els.fieldDifficulty.value = 'medium';
    els.fieldCustomStep.value = '';
    els.fieldAchieved.value = '0';
    modalSelectedDays = [...ALL_DAYS];
  }

  renderModalDaysPicker();
  els.modal.classList.remove('hidden');
  syncBodyScrollLock();
  pushOverlayHistory('modal:mission');
  setTimeout(() => els.fieldName.focus(), 20);
}

function closeModal(popHistory = false) {
  if (els.modal.classList.contains('hidden')) return;
  els.modal.classList.add('hidden');
  syncBodyScrollLock();
  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
    lastFocusedBeforeModal.focus();
  }
  if (popHistory && window.history.state && window.history.state.overlay === 'modal:mission') {
    try { window.history.back(); } catch { /* ignore */ }
  }
}

// --- Drift-free Timestamp Timer + Screen Wake Lock ---
async function acquireWakeLock() {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
  if (wakeLockSentinel) return;
  try {
    wakeLockSentinel = await navigator.wakeLock.request('screen');
    wakeLockSentinel.addEventListener('release', () => {
      wakeLockSentinel = null;
    });
  } catch {
    // Ignore unsupported or low-battery refusal
  }
}

function releaseWakeLock() {
  if (!wakeLockSentinel) return;
  try {
    wakeLockSentinel.release();
  } catch {
    // Ignore
  }
  wakeLockSentinel = null;
}

function formatClock(totalMs) {
  const s = Math.max(0, Math.ceil(totalMs / 1000));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function updateTimerMuteIcon() {
  const enabled = Boolean(state.settings.soundEnabled);
  els.timerSoundOn.classList.toggle('hidden', !enabled);
  els.timerSoundOff.classList.toggle('hidden', enabled);
}

function updateTimerUnitHint() {
  const mission = state.missions.find(m => m.id === els.timerMissionSelect.value);
  if (!mission) {
    els.timerUnitHint.classList.add('hidden');
    return;
  }
  if (mission.unit !== 'seg' && mission.unit !== 'min') {
    els.timerUnitHint.textContent = `Nota: "${mission.name}" mide en ${mission.unit}. Al sumar se añadirán los segundos transcurridos.`;
    els.timerUnitHint.classList.remove('hidden');
  } else {
    els.timerUnitHint.classList.add('hidden');
  }
}

function renderTimerDisplay() {
  const displayMs = timerMode === 'countdown' ? timerRemainingMs : timerElapsedMs;
  const clockStr = formatClock(displayMs);
  els.timerReadout.textContent = clockStr;
  els.btnTimerStart.textContent = timerRunning ? 'Pausar' : 'Iniciar';
  els.timerPresets.classList.toggle('hidden', timerMode !== 'countdown');
  els.timerCustomInputs.classList.toggle('hidden', timerMode !== 'countdown');

  // Header live badge when timer is active
  els.headerTimerPill.textContent = clockStr;
  els.headerTimerPill.classList.toggle('hidden', !timerRunning);

  // Progress bar
  if (timerMode === 'countdown') {
    const totalMs = Math.max(1000, timerPresetSeconds * 1000);
    const pct = Math.min(100, Math.max(0, Math.round((timerRemainingMs / totalMs) * 100)));
    els.timerProgressFill.style.width = `${pct}%`;
  } else {
    const cyclePct = Math.round(((timerElapsedMs % 60_000) / 60_000) * 100);
    els.timerProgressFill.style.width = `${timerElapsedMs > 0 ? Math.max(4, cyclePct) : 0}%`;
  }

  document.querySelectorAll('[data-timer-mode]').forEach(btn => {
    const active = btn.getAttribute('data-timer-mode') === timerMode;
    btn.classList.toggle('tab-btn-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  const hasMissions = getActiveMissions(state).length > 0;
  const elapsedSecs = Math.floor(timerElapsedMs / 1000);
  els.btnTimerLog.disabled = !hasMissions || elapsedSecs <= 0;
  updateTimerMuteIcon();
}

function populateTimerMissionSelect(preselectId = null) {
  const active = getActiveMissions(state);
  if (active.length === 0) {
    els.timerMissionSelect.innerHTML = '<option value="">Crea una misión primero</option>';
    els.btnTimerLog.disabled = true;
    els.timerUnitHint.classList.add('hidden');
    return;
  }
  // Prioritize time-based missions (seg/min) first
  const sorted = [...active].sort((a, b) => {
    const aTime = a.unit === 'seg' || a.unit === 'min' ? 0 : 1;
    const bTime = b.unit === 'seg' || b.unit === 'min' ? 0 : 1;
    return aTime - bTime;
  });

  els.timerMissionSelect.innerHTML = sorted.map(m =>
    `<option value="${m.id}">${escapeHtml(m.name)} (${escapeHtml(m.unit)})</option>`
  ).join('');
  if (preselectId && active.some(m => m.id === preselectId)) {
    els.timerMissionSelect.value = preselectId;
  }
  updateTimerUnitHint();
}

function openTimerModal(preselectMissionId = null) {
  openMenuMissionId = null;
  lastFocusedBeforeModal = document.activeElement;
  populateTimerMissionSelect(preselectMissionId);
  els.timerInputMin.value = String(Math.floor(timerPresetSeconds / 60));
  els.timerInputSec.value = String(timerPresetSeconds % 60);
  renderTimerDisplay();
  els.timerModal.classList.remove('hidden');
  syncBodyScrollLock();
  pushOverlayHistory('modal:timer');
  setTimeout(() => els.btnTimerStart.focus(), 20);
}

function closeTimerModal(popHistory = false) {
  if (els.timerModal.classList.contains('hidden')) return;
  els.timerModal.classList.add('hidden');
  syncBodyScrollLock();
  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
    lastFocusedBeforeModal.focus();
  }
  if (popHistory && window.history.state && window.history.state.overlay === 'modal:timer') {
    try { window.history.back(); } catch { /* ignore */ }
  }
}

function stopTimerInterval() {
  timerRunning = false;
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  releaseWakeLock();
}

function tickTimerNow() {
  if (!timerRunning) return;
  const now = Date.now();
  const delta = Math.max(0, now - timerLastTickMs);
  timerLastTickMs = now;

  if (timerMode === 'countdown') {
    const applied = Math.min(timerRemainingMs, delta);
    timerRemainingMs = Math.max(0, timerRemainingMs - applied);
    timerElapsedMs += applied;
    if (timerRemainingMs <= 0) {
      stopTimerInterval();
      playTimerDone(state.settings.soundEnabled);
      triggerHaptic('success');
      showToast('¡Tiempo completado!');
    }
  } else {
    timerElapsedMs += delta;
  }
  renderTimerDisplay();
}

function toggleTimer() {
  if (timerRunning) {
    tickTimerNow();
    stopTimerInterval();
    renderTimerDisplay();
    return;
  }
  if (timerMode === 'countdown') {
    if (timerPresetSeconds < 1) {
      showToast('Define al menos 1 segundo para la cuenta regresiva.');
      return;
    }
    if (timerRemainingMs <= 0) {
      timerRemainingMs = timerPresetSeconds * 1000;
      timerElapsedMs = 0;
    }
  }
  if (timerInterval) clearInterval(timerInterval);
  timerRunning = true;
  timerLastTickMs = Date.now();
  acquireWakeLock();
  renderTimerDisplay();
  timerInterval = setInterval(tickTimerNow, 250);
}

function resetTimer() {
  stopTimerInterval();
  timerRemainingMs = timerPresetSeconds * 1000;
  timerElapsedMs = 0;
  renderTimerDisplay();
}

function applyCustomTimerInputs() {
  const mins = clampNumber(parseInt(els.timerInputMin.value, 10) || 0, 0, 180);
  const secs = clampNumber(parseInt(els.timerInputSec.value, 10) || 0, 0, 59);
  els.timerInputMin.value = String(mins);
  els.timerInputSec.value = String(secs);
  stopTimerInterval();
  timerPresetSeconds = mins * 60 + secs;
  timerRemainingMs = timerPresetSeconds * 1000;
  timerElapsedMs = 0;
  renderTimerDisplay();
}

// --- Rest Day & Shield Helpers ---
function toggleRestDay(dateKey) {
  const current = state.restDays[dateKey];
  if (current) {
    delete state.restDays[dateKey];
    persistState();
    renderAll();
    showToast(current === 'freeze' ? 'Escudo retirado y recuperado.' : 'Día de descanso removido.');
  } else {
    state.restDays[dateKey] = 'rest';
    persistState();
    renderAll();
    showToast('Día marcado como descanso. Tu racha sigue protegida.');
  }
}

function applyStreakShield(dateKey) {
  const todayKey = toDateKey(new Date());
  if (dateKey > todayKey) {
    showToast('Los escudos solo pueden aplicarse a hoy o días pasados.');
    return;
  }
  if (getDaySummary(state, dateKey).hasActivity) {
    showToast('Este día ya tiene ejercicio registrado.');
    return;
  }
  const xpInfo = getTotalXPInfo(state);
  if (xpInfo.availableShields <= 0) {
    showToast('No tienes escudos disponibles. Ganas 1 escudo cada 2 niveles.');
    return;
  }
  state.restDays[dateKey] = 'freeze';
  persistState();
  renderAll();
  showToast('Escudo de racha activado para este día.');
}

// --- Notifications & Reminders (Android PWA ServiceWorker compatible) ---
async function enableReminderNotification() {
  if (typeof Notification === 'undefined') {
    showToast('Este entorno no soporta notificaciones web.');
    return false;
  }
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') {
    showToast('Las notificaciones están bloqueadas en los ajustes del navegador.');
    return false;
  }
  const res = await Notification.requestPermission();
  return res === 'granted';
}

async function sendLocalNotification(title, body) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: './icons/icon-192.png',
          badge: './icons/icon-192.png'
        });
        return true;
      }
    }
  } catch {
    // Fall through to window.Notification
  }
  try {
    new Notification(title, { body, icon: './icons/icon-192.png' });
    return true;
  } catch {
    return false;
  }
}

function getLastReminderSentDate() {
  try {
    return window.localStorage.getItem(REMINDER_SENT_KEY);
  } catch {
    return null;
  }
}

function setLastReminderSentDate(dk) {
  try {
    window.localStorage.setItem(REMINDER_SENT_KEY, dk);
  } catch {
    // Ignore
  }
}

function checkReminderNow() {
  if (!state.settings.reminderEnabled) return;
  const now = new Date();
  const today = toDateKey(now);
  if (getLastReminderSentDate() === today) return;
  const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (currentHHMM >= state.settings.reminderTime) {
    const s = getDaySummary(state, today);
    if (s.pending > 0 && !s.restType) {
      setLastReminderSentDate(today);
      sendLocalNotification(
        'Misiones de Ejercicio',
        `Te ${s.pending === 1 ? 'queda 1 misión pendiente' : `quedan ${s.pending} misiones pendientes`} hoy para pintar tu lienzo.`
      );
    }
  }
}

function startBackgroundWatchers() {
  setInterval(() => {
    checkMidnightRollover();
    checkReminderNow();
  }, 30_000);
}

// --- Export / Import ---
function triggerDownload(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function handleExportJSON() {
  const payload = JSON.stringify({ exportedAt: new Date().toISOString(), ...state }, null, 2);
  triggerDownload(payload, `misiones-ejercicio-${toDateKey(new Date())}.json`, 'application/json');
  showToast('Respaldo JSON descargado.');
}

function handleExportCSV() {
  const csv = buildCSV(state);
  triggerDownload('\uFEFF' + csv, `misiones-ejercicio-${toDateKey(new Date())}.csv`, 'text/csv;charset=utf-8;');
  showToast('Historial CSV descargado.');
}

function handleImportJSON(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (!parsed || !Array.isArray(parsed.missions)) {
        showToast('El archivo no tiene un formato válido.');
        return;
      }
      const previousSnapshot = JSON.parse(JSON.stringify(state));
      state = normalizeState(parsed);
      lastKnownLevel = getTotalXPInfo(state).level;
      knownUnlockedBadges = new Set(evaluateAchievements(state).filter(a => a.unlocked).map(a => a.id));
      persistState();
      renderAll();
      showToast('Respaldo importado correctamente.', 'Deshacer', () => {
        state = normalizeState(previousSnapshot);
        lastKnownLevel = getTotalXPInfo(state).level;
        knownUnlockedBadges = new Set(evaluateAchievements(state).filter(a => a.unlocked).map(a => a.id));
        persistState();
        renderAll();
      });
    } catch {
      showToast('No se pudo leer el archivo JSON.');
    }
  };
  reader.readAsText(file);
}

// --- Share Poster (guarded against double-tap) ---
async function handleSharePoster(triggerBtn) {
  if (isSharing) return;
  isSharing = true;
  const origText = triggerBtn ? triggerBtn.textContent : '';
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = 'Generando…';
  }
  try {
    const result = await shareProgressCard(state, selectedDate, calendarYear, calendarMonth);
    if (result === 'downloaded') showToast('Tarjeta PNG descargada lista para compartir.');
    else if (result === 'shared') showToast('Tarjeta compartida.');
    else if (result === 'error') showToast('No se pudo generar la tarjeta PNG.');
  } finally {
    isSharing = false;
    if (triggerBtn) {
      triggerBtn.disabled = false;
      triggerBtn.textContent = origText;
    }
  }
}

// --- Palette Selection Handler ---
function selectArtPalette(paletteId) {
  if (!ART_PALETTE_SETS[paletteId]) return;
  state.settings.artPalette = paletteId;
  persistState();
  triggerHaptic('light');
  renderAll();
}

// --- Event Listeners ---
document.querySelectorAll('[data-nav]').forEach(btn => {
  btn.addEventListener('click', () => switchView(btn.getAttribute('data-nav')));
});

els.btnPrevDay.addEventListener('click', () => {
  selectedDate = addDays(selectedDate, -1);
  syncCalendarToSelectedDate();
  renderAll();
});

els.btnNextDay.addEventListener('click', () => {
  selectedDate = addDays(selectedDate, 1);
  syncCalendarToSelectedDate();
  renderAll();
});

els.btnToday.addEventListener('click', () => {
  selectedDate = toDateKey(new Date());
  syncCalendarToSelectedDate();
  renderAll();
});

els.btnThemeToggle.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark', true);
  triggerHaptic('light');
});

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  els.btnInstallPwa.classList.remove('hidden');
});

els.btnInstallPwa.addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  els.btnInstallPwa.classList.add('hidden');
});

els.btnToggleRest.addEventListener('click', () => toggleRestDay(selectedDate));
els.btnUseShield.addEventListener('click', () => applyStreakShield(selectedDate));

els.searchMissions.addEventListener('input', () => {
  searchQuery = els.searchMissions.value;
  renderMissions();
});

els.btnClearSearch.addEventListener('click', () => {
  searchQuery = '';
  els.searchMissions.value = '';
  renderMissions();
  els.searchMissions.focus();
});

document.querySelectorAll('[data-filter]').forEach(btn => {
  btn.addEventListener('click', () => {
    statusFilter = btn.getAttribute('data-filter');
    renderMissions();
  });
});

els.categoryFilter.addEventListener('change', () => {
  categoryFilter = els.categoryFilter.value;
  renderMissions();
});

els.btnResetDay.addEventListener('click', () => {
  const prevLog = state.logs[selectedDate] ? { ...state.logs[selectedDate] } : null;
  const prevEntries = state.entries[selectedDate] ? JSON.parse(JSON.stringify(state.entries[selectedDate])) : null;
  const prevRest = state.restDays[selectedDate] || null;
  const hasProgress = prevLog && Object.values(prevLog).some(v => v > 0);
  if (!hasProgress && !prevRest) {
    showToast('No hay progreso registrado en este día.');
    return;
  }
  delete state.logs[selectedDate];
  delete state.entries[selectedDate];
  delete state.restDays[selectedDate];
  persistState();
  renderAll();
  showToast('Progreso del día reiniciado.', 'Deshacer', () => {
    if (prevLog) state.logs[selectedDate] = prevLog;
    if (prevEntries) state.entries[selectedDate] = prevEntries;
    if (prevRest) state.restDays[selectedDate] = prevRest;
    persistState();
    renderAll();
  });
});

// Check-in Mood & Debounced Note
els.moodSelector.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-mood]');
  if (!btn) return;
  const mood = btn.getAttribute('data-mood');
  if (!state.notes[selectedDate]) state.notes[selectedDate] = { mood: '', text: '' };
  state.notes[selectedDate].mood = state.notes[selectedDate].mood === mood ? '' : mood;
  persistState();
  triggerHaptic('light');
  renderCheckinAndMiniCal();
});

function commitDailyNote() {
  if (!state.notes[selectedDate]) state.notes[selectedDate] = { mood: '', text: '' };
  state.notes[selectedDate].text = els.dailyNoteInput.value.slice(0, 300);
  persistState();
  els.checkinSavedTag.textContent = `${els.dailyNoteInput.value.length}/300 · Guardado ✓`;
}

els.dailyNoteInput.addEventListener('input', () => {
  els.checkinSavedTag.textContent = `${els.dailyNoteInput.value.length}/300`;
  clearTimeout(noteSaveTimer);
  noteSaveTimer = setTimeout(commitDailyNote, 250);
});

els.dailyNoteInput.addEventListener('blur', () => {
  clearTimeout(noteSaveTimer);
  commitDailyNote();
});

els.miniCalendarStrip.addEventListener('click', (e) => {
  const tile = e.target.closest('[data-mini-day]');
  if (!tile) return;
  selectedDate = tile.getAttribute('data-mini-day');
  syncCalendarToSelectedDate();
  renderAll();
});

// Full Calendar Controls
els.btnCalPrev.addEventListener('click', () => {
  calendarMonth--;
  if (calendarMonth < 0) {
    calendarMonth = 11;
    calendarYear--;
  }
  renderCalendarView();
});

els.btnCalNext.addEventListener('click', () => {
  calendarMonth++;
  if (calendarMonth > 11) {
    calendarMonth = 0;
    calendarYear++;
  }
  renderCalendarView();
});

els.btnCalCurrent.addEventListener('click', () => {
  const now = new Date();
  calendarYear = now.getFullYear();
  calendarMonth = now.getMonth();
  renderCalendarView();
});

els.calendarGrid.addEventListener('click', (e) => {
  const tile = e.target.closest('[data-cal-day]');
  if (!tile) return;
  const fromKeyboard = e.detail === 0;
  selectedDate = tile.getAttribute('data-cal-day');
  triggerHaptic('light');
  renderAll(fromKeyboard ? selectedDate : null);
});

els.btnCalGoToday.addEventListener('click', () => {
  statusFilter = 'all';
  switchView('today');
});
els.btnCalToggleRest.addEventListener('click', () => toggleRestDay(selectedDate));
els.btnCalUseShield.addEventListener('click', () => applyStreakShield(selectedDate));
els.btnShareCard.addEventListener('click', () => handleSharePoster(els.btnShareCard));
els.btnShareCardProg.addEventListener('click', () => handleSharePoster(els.btnShareCardProg));

els.palettePicker.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-palette]');
  if (btn) selectArtPalette(btn.getAttribute('data-palette'));
});

els.settingsPalettePicker.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-palette]');
  if (btn) selectArtPalette(btn.getAttribute('data-palette'));
});

// 14-day Trend Bar Click -> Jump to that day
els.trendChartContainer.addEventListener('click', (e) => {
  const col = e.target.closest('[data-trend-day]');
  if (!col) return;
  selectedDate = col.getAttribute('data-trend-day');
  syncCalendarToSelectedDate();
  statusFilter = 'all';
  switchView('today');
});

// Close open mission overflow menu when clicking outside
document.addEventListener('click', (e) => {
  if (!openMenuMissionId) return;
  if (!e.target.closest('.mission-head-actions')) {
    openMenuMissionId = null;
    renderMissions();
  }
});

// Mission Modal Events
els.btnOpenModal.addEventListener('click', () => openModal(null));
els.btnEmptyAdd.addEventListener('click', () => openModal(null));
els.btnCloseModal.addEventListener('click', () => closeModal(true));
els.btnCancelModal.addEventListener('click', () => closeModal(true));
els.modalBackdrop.addEventListener('click', () => closeModal(true));

document.querySelectorAll('[data-days-preset]').forEach(btn => {
  btn.addEventListener('click', () => {
    const preset = btn.getAttribute('data-days-preset');
    if (preset === 'all') modalSelectedDays = [...ALL_DAYS];
    else if (preset === 'weekdays') modalSelectedDays = [1, 2, 3, 4, 5];
    else if (preset === 'weekend') modalSelectedDays = [6, 0];
    els.errorDays.classList.add('hidden');
    renderModalDaysPicker();
  });
});

els.fieldDaysPicker.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pick-day]');
  if (!btn) return;
  const day = Number(btn.getAttribute('data-pick-day'));
  if (modalSelectedDays.includes(day)) {
    modalSelectedDays = modalSelectedDays.filter(d => d !== day);
  } else {
    modalSelectedDays.push(day);
  }
  els.errorDays.classList.add('hidden');
  renderModalDaysPicker();
});

els.form.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = els.fieldName.value.trim();
  const target = parseDecimal(els.fieldTarget.value);
  const rawAchieved = parseDecimal(els.fieldAchieved.value);
  const achieved = Number.isFinite(rawAchieved) ? clampNumber(rawAchieved, 0, MAX_NUMERIC_VALUE) : 0;
  const rawStep = parseDecimal(els.fieldCustomStep.value);
  const customStep = Number.isFinite(rawStep) && rawStep > 0 ? roundClean(clampNumber(rawStep, 0.1, MAX_NUMERIC_VALUE)) : null;
  const unit = els.fieldUnit.value;
  const category = els.fieldCategory.value;
  const difficulty = els.fieldDifficulty.value;
  const editId = els.fieldId.value;

  let valid = true;
  if (!name) {
    els.errorName.classList.remove('hidden');
    valid = false;
  } else {
    els.errorName.classList.add('hidden');
  }

  if (!Number.isFinite(target) || target < 0.1 || target > MAX_NUMERIC_VALUE) {
    els.errorTarget.classList.remove('hidden');
    valid = false;
  } else {
    els.errorTarget.classList.add('hidden');
  }

  if (modalSelectedDays.length === 0) {
    els.errorDays.classList.remove('hidden');
    valid = false;
  } else {
    els.errorDays.classList.add('hidden');
  }

  if (!valid) return;

  if (editId) {
    const m = state.missions.find(item => item.id === editId);
    if (m) {
      m.name = name;
      m.target = roundClean(target);
      m.unit = unit;
      m.category = category;
      m.difficulty = difficulty;
      m.days = [...modalSelectedDays];
      m.customStep = customStep;
      closeModal(true);
      updateMissionProgress(selectedDate, m.id, achieved);
      showToast(`Misión "${name}" actualizada.`);
    }
  } else {
    const todayKey = toDateKey(new Date());
    const newMission = normalizeMission({
      id: uid(),
      name,
      target: roundClean(target),
      unit,
      category,
      difficulty,
      days: [...modalSelectedDays],
      customStep,
      archived: false,
      createdAt: selectedDate < todayKey ? selectedDate : todayKey
    });
    state.missions.unshift(newMission);
    persistState();
    closeModal(true);
    if (achieved > 0) {
      updateMissionProgress(selectedDate, newMission.id, achieved, achieved);
    } else {
      triggerHaptic('medium');
      renderAll();
      evaluateNewlyUnlockedBadges(false);
    }
    if (!isMissionScheduledOn(newMission, selectedDate)) {
      const daysLabel = WEEKDAYS.filter(w => newMission.days.includes(w.day)).map(w => w.name).join(', ');
      showToast(`"${name}" añadida para ${daysLabel} (ver en «Otros días»).`);
    } else {
      showToast(`Misión "${name}" añadida.`);
    }
  }
});

// Mission Card Actions
els.missionsList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.getAttribute('data-action');
  const id = btn.getAttribute('data-id');
  const mission = state.missions.find(m => m.id === id);
  if (!mission) return;

  if (action === 'toggle-menu') {
    openMenuMissionId = openMenuMissionId === id ? null : id;
    renderMissions();
    return;
  }

  openMenuMissionId = null;

  if (action === 'delta') {
    const delta = parseDecimal(btn.getAttribute('data-delta'));
    const current = getAchieved(state, selectedDate, id);
    if (delta < 0 && current <= 0) return;
    updateMissionProgress(selectedDate, id, current + delta, delta > 0 ? delta : 0);
  } else if (action === 'undo-entry') {
    const popped = popLastDayEntry(state, selectedDate, id);
    if (!popped) return;
    const current = getAchieved(state, selectedDate, id);
    updateMissionProgress(selectedDate, id, Math.max(0, roundClean(current - popped.amount)), 0);
    showToast(`Tanda +${formatNumber(popped.amount)} revertida.`);
  } else if (action === 'complete') {
    const current = getAchieved(state, selectedDate, id);
    const diff = Math.max(0, roundClean(mission.target - current));
    updateMissionProgress(selectedDate, id, mission.target, diff);
  } else if (action === 'timer') {
    openTimerModal(id);
  } else if (action === 'edit') {
    openModal(id);
  } else if (action === 'move-up' || action === 'move-down') {
    const activeIds = getActiveMissions(state).map(m => m.id);
    const pos = activeIds.indexOf(id);
    const swapPos = action === 'move-up' ? pos - 1 : pos + 1;
    if (pos < 0 || swapPos < 0 || swapPos >= activeIds.length) return;
    const idxA = state.missions.findIndex(m => m.id === activeIds[pos]);
    const idxB = state.missions.findIndex(m => m.id === activeIds[swapPos]);
    const temp = state.missions[idxA];
    state.missions[idxA] = state.missions[idxB];
    state.missions[idxB] = temp;
    persistState();
    renderMissions();
  } else if (action === 'archive') {
    mission.archived = true;
    persistState();
    renderAll();
    showToast(`"${mission.name}" archivada (historial conservado).`, 'Deshacer', () => {
      mission.archived = false;
      persistState();
      renderAll();
    });
  } else if (action === 'delete') {
    const idx = state.missions.findIndex(m => m.id === id);
    if (idx === -1) return;
    const removed = state.missions[idx];
    const { removedLogs, removedEntries } = purgeMissionData(state, id);
    state.missions.splice(idx, 1);
    persistState();
    renderAll();
    showToast(`Misión "${removed.name}" eliminada.`, 'Deshacer', () => {
      state.missions.splice(idx, 0, removed);
      restoreMissionData(state, id, removedLogs, removedEntries);
      persistState();
      renderAll();
    });
  }
});

els.missionsList.addEventListener('change', (e) => {
  const input = e.target.closest('input[data-action="set-input"]');
  if (!input) return;
  const id = input.getAttribute('data-id');
  const parsed = parseDecimal(input.value);
  const prev = getAchieved(state, selectedDate, id);
  const next = Number.isFinite(parsed) ? clampNumber(parsed, 0, MAX_NUMERIC_VALUE) : 0;
  updateMissionProgress(selectedDate, id, next, next > prev ? roundClean(next - prev) : 0);
});

els.missionsList.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input[data-action="set-input"]')) {
    e.target.blur();
  }
});

// Timer Modal Events
els.btnOpenTimer.addEventListener('click', () => openTimerModal(null));
els.btnCloseTimer.addEventListener('click', () => closeTimerModal(true));
els.timerBackdrop.addEventListener('click', () => closeTimerModal(true));
els.btnTimerStart.addEventListener('click', toggleTimer);
els.btnTimerReset.addEventListener('click', resetTimer);

els.btnTimerMute.addEventListener('click', () => {
  state.settings.soundEnabled = !state.settings.soundEnabled;
  persistState();
  updateTimerMuteIcon();
  if (state.settings.soundEnabled) playTap(true);
});

els.timerInputMin.addEventListener('change', applyCustomTimerInputs);
els.timerInputSec.addEventListener('change', applyCustomTimerInputs);
els.timerMissionSelect.addEventListener('change', updateTimerUnitHint);

document.querySelectorAll('[data-timer-mode]').forEach(btn => {
  btn.addEventListener('click', () => {
    stopTimerInterval();
    timerMode = btn.getAttribute('data-timer-mode');
    timerRemainingMs = timerPresetSeconds * 1000;
    timerElapsedMs = 0;
    renderTimerDisplay();
  });
});

els.timerPresets.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-timer-sec]');
  if (!btn) return;
  stopTimerInterval();
  timerPresetSeconds = Number(btn.getAttribute('data-timer-sec'));
  timerRemainingMs = timerPresetSeconds * 1000;
  timerElapsedMs = 0;
  els.timerInputMin.value = String(Math.floor(timerPresetSeconds / 60));
  els.timerInputSec.value = String(timerPresetSeconds % 60);
  renderTimerDisplay();
});

els.btnTimerLog.addEventListener('click', () => {
  const missionId = els.timerMissionSelect.value;
  const mission = state.missions.find(m => m.id === missionId);
  if (!mission) return;
  const secs = Math.floor(timerElapsedMs / 1000);
  if (secs <= 0) {
    showToast('Inicia el temporizador primero para registrar tiempo.');
    return;
  }
  const amount = mission.unit === 'min' ? roundClean(secs / 60) : secs;
  const current = getAchieved(state, selectedDate, mission.id);
  closeTimerModal(true);
  updateMissionProgress(selectedDate, mission.id, current + amount, amount);
  showToast(`+${formatNumber(amount)} ${mission.unit} sumados a "${mission.name}".`);
  resetTimer();
});

// Settings Events
els.settingWeeklyGoal.addEventListener('change', () => {
  state.settings.weeklyGoal = Math.round(clampNumber(Number(els.settingWeeklyGoal.value) || 5, 1, 7));
  persistState();
  renderAll();
});

els.settingSound.addEventListener('change', () => {
  state.settings.soundEnabled = els.settingSound.checked;
  persistState();
  if (state.settings.soundEnabled) playTap(true);
});

els.settingSortPending.addEventListener('change', () => {
  state.settings.sortPendingFirst = els.settingSortPending.checked;
  persistState();
  renderAll();
});

els.settingReminderTime.addEventListener('change', () => {
  state.settings.reminderTime = els.settingReminderTime.value || '19:00';
  persistState();
  renderSettingsView();
});

els.settingReminderEnabled.addEventListener('change', async () => {
  if (els.settingReminderEnabled.checked) {
    const granted = await enableReminderNotification();
    state.settings.reminderEnabled = granted;
    els.settingReminderEnabled.checked = granted;
  } else {
    state.settings.reminderEnabled = false;
  }
  persistState();
  renderSettingsView();
});

els.btnTestNotif.addEventListener('click', async () => {
  const granted = await enableReminderNotification();
  if (granted) {
    const sent = await sendLocalNotification('Misiones de Ejercicio', '¡Recordatorio activo! Hora de registrar tu entrenamiento.');
    showToast(sent ? 'Notificación de prueba enviada.' : 'Tu navegador bloqueó el envío de la notificación.');
  }
  renderSettingsView();
});

els.archivedList.addEventListener('click', (e) => {
  const restoreBtn = e.target.closest('[data-restore-id]');
  if (restoreBtn) {
    const m = state.missions.find(item => item.id === restoreBtn.getAttribute('data-restore-id'));
    if (m) {
      m.archived = false;
      persistState();
      renderAll();
      showToast(`"${m.name}" restaurada.`);
    }
    return;
  }
  const purgeBtn = e.target.closest('[data-purge-id]');
  if (purgeBtn) {
    const id = purgeBtn.getAttribute('data-purge-id');
    purgeMissionData(state, id);
    state.missions = state.missions.filter(item => item.id !== id);
    persistState();
    renderAll();
    showToast('Misión y sus registros eliminados permanentemente.');
  }
});

els.btnExportJson.addEventListener('click', handleExportJSON);
els.btnExportCsv.addEventListener('click', handleExportCSV);
els.btnImportJson.addEventListener('click', () => els.inputImportFile.click());
els.inputImportFile.addEventListener('change', () => {
  const file = els.inputImportFile.files && els.inputImportFile.files[0];
  if (file) handleImportJSON(file);
  els.inputImportFile.value = '';
});

let wipeArmed = false;
let wipeTimer = null;
els.btnWipeAll.addEventListener('click', () => {
  if (!wipeArmed) {
    wipeArmed = true;
    els.btnWipeAll.textContent = 'Confirmar borrado total';
    wipeTimer = setTimeout(() => {
      wipeArmed = false;
      els.btnWipeAll.textContent = 'Borrar todos los datos';
    }, 4500);
    return;
  }
  clearTimeout(wipeTimer);
  wipeArmed = false;
  els.btnWipeAll.textContent = 'Borrar todos los datos';
  state = createCleanState();
  lastKnownLevel = 1;
  knownUnlockedBadges = new Set();
  persistState();
  renderAll();
  showToast('Todos los datos locales fueron borrados.');
});

// Toast Click / Undo
els.toastAction.addEventListener('click', (e) => {
  e.stopPropagation();
  if (typeof undoCallback === 'function') {
    const fn = undoCallback;
    hideToast();
    fn();
  }
});

els.toast.addEventListener('click', hideToast);

// Global Keyboard Shortcuts & Modal Focus Trap
document.addEventListener('keydown', (e) => {
  if (!els.modal.classList.contains('hidden')) {
    if (e.key === 'Escape') {
      closeModal(true);
      return;
    }
    trapFocusIn(els.modal, e);
    return;
  }
  if (!els.timerModal.classList.contains('hidden')) {
    if (e.key === 'Escape') {
      closeTimerModal(true);
      return;
    }
    trapFocusIn(els.timerModal, e);
    return;
  }
  if (e.key === 'Escape' && openMenuMissionId) {
    openMenuMissionId = null;
    renderMissions();
    return;
  }
  const tag = document.activeElement && document.activeElement.tagName;
  const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (!isTyping && (e.key === 'n' || e.key === 'N')) {
    e.preventDefault();
    openModal(null);
  }
});

// Initialize App
initTheme();
renderAll();
startBackgroundWatchers();
