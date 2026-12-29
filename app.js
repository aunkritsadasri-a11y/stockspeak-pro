import { CATEGORIES, TERMS } from './data/terms.js';
import { QUIZZES } from './data/quizzes.js';
import { MARKET_CASES } from './data/cases.js';
import { renderPostCard, renderA4DeckSheet, downloadCanvasPng, printA4Canvas, printAllA4Sheets, BONUS_DECK_CARDS } from './post-card.js?v=7';
import { createZipBlob, canvasToUint8Array, textToUint8Array, triggerBlobDownload } from './zip-export.js?v=4';
import { renderTuckBoxDieline } from './tuck-box.js?v=4';
import {
  initCloudSync,
  signInWithGoogle,
  signOutCloud,
  loadCloudProfile,
  saveCloudProfile,
  getAuthUser,
  isSyncAvailable,
  shouldShowExternalSignIn,
} from './cloud-sync.js';

const STORAGE_KEY = 'stockspeak_pro_v2_state';
const THEME_KEY = 'stockspeak_pro_theme';

const LEVELS = [
  { level: 1, title: 'มือใหม่หัดเปิดพอร์ต', short: 'มือใหม่', minXp: 0 },
  { level: 2, title: 'นักสังเกตการณ์ตลาด', short: 'สังเกตตลาด', minXp: 200 },
  { level: 3, title: 'นักอ่านงบและกราฟ', short: 'อ่านงบ/กราฟ', minXp: 500 },
  { level: 4, title: 'นักกลยุทธ์คุมความเสี่ยง', short: 'คุมเสี่ยง', minXp: 900 },
  { level: 5, title: 'ผู้จัดการกองทุนส่วนตัว', short: 'กองทุนส่วนตัว', minXp: 1400 },
  { level: 6, title: 'CEO / CK Mindset Master', short: 'CEO Mindset', minXp: 2000 },
];

const BADGES = [
  { id: 'first_word', title: 'คำแรกที่แม่น', desc: 'จำคำศัพท์ได้ครบ 1 คำ', check: (s) => s.mastered.length >= 1 },
  { id: 'words_10', title: 'นักสะสมคำคม', desc: 'จำคำศัพท์ได้ครบ 10 คำ', check: (s) => s.mastered.length >= 10 },
  { id: 'words_30', title: 'คลังศัพท์เคลื่อนที่', desc: 'จำคำศัพท์ได้ครบ 30 คำ', check: (s) => s.mastered.length >= 30 },
  { id: 'words_60', title: 'เจ้าพ่อศัพท์ลงทุน', desc: 'จำได้ครบทั้ง 60 คำ!', check: (s) => s.mastered.length >= 60 },
  { id: 'first_quiz', title: 'ผ่านสนามสอบแรก', desc: 'ทำข้อสอบจบ 1 ครั้ง', check: (s) => s.quizHistory.length >= 1 },
  { id: 'perfect_quiz', title: 'แม่นระดับตำนาน', desc: 'ทำข้อสอบได้ 100% (≥5 ข้อ)', check: (s) => s.quizHistory.some((h) => h.total >= 5 && h.score === h.total) },
  { id: 'cases_all', title: 'นักวิเคราะห์ข่าวจริง', desc: 'ผ่านเคสข่าวครบทั้ง 4 เคส', check: (s) => (s.casesCompleted || []).length >= MARKET_CASES.length },
  { id: 'streak_3', title: 'วินัยเหล็ก 3 วัน', desc: 'เรียนรู้ต่อเนื่อง 3 วันติด', check: (s) => s.streak >= 3 },
  { id: 'creator_ready', title: 'พร้อมกดอัดคลิป', desc: 'จัดคิวสคริปต์อย่างน้อย 3 คำ', check: (s) => s.studioQueue.length >= 3 },
  { id: 'lab_explorer', title: 'นักคำนวณครบวงจร', desc: 'ทดลองใช้เครื่องคิดเลขครบ 8 ตัว', check: (s) => s.calcsUsed.length >= 8 },
  { id: 'level_6', title: 'ระดับ CEO Mindset', desc: 'สะสม XP ถึง Lv.6 (2,000+ XP)', check: (s) => s.xp >= 2000 },
];

const CAT_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
const TERM_MAP = Object.fromEntries(TERMS.map((t) => [t.id, t]));

const DEFAULT_STATE = {
  mastered: [],
  bookmarks: [],
  notes: {},
  studioQueue: [],
  xp: 0,
  streak: 1,
  lastActiveDate: todayStr(),
  dailyCount: 0,
  dailyDate: todayStr(),
  srsDue: {},
  wrongQuizIds: [],
  quizHistory: [],
  pillarStats: {},
  calcsUsed: ['pe'],
  casesCompleted: [],
  flashDirection: 'term-first',
  updatedAt: 0,
};

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    const merged = { ...structuredClone(DEFAULT_STATE), ...parsed };
    merged.notes = parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {};
    merged.srsDue = parsed.srsDue && typeof parsed.srsDue === 'object' ? parsed.srsDue : {};
    merged.pillarStats = parsed.pillarStats && typeof parsed.pillarStats === 'object' ? parsed.pillarStats : {};
    merged.casesCompleted = Array.isArray(parsed.casesCompleted) ? parsed.casesCompleted : [];
    return merged;
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

let cloudSyncTimer = null;
function scheduleCloudSync() {
  const user = getAuthUser();
  if (!user || !isSyncAvailable()) return;
  clearTimeout(cloudSyncTimer);
  cloudSyncTimer = setTimeout(async () => {
    try {
      const lv = getLevelInfo(state.xp).level;
      await saveCloudProfile(user, state, lv);
      updateCloudUi();
    } catch {
      // logged by cloud-sync
    }
  }, 1200);
}

function saveState() {
  state.updatedAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
  scheduleCloudSync();
}

let state = loadState();
let leaderboardRows = [];
updateStreakOnLoad();

function updateStreakOnLoad() {
  const today = todayStr();
  if (state.dailyDate !== today) {
    state.dailyDate = today;
    state.dailyCount = 0;
  }
  if (state.lastActiveDate !== today) {
    const prev = new Date(state.lastActiveDate + 'T00:00:00');
    const now = new Date(today + 'T00:00:00');
    const diffDays = Math.round((now - prev) / 86400000);
    if (diffDays === 1) state.streak = (state.streak || 0) + 1;
    else if (diffDays > 1) state.streak = 1;
    state.lastActiveDate = today;
    saveState();
  }
}

function recordDailyActivity(xpGain = 0) {
  const today = todayStr();
  if (state.dailyDate !== today) {
    state.dailyDate = today;
    state.dailyCount = 0;
  }
  state.dailyCount += 1;
  if (xpGain > 0) {
    const prevLv = getLevelInfo(state.xp).level;
    state.xp += xpGain;
    const nextLv = getLevelInfo(state.xp).level;
    if (nextLv > prevLv) {
      showToast(`เลเวลอัป! ยินดีต้อนรับสู่ Lv.${nextLv} ${getLevelInfo(state.xp).title}`);
    }
  }
  saveState();
  renderHeaderStats();
  renderProfileCard();
}

function getLevelInfo(xp) {
  let current = LEVELS[0];
  let next = LEVELS[1];
  for (let i = 0; i < LEVELS.length; i++) {
    if (xp >= LEVELS[i].minXp) {
      current = LEVELS[i];
      next = LEVELS[i + 1] || null;
    }
  }
  const progress = next ? Math.min(100, Math.round(((xp - current.minXp) / (next.minXp - current.minXp)) * 100)) : 100;
  return { ...current, next, progress, remaining: next ? next.minXp - xp : 0 };
}

// ==================== THEME ====================
function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  const theme = saved || (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', theme);
}
initTheme();

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem(THEME_KEY, next);
}

// ==================== TOAST ====================
let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

// ==================== SPEECH & COPY ====================
function speakText(text, lang = 'th-TH') {
  if (!('speechSynthesis' in window)) {
    showToast('เบราว์เซอร์นี้ไม่รองรับการอ่านออกเสียง');
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.rate = lang === 'en-US' ? 0.92 : 1.02;
    window.speechSynthesis.speak(utter);
  } catch {
    showToast('ไม่สามารถเล่นเสียงอ่านได้ในขณะนี้');
  }
}

async function copyText(text, successMsg = 'คัดลอกเรียบร้อย!') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(successMsg);
  }
}

// ==================== NAVIGATION ====================
let activeTab = 'glossary';
function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.tab-view').forEach((v) => {
    const match = v.id === `view-${tab}`;
    v.classList.toggle('hidden', !match);
    v.classList.toggle('active', match);
  });
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  if (tab === 'flashcards') buildFlashDeck();
  if (tab === 'cases') renderCases();
  if (tab === 'quiz') {
    renderProfileCard();
    renderQuizHistory();
    renderLeaderboard();
    updateWrongCountLabel();
  }
  if (tab === 'studio') renderStudio();
  if (tab === 'lab') runAllCalcs();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ==================== HEADER STATS & CLOUD UI ====================
function renderHeaderStats() {
  const lv = getLevelInfo(state.xp);
  const masteredCount = state.mastered.length;
  document.getElementById('header-level-text').textContent = `Lv.${lv.level} ${lv.short}`;
  document.getElementById('header-mastered-count').textContent = `${masteredCount}/${TERMS.length}`;
  document.getElementById('hero-stat-mastered').textContent = `${masteredCount}/${TERMS.length}`;
  document.getElementById('hero-stat-streak').textContent = `${state.streak} วัน`;
  document.getElementById('hero-stat-bookmarks').textContent = `${state.bookmarks.length} คำ`;
  document.getElementById('hero-stat-daily').textContent = `${Math.min(state.dailyCount, 10)}/10`;

  const qLen = state.studioQueue.length;
  ['studio-queue-badge', 'studio-queue-badge-mobile'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = qLen;
    el.classList.toggle('hidden', qLen === 0);
  });
}

function updateCloudUi() {
  const user = getAuthUser();
  const authBtn = document.getElementById('auth-btn');
  const authText = document.getElementById('auth-btn-text');
  const statusEl = document.getElementById('pm-cloud-status');
  const signInBtn = document.getElementById('pm-signin-btn');
  const syncNowBtn = document.getElementById('pm-sync-now-btn');
  const signOutBtn = document.getElementById('pm-signout-btn');
  const lbSignIn = document.getElementById('lb-signin-btn');
  const extLink = document.getElementById('pm-external-link');

  if (user) {
    const name = (user.displayName || user.email || 'บัญชีของฉัน').split(' ')[0];
    authBtn.classList.add('signed-in');
    authText.textContent = `✓ ${name}`;
    statusEl.textContent = `ซิงก์แล้วในบัญชี ${user.displayName || user.email} · อัปเดตอัตโนมัติทุกครั้งที่มีความคืบหน้า`;
    signInBtn.classList.add('hidden');
    syncNowBtn.classList.remove('hidden');
    signOutBtn.classList.remove('hidden');
    lbSignIn.textContent = 'ซิงก์อันดับ';
    extLink.classList.add('hidden');
  } else {
    authBtn.classList.remove('signed-in');
    authText.textContent = 'ซิงก์';
    statusEl.textContent = isSyncAvailable()
      ? 'ลงชื่อเข้าใช้ด้วย Google เพื่อซิงก์ XP คำที่จำได้ โน้ตส่วนตัวข้ามเครื่อง และขึ้นกระดานอันดับ'
      : 'กำลังใช้งานโหมดในเครื่อง (ออฟไลน์/พรีวิว) — สามารถสำรองไฟล์ JSON หรือเปิดผ่านเว็บออนไลน์เพื่อซิงก์ด้วย Google';
    signInBtn.classList.remove('hidden');
    syncNowBtn.classList.add('hidden');
    signOutBtn.classList.add('hidden');
    lbSignIn.textContent = 'Sign in with Google';
    if (isSyncAvailable() && shouldShowExternalSignIn()) {
      extLink.href = window.location.href;
      extLink.classList.remove('hidden');
    } else {
      extLink.classList.add('hidden');
    }
  }
}

async function handleSignInClick() {
  if (!isSyncAvailable()) {
    showToast('โหมดพรีวิวไฟล์เดี่ยวบันทึกในเครื่องให้อัตโนมัติครับ เปิดผ่านลิงก์เว็บออนไลน์เพื่อซิงก์ Google');
    return;
  }
  const res = await signInWithGoogle();
  if (res.ok) {
    showToast(`ยินดีต้อนรับ ${res.user.displayName || 'ครับ'}! กำลังซิงก์ข้อมูล...`);
  } else if (res.openExternal) {
    updateCloudUi();
    openProfileModal();
    showToast('กรุณากด "Open in Browser to Sign In" เพื่อล็อกอินในแท็บใหม่');
  } else if (res.error !== 'redirecting-localhost') {
    showToast(`ไม่สามารถลงชื่อเข้าใช้ได้ (${res.error})`);
  }
}

function mergeStates(local, cloud) {
  if (!cloud) return local;
  const merged = { ...local };
  merged.mastered = Array.from(new Set([...(local.mastered || []), ...(cloud.mastered || [])])).slice(0, 60);
  merged.bookmarks = Array.from(new Set([...(local.bookmarks || []), ...(cloud.bookmarks || [])])).slice(0, 60);
  merged.studioQueue = (local.studioQueue || []).length >= (cloud.studioQueue || []).length ? local.studioQueue : cloud.studioQueue;
  merged.casesCompleted = Array.from(new Set([...(local.casesCompleted || []), ...(cloud.casesCompleted || [])]));
  merged.calcsUsed = Array.from(new Set([...(local.calcsUsed || []), ...(cloud.calcsUsed || [])]));
  merged.xp = Math.max(Number(local.xp) || 0, Number(cloud.xp) || 0);
  merged.streak = Math.max(Number(local.streak) || 1, Number(cloud.streak) || 1);
  merged.notes = { ...(cloud.notes || {}), ...(local.notes || {}) };
  merged.srsDue = { ...(cloud.srsDue || {}), ...(local.srsDue || {}) };
  merged.quizHistory = (cloud.quizHistory || []).length > (local.quizHistory || []).length ? cloud.quizHistory : local.quizHistory;
  merged.pillarStats = (cloud.updatedAt || 0) > (local.updatedAt || 0) ? cloud.pillarStats || local.pillarStats : local.pillarStats;
  merged.wrongQuizIds = (cloud.updatedAt || 0) > (local.updatedAt || 0) ? cloud.wrongQuizIds || [] : local.wrongQuizIds;
  return merged;
}

