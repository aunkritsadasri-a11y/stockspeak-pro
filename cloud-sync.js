// Cloud Sync module using Firebase Web SDK v11 via ESM CDN.
// Gracefully degrades to local-only mode when offline or in standalone preview without config.

const FB_VER = '11.1.0';

let fbApp = null;
let fbAuth = null;
let fbDb = null;
let fbMod = null;
let currentUser = null;
let unsubLeaderboard = null;
let syncAvailable = false;
let embeddedAuthFallback = false;

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

function serializeFirestoreError(error, operationType, path) {
  const u = fbAuth?.currentUser || null;
  return JSON.stringify({
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid || null,
      email: u?.email || null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId || null,
      providerInfo: (u?.providerData || []).map((p) => ({ providerId: p.providerId, email: p.email })),
    },
  });
}

function handleFirestoreError(error, operationType, path) {
  const info = serializeFirestoreError(error, operationType, path);
  console.error('Firestore Error:', info);
  return new Error(info);
}

export function isEmbeddedIframe() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function getAuthUser() {
  return currentUser;
}

export function isSyncAvailable() {
  return syncAvailable;
}

export async function initCloudSync({ onAuthChange, onLeaderboardUpdate, onStatus }) {
  try {
    if (window.location.protocol === 'file:') {
      onStatus?.({ available: false, reason: 'standalone' });
      return false;
    }

    const res = await fetch('./firebase-applet-config.json', { cache: 'no-cache' });
    if (!res.ok) {
      onStatus?.({ available: false, reason: 'no-config' });
      return false;
    }
    const config = await res.json();
    if (!config?.apiKey || !config?.projectId || !config?.firestoreDatabaseId) {
      onStatus?.({ available: false, reason: 'incomplete-config' });
      return false;
    }

    const [appMod, authMod, fsMod] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-firestore.js`),
    ]);

    fbMod = { ...appMod, ...authMod, ...fsMod };
    fbApp = appMod.initializeApp(config);
    fbAuth = authMod.getAuth(fbApp);
    fbDb = fsMod.getFirestore(fbApp, config.firestoreDatabaseId);
    syncAvailable = true;
    onStatus?.({ available: true });

    authMod.onAuthStateChanged(fbAuth, (user) => {
      currentUser = user;
      if (unsubLeaderboard) {
        unsubLeaderboard();
        unsubLeaderboard = null;
      }
      onAuthChange?.(user);
      if (user) {
        // Attach leaderboard listener ONLY when authenticated
        try {
          const q = fsMod.query(
            fsMod.collection(fbDb, 'leaderboard'),
            fsMod.orderBy('xp', 'desc'),
            fsMod.limit(20)
          );
          unsubLeaderboard = fsMod.onSnapshot(
            q,
            (snap) => {
              const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
              onLeaderboardUpdate?.(rows);
            },
            (err) => {
              handleFirestoreError(err, OperationType.LIST, 'leaderboard');
              onLeaderboardUpdate?.([]);
            }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'leaderboard');
        }
      } else {
        onLeaderboardUpdate?.([]);
      }
    });

    return true;
  } catch (err) {
    console.warn('Cloud sync unavailable, running in local mode:', err?.message || err);
    syncAvailable = false;
    onStatus?.({ available: false, reason: 'offline' });
    return false;
  }
}

export async function signInWithGoogle() {
  if (!syncAvailable || !fbAuth || !fbMod) {
    return { ok: false, error: 'unavailable' };
  }
  // Firebase Auth authorizes localhost, not 127.0.0.1
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
    window.location.replace(url.toString());
    return { ok: false, error: 'redirecting-localhost' };
  }
  try {
    const provider = new fbMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await fbMod.signInWithPopup(fbAuth, provider);
    embeddedAuthFallback = false;
    return { ok: true, user: cred.user };
  } catch (err) {
    const code = err?.code || '';
    if (
      isEmbeddedIframe() ||
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/unauthorized-domain'
    ) {
      embeddedAuthFallback = true;
      return { ok: false, error: code || 'popup-error', openExternal: true, standaloneUrl: url.toString() };
    }
    return { ok: false, error: code || err?.message || 'sign-in-failed' };
  }
}

export function shouldShowExternalSignIn() {
  return embeddedAuthFallback || isEmbeddedIframe();
}

export async function signOutCloud() {
  if (fbAuth && fbMod) {
    await fbMod.signOut(fbAuth);
  }
}

export async function loadCloudProfile(uid) {
  if (!syncAvailable || !fbDb || !fbMod || !uid) return null;
  const path = `profiles/${uid}`;
  try {
    const ref = fbMod.doc(fbDb, 'profiles', uid);
    const snap = await fbMod.getDoc(ref);
    return snap.exists() ? snap.data() : null;
  } catch (err) {
    throw handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveCloudProfile(user, localState) {
  if (!syncAvailable || !fbDb || !fbMod || !user?.uid) return false;
  const uid = user.uid;
  const rawName = String(user.displayName || 'นักลงทุน StockSpeak').replace(/[\r\n]+/g, ' ').trim().slice(0, 40);
  const safeName = rawName.length > 0 ? rawName : 'นักลงทุน StockSpeak';
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const safeDate = (v) => (typeof v === 'string' && dateRe.test(v) ? v : '');
  const nowMs = Date.now();
  const safeXp = Math.max(0, Math.min(100000, Math.round(Number(localState.xp) || 0)));
  const safeLevel = safeXp >= 2000 ? 6 : safeXp >= 1400 ? 5 : safeXp >= 900 ? 4 : safeXp >= 500 ? 3 : safeXp >= 200 ? 2 : 1;
  const safeStreak = Math.max(0, Math.min(3650, Math.round(Number(localState.streak) || 1)));
  const safeMastered = Array.isArray(localState.mastered)
    ? Array.from(new Set(localState.mastered.filter((x) => typeof x === 'string').map((x) => x.slice(0, 40)))).slice(0, 60)
    : [];
  const safeFlashDir = localState.flashDirection === 'meaning-first' ? 'meaning-first' : 'term-first';

  // Clamp arrays & sizes to stay strictly aligned with Firestore security rules
  const profilePayload = {
    ownerId: uid,
    mastered: safeMastered,
    bookmarks: Array.isArray(localState.bookmarks) ? localState.bookmarks.filter((x) => typeof x === 'string').map((x) => x.slice(0, 40)).slice(0, 60) : [],
    studioQueue: Array.isArray(localState.studioQueue) ? localState.studioQueue.filter((x) => typeof x === 'string').map((x) => x.slice(0, 40)).slice(0, 30) : [],
    notes: clampNotes(localState.notes),
    xp: safeXp,
    streak: safeStreak,
    lastActiveDate: safeDate(localState.lastActiveDate),
    dailyCount: Math.max(0, Math.min(500, Math.round(Number(localState.dailyCount) || 0))),
    dailyDate: safeDate(localState.dailyDate),
    wrongQuizIds: Array.isArray(localState.wrongQuizIds) ? localState.wrongQuizIds.filter((x) => typeof x === 'string').map((x) => x.slice(0, 20)).slice(0, 60) : [],
    quizHistory: Array.isArray(localState.quizHistory) ? localState.quizHistory.slice(0, 25) : [],
    pillarStats: clampPillarStats(localState.pillarStats),
    calcsUsed: Array.isArray(localState.calcsUsed) ? localState.calcsUsed.filter((x) => typeof x === 'string').map((x) => x.slice(0, 20)).slice(0, 12) : [],
    casesCompleted: Array.isArray(localState.casesCompleted) ? localState.casesCompleted.filter((x) => typeof x === 'string').map((x) => x.slice(0, 40)).slice(0, 20) : [],
    flashDirection: safeFlashDir,
    srsDue: clampSrsDue(localState.srsDue),
    updatedAt: nowMs,
  };

  const leaderboardPayload = {
    ownerId: uid,
    displayName: safeName,
    level: safeLevel,
    xp: safeXp,
    masteredCount: safeMastered.length,
    streak: safeStreak,
    updatedAt: nowMs,
  };

  try {
    await fbMod.setDoc(fbMod.doc(fbDb, 'profiles', uid), profilePayload, { merge: false });
  } catch (err) {
    throw handleFirestoreError(err, OperationType.WRITE, `profiles/${uid}`);
  }

  try {
    await fbMod.setDoc(fbMod.doc(fbDb, 'leaderboard', uid), leaderboardPayload, { merge: false });
  } catch (err) {
    throw handleFirestoreError(err, OperationType.WRITE, `leaderboard/${uid}`);
  }

  return true;
}

const VALID_PILLARS = ['หุ้นไทย & พื้นฐาน', 'หุ้นนอก & มหภาค', 'สายเทรด & กราฟ', 'คริปโต & เหรียญ'];
function clampPillarStats(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  for (const key of VALID_PILLARS) {
    const v = raw[key];
    if (v && typeof v === 'object') {
      out[key] = {
        right: Math.max(0, Math.min(10000, Math.round(Number(v.right) || 0))),
        total: Math.max(0, Math.min(10000, Math.round(Number(v.total) || 0))),
      };
    }
  }
  return out;
}

function clampSrsDue(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  for (const key of Object.keys(raw).slice(0, 60)) {
    const num = Math.round(Number(raw[key]) || 0);
    if (num > 0) out[key.slice(0, 40)] = num;
  }
  return out;
}

function clampNotes(notesObj) {
  if (!notesObj || typeof notesObj !== 'object') return {};
  const out = {};
  const keys = Object.keys(notesObj).slice(0, 60);
  for (const k of keys) {
    if (typeof notesObj[k] === 'string' && notesObj[k].trim()) {
      out[k.slice(0, 40)] = notesObj[k].trim().slice(0, 1000);
    }
  }
  return out;
}