function renderLeaderboard() {
  const wrap = document.getElementById('leaderboard-list');
  const user = getAuthUser();
  if (!user) {
    wrap.innerHTML = '<p class="history-empty">ลงชื่อเข้าใช้ด้วย Google เพื่อดูกระดานอันดับผู้เรียนและแข่งไต่เลเวล Lv.1 → Lv.6</p>';
    return;
  }
  if (!leaderboardRows.length) {
    wrap.innerHTML = '<p class="history-empty">ยังไม่มีข้อมูลอันดับ กดซิงก์ตอนนี้เพื่อให้ชื่อของคุณขึ้นอันดับ 1!</p>';
    return;
  }
  wrap.innerHTML = leaderboardRows
    .map((r, i) => {
      const isMe = r.id === user.uid;
      return `
        <div class="lb-row ${isMe ? 'is-me' : ''}">
          <div style="display:flex;align-items:center;min-width:0;">
            <span class="lb-rank ${i < 3 ? 'top' : ''}">${i + 1}</span>
            <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              <strong>${escapeHtml(r.displayName || 'นักลงทุน')}</strong>
              <span style="font-size:11.5px;color:var(--text-subtle);margin-left:6px;">Lv.${r.level} · จำได้ ${r.masteredCount}/60</span>
            </div>
          </div>
          <strong style="color:var(--accent-text);white-space:nowrap;">${Number(r.xp || 0).toLocaleString()} XP</strong>
        </div>
      `;
    })
    .join('');
}

// ==================== POKER CARD & A4 PRINT DECK STUDIO ====================
let activePostCardPayload = null;
let pcMode = 'single'; // 'single' | 'a4'
let a4Page = 0;

function termToCardPayload(term) {
  const idx = TERMS.findIndex((t) => t.id === term.id);
  return {
    type: 'term',
    category: term.category,
    level: term.level,
    badge: CAT_MAP[term.category]?.shortLabel || term.category,
    kicker: `${term.category} · ระดับ${term.level}`,
    title: term.term,
    fullTitle: term.full,
    reading: term.reading,
    subtitle: `${term.full} · อ่านว่า ${term.reading}`,
    meaning: term.meaning,
    formula: term.formula,
    script: term.script,
    trap: term.trap,
    cardNumber: idx >= 0 ? idx + 1 : 1,
    totalCards: TERMS.length,
  };
}

function getA4DeckPayloads() {
  const filter = document.getElementById('a4-deck-select').value;
  const includeBonus = document.getElementById('a4-bonus-check')?.checked;
  let items = TERMS;
  if (filter === 'bookmarks') items = TERMS.filter((t) => state.bookmarks.includes(t.id));
  else if (filter === 'studio') items = state.studioQueue.map((id) => TERM_MAP[id]).filter(Boolean);
  else if (filter !== 'all') items = TERMS.filter((t) => t.category === filter);
  const payloads = items.map((t) => termToCardPayload(t));
  if (filter === 'all' && includeBonus) {
    return [...payloads.map((p) => ({ ...p, totalCards: 65 })), ...BONUS_DECK_CARDS];
  }
  return payloads;
}

function setPostCardMode(mode) {
  pcMode = mode;
  document.querySelectorAll('.pc-mode-tab').forEach((b) => b.classList.toggle('active', b.dataset.pcmode === mode));
  document.getElementById('pc-single-pane').classList.toggle('hidden', mode !== 'single');
  document.getElementById('pc-a4-pane').classList.toggle('hidden', mode !== 'a4');
  document.getElementById('pc-box-pane').classList.toggle('hidden', mode !== 'box');
  if (mode === 'single') redrawPostCard();
  else if (mode === 'a4') redrawA4Sheet();
  else redrawTuckBox();
}

function redrawTuckBox() {
  const canvas = document.getElementById('pc-box-canvas');
  const spec = renderTuckBoxDieline(canvas, {
    theme: document.getElementById('box-theme-select').value,
    cardCount: Math.max(30, Math.min(120, Number(document.getElementById('box-count').value) || 65)),
    gsm: Number(document.getElementById('box-gsm').value) || 310,
    title: document.getElementById('box-title').value.trim() || 'StockSpeak Pro',
    subtitle: document.getElementById('box-subtitle').value.trim() || 'คัมภีร์ไพ่ความรู้การลงทุน 4 สาย',
    editionTag: document.getElementById('box-edition').value.trim() || 'VOL.1',
    priceText: document.getElementById('box-price').value.trim() || '390.-',
    showGuides: document.getElementById('box-guides-check').checked,
  });
  document.getElementById('box-spec-badge').textContent = `กล่องสำเร็จ ${spec.innerW} × ${spec.innerH} × ${spec.depth} mm · กางออก ${spec.flatW.toFixed(1)} × ${spec.flatH.toFixed(1)} mm`;
}

function buildPrintSpecReadme(count, side, theme) {
  return `StockSpeak Pro — คู่มือสเปกไฟล์สำหรับส่งโรงพิมพ์ไพ่ป๊อก
==========================================================
จำนวนการ์ดในชุด: ${count} ใบ (+ ไฟล์หลังไพ่ deck-back.png)
รูปแบบด้านหน้า: ${side === 'knowledge' ? 'หน้าไพ่ความรู้เต็มใบ' : side === 'front-quiz' ? 'หน้าไพ่ทายศัพท์ (มุมกลับหัว 180°)' : 'หลังไพ่'}
ธีมสี: ${theme}

ขนาดมาตรฐานไพ่ป๊อก (Poker Size) @ 300 DPI:
- ขนาดตัดสำเร็จ (Trim Size): 63 × 88 mm (744 × 1039 px)
- ขนาดรวมระยะตัดตก (Bleed 3 mm รอบด้าน): 69 × 94 mm (815 × 1110 px)
- ระยะปลอดภัยด้านใน (Safe Zone): ห่างจากขอบตัด 4 mm
- มุมโค้ง (Corner Radius): 3.2 mm

ข้อแนะนำวัสดุสำหรับการผลิตขายจริง:
- กระดาษ: อาร์ตการ์ด 310–350 แกรม หรือกระดาษไพ่แกนดำ/ฟ้า (Black/Blue Core 310 gsm)
- การเคลือบ: ลามิเนตด้าน (Matte) หรือ Linen Finish ลดรอยนิ้วมือและสับไพ่ลื่น
- กล่องใส่ไพ่: ใช้ไฟล์แบบกล่องจากแท็บ "กล่องใส่ไพ่ (Tuck Box)" กระดาษอาร์ตการ์ด 350–400 แกรม

หากต้องการแก้ไขเพิ่มเติมหรือดาวน์โหลดใหม่: https://stockspeak-pro.cloud.run
`;
}

async function runZipExport(mode) {
  const payloads = getA4DeckPayloads();
  if (!payloads.length) {
    showToast('ยังไม่มีการ์ดในชุดที่เลือก');
    return;
  }
  const side = document.getElementById('a4-side-select').value;
  const theme = document.getElementById('a4-theme-select').value;
  const mirrorColumns = document.getElementById('a4-mirror-check').checked;
  const wrap = document.getElementById('zip-progress-wrap');
  const bar = document.getElementById('zip-progress-bar');
  const text = document.getElementById('zip-progress-text');
  const btnCards = document.getElementById('zip-cards-btn');
  const btnA4 = document.getElementById('zip-a4-btn');

  wrap.classList.remove('hidden');
  btnCards.disabled = true;
  btnA4.disabled = true;

  try {
    const files = [];
    const offscreen = document.createElement('canvas');

    if (mode === 'cards') {
      const totalSteps = payloads.length + 1;
      for (let i = 0; i < payloads.length; i++) {
        const p = payloads[i];
        text.textContent = `กำลังเรนเดอร์การ์ด ${i + 1} / ${payloads.length} (69×94 mm @ 300 DPI)...`;
        bar.style.width = `${Math.round(((i + 1) / totalSteps) * 100)}%`;
        renderPostCard(offscreen, p, {
          ratio: 'poker-bleed',
          theme,
          side: side === 'back' ? 'knowledge' : side,
          showGuides: false,
          showNumber: true,
          showReading: true,
        });
        const num = String(p.cardNumber || i + 1).padStart(2, '0');
        const safeTitle = String(p.title || 'card').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '') || `card-${num}`;
        const bytes = await canvasToUint8Array(offscreen);
        files.push({ name: `fronts/${num}-${safeTitle}.png`, data: bytes });
        if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0));
      }

      text.textContent = 'กำลังสร้างไฟล์หลังไพ่ & สเปกโรงพิมพ์...';
      renderPostCard(offscreen, payloads[0], {
        ratio: 'poker-bleed',
        theme,
        side: 'back',
        showGuides: false,
        showNumber: false,
        showReading: false,
      });
      files.push({ name: 'deck-back-69x94mm-bleed.png', data: await canvasToUint8Array(offscreen) });
      files.push({ name: 'PRINT_SPEC_TH.txt', data: textToUint8Array(buildPrintSpecReadme(payloads.length, side, theme)) });

      const zipBlob = createZipBlob(files);
      triggerBlobDownload(zipBlob, `stockspeak-pro-${payloads.length}cards-300dpi.zip`);
      showToast(`ดาวน์โหลด ZIP ครบ ${payloads.length} ใบ + หลังไพ่เรียบร้อย!`);
    } else {
      const totalPages = Math.ceil(payloads.length / 9);
      for (let pIdx = 0; pIdx < totalPages; pIdx++) {
        text.textContent = `กำลังสร้างแผ่น A4 หน้า ${pIdx + 1} / ${totalPages}...`;
        bar.style.width = `${Math.round(((pIdx + 1) / (totalPages + 1)) * 100)}%`;
        renderA4DeckSheet(offscreen, payloads, {
          theme,
          side,
          showNumber: true,
          showReading: true,
          pageIndex: pIdx,
          pageLabel: `หน้า ${pIdx + 1}/${totalPages}`,
          mirrorColumns,
        });
        files.push({ name: `A4-${side}-page-${String(pIdx + 1).padStart(2, '0')}.png`, data: await canvasToUint8Array(offscreen) });
        await new Promise((r) => setTimeout(r, 0));
      }
      renderA4DeckSheet(offscreen, payloads.slice(0, 9), {
        theme,
        side: 'back',
        showNumber: false,
        showReading: false,
        pageIndex: 0,
        pageLabel: 'แผ่นหลังไพ่ 9 ใบ (พิมพ์ 2 หน้า)',
        mirrorColumns: true,
      });
      files.push({ name: 'A4-deck-back-9up.png', data: await canvasToUint8Array(offscreen) });
      files.push({ name: 'PRINT_SPEC_TH.txt', data: textToUint8Array(buildPrintSpecReadme(payloads.length, side, theme)) });

      const zipBlob = createZipBlob(files);
      triggerBlobDownload(zipBlob, `stockspeak-pro-A4-sheets-${totalPages}pages.zip`);
      showToast(`ดาวน์โหลด ZIP แผ่น A4 ครบ ${totalPages} หน้า + หลังไพ่เรียบร้อย!`);
    }
    bar.style.width = '100%';
    text.textContent = 'สร้างไฟล์สำเร็จ!';
  } catch (err) {
    console.error(err);
    showToast('เกิดข้อผิดพลาดในการสร้างไฟล์ ZIP');
  } finally {
    btnCards.disabled = false;
    btnA4.disabled = false;
    setTimeout(() => wrap.classList.add('hidden'), 2000);
  }
}

async function printAllDeckPages() {
  const payloads = getA4DeckPayloads();
  if (!payloads.length) {
    showToast('ยังไม่มีการ์ดในชุดที่เลือก');
    return;
  }
  const side = document.getElementById('a4-side-select').value;
  const theme = document.getElementById('a4-theme-select').value;
  const mirrorColumns = document.getElementById('a4-mirror-check').checked;
  const totalPages = Math.ceil(payloads.length / 9);
  const offscreen = document.createElement('canvas');
  const dataUrls = [];

  showToast(`กำลังเตรียมหน้า A4 ทั้งหมด ${totalPages} แผ่น...`);
  for (let pIdx = 0; pIdx < totalPages; pIdx++) {
    renderA4DeckSheet(offscreen, payloads, {
      theme,
      side,
      showNumber: true,
      showReading: true,
      pageIndex: pIdx,
      pageLabel: `หน้า ${pIdx + 1}/${totalPages}`,
      mirrorColumns,
    });
    dataUrls.push(offscreen.toDataURL('image/png'));
    await new Promise((r) => setTimeout(r, 0));
  }
  const ok = printAllA4Sheets(dataUrls, `StockSpeak Pro — ทั้งเซ็ต ${payloads.length} ใบ (${totalPages} หน้า A4)`);
  if (!ok) showToast('เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาต Pop-up หรือกดดาวน์โหลด A4 ZIP แทน');
}

function openPostCardModal(payload, startMode = 'single') {
  activePostCardPayload = payload || termToCardPayload(TERMS[0]);
  document.getElementById('postcard-modal').classList.remove('hidden');
  setPostCardMode(startMode);
}

function redrawPostCard() {
  if (!activePostCardPayload) return;
  const canvas = document.getElementById('pc-canvas');
  const ratio = document.getElementById('pc-ratio-select').value;
  const theme = document.getElementById('pc-theme-select').value;
  const side = document.getElementById('pc-side-select').value;
  const showGuides = document.getElementById('pc-opt-guides').checked;
  const showNumber = document.getElementById('pc-opt-number').checked;
  const showReading = document.getElementById('pc-opt-reading').checked;

  const isPoker = ratio === 'poker' || ratio === 'poker-bleed';
  document.getElementById('pc-side-group').classList.toggle('hidden', !isPoker);
  document.getElementById('pc-toggles').classList.toggle('hidden', !isPoker);

  const dims = renderPostCard(canvas, activePostCardPayload, {
    ratio,
    theme,
    side,
    showGuides,
    showNumber,
    showReading,
  });

  const specEl = document.getElementById('pc-spec-badge');
  if (ratio === 'poker-bleed') {
    specEl.textContent = `${dims.widthMm} × ${dims.heightMm} mm · ${dims.widthPx} × ${dims.heightPx} px @ 300 DPI (ตัดจริง 63×88 mm + Bleed 3 mm)`;
  } else if (ratio === 'poker') {
    specEl.textContent = `${dims.widthMm} × ${dims.heightMm} mm · ${dims.widthPx} × ${dims.heightPx} px @ 300 DPI (ขนาดไพ่ป๊อกมาตรฐาน)`;
  } else {
    specEl.textContent = `${dims.widthPx} × ${dims.heightPx} px (สำหรับโพสต์โซเชียล)`;
  }
}

function redrawA4Sheet() {
  const payloads = getA4DeckPayloads();
  const totalPages = Math.max(1, Math.ceil(payloads.length / 9));
  if (a4Page >= totalPages) a4Page = 0;
  if (a4Page < 0) a4Page = totalPages - 1;

  const canvas = document.getElementById('pc-a4-canvas');
  const side = document.getElementById('a4-side-select').value;
  const theme = document.getElementById('a4-theme-select').value;
  const mirrorColumns = document.getElementById('a4-mirror-check').checked;
  const deckSel = document.getElementById('a4-deck-select');
  const deckName = deckSel.options[deckSel.selectedIndex]?.text || 'ทั้งเซ็ต';

  document.getElementById('a4-page-label').textContent = payloads.length
    ? `แผ่น ${a4Page + 1} / ${totalPages}`
    : 'ไม่มีการ์ดในชุดนี้';

  if (!payloads.length) {
    canvas.width = 900;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#64748b';
    ctx.font = "700 28px 'Noto Sans Thai', sans-serif";
    ctx.textAlign = 'center';
    ctx.fillText('ยังไม่มีคำศัพท์ในชุดนี้ — เลือกหมวดอื่นหรือปักหมุดก่อนครับ', 450, 215);
    document.getElementById('pc-a4-spec').textContent = '0 ใบ';
    return;
  }

  const res = renderA4DeckSheet(canvas, payloads, {
    theme,
    side,
    showNumber: true,
    showReading: true,
    pageIndex: a4Page,
    pageLabel: `${deckName} · หน้า ${a4Page + 1}/${totalPages}`,
    mirrorColumns,
  });
  document.getElementById('pc-a4-spec').textContent = `A4 210 × 297 mm · ${res.widthPx} × ${res.heightPx} px @ 300 DPI · ${res.count} ใบในหน้านี้ (ใบละ 63×88 mm)`;
}

// ==================== GLOSSARY ====================
let glossaryFilter = { search: '', category: 'all', status: 'all', level: 'all' };

function renderWordOfDay() {
  const d = new Date();
  const seed = d.getFullYear() * 365 + d.getMonth() * 31 + d.getDate();
  const term = TERMS[seed % TERMS.length];
  const el = document.getElementById('word-of-day-card');
  if (!el || !term) return;
  el.innerHTML = `
    <div class="spotlight-body">
      <span class="spotlight-tag">ศัพท์แนะนำประจำวัน · ${escapeHtml(term.category)}</span>
      <div class="spotlight-term">${escapeHtml(term.term)}<span>อ่านว่า ${escapeHtml(term.reading)}</span></div>
      <p class="spotlight-desc">${escapeHtml(term.meaning)}</p>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;flex-shrink:0;">
      <button type="button" class="btn btn-outline btn-sm" data-action="spotlight-card">สร้างรูปการ์ด</button>
      <button type="button" class="btn btn-primary btn-sm" data-action="spotlight-open">ดูสคริปต์ &amp; กับดัก</button>
    </div>
  `;
  el.querySelector('[data-action="spotlight-card"]').onclick = () => openTermPostCard(term);
  el.querySelector('[data-action="spotlight-open"]').onclick = () => openTermModal(term.id);
}

function openTermPostCard(term) {
  openPostCardModal(termToCardPayload(term), 'single');
}

function renderCategoryPills() {
  const wrap = document.getElementById('category-pills');
  const items = [{ id: 'all', label: 'ทั้งหมด', count: TERMS.length, emoji: '✨' }].concat(
    CATEGORIES.map((c) => ({
      id: c.id,
      label: c.shortLabel,
      count: TERMS.filter((t) => t.category === c.id).length,
      emoji: c.emoji,
    }))
  );
  wrap.innerHTML = items
    .map(
      (it) => `
      <button type="button" class="cat-pill ${glossaryFilter.category === it.id ? 'active' : ''}" data-cat="${escapeHtml(it.id)}">
        <span>${it.emoji}</span>
        <span>${escapeHtml(it.label)} (${it.count})</span>
      </button>
    `
    )
    .join('');

  wrap.querySelectorAll('.cat-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      glossaryFilter.category = btn.dataset.cat;
      renderCategoryPills();
      renderGlossary();
    });
  });
}

function getFilteredTerms() {
  const q = glossaryFilter.search.trim().toLowerCase();
  return TERMS.filter((t) => {
    if (glossaryFilter.category !== 'all' && t.category !== glossaryFilter.category) return false;
    if (glossaryFilter.level !== 'all' && t.level !== glossaryFilter.level) return false;
    if (glossaryFilter.status === 'mastered' && !state.mastered.includes(t.id)) return false;
    if (glossaryFilter.status === 'unmastered' && state.mastered.includes(t.id)) return false;
    if (glossaryFilter.status === 'bookmarked' && !state.bookmarks.includes(t.id)) return false;
    if (glossaryFilter.status === 'noted' && !state.notes[t.id]?.trim()) return false;
    if (q) {
      const hay = `${t.term} ${t.full} ${t.reading} ${t.category} ${t.meaning} ${t.formula} ${t.script} ${t.trap} ${(t.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function catClass(category) {
  return `cat-${CAT_MAP[category]?.colorKey || 'thai'}`;
}

function renderGlossary() {
  const grid = document.getElementById('glossary-grid');
  const empty = document.getElementById('glossary-empty');
  const list = getFilteredTerms();
  document.getElementById('glossary-count-text').textContent = `แสดง ${list.length} จาก ${TERMS.length} คำศัพท์`;

  if (!list.length) {
    grid.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  grid.innerHTML = list
    .map((t) => {
      const isMastered = state.mastered.includes(t.id);
      const isBookmarked = state.bookmarks.includes(t.id);
      const isQueued = state.studioQueue.includes(t.id);
      const note = state.notes[t.id]?.trim() || '';
      const catInfo = CAT_MAP[t.category];
      return `
        <article class="term-card ${isMastered ? 'is-mastered' : ''}" data-id="${t.id}">
          <div class="tc-top">
            <div class="tc-badges">
              <span class="cat-chip ${catClass(t.category)}">${catInfo?.emoji || ''} ${escapeHtml(catInfo?.shortLabel || t.category)}</span>
              <span class="level-chip">${escapeHtml(t.level)}</span>
            </div>
            <div class="tc-quick-icons">
              <button type="button" class="mini-icon-btn" data-act="speak" title="ฟังเสียงออกเสียง" aria-label="ฟังเสียง"><svg class="ico" viewBox="0 0 24 24" style="width:15px;height:15px;"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg></button>
              <button type="button" class="mini-icon-btn" data-act="postcard" title="สร้างรูปการ์ดโพสต์ PNG" aria-label="สร้างรูปการ์ด"><svg class="ico" viewBox="0 0 24 24" style="width:15px;height:15px;"><rect x="3" y="3" width="18" height="18" rx="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg></button>
              <button type="button" class="mini-icon-btn ${isBookmarked ? 'is-active' : ''}" data-act="bookmark" title="${isBookmarked ? 'เอาออกจากปักหมุด' : 'ปักหมุด'}" aria-label="ปักหมุด">${isBookmarked ? '★' : '☆'}</button>
              <button type="button" class="mini-icon-btn ${isQueued ? 'is-queued' : ''}" data-act="queue" title="${isQueued ? 'นำออกจากคิวสคริปต์' : 'เพิ่มเข้าคิวสคริปต์'}" aria-label="คิวสคริปต์">${isQueued ? '✓' : '+'}</button>
            </div>
          </div>
          <div class="tc-title-row">
            <h3 class="tc-term">${escapeHtml(t.term)}</h3>
            <div class="tc-meta-line">
              <span>${escapeHtml(t.full)}</span>
              <span class="tc-read">อ่านว่า ${escapeHtml(t.reading)}</span>
            </div>
          </div>
          <p class="tc-meaning">${escapeHtml(t.meaning)}</p>
          <div class="tc-formula"><strong>วิธีดูเร็วๆ:</strong> ${escapeHtml(t.formula)}</div>
          <div class="tc-script">
            <div class="tc-script-head">
              <span>ประโยคเอาไปพูดหน้ากล้อง</span>
              <button type="button" class="link-btn" data-act="copy-script">คัดลอก</button>
            </div>
            <p>“${escapeHtml(t.script)}”</p>
          </div>
          <div class="tc-trap"><strong>กับดัก:</strong> ${escapeHtml(t.trap)}</div>
          ${note ? `<div class="tc-note-preview"><strong>โน้ตส่วนตัว:</strong> ${escapeHtml(note)}</div>` : ''}
          <div class="tc-footer">
            <div class="tc-footer-left">
              <button type="button" class="chip-btn ${isMastered ? 'mastered' : ''}" data-act="master">${isMastered ? '✓ จำได้แล้ว' : 'จำได้แล้ว'}</button>
              <button type="button" class="chip-btn" data-act="prompter">Teleprompter</button>
            </div>
            <button type="button" class="link-btn" data-act="detail">รายละเอียด / โน้ต</button>
          </div>
        </article>
      `;
    })
    .join('');

  grid.querySelectorAll('.term-card').forEach((card) => {
    const id = card.dataset.id;
    const term = TERM_MAP[id];
    card.querySelector('[data-act="speak"]').onclick = () => speakText(term.term, 'en-US');
    card.querySelector('[data-act="postcard"]').onclick = () => openTermPostCard(term);
    card.querySelector('[data-act="bookmark"]').onclick = () => toggleBookmark(id);
    card.querySelector('[data-act="queue"]').onclick = () => toggleStudioQueue(id);
    card.querySelector('[data-act="copy-script"]').onclick = () => copyText(`${term.term} (${term.reading}): "${term.script}"`, 'คัดลอกสคริปต์แล้ว!');
    card.querySelector('[data-act="master"]').onclick = () => toggleMastered(id);
    card.querySelector('[data-act="prompter"]').onclick = () => openTeleprompter(`${term.term}\n(${term.reading})\n\n${term.script}\n\nระวังกับดัก:\n${term.trap}`);
    card.querySelector('[data-act="detail"]').onclick = () => openTermModal(id);
  });
}

function toggleMastered(id) {
  const has = state.mastered.includes(id);
  if (!has) {
    state.mastered.push(id);
    state.srsDue[id] = Date.now() + 3 * 86400000;
    recordDailyActivity(15);
    showToast('บันทึกว่าจำได้แล้ว! +15 XP');
  } else {
    state.mastered = state.mastered.filter((x) => x !== id);
    state.srsDue[id] = Date.now();
    saveState();
    renderHeaderStats();
  }
  renderGlossary();
  renderProfileCard();
}

function toggleBookmark(id) {
  if (state.bookmarks.includes(id)) {
    state.bookmarks = state.bookmarks.filter((x) => x !== id);
    showToast('เอาออกจากปักหมุดแล้ว');
  } else {
    state.bookmarks.push(id);
    showToast('ปักหมุดคำศัพท์นี้แล้ว');
  }
  saveState();
  renderHeaderStats();
  renderGlossary();
}

function toggleStudioQueue(id) {
  if (state.studioQueue.includes(id)) {
    state.studioQueue = state.studioQueue.filter((x) => x !== id);
    showToast('นำออกจากคิวสคริปต์แล้ว');
  } else {
    state.studioQueue.push(id);
    showToast('เพิ่มเข้าคิวสคริปต์สตูดิโอแล้ว');
  }
  saveState();
  renderHeaderStats();
  renderGlossary();
}

// ==================== FLASHCARDS ====================
let flashDeck = [];
let flashIndex = 0;
let flashFlipped = false;

function buildFlashDeck(shuffle = false) {
  const filter = document.getElementById('flash-filter').value;
  let items = TERMS.slice();
  if (filter === 'unmastered') items = items.filter((t) => !state.mastered.includes(t.id));
  else if (filter === 'due') {
    const now = Date.now();
    items = items.filter((t) => !state.mastered.includes(t.id) || (state.srsDue[t.id] || 0) <= now);
  } else if (filter === 'bookmarked') items = items.filter((t) => state.bookmarks.includes(t.id));
  else if (filter !== 'all') items = items.filter((t) => t.category === filter);

  if (shuffle) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
  }
  flashDeck = items;
  flashIndex = 0;
  flashFlipped = false;
  renderFlashcard();
}

function renderFlashcard() {
  const stage = document.getElementById('flashcard-stage');
  const controls = document.getElementById('flashcard-controls');
  const empty = document.getElementById('flashcard-empty');
  const inner = document.getElementById('flashcard-inner');
  const counter = document.getElementById('flash-counter');
  const bar = document.getElementById('flash-progress-bar');
  const statusBadge = document.getElementById('flash-status-badge');
  document.getElementById('flash-direction-label').textContent = state.flashDirection === 'term-first' ? 'โหมด: ศัพท์ → ความหมาย' : 'โหมด: ความหมาย → ทายศัพท์';

  if (!flashDeck.length) {
    stage.classList.add('hidden');
    controls.classList.add('hidden');
    empty.classList.remove('hidden');
    counter.textContent = '0 / 0';
    bar.style.width = '100%';
    statusBadge.textContent = '';
    return;
  }

  stage.classList.remove('hidden');
  controls.classList.remove('hidden');
  empty.classList.add('hidden');

  const term = flashDeck[flashIndex];
  const isMastered = state.mastered.includes(term.id);
  const cat = CAT_MAP[term.category];

  counter.textContent = `การ์ดที่ ${flashIndex + 1} / ${flashDeck.length}`;
  bar.style.width = `${((flashIndex + 1) / flashDeck.length) * 100}%`;
  statusBadge.textContent = isMastered ? '✓ จำได้แล้ว' : 'รอทบทวน';
  statusBadge.style.color = isMastered ? 'var(--accent-text)' : 'var(--warn-text)';

  const frontCat = document.getElementById('fc-front-cat');
  frontCat.className = `cat-chip ${catClass(term.category)}`;
  frontCat.textContent = `${cat?.emoji || ''} ${cat?.shortLabel || term.category}`;
  document.getElementById('fc-front-level').textContent = term.level;

  const readWrap = document.getElementById('fc-read-wrap');
  if (state.flashDirection === 'term-first') {
    document.getElementById('fc-front-kicker').textContent = 'ลองนึกความหมาย + ประโยคพูดใน 10 วินาที';
    document.getElementById('fc-front-term').textContent = term.term;
    document.getElementById('fc-front-sub').textContent = term.full;
    document.getElementById('fc-front-read').textContent = term.reading;
    readWrap.classList.remove('hidden');
  } else {
    document.getElementById('fc-front-kicker').textContent = 'ทายซิ! นี่คือความหมายของคำศัพท์ไหน?';
    document.getElementById('fc-front-term').textContent = term.meaning;
    document.getElementById('fc-front-sub').textContent = `คำใบ้หมวด: ${term.category}`;
    readWrap.classList.add('hidden');
  }

  document.getElementById('fc-back-term').textContent = term.term;
  document.getElementById('fc-back-read').textContent = `(${term.reading})`;
  document.getElementById('fc-back-meaning').textContent = term.meaning;
  document.getElementById('fc-back-script').textContent = `“${term.script}”`;
  document.getElementById('fc-back-formula').textContent = term.formula;
  document.getElementById('fc-back-trap').textContent = term.trap;
  inner.classList.toggle('is-flipped', flashFlipped);
}

function flipFlashcard() {
  flashFlipped = !flashFlipped;
  document.getElementById('flashcard-inner').classList.toggle('is-flipped', flashFlipped);
}
function moveFlashcard(delta) {
  if (!flashDeck.length) return;
  flashIndex = (flashIndex + delta + flashDeck.length) % flashDeck.length;
  flashFlipped = false;
  renderFlashcard();
}
function gradeFlashcard(mastered) {
  if (!flashDeck.length) return;
  const term = flashDeck[flashIndex];
  if (mastered) {
    if (!state.mastered.includes(term.id)) {
      state.mastered.push(term.id);
      recordDailyActivity(15);
      showToast(`แม่นแล้ว! "${term.term}" +15 XP`);
    } else {
      recordDailyActivity(5);
      showToast('ทบทวนซ้ำสำเร็จ! +5 XP');
    }
    state.srsDue[term.id] = Date.now() + 7 * 86400000;
  } else {
    state.mastered = state.mastered.filter((x) => x !== term.id);
    state.srsDue[term.id] = Date.now();
    recordDailyActivity(2);
    showToast('เก็บไว้ทบทวนรอบถัดไป +2 XP');
  }
  saveState();
  renderHeaderStats();
  renderProfileCard();
  moveFlashcard(1);
}

// ==================== WEEKLY MARKET CASES ====================
function renderCases() {
  const doneList = state.casesCompleted || [];
  document.getElementById('cases-progress-chip').textContent = `ผ่านแล้ว ${doneList.length}/${MARKET_CASES.length} เคส`;
  const wrap = document.getElementById('cases-list');
  wrap.innerHTML = MARKET_CASES.map((c) => {
    const isDone = doneList.includes(c.id);
    const catInfo = CAT_MAP[c.category];
    return `
      <article class="case-card ${isDone ? 'is-done' : ''}" data-case="${c.id}">
        <div class="tc-top">
          <div class="tc-badges">
            <span class="cat-chip ${catClass(c.category)}">${catInfo?.emoji || ''} ${escapeHtml(c.badge)}</span>
            <span class="level-chip">${escapeHtml(c.weekLabel)}</span>
          </div>
          ${isDone ? '<span class="cat-chip cat-thai">✓ ผ่านแล้ว</span>' : ''}
        </div>
        <h3 class="case-title">${escapeHtml(c.title)}</h3>
        <p class="case-summary">${escapeHtml(c.summary)}</p>
        <ul class="case-checklist">
          ${c.checklist.map((it) => `<li>${escapeHtml(it)}</li>`).join('')}
        </ul>
        <div class="tc-script">
          <div class="tc-script-head"><span>มุมเอาไปเล่าหน้ากล้อง</span><button type="button" class="link-btn" data-cact="copy">คัดลอก</button></div>
          <p>“${escapeHtml(c.script)}”</p>
        </div>
        <div class="case-footer">
          <button type="button" class="btn btn-primary btn-sm" data-cact="quiz">ทำมินิควิซ 3 ข้อ (+60 XP)</button>
          <button type="button" class="btn btn-outline btn-sm" data-cact="card">สร้างรูปการ์ด</button>
          <button type="button" class="btn btn-outline btn-sm" data-cact="queue">ดึงศัพท์เข้าสตูดิโอ</button>
        </div>
      </article>
    `;
  }).join('');

  wrap.querySelectorAll('.case-card').forEach((card) => {
    const c = MARKET_CASES.find((x) => x.id === card.dataset.case);
    card.querySelector('[data-cact="copy"]').onclick = () => copyText(`${c.title}\n\n${c.script}`, 'คัดลอกสคริปต์เคสข่าวแล้ว!');
    card.querySelector('[data-cact="quiz"]').onclick = () => openCaseQuizModal(c);
    card.querySelector('[data-cact="card"]').onclick = () =>
      openPostCardModal({
        type: 'term',
        badge: c.badge,
        kicker: `เคสข่าวประจำสัปดาห์ · ${c.category}`,
        title: c.title,
        subtitle: c.weekLabel,
        meaning: c.summary,
        script: c.script,
        trap: c.checklist[0],
      });
    card.querySelector('[data-cact="queue"]').onclick = () => {
      state.studioQueue = Array.from(new Set([...state.studioQueue, ...c.termIds])).slice(0, 30);
      saveState();
      renderHeaderStats();
      showToast(`เพิ่มศัพท์จากเคสนี้ ${c.termIds.length} คำเข้าสตูดิโอแล้ว!`);
    };
  });
}

function openCaseQuizModal(c) {
  document.getElementById('cm-badge').className = `cat-chip ${catClass(c.category)}`;
  document.getElementById('cm-badge').textContent = `${CAT_MAP[c.category]?.emoji || ''} ${c.badge}`;
  document.getElementById('cm-title').textContent = c.title;
  const body = document.getElementById('cm-body');
  const answered = {};
  let correctCount = 0;

  body.innerHTML =
    c.questions
      .map(
        (q, qi) => `
      <div class="case-q-block" data-qi="${qi}">
        <h4>ข้อ ${qi + 1}. ${escapeHtml(q.q)}</h4>
        ${q.options.map((opt, oi) => `<button type="button" class="case-opt" data-qi="${qi}" data-oi="${oi}">${escapeHtml(opt)}</button>`).join('')}
        <p class="case-exp hidden" id="case-exp-${qi}"></p>
      </div>
    `
      )
      .join('') + `<div id="case-quiz-done" class="calc-callout hidden"></div>`;

  body.querySelectorAll('.case-opt').forEach((btn) => {
    btn.onclick = () => {
      const qi = Number(btn.dataset.qi);
      if (answered[qi] !== undefined) return;
      const oi = Number(btn.dataset.oi);
      answered[qi] = oi;
      const q = c.questions[qi];
      const ok = oi === q.answer;
      if (ok) correctCount += 1;

      body.querySelectorAll(`.case-opt[data-qi="${qi}"]`).forEach((b, idx) => {
        b.disabled = true;
        if (idx === q.answer) b.classList.add('is-correct');
        else if (idx === oi && !ok) b.classList.add('is-wrong');
      });
      const exp = body.querySelector(`#case-exp-${qi}`);
      exp.textContent = `${ok ? 'ถูกต้อง! ' : 'ยังไม่ถูก: '}${q.explanation}`;
      exp.classList.remove('hidden');

      if (Object.keys(answered).length === c.questions.length) {
        const doneEl = body.querySelector('#case-quiz-done');
        const already = state.casesCompleted.includes(c.id);
        let msg = `สรุป: ตอบถูก ${correctCount}/${c.questions.length} ข้อ! `;
        if (correctCount >= 2 && !already) {
          state.casesCompleted.push(c.id);
          recordDailyActivity(60);
          msg += 'ปลดล็อกเคสนี้สำเร็จ รับ +60 XP!';
        } else if (correctCount >= 2) {
          recordDailyActivity(10);
          msg += 'ทบทวนเคสสำเร็จ รับ +10 XP!';
        } else {
          msg += 'ลองอ่านเช็กลิสต์อีกรอบแล้วมาเก็บ XP กันนะ!';
        }
        doneEl.textContent = msg;
        doneEl.classList.remove('hidden');
        renderCases();
      }
    };
  });

  document.getElementById('case-modal').classList.remove('hidden');
}

// ==================== QUIZ ENGINE ====================
let selectedQuizMode = 'quick5';
let quizSession = null;

function updateWrongCountLabel() {
  const el = document.getElementById('wrong-option-label');
  if (el) el.textContent = `ซ่อมข้อที่เคยตอบผิด (${state.wrongQuizIds.length})`;
}

function renderProfileCard() {
  const lv = getLevelInfo(state.xp);
  document.getElementById('prof-lv-badge').textContent = `Lv.${lv.level}`;
  document.getElementById('prof-lv-title').textContent = lv.title;
  document.getElementById('prof-xp-text').textContent = `${state.xp.toLocaleString()} XP`;
  document.getElementById('prof-xp-next').textContent = lv.next ? `อีก ${lv.remaining.toLocaleString()} XP ขึ้น Lv.${lv.next.level}` : 'ถึงระดับสูงสุดแล้ว!';
  document.getElementById('prof-xp-bar').style.width = `${Math.max(4, lv.progress)}%`;

  const runs = state.quizHistory.length;
  const avg = runs ? Math.round(state.quizHistory.reduce((acc, h) => acc + (h.score / h.total) * 100, 0) / runs) : null;
  document.getElementById('prof-pass-meta').textContent = `ทำข้อสอบแล้ว ${runs} ครั้ง · แม่นยำเฉลี่ย ${avg !== null ? avg + '%' : '-'}`;

  document.getElementById('prof-pillar-grid').innerHTML = CATEGORIES.map((c) => {
    const termsInCat = TERMS.filter((t) => t.category === c.id);
    const masteredInCat = termsInCat.filter((t) => state.mastered.includes(t.id)).length;
    const pct = Math.round((masteredInCat / termsInCat.length) * 100);
    const ps = state.pillarStats[c.id];
    const accText = ps && ps.total ? `สอบถูก ${Math.round((ps.right / ps.total) * 100)}%` : 'ยังไม่เคยสอบ';
    return `
      <div class="pillar-card">
        <div class="pillar-head"><span>${c.emoji} ${escapeHtml(c.shortLabel)}</span><span>${pct}%</span></div>
        <div class="pillar-bar"><div class="pillar-bar-fill" style="width:${pct}%"></div></div>
        <span class="pillar-sub">จำได้ ${masteredInCat}/${termsInCat.length} · ${accText}</span>
      </div>
    `;
  }).join('');
}

function renderQuizHistory() {
  const wrap = document.getElementById('quiz-history-list');
  if (!state.quizHistory.length) {
    wrap.innerHTML = '<p class="history-empty">ยังไม่มีประวัติการสอบ ลองกดเริ่มทำข้อสอบเพื่อบันทึกสถิติครั้งแรกได้เลย!</p>';
    return;
  }
  wrap.innerHTML = state.quizHistory
    .slice(0, 5)
    .map((h) => {
      const pct = Math.round((h.score / h.total) * 100);
      return `
        <div class="history-item">
          <div><strong>${h.score}/${h.total} (${pct}%)</strong><span style="color:var(--text-subtle);margin-left:8px;">${escapeHtml(h.label)}</span></div>
          <span style="font-size:12px;color:var(--text-subtle);">+${h.xp} XP · ${escapeHtml(h.date)}</span>
        </div>
      `;
    })
    .join('');
}

function startQuiz(overrideIds = null, labelOverride = null) {
  const cat = document.getElementById('quiz-category-select').value;
  const lvl = document.getElementById('quiz-level-select').value;

  let pool = QUIZZES.slice();
  if (overrideIds && overrideIds.length) {
    pool = pool.filter((q) => overrideIds.includes(q.id));
  } else {
    if (cat === 'wrong') {
      pool = pool.filter((q) => state.wrongQuizIds.includes(q.id));
      if (!pool.length) {
        showToast('ยังไม่มีข้อที่เคยตอบผิด เก่งมาก!');
        return;
      }
    } else if (cat !== 'all') pool = pool.filter((q) => q.category === cat);
    if (lvl !== 'all') pool = pool.filter((q) => q.level === lvl);
  }
  if (!pool.length) {
    showToast('ไม่มีข้อสอบที่ตรงเงื่อนไข');
    return;
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const limitMap = { quick5: 5, standard10: 10, pro20: 20, boss44: 44 };
  const questions = pool.slice(0, overrideIds ? pool.length : Math.min(limitMap[selectedQuizMode] || 10, pool.length));

  quizSession = {
    questions,
    index: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    xpEarned: 0,
    answered: false,
    wrongItems: [],
    pillarRight: {},
    pillarTotal: {},
    label: labelOverride || (overrideIds ? 'ซ่อมข้อที่พลาด' : cat === 'all' ? `รวม 4 สาย (${questions.length} ข้อ)` : `${CAT_MAP[cat]?.shortLabel || cat} (${questions.length} ข้อ)`),
  };

  document.getElementById('quiz-setup').classList.add('hidden');
  document.getElementById('quiz-result').classList.add('hidden');
  document.getElementById('quiz-active').classList.remove('hidden');
  renderQuizQuestion();
}

function renderQuizQuestion() {
  const q = quizSession.questions[quizSession.index];
  const total = quizSession.questions.length;
  const cat = CAT_MAP[q.category];
  const catEl = document.getElementById('quiz-q-cat');
  catEl.className = `cat-chip ${catClass(q.category)}`;
  catEl.textContent = `${cat?.emoji || ''} ${cat?.shortLabel || q.category}`;
  document.getElementById('quiz-q-level').textContent = q.level;
  document.getElementById('quiz-q-counter').textContent = `ข้อ ${quizSession.index + 1} / ${total}`;
  document.getElementById('quiz-progress-bar').style.width = `${((quizSession.index + 1) / total) * 100}%`;
  document.getElementById('quiz-question-text').textContent = q.question;
  document.getElementById('quiz-live-score').textContent = `ถูก ${quizSession.score} ข้อ · +${quizSession.xpEarned} XP`;

  const comboChip = document.getElementById('quiz-combo-chip');
  comboChip.textContent = `Combo ×${quizSession.combo}`;
  comboChip.classList.toggle('hidden', quizSession.combo < 2);

  const keys = ['A', 'B', 'C', 'D'];
  const optsWrap = document.getElementById('quiz-options');
  optsWrap.innerHTML = q.options
    .map((opt, idx) => `<button type="button" class="quiz-opt" data-idx="${idx}"><span class="opt-key">${keys[idx]}</span><span>${escapeHtml(opt)}</span></button>`)
    .join('');
  optsWrap.querySelectorAll('.quiz-opt').forEach((btn) => btn.addEventListener('click', () => handleQuizAnswer(Number(btn.dataset.idx))));

  document.getElementById('quiz-feedback').classList.add('hidden');
  document.getElementById('quiz-next-btn').classList.add('hidden');
  quizSession.answered = false;
}

function handleQuizAnswer(choiceIdx) {
  if (!quizSession || quizSession.answered) return;
  quizSession.answered = true;
  const q = quizSession.questions[quizSession.index];
  const isCorrect = choiceIdx === q.answer;
  quizSession.pillarTotal[q.category] = (quizSession.pillarTotal[q.category] || 0) + 1;
  state.pillarStats[q.category] = state.pillarStats[q.category] || { right: 0, total: 0 };
  state.pillarStats[q.category].total += 1;

  document.querySelectorAll('#quiz-options .quiz-opt').forEach((b, i) => {
    b.disabled = true;
    if (i === q.answer) b.classList.add('is-correct');
    else if (i === choiceIdx && !isCorrect) b.classList.add('is-wrong');
  });

  const fbTitle = document.getElementById('quiz-feedback-title');
  if (isCorrect) {
    quizSession.score += 1;
    quizSession.combo += 1;
    quizSession.bestCombo = Math.max(quizSession.bestCombo, quizSession.combo);
    const bonus = Math.min(20, (quizSession.combo - 1) * 5);
    const gain = 20 + bonus;
    quizSession.xpEarned += gain;
    quizSession.pillarRight[q.category] = (quizSession.pillarRight[q.category] || 0) + 1;
    state.pillarStats[q.category].right += 1;
    state.wrongQuizIds = state.wrongQuizIds.filter((x) => x !== q.id);
    fbTitle.className = 'feedback-head feedback-ok';
    fbTitle.textContent = bonus > 0 ? `ถูกต้อง! +${gain} XP (โบนัส Combo +${bonus})` : `ถูกต้อง! +${gain} XP`;
  } else {
    quizSession.combo = 0;
    quizSession.wrongItems.push({ ...q, userChoice: choiceIdx });
    if (!state.wrongQuizIds.includes(q.id)) state.wrongQuizIds.push(q.id);
    fbTitle.className = 'feedback-head feedback-err';
    fbTitle.textContent = `ยังไม่ถูก — เฉลย: ${q.options[q.answer]}`;
  }

  document.getElementById('quiz-feedback-exp').textContent = q.explanation;
  document.getElementById('quiz-feedback').classList.remove('hidden');
  document.getElementById('quiz-jump-term-btn').onclick = () => q.termId && openTermModal(q.termId);

  const nextBtn = document.getElementById('quiz-next-btn');
  nextBtn.textContent = quizSession.index === quizSession.questions.length - 1 ? 'ดูสรุปผลสอบ →' : 'ข้อถัดไป →';
  nextBtn.classList.remove('hidden');
  document.getElementById('quiz-live-score').textContent = `ถูก ${quizSession.score} ข้อ · +${quizSession.xpEarned} XP`;
}

function finishQuiz() {
  const s = quizSession;
  const total = s.questions.length;
  const pct = Math.round((s.score / total) * 100);
  const perfectBonus = pct === 100 && total >= 5 ? 50 : 0;
  const totalXp = s.xpEarned + perfectBonus;

  recordDailyActivity(totalXp);
  state.quizHistory.unshift({
    score: s.score,
    total,
    xp: totalXp,
    label: s.label,
    date: new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'short' }),
  });
  state.quizHistory = state.quizHistory.slice(0, 25);
  saveState();
  renderHeaderStats();
  renderProfileCard();
  renderQuizHistory();
  updateWrongCountLabel();

  document.getElementById('quiz-active').classList.add('hidden');
  document.getElementById('quiz-result').classList.remove('hidden');
  document.getElementById('result-score').textContent = `${s.score}/${total}`;
  document.getElementById('result-xp-earned').textContent = `+${totalXp} XP${perfectBonus ? ' (โบนัสเต็ม!)' : ''}`;
  document.getElementById('result-accuracy').textContent = `แม่นยำ ${pct}%`;
  document.getElementById('result-best-combo').textContent = `Combo สูงสุด ×${s.bestCombo}`;

  let grade = 'เริ่มต้นได้ดีมาก ทบทวนอีกนิดก็พุ่งแล้ว!';
  if (pct === 100) grade = 'ระดับเทพ! แม่นทุกข้อ สมราคา CEO Mindset';
  else if (pct >= 80) grade = 'เฉียบมาก! เข้าใจทั้งหลักการและกับดักตลาดจริง';
  else if (pct >= 60) grade = 'พื้นฐานแน่นขึ้นชัดเจน ลองซ่อมข้อที่พลาดอีกรอบนะ';
  document.getElementById('result-grade-text').textContent = grade;

  document.getElementById('result-breakdown').innerHTML = Object.keys(s.pillarTotal)
    .map((cat) => `<div class="breakdown-card"><strong>${CAT_MAP[cat]?.emoji || ''} ${escapeHtml(CAT_MAP[cat]?.shortLabel || cat)}</strong><span>ถูก ${s.pillarRight[cat] || 0}/${s.pillarTotal[cat]} ข้อ</span></div>`)
    .join('');

  const wrongWrap = document.getElementById('result-wrong-review');
  const practiceBtn = document.getElementById('result-practice-wrong-btn');
  if (s.wrongItems.length) {
    wrongWrap.classList.remove('hidden');
    practiceBtn.classList.remove('hidden');
    document.getElementById('result-wrong-list').innerHTML = s.wrongItems
      .map((item) => `<div class="wrong-item"><strong>${escapeHtml(item.question)}</strong><p>เฉลย: ${escapeHtml(item.options[item.answer])}</p><p style="font-size:12px;">${escapeHtml(item.explanation)}</p></div>`)
      .join('');
    practiceBtn.onclick = () => startQuiz(s.wrongItems.map((i) => i.id));
  } else {
    wrongWrap.classList.add('hidden');
    practiceBtn.classList.add('hidden');
  }

  document.getElementById('result-card-btn').onclick = () => {
    const lv = getLevelInfo(state.xp);
    openPostCardModal({
      type: 'score',
      badge: `Lv.${lv.level}`,
      scoreText: `${s.score}/${total}`,
      levelText: `Lv.${lv.level} ${lv.title}`,
      headline: grade,
      stats: [
        { label: 'ความแม่นยำ', value: `${pct}%` },
        { label: 'โหมดที่ทดสอบ', value: s.label },
        { label: 'XP รวมตอนนี้', value: `${state.xp.toLocaleString()} XP` },
        { label: 'จำศัพท์ได้แล้ว', value: `${state.mastered.length}/${TERMS.length} คำ` },
      ],
    });
  };
  document.getElementById('result-share-btn').onclick = () => {
    const lv = getLevelInfo(state.xp);
    copyText(`ผลสอบ StockSpeak Pro 🏆\n• โหมด: ${s.label}\n• คะแนน: ${s.score}/${total} (${pct}%)\n• ระดับปัจจุบัน: Lv.${lv.level} ${lv.title} (${state.xp.toLocaleString()} XP)\n• คำศัพท์ที่จำได้: ${state.mastered.length}/${TERMS.length} คำ`, 'คัดลอกข้อความแชร์ผลสอบแล้ว!');
  };
}

// ==================== LAB CALCULATORS (8 TOOLS) ====================
let liqSide = 'long';
function fmt(num, maxFrac = 0) {
  return Number(num).toLocaleString('en-US', { minimumFractionDigits: maxFrac, maximumFractionDigits: maxFrac });
}
function markCalcUsed(calcId) {
  if (!state.calcsUsed.includes(calcId)) {
    state.calcsUsed.push(calcId);
    saveState();
  }
}

function calcPE() {
  const price = Number(document.getElementById('pe-price').value);
  const eps = Number(document.getElementById('pe-eps').value);
  const growth = Number(document.getElementById('pe-growth').value);
  const bond = Number(document.getElementById('pe-bond').value);
  document.getElementById('pe-price-val').textContent = fmt(price);
  document.getElementById('pe-eps-val').textContent = eps.toFixed(2);
  document.getElementById('pe-growth-val').textContent = `${growth}%`;
  document.getElementById('pe-bond-val').textContent = `${bond.toFixed(2)}%`;

  const pe = price / eps;
  const ey = (eps / price) * 100;
  const peg = growth > 0 ? pe / growth : null;
  const spread = ey - bond;
  document.getElementById('pe-out-ratio').textContent = `${pe.toFixed(1)} เท่า`;
  document.getElementById('pe-out-payback').textContent = `${pe.toFixed(1)} ปี`;
  document.getElementById('pe-out-yield').textContent = `${ey.toFixed(2)}%`;
  document.getElementById('pe-out-peg').textContent = peg !== null ? peg.toFixed(2) : 'N/A';
  document.getElementById('pe-out-spread').textContent = `${spread >= 0 ? '+' : ''}${spread.toFixed(2)}%`;
  const verdict = document.getElementById('pe-out-verdict');
  const callout = document.getElementById('pe-callout');
  if (peg !== null && peg <= 1.0 && spread > 0) {
    verdict.textContent = 'น่าสนใจมาก (โตคุ้มราคา)';
    verdict.className = 'metric-verdict';
    callout.textContent = `Earnings Yield (${ey.toFixed(1)}%) สูงกว่าดอกเบี้ยอ้างอิงและ PEG ≤ 1.0 อย่าลืมเช็กคุณภาพกำไรและหนี้สินประกอบด้วย`;
  } else if (pe > 30 || spread < -1) {
    verdict.textContent = 'ราคาตึงตัว — ต้องโตแรงจริง';
    verdict.className = 'metric-verdict danger';
    callout.textContent = `P/E ${pe.toFixed(1)} เท่า ให้ Earnings Yield ${ey.toFixed(1)}% หากกำไรโตช้ากว่าคาดมีความเสี่ยงปรับฐานแรง`;
  } else {
    verdict.textContent = 'สมเหตุสมผล / กลางๆ';
    verdict.className = 'metric-verdict warn';
    callout.textContent = 'ควรเทียบกับคู่แข่งในอุตสาหกรรมเดียวกันและดู Forward P/E 12 เดือนข้างหน้า';
  }
}

function calcLiq() {
  const margin = Math.max(1, Number(document.getElementById('liq-margin').value) || 0);
  const entry = Math.max(0.0001, Number(document.getElementById('liq-entry').value) || 1);
  const lev = Number(document.getElementById('liq-lev').value);
  document.getElementById('liq-lev-val').textContent = `${lev}x`;
  const size = margin * lev;
  const moveFraction = Math.max(0.001, 1 / lev - 0.005);
  const liqPrice = liqSide === 'long' ? entry * (1 - moveFraction) : entry * (1 + moveFraction);
  const pctMove = (liqSide === 'long' ? -1 : 1) * moveFraction * 100;
  document.getElementById('liq-out-price').textContent = `$${liqPrice.toFixed(entry < 10 ? 4 : 2)}`;
  document.getElementById('liq-out-size').textContent = `$${fmt(size)}`;
  document.getElementById('liq-out-pct').textContent = `${pctMove >= 0 ? '+' : ''}${pctMove.toFixed(2)}%`;

  const meter = document.getElementById('liq-meter-fill');
  const risk = document.getElementById('liq-out-risk');
  const callout = document.getElementById('liq-callout');
  meter.style.width = `${Math.min(100, Math.max(5, (lev / 50) * 100))}%`;
  if (lev <= 3) {
    meter.style.background = '#10b981';
    risk.textContent = 'ความเสี่ยงต่ำ–ปานกลาง';
    risk.className = 'metric-verdict';
    callout.textContent = `ที่ ${lev}x ตลาดต้องเหวี่ยงสวนทางถึง ~${Math.abs(pctMove).toFixed(1)}% ถึงจะโดนล้าง`;
  } else if (lev <= 15) {
    meter.style.background = '#f59e0b';
    risk.textContent = 'ความเสี่ยงสูง — ต้องมี SL';
    risk.className = 'metric-verdict warn';
    callout.textContent = `ที่ ${lev}x สวนแค่ ~${Math.abs(pctMove).toFixed(1)}% เงิน Margin $${fmt(margin)} หายหมด!`;
  } else {
    meter.style.background = '#e11d48';
    risk.textContent = 'อันตรายสุดขีด!';
    risk.className = 'metric-verdict danger';
    callout.textContent = `ที่ ${lev}x แค่ไส้เทียนปกติสะบัด ~${Math.abs(pctMove).toFixed(2)}% ก็โดนล้างทันที`;
  }
}

function calcPos() {
  const cap = Math.max(0, Number(document.getElementById('pos-capital').value) || 0);
  const riskPct = Math.max(0.05, Number(document.getElementById('pos-risk').value) || 1);
  const entry = Number(document.getElementById('pos-entry').value) || 0;
  const sl = Number(document.getElementById('pos-sl').value) || 0;
  const tp = Number(document.getElementById('pos-tp').value) || 0;
  const riskDist = Math.abs(entry - sl);
  const rewardDist = Math.abs(tp - entry);
  const maxLoss = cap * (riskPct / 100);
  const units = riskDist > 0 ? maxLoss / riskDist : 0;
  const notional = units * entry;
  const rr = riskDist > 0 ? rewardDist / riskDist : 0;
  const gain = units * rewardDist;
  const be = rr > 0 ? (1 / (1 + rr)) * 100 : 100;
  document.getElementById('pos-out-units').textContent = `${fmt(units, units < 10 ? 2 : 0)} หน่วย`;
  document.getElementById('pos-out-loss').textContent = fmt(maxLoss);
  document.getElementById('pos-out-gain').textContent = fmt(gain);
  document.getElementById('pos-out-notional').textContent = fmt(notional);
  document.getElementById('pos-out-breakeven').textContent = `${be.toFixed(1)}%`;
  const badge = document.getElementById('pos-out-rr-badge');
  badge.textContent = `R:R 1 : ${rr.toFixed(2)}`;
  const callout = document.getElementById('pos-callout');
  if (riskDist === 0) {
    badge.className = 'metric-verdict danger';
    callout.textContent = 'ราคาเข้ากับจุด Stop Loss เท่ากัน กรุณาปรับระยะให้ต่างกัน';
  } else if (rr >= 2) {
    badge.className = 'metric-verdict';
    callout.textContent = `คุ้มเสี่ยง! แค่ชนะเกิน ${be.toFixed(1)}% ขึ้นไปในระยะยาวก็เริ่มกำไร`;
  } else if (rr >= 1) {
    badge.className = 'metric-verdict warn';
    callout.textContent = `R:R กลางๆ ต้องชนะเกิน ${be.toFixed(1)}% ถึงจะคุ้มค่าธรรมเนียม`;
  } else {
    badge.className = 'metric-verdict danger';
    callout.textContent = `ไม่คุ้มเสี่ยง! ต้องชนะถึง ${be.toFixed(1)}% ถึงจะแค่เท่าทุน`;
  }
}

function calcDCA() {
  const init = Number(document.getElementById('dca-init').value);
  const monthly = Number(document.getElementById('dca-monthly').value);
  const rate = Number(document.getElementById('dca-rate').value);
  const years = Number(document.getElementById('dca-years').value);
  document.getElementById('dca-init-val').textContent = fmt(init);
  document.getElementById('dca-monthly-val').textContent = fmt(monthly);
  document.getElementById('dca-rate-val').textContent = `${rate}%`;
  document.getElementById('dca-years-val').textContent = `${years} ปี`;
  const r = rate / 100 / 12;
  const points = [];
  let balance = init;
  let principal = init;
  for (let y = 1; y <= years; y++) {
    for (let m = 0; m < 12; m++) {
      balance = (balance + monthly) * (1 + r);
      principal += monthly;
    }
    points.push({ year: y, principal, total: balance });
  }
  const last = points[points.length - 1];
  const profit = last.total - last.principal;
  document.getElementById('dca-out-total').textContent = `฿${fmt(last.total)}`;
  document.getElementById('dca-out-principal').textContent = `฿${fmt(last.principal)}`;
  document.getElementById('dca-out-profit').textContent = `฿${fmt(profit)}`;
  document.getElementById('dca-out-mult').textContent = `โตขึ้น ${(last.principal > 0 ? last.total / last.principal : 1).toFixed(2)} เท่าของเงินต้น`;

  const maxVal = last.total || 1;
  const w = 440, h = 150, padL = 8, padB = 22;
  const step = points.length > 20 ? 2 : 1;
  const displayPts = points.filter((_, idx) => idx % step === 0 || idx === points.length - 1);
  const barW = Math.max(4, (w - padL * 2) / displayPts.length - 4);
  const bars = displayPts
    .map((p, idx) => {
      const x = padL + idx * ((w - padL * 2) / displayPts.length) + 2;
      const totalH = (p.total / maxVal) * (h - padB - 8);
      const prinH = (p.principal / maxVal) * (h - padB - 8);
      const showLabel = idx === 0 || idx === displayPts.length - 1 || idx === Math.floor(displayPts.length / 2);
      return `<rect x="${x.toFixed(1)}" y="${(h - padB - totalH).toFixed(1)}" width="${barW.toFixed(1)}" height="${totalH.toFixed(1)}" rx="3" fill="#10b981"/>
        <rect x="${x.toFixed(1)}" y="${(h - padB - prinH).toFixed(1)}" width="${barW.toFixed(1)}" height="${prinH.toFixed(1)}" rx="3" fill="#64748b"/>
        ${showLabel ? `<text x="${(x + barW / 2).toFixed(1)}" y="${h - 6}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.7">ปี ${p.year}</text>` : ''}`;
    })
    .join('');
  document.getElementById('dca-chart').innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="กราฟแท่งเปรียบเทียบเงินต้นและกำไรทบต้น">${bars}</svg>`;
}

function calcFDV() {
  const price = Math.max(0, Number(document.getElementById('fdv-price').value) || 0);
  const circ = Math.max(0, Number(document.getElementById('fdv-circ').value) || 0);
  const maxSup = Math.max(circ, Number(document.getElementById('fdv-max').value) || 1);
  const mcap = price * circ;
  const fdv = price * maxSup;
  const floatPct = (circ / maxSup) * 100;
  const fmtM = (v) => (v >= 1000 ? `$${(v / 1000).toFixed(2)}B` : `$${fmt(v, v < 10 ? 2 : 0)}M`);
  document.getElementById('fdv-out-fdv').textContent = fmtM(fdv);
  document.getElementById('fdv-out-mcap').textContent = fmtM(mcap);
  document.getElementById('fdv-out-float').textContent = `${floatPct.toFixed(1)}%`;
  const meter = document.getElementById('fdv-meter-fill');
  const badge = document.getElementById('fdv-out-badge');
  const callout = document.getElementById('fdv-callout');
  meter.style.width = `${Math.min(100, floatPct)}%`;
  if (floatPct >= 65) {
    meter.style.background = '#10b981';
    badge.textContent = 'Float สูง — แรงกดดันปลดล็อกต่ำ';
    badge.className = 'metric-verdict';
    callout.textContent = `ปล่อยออกมาแล้ว ${floatPct.toFixed(1)}% โครงสร้างซัพพลายโปร่งใสกว่าเหรียญใหม่`;
  } else if (floatPct >= 30) {
    meter.style.background = '#f59e0b';
    badge.textContent = 'Float กลางๆ — เช็กตาราง Unlock';
    badge.className = 'metric-verdict warn';
    callout.textContent = `เหลือเหรียญรอปลดล็อก ${(100 - floatPct).toFixed(1)}% (${fmtM(fdv - mcap)}) ควรดูปฏิทิน Cliff Unlock`;
  } else {
    meter.style.background = '#e11d48';
    badge.textContent = 'Low Float / High FDV — ระวังหนัก!';
    badge.className = 'metric-verdict danger';
    callout.textContent = `เพิ่งปล่อยออกมาแค่ ${floatPct.toFixed(1)}%! มีมูลค่ากว่า ${fmtM(fdv - mcap)} ที่รอเทเข้าตลาด`;
  }
}

function calcTax() {
  const div = Math.max(0, Number(document.getElementById('tax-div').value) || 0);
  const corp = Number(document.getElementById('tax-corp').value);
  const bracket = Number(document.getElementById('tax-bracket').value);
  const wht = div * 0.10;
  const credit = corp > 0 ? div * (corp / (100 - corp)) : 0;
  const gross = div + credit;
  const actualTax = gross * (bracket / 100);
  const netIfClaim = (div - wht) - (actualTax - (wht + credit)); // = gross - actualTax vs div - wht
  const diff = (gross - actualTax) - (div - wht); // positive => claiming credit is better

  document.getElementById('tax-out-wht').textContent = `฿${fmt(wht)}`;
  document.getElementById('tax-out-credit').textContent = `฿${fmt(credit)}`;
  document.getElementById('tax-out-gross').textContent = `฿${fmt(gross)}`;
  document.getElementById('tax-out-actual').textContent = `฿${fmt(actualTax)}`;
  document.getElementById('tax-out-diff').textContent = `${diff >= 0 ? '+' : '-'}฿${fmt(Math.abs(diff))}`;

  const verdict = document.getElementById('tax-out-verdict');
  const callout = document.getElementById('tax-callout');
  if (corp === 0) {
    verdict.textContent = 'BOI ขอเครดิตภาษีไม่ได้';
    verdict.className = 'metric-verdict warn';
    callout.textContent = 'เงินปันผลจากกิจการที่ได้สิทธิยกเว้นภาษี (BOI) มักไม่ถูกหักภาษีและนำมาขอเครดิตภาษีเพิ่มไม่ได้';
  } else if (diff > 0) {
    verdict.textContent = `คุ้มกว่า! แนะนำยื่นขอเครดิตภาษี`;
    verdict.className = 'metric-verdict';
    callout.textContent = `หากยื่นรวมรายได้ (ต้องยื่นหุ้นไทยทั้งหมดที่ได้รับปันผลในปีนั้น) คุณจะได้เงินคืน/ประหยัดกว่ายอมเสีย Final Tax 10% ประมาณ ฿${fmt(diff)}`;
  } else {
    verdict.textContent = 'เลือก Final Tax 10% คุ้มกว่า';
    verdict.className = 'metric-verdict danger';
    callout.textContent = `ฐานภาษีของคุณ (${bracket}%) สูงจนเมื่อบวกกลับเครดิตภาษีแล้วจะเสียเพิ่มกว่าเดิม ~฿${fmt(Math.abs(diff))} จึงควรปล่อยให้หัก ณ ที่จ่าย 10% จบไป`;
  }
}

function calcFX() {
  const usdRet = Number(document.getElementById('fx-ret').value);
  const buy = Math.max(1, Number(document.getElementById('fx-buy').value) || 35);
  const sell = Math.max(1, Number(document.getElementById('fx-sell').value) || 35);
  const thb = Math.max(1, Number(document.getElementById('fx-thb').value) || 100000);
  document.getElementById('fx-ret-val').textContent = `${usdRet >= 0 ? '+' : ''}${usdRet}%`;

  const usdAmt = thb / buy;
  const usdEnd = usdAmt * (1 + usdRet / 100);
  const thbEnd = usdEnd * sell;
  const thbRet = ((thbEnd / thb) - 1) * 100;
  const fxMove = ((sell / buy) - 1) * 100;
  const drag = thbRet - usdRet;

  document.getElementById('fx-out-thb-ret').textContent = `${thbRet >= 0 ? '+' : ''}${thbRet.toFixed(2)}%`;
  document.getElementById('fx-out-final').textContent = `฿${fmt(thbEnd)}`;
  document.getElementById('fx-out-move').textContent = `${fxMove >= 0 ? '+' : ''}${fxMove.toFixed(2)}%`;
  const badge = document.getElementById('fx-out-badge');
  const callout = document.getElementById('fx-callout');
  if (drag >= 0) {
    badge.textContent = `บาทอ่อนช่วยหนุน +${drag.toFixed(2)}%`;
    badge.className = 'metric-verdict';
    callout.textContent = `เงินบาทอ่อนค่าจาก ${buy} → ${sell} ช่วยขยายกำไรเมื่อแปลงกลับเป็นบาทจาก ${usdRet}% เป็น ${thbRet.toFixed(2)}%`;
  } else {
    badge.textContent = `บาทแข็งกดกำไรลง ${drag.toFixed(2)}%`;
    badge.className = 'metric-verdict danger';
    callout.textContent = `แม้หุ้นจะทำได้ ${usdRet}% ในรูปดอลลาร์ แต่ค่าเงินบาทแข็งค่าทำให้ผลตอบแทนจริงเป็นเงินบาทเหลือ ${thbRet.toFixed(2)}%`;
  }
}

function calcDR() {
  const amt = Math.max(100, Number(document.getElementById('dr-amount').value) || 50000);
  const drPct = Number(document.getElementById('dr-comm').value) || 0.35;
  const wire = Number(document.getElementById('dr-wire').value) || 0;
  const fxPct = Number(document.getElementById('dr-fx').value) || 0.45;
  document.getElementById('dr-fx-val').textContent = `${fxPct.toFixed(2)}%`;

  const drCost = amt * (drPct / 100) * 2;
  const directCost = wire * 2 + amt * (fxPct / 100) * 2;
  const diff = Math.abs(directCost - drCost);
  const drWins = drCost <= directCost;

  document.getElementById('dr-out-dr-cost').textContent = `฿${fmt(drCost)}`;
  document.getElementById('dr-out-direct-cost').textContent = `฿${fmt(directCost)}`;
  document.getElementById('dr-out-winner').textContent = drWins ? 'DR ไทยคุ้มกว่า' : 'ซื้อหุ้นนอกตรงคุ้มกว่า';
  document.getElementById('dr-out-save').textContent = `ประหยัดต้นทุน ~฿${fmt(diff)}`;
  document.getElementById('dr-callout').textContent = drWins
    ? 'สำหรับเงินลงทุนขนาดนี้ DR ช่วยประหยัดค่าโอนข้ามประเทศได้ชัด แถมใช้บัญชีไทยเดิมได้เลย (อย่าลืมเช็กไม่ให้ซื้อมี Premium สูงเกินจริง)'
    : 'เงินลงทุนก้อนใหญ่พอที่จะเฉลี่ยค่าโอนคงที่ได้คุ้มกว่า การซื้อหุ้นนอกตรงจะลดต้นทุนเปอร์เซ็นต์รวมและได้สภาพคล่องหุ้นแม่เต็มที่';
}

function runAllCalcs() {
  calcPE();
  calcLiq();
  calcPos();
  calcDCA();
  calcFDV();
  calcTax();
  calcFX();
  calcDR();
}

// ==================== CREATOR STUDIO & SCRIPT COACH ====================
const HOOKS = {
  mistake: 'มือใหม่ลงทุนพลาดเรื่องนี้กันเยอะมากครับ! วันนี้สรุปให้ฟังแบบไม่งงใน 60 วินาที',
  fast: 'สรุปศัพท์ลงทุนที่ต้องรู้ก่อนเสียเงินจริง! พร้อมวิธีใช้และกับดักที่ห้ามพลาด',
  story: 'ถ้าวันนี้เพื่อนทักมาถามคุณว่าศัพท์พวกนี้แปลว่าอะไร อธิบายตามนี้ได้เลยครับ',
};

function buildStudioScript(targetSec = null) {
  const hookKey = document.getElementById('studio-hook-select').value;
  const hook = HOOKS[hookKey] || HOOKS.mistake;
  const items = state.studioQueue.map((id) => TERM_MAP[id]).filter(Boolean);
  if (!items.length) return 'ยังไม่มีคำศัพท์ในคิวครับ — ไปกดปุ่ม "+" ที่การ์ดคำศัพท์ หรือกดปุ่ม "สุ่มจัดชุด 3 คำ" ด้านบนได้เลย!';

  const useItems = targetSec === 30 ? items.slice(0, 1) : targetSec === 45 ? items.slice(0, 2) : items;
  const body = useItems
    .map((t, i) => {
      if (targetSec === 30) return `${t.term} (${t.reading}): ${t.script}`;
      return `${i + 1}. ${t.term} (อ่านว่า ${t.reading})\n${t.script}\nกับดักที่ต้องระวัง: ${t.trap}`;
    })
    .join('\n\n');
  const cta = targetSec === 30 ? '\n\nเซฟไว้ดูซ้ำได้เลยครับ!' : '\n\nใครอยากให้สรุปศัพท์สายไหนต่อ คอมเมนต์มาบอกได้เลยครับ และอย่าลืมเซฟคลิปนี้ไว้ทบทวน!';
  return `${hook}\n\n${body}${cta}`;
}

function analyzeScriptCoach(text) {
  const len = text.trim().length;
  const estSec = Math.max(0, Math.round(len / 13.5)); // avg Thai spoken cadence
  document.getElementById('studio-duration-est').textContent = `~${estSec} วินาที (${len} ตัวอักษร)`;

  const checks = [
    { label: 'Hook เปิดคลิป', ok: /พลาด|ต้องรู้|ถามคุณ|สรุป|ห้าม/.test(text) },
    { label: 'เนื้อหา/คำอ่าน', ok: /อ่านว่า|\(/.test(text) && len > 80 },
    { label: 'กับดักเตือนใจ', ok: /กับดัก|ระวัง|พลาด|เสี่ยง/.test(text) },
    { label: 'CTA ปิดท้าย', ok: /เซฟ|คอมเมนต์|กดติดตาม|ทบทวน/.test(text) },
  ];
  const score = checks.filter((c) => c.ok).length;
  document.getElementById('coach-score-chip').textContent = `${score}/4 องค์ประกอบ`;
  document.getElementById('coach-checklist').innerHTML = checks
    .map((c) => `<span class="coach-pill ${c.ok ? 'ok' : ''}">${c.ok ? '✓' : '○'} ${c.label}</span>`)
    .join('');
}

function renderStudio() {
  const list = document.getElementById('studio-queue-list');
  const items = state.studioQueue.map((id) => TERM_MAP[id]).filter(Boolean);
  document.getElementById('studio-count').textContent = items.length;

  if (!items.length) {
    list.innerHTML = '<p class="history-empty">ยังไม่มีคำในคิว กดปุ่ม "+" ในหน้าคลังศัพท์เพื่อเพิ่ม หรือกด "สุ่มจัดชุด 3 คำ"</p>';
  } else {
    list.innerHTML = items
      .map(
        (t, idx) => `
        <div class="queue-item">
          <div><strong>${idx + 1}. ${escapeHtml(t.term)}</strong><span>${escapeHtml(t.category)} · ${escapeHtml(t.reading)}</span></div>
          <div class="queue-actions">
            <button type="button" class="mini-icon-btn" data-qact="up" data-idx="${idx}" title="เลื่อนขึ้น">↑</button>
            <button type="button" class="mini-icon-btn" data-qact="down" data-idx="${idx}" title="เลื่อนลง">↓</button>
            <button type="button" class="mini-icon-btn" data-qact="del" data-id="${t.id}" title="ลบออก">✕</button>
          </div>
        </div>
      `
      )
      .join('');
    list.querySelectorAll('[data-qact]').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.qact === 'del') state.studioQueue = state.studioQueue.filter((x) => x !== b.dataset.id);
        else {
          const i = Number(b.dataset.idx);
          const swap = b.dataset.qact === 'up' ? i - 1 : i + 1;
          if (swap >= 0 && swap < state.studioQueue.length) [state.studioQueue[i], state.studioQueue[swap]] = [state.studioQueue[swap], state.studioQueue[i]];
        }
        saveState();
        renderHeaderStats();
        renderStudio();
        renderGlossary();
      };
    });
  }
  const script = buildStudioScript();
  document.getElementById('studio-script-output').value = script;
  analyzeScriptCoach(script);
}

// ==================== TELEPROMPTER ====================
let tpRunning = false, tpRaf = null, tpSeconds = 0, tpTimerId = null;
function openTeleprompter(text) {
  const modal = document.getElementById('teleprompter-modal');
  document.getElementById('tp-content').textContent = text;
  modal.classList.remove('hidden');
  document.getElementById('tp-viewport').scrollTop = 0;
  tpSeconds = 0;
  updateTpTimer();
  stopTeleprompter();
}
function updateTpTimer() {
  document.getElementById('tp-timer').textContent = `${String(Math.floor(tpSeconds / 60)).padStart(2, '0')}:${String(tpSeconds % 60).padStart(2, '0')}`;
}
function startTeleprompter() {
  if (tpRunning) return;
  tpRunning = true;
  document.getElementById('tp-play-btn').textContent = 'หยุดชั่วคราว';
  const vp = document.getElementById('tp-viewport');
  const step = () => {
    if (!tpRunning) return;
    vp.scrollTop += Number(document.getElementById('tp-speed').value) * 0.42;
    tpRaf = requestAnimationFrame(step);
  };
  tpRaf = requestAnimationFrame(step);
  tpTimerId = setInterval(() => {
    tpSeconds += 1;
    updateTpTimer();
  }, 1000);
}
function stopTeleprompter() {
  tpRunning = false;
  document.getElementById('tp-play-btn').textContent = 'เล่น';
  cancelAnimationFrame(tpRaf);
  clearInterval(tpTimerId);
}

// ==================== MODALS ====================
function openTermModal(id) {
  const term = TERM_MAP[id];
  if (!term) return;
  const cat = CAT_MAP[term.category];
  const catEl = document.getElementById('tm-cat');
  catEl.className = `cat-chip ${catClass(term.category)}`;
  catEl.textContent = `${cat?.emoji || ''} ${term.category} · ${term.level}`;
  document.getElementById('term-modal-title').textContent = term.term;
  document.getElementById('tm-sub').textContent = `${term.full} · อ่านว่า "${term.reading}"`;

  const body = document.getElementById('tm-body');
  body.innerHTML = `
    <p class="tc-meaning">${escapeHtml(term.meaning)}</p>
    <div class="tc-formula"><strong>สูตร / วิธีดูเร็วๆ:</strong> ${escapeHtml(term.formula)}</div>
    <div class="tc-formula"><strong>ตัวอย่างตัวเลขจริง:</strong> ${escapeHtml(term.example)}</div>
    <div class="tc-script">
      <div class="tc-script-head"><span>สคริปต์แนะนำหน้ากล้อง</span><button type="button" class="link-btn" id="tm-copy-script">คัดลอก</button></div>
      <p>“${escapeHtml(term.script)}”</p>
    </div>
    <div class="tc-trap"><strong>กับดักที่ต้องระวัง:</strong> ${escapeHtml(term.trap)}</div>
    <div class="field-group">
      <label for="tm-note-input">โน้ตส่วนตัว / สคริปต์ฉบับของคุณเอง</label>
      <textarea id="tm-note-input" class="script-textarea" rows="3" placeholder="เช่น ยกตัวอย่างหุ้นที่กำลังสนใจ หรือมุมเล่าสไตล์ตัวเอง...">${escapeHtml(state.notes[id] || '')}</textarea>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button type="button" class="btn btn-primary btn-sm" id="tm-save-note">บันทึกโน้ต</button>
      <button type="button" class="btn btn-outline btn-sm" id="tm-postcard">สร้างรูปการ์ด PNG</button>
      <button type="button" class="btn btn-outline btn-sm" id="tm-speak">ฟังเสียงอ่าน</button>
      <button type="button" class="btn btn-outline btn-sm" id="tm-prompter">Teleprompter</button>
      <button type="button" class="btn btn-outline btn-sm" id="tm-queue">${state.studioQueue.includes(id) ? 'นำออกจากสตูดิโอ' : '+ สตูดิโอ'}</button>
    </div>
  `;
  body.querySelector('#tm-copy-script').onclick = () => copyText(term.script, 'คัดลอกสคริปต์แล้ว!');
  body.querySelector('#tm-postcard').onclick = () => {
    document.getElementById('term-modal').classList.add('hidden');
    openTermPostCard(term);
  };
  body.querySelector('#tm-speak').onclick = () => speakText(term.term, 'en-US');
  body.querySelector('#tm-prompter').onclick = () => {
    document.getElementById('term-modal').classList.add('hidden');
    openTeleprompter(`${term.term} (${term.reading})\n\n${body.querySelector('#tm-note-input').value.trim() || term.script}\n\nระวังกับดัก:\n${term.trap}`);
  };
  body.querySelector('#tm-queue').onclick = () => {
    toggleStudioQueue(id);
    openTermModal(id);
  };
  body.querySelector('#tm-save-note').onclick = () => {
    const val = body.querySelector('#tm-note-input').value.trim();
    if (val) state.notes[id] = val;
    else delete state.notes[id];
    saveState();
    renderGlossary();
    showToast('บันทึกโน้ตส่วนตัวแล้ว!');
  };
  document.getElementById('term-modal').classList.remove('hidden');
}

function openProfileModal() {
  const lv = getLevelInfo(state.xp);
  document.getElementById('pm-title').textContent = `Lv.${lv.level} ${lv.title} · ${state.xp.toLocaleString()} XP`;
  document.getElementById('pm-badges-grid').innerHTML = BADGES.map((b) => {
    const unlocked = b.check(state);
    return `<div class="badge-item ${unlocked ? 'unlocked' : ''}"><strong>${unlocked ? '🏆' : '🔒'} ${escapeHtml(b.title)}</strong><span>${escapeHtml(b.desc)}</span></div>`;
  }).join('');
  updateCloudUi();
  document.getElementById('profile-modal').classList.remove('hidden');
}

function openCmdPalette() {
  const modal = document.getElementById('cmd-modal');
  const input = document.getElementById('cmd-input');
  modal.classList.remove('hidden');
  input.value = '';
  renderCmdResults('');
  setTimeout(() => input.focus(), 40);
}

function renderCmdResults(query) {
  const q = query.trim().toLowerCase();
  const matches = TERMS.filter((t) => !q || `${t.term} ${t.full} ${t.reading} ${t.meaning} ${(t.tags || []).join(' ')}`.toLowerCase().includes(q)).slice(0, 12);
  const wrap = document.getElementById('cmd-results');
  wrap.innerHTML = matches.length
    ? matches.map((t) => `<button type="button" class="cmd-item" data-id="${t.id}"><div><strong>${escapeHtml(t.term)} <span style="font-weight:500;">(${escapeHtml(t.reading)})</span></strong><span>${escapeHtml(t.meaning.slice(0, 72))}...</span></div><span class="cat-chip ${catClass(t.category)}">${escapeHtml(CAT_MAP[t.category]?.shortLabel || '')}</span></button>`).join('')
    : '<p class="history-empty" style="padding:14px;">ไม่พบคำศัพท์ที่ค้นหา</p>';
  wrap.querySelectorAll('.cmd-item').forEach((btn) => {
    btn.onclick = () => {
      document.getElementById('cmd-modal').classList.add('hidden');
      openTermModal(btn.dataset.id);
    };
  });
}

// ==================== BACKUP ====================
function exportBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `stockspeak-pro-backup-${todayStr()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('ดาวน์โหลดไฟล์สำรองข้อมูลแล้ว');
}
function importBackup(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      if (!data || !Array.isArray(data.mastered)) throw new Error('invalid');
      state = { ...structuredClone(DEFAULT_STATE), ...data };
      saveState();
      renderHeaderStats();
      renderGlossary();
      renderProfileCard();
      renderQuizHistory();
      renderStudio();
      renderCases();
      openProfileModal();
      showToast('นำเข้าข้อมูลสำรองสำเร็จ!');
    } catch {
      showToast('ไฟล์สำรองไม่ถูกต้อง');
    }
  };
  reader.readAsText(file);
}

// ==================== EVENTS ====================
function bindEvents() {
  document.querySelectorAll('.nav-btn').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
  document.getElementById('brand-home').addEventListener('click', (e) => {
    e.preventDefault();
    switchTab('glossary');
  });

  document.getElementById('hero-start-quiz-btn').onclick = () => switchTab('quiz');
  document.getElementById('hero-open-cases-btn').onclick = () => switchTab('cases');
  document.getElementById('hero-open-studio-btn').onclick = () => switchTab('studio');

  document.getElementById('theme-toggle-btn').onclick = toggleTheme;
  document.getElementById('cmd-open-btn').onclick = openCmdPalette;
  document.getElementById('auth-btn').onclick = () => (getAuthUser() ? openProfileModal() : handleSignInClick());
  document.getElementById('lb-signin-btn').onclick = () => (getAuthUser() ? scheduleCloudSync() : handleSignInClick());
  document.getElementById('pm-signin-btn').onclick = handleSignInClick;
  document.getElementById('pm-sync-now-btn').onclick = async () => {
    const user = getAuthUser();
    if (!user) return;
    try {
      await saveCloudProfile(user, state, getLevelInfo(state.xp).level);
      showToast('ซิงก์ข้อมูลขึ้นคลาวด์สำเร็จ!');
    } catch {
      showToast('ซิงก์ไม่สำเร็จ กรุณาลองอีกครั้ง');
    }
  };
  document.getElementById('pm-signout-btn').onclick = async () => {
    await signOutCloud();
    updateCloudUi();
    renderLeaderboard();
    showToast('ออกจากระบบเรียบร้อยแล้ว');
  };

  ['header-level-pill', 'header-mastered-pill', 'open-backup-btn', 'open-achievements-btn', 'view-all-badges-btn'].forEach((id) => {
    document.getElementById(id).onclick = openProfileModal;
  });

  // Glossary filters
  document.getElementById('glossary-search').addEventListener('input', (e) => {
    glossaryFilter.search = e.target.value;
    renderGlossary();
  });
  document.getElementById('glossary-status-filter').addEventListener('change', (e) => {
    glossaryFilter.status = e.target.value;
    renderGlossary();
  });
  document.getElementById('glossary-level-filter').addEventListener('change', (e) => {
    glossaryFilter.level = e.target.value;
    renderGlossary();
  });
  const resetFilters = () => {
    glossaryFilter = { search: '', category: 'all', status: 'all', level: 'all' };
    document.getElementById('glossary-search').value = '';
    document.getElementById('glossary-status-filter').value = 'all';
    document.getElementById('glossary-level-filter').value = 'all';
    renderCategoryPills();
    renderGlossary();
  };
  document.getElementById('clear-filters-btn').onclick = resetFilters;
  document.getElementById('empty-reset-filter-btn').onclick = resetFilters;

  document.getElementById('reset-progress-btn').onclick = () => {
    if (!confirm('ต้องการรีเซ็ตสถิติคำที่จำได้ XP และประวัติการสอบทั้งหมดใช่ไหม?')) return;
    state = structuredClone(DEFAULT_STATE);
    saveState();
    renderHeaderStats();
    renderGlossary();
    renderProfileCard();
    renderQuizHistory();
    renderStudio();
    renderCases();
    showToast('รีเซ็ตสถิติทั้งหมดเรียบร้อยแล้ว');
  };

  // Flashcards
  document.getElementById('flash-filter').onchange = () => buildFlashDeck(false);
  document.getElementById('flash-shuffle-btn').onclick = () => {
    buildFlashDeck(true);
    showToast('สลับลำดับการ์ดแล้ว');
  };
  document.getElementById('flash-direction-btn').onclick = () => {
    state.flashDirection = state.flashDirection === 'term-first' ? 'meaning-first' : 'term-first';
    saveState();
    flashFlipped = false;
    renderFlashcard();
  };
  document.getElementById('flashcard-inner').addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    flipFlashcard();
  });
  document.getElementById('fc-speak-btn').onclick = (e) => {
    e.stopPropagation();
    const t = flashDeck[flashIndex];
    if (t) speakText(t.term, 'en-US');
  };
  document.getElementById('fc-post-card-btn').onclick = (e) => {
    e.stopPropagation();
    const t = flashDeck[flashIndex];
    if (t) openTermPostCard(t);
  };
  document.getElementById('fc-copy-script-btn').onclick = (e) => {
    e.stopPropagation();
    const t = flashDeck[flashIndex];
    if (t) copyText(t.script, 'คัดลอกสคริปต์แล้ว!');
  };
  document.getElementById('fc-prev-btn').onclick = () => moveFlashcard(-1);
  document.getElementById('fc-next-btn').onclick = () => moveFlashcard(1);
  document.getElementById('fc-need-review-btn').onclick = () => gradeFlashcard(false);
  document.getElementById('fc-mastered-btn').onclick = () => gradeFlashcard(true);
  document.getElementById('fc-empty-all-btn').onclick = () => {
    document.getElementById('flash-filter').value = 'all';
    buildFlashDeck(false);
  };

  // Quiz
  document.querySelectorAll('#quiz-mode-grid .mode-card').forEach((card) => {
    card.addEventListener('click', () => {
      selectedQuizMode = card.dataset.mode;
      document.querySelectorAll('#quiz-mode-grid .mode-card').forEach((c) => c.classList.remove('active'));
      card.classList.add('active');
    });
  });
  document.getElementById('start-quiz-btn').onclick = () => startQuiz();
  document.getElementById('quiz-next-btn').onclick = () => (quizSession.index === quizSession.questions.length - 1 ? finishQuiz() : ((quizSession.index += 1), renderQuizQuestion()));
  document.getElementById('quiz-quit-btn').onclick = () => {
    document.getElementById('quiz-active').classList.add('hidden');
    document.getElementById('quiz-setup').classList.remove('hidden');
  };
  document.getElementById('result-retry-btn').onclick = () => startQuiz();
  document.getElementById('result-back-btn').onclick = () => {
    document.getElementById('quiz-result').classList.add('hidden');
    document.getElementById('quiz-setup').classList.remove('hidden');
  };

  // Lab tabs + inputs
  document.querySelectorAll('#lab-tabs .lab-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const id = tab.dataset.calc;
      document.querySelectorAll('#lab-tabs .lab-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      document.querySelectorAll('.calc-panel').forEach((p) => p.classList.toggle('hidden', p.id !== `calc-${id}`));
      markCalcUsed(id);
    });
  });
  ['pe-price', 'pe-eps', 'pe-growth', 'pe-bond'].forEach((id) => document.getElementById(id).addEventListener('input', calcPE));
  ['liq-margin', 'liq-entry', 'liq-lev'].forEach((id) => document.getElementById(id).addEventListener('input', calcLiq));
  document.querySelectorAll('#liq-side-group .seg-btn').forEach((b) => {
    b.addEventListener('click', () => {
      liqSide = b.dataset.side;
      document.querySelectorAll('#liq-side-group .seg-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      calcLiq();
    });
  });
  ['pos-capital', 'pos-risk', 'pos-entry', 'pos-sl', 'pos-tp'].forEach((id) => document.getElementById(id).addEventListener('input', calcPos));
  ['dca-init', 'dca-monthly', 'dca-rate', 'dca-years'].forEach((id) => document.getElementById(id).addEventListener('input', calcDCA));
  ['fdv-price', 'fdv-circ', 'fdv-max'].forEach((id) => document.getElementById(id).addEventListener('input', calcFDV));
  ['tax-div', 'tax-corp', 'tax-bracket'].forEach((id) => document.getElementById(id).addEventListener('input', calcTax));
  ['fx-ret', 'fx-buy', 'fx-sell', 'fx-thb'].forEach((id) => document.getElementById(id).addEventListener('input', calcFX));
  ['dr-amount', 'dr-comm', 'dr-wire', 'dr-fx'].forEach((id) => document.getElementById(id).addEventListener('input', calcDR));

  // Studio + Script Coach
  document.getElementById('studio-hook-select').onchange = () => {
    const val = buildStudioScript();
    document.getElementById('studio-script-output').value = val;
    analyzeScriptCoach(val);
  };
  document.getElementById('studio-script-output').addEventListener('input', (e) => analyzeScriptCoach(e.target.value));
  document.querySelectorAll('[data-pace]').forEach((b) => {
    b.onclick = () => {
      const val = buildStudioScript(Number(b.dataset.pace));
      document.getElementById('studio-script-output').value = val;
      analyzeScriptCoach(val);
      showToast(`ปรับสคริปต์เป็นสไตล์ ${b.dataset.pace} วินาทีแล้ว!`);
    };
  });
  document.getElementById('studio-autofill-btn').onclick = () => {
    state.studioQueue = TERMS.slice().sort(() => Math.random() - 0.5).slice(0, 3).map((t) => t.id);
    saveState();
    renderHeaderStats();
    renderStudio();
    renderGlossary();
    showToast('สุ่มจัดชุดสคริปต์ 3 คำให้แล้ว!');
  };
  document.getElementById('studio-quiz-queue-btn').onclick = () => {
    const ids = QUIZZES.filter((q) => state.studioQueue.includes(q.termId)).map((q) => q.id);
    if (!ids.length) {
      showToast('ยังไม่มีคำในคิวที่เชื่อมกับข้อสอบ ลองสุ่มจัดชุด 3 คำก่อนนะ');
      return;
    }
    switchTab('quiz');
    startQuiz(ids, `ควิซจากสตูดิโอ (${ids.length} ข้อ)`);
  };
  document.getElementById('studio-clear-btn').onclick = () => {
    state.studioQueue = [];
    saveState();
    renderHeaderStats();
    renderStudio();
    renderGlossary();
  };
  document.getElementById('studio-copy-btn').onclick = () => copyText(document.getElementById('studio-script-output').value, 'คัดลอกสคริปต์ทั้งหมดแล้ว!');
  document.getElementById('studio-post-card-btn').onclick = () => {
    const first = TERM_MAP[state.studioQueue[0]] || TERMS[0];
    openTermPostCard(first);
  };
  document.getElementById('studio-speak-btn').onclick = () => speakText(document.getElementById('studio-script-output').value, 'th-TH');
  document.getElementById('studio-launch-prompter-btn').onclick = () => openTeleprompter(document.getElementById('studio-script-output').value);

  // Teleprompter
  document.getElementById('tp-play-btn').onclick = () => (tpRunning ? stopTeleprompter() : startTeleprompter());
  document.getElementById('tp-fontsize').oninput = (e) => { document.getElementById('tp-content').style.fontSize = `${e.target.value}px`; };
  document.getElementById('tp-mirror-btn').onclick = () => document.getElementById('tp-content').classList.toggle('mirrored');
  document.getElementById('tp-reset-btn').onclick = () => {
    stopTeleprompter();
    document.getElementById('tp-viewport').scrollTop = 0;
    tpSeconds = 0;
    updateTpTimer();
  };
  document.getElementById('tp-close-btn').onclick = () => {
    stopTeleprompter();
    document.getElementById('teleprompter-modal').classList.add('hidden');
  };

  // Poker Card & A4 Print Deck Studio controls
  document.getElementById('open-deck-print-btn').onclick = () => {
    a4Page = 0;
    openPostCardModal(termToCardPayload(TERMS[0]), 'a4');
  };
  document.querySelectorAll('.pc-mode-tab').forEach((btn) => {
    btn.addEventListener('click', () => setPostCardMode(btn.dataset.pcmode));
  });
  ['pc-ratio-select', 'pc-side-select', 'pc-theme-select', 'pc-opt-guides', 'pc-opt-number', 'pc-opt-reading'].forEach((id) => {
    document.getElementById(id).addEventListener('change', redrawPostCard);
  });
  document.getElementById('pc-download-btn').onclick = () => {
    const ratio = document.getElementById('pc-ratio-select').value;
    const side = document.getElementById('pc-side-select').value;
    const base = side === 'back' ? 'back' : (activePostCardPayload?.title || 'card').replace(/[^a-zA-Z0-9ก-๙_-]+/g, '-').slice(0, 28);
    const num = activePostCardPayload?.cardNumber ? `${String(activePostCardPayload.cardNumber).padStart(2, '0')}-` : '';
    const suffix = ratio === 'poker-bleed' ? '69x94mm-bleed' : ratio === 'poker' ? '63x88mm' : ratio.replace(':', 'x');
    downloadCanvasPng(document.getElementById('pc-canvas'), `stockspeak-${side === 'back' ? 'deck-' : num}${base}-${suffix}.png`);
    showToast('ดาวน์โหลดการ์ด PNG ความละเอียด 300 DPI แล้ว!');
  };

  ['a4-deck-select', 'a4-side-select', 'a4-theme-select', 'a4-mirror-check', 'a4-bonus-check'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => {
      if (id === 'a4-deck-select' || id === 'a4-bonus-check') a4Page = 0;
      if (id === 'a4-side-select' && document.getElementById(id).value === 'back') {
        document.getElementById('a4-mirror-check').checked = true;
      }
      redrawA4Sheet();
    });
  });
  document.getElementById('a4-prev-page').onclick = () => { a4Page -= 1; redrawA4Sheet(); };
  document.getElementById('a4-next-page').onclick = () => { a4Page += 1; redrawA4Sheet(); };
  document.getElementById('a4-download-btn').onclick = () => {
    const side = document.getElementById('a4-side-select').value;
    const deck = document.getElementById('a4-deck-select').value.replace(/[^a-zA-Z0-9ก-๙_-]+/g, '-').slice(0, 20);
    downloadCanvasPng(document.getElementById('pc-a4-canvas'), `stockspeak-A4-${deck}-${side}-p${a4Page + 1}.png`);
    showToast('ดาวน์โหลดแผ่นรวม A4 (300 DPI) แล้ว!');
  };
  document.getElementById('a4-print-btn').onclick = () => {
    const ok = printA4Canvas(document.getElementById('pc-a4-canvas'), `StockSpeak Pro A4 — แผ่น ${a4Page + 1}`);
    if (!ok) showToast('เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณากดดาวน์โหลดแผ่น A4 PNG แทน');
  };
  document.getElementById('a4-print-all-btn').onclick = printAllDeckPages;
  document.getElementById('zip-cards-btn').onclick = () => runZipExport('cards');
  document.getElementById('zip-a4-btn').onclick = () => runZipExport('a4');

  ['box-title', 'box-price', 'box-subtitle', 'box-edition', 'box-count'].forEach((id) => {
    document.getElementById(id).addEventListener('input', redrawTuckBox);
  });
  ['box-theme-select', 'box-gsm', 'box-guides-check'].forEach((id) => {
    document.getElementById(id).addEventListener('change', redrawTuckBox);
  });
  document.getElementById('box-download-btn').onclick = () => {
    const count = Number(document.getElementById('box-count').value) || 65;
    downloadCanvasPng(document.getElementById('pc-box-canvas'), `stockspeak-tuckbox-dieline-${count}cards.png`);
    showToast('ดาวน์โหลดแบบกล่อง Dieline PNG แล้ว!');
  };

  // Close modals
  document.getElementById('tm-close-btn').onclick = () => document.getElementById('term-modal').classList.add('hidden');
  document.getElementById('pc-close-btn').onclick = () => document.getElementById('postcard-modal').classList.add('hidden');
  document.getElementById('cm-close-btn').onclick = () => document.getElementById('case-modal').classList.add('hidden');
  document.getElementById('cmd-close-btn').onclick = () => document.getElementById('cmd-modal').classList.add('hidden');
  document.getElementById('pm-close-btn').onclick = () => document.getElementById('profile-modal').classList.add('hidden');
  document.querySelectorAll('.modal-backdrop').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) m.classList.add('hidden'); }));
  document.getElementById('cmd-input').addEventListener('input', (e) => renderCmdResults(e.target.value));

  // Backup
  document.getElementById('export-json-btn').onclick = exportBackup;
  document.getElementById('import-json-input').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) importBackup(file);
    e.target.value = '';
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCmdPalette();
      return;
    }
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
      stopTeleprompter();
      document.getElementById('teleprompter-modal').classList.add('hidden');
      return;
    }
    if (isTyping) return;
    if (e.key === '/' && activeTab === 'glossary') {
      e.preventDefault();
      document.getElementById('glossary-search').focus();
      return;
    }
    if (activeTab === 'flashcards') {
      if (e.code === 'Space') { e.preventDefault(); flipFlashcard(); }
      else if (e.key === 'ArrowRight') moveFlashcard(1);
      else if (e.key === 'ArrowLeft') moveFlashcard(-1);
      else if (e.key === '1') gradeFlashcard(false);
      else if (e.key === '2') gradeFlashcard(true);
      else if (e.key.toLowerCase() === 'a') { const t = flashDeck[flashIndex]; if (t) speakText(t.term, 'en-US'); }
    }
  });
}

// ==================== INIT ====================
renderHeaderStats();
renderWordOfDay();
renderCategoryPills();
renderGlossary();
renderCases();
renderProfileCard();
renderQuizHistory();
renderLeaderboard();
updateWrongCountLabel();
runAllCalcs();
bindEvents();

// Initialize optional Firebase cloud sync (gracefully degrades if standalone/offline)
initCloudSync({
  onStatus: () => updateCloudUi(),
  onAuthChange: async (user) => {
    updateCloudUi();
    renderLeaderboard();
    if (user) {
      try {
        const cloud = await loadCloudProfile(user.uid);
        state = mergeStates(state, cloud);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        renderHeaderStats();
        renderGlossary();
        renderCases();
        renderProfileCard();
        renderQuizHistory();
        await saveCloudProfile(user, state, getLevelInfo(state.xp).level);
        updateCloudUi();
        showToast('ซิงก์ข้อมูลข้ามเครื่องเรียบร้อย!');
      } catch {
        showToast('โหลดข้อมูลคลาวด์ไม่สำเร็จ ใช้ข้อมูลในเครื่องไปก่อน');
      }
    }
  },
  onLeaderboardUpdate: (rows) => {
    leaderboardRows = rows || [];
    renderLeaderboard();
  },
});
