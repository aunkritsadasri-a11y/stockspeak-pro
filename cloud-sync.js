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

export async function saveCloudProfile(user, localState, levelNum) {
  if (!syncAvailable || !fbDb || !fbMod || !user?.uid) return false;
  const uid = user.uid;
  const safeName = String(user.displayName || 'นักลงทุน StockSpeak').trim().slice(0, 40) || 'นักลงทุน StockSpeak';

  // Clamp arrays & sizes to stay well within Firestore security rule bounds
  const profilePayload = {
    ownerId: uid,
    mastered: Array.isArray(localState.mastered) ? localState.mastered.slice(0, 60) : [],
    bookmarks: Array.isArray(localState.bookmarks) ? localState.bookmarks.slice(0, 60) : [],
    studioQueue: Array.isArray(localState.studioQueue) ? localState.studioQueue.slice(0, 30) : [],
    notes: clampNotes(localState.notes),
    xp: Math.max(0, Math.min(100000, Math.round(Number(localState.xp) || 0))),
    streak: Math.max(0, Math.min(3650, Math.round(Number(localState.streak) || 0))),
    lastActiveDate: String(localState.lastActiveDate || '').slice(0, 20),
    dailyCount: Math.max(0, Math.min(500, Math.round(Number(localState.dailyCount) || 0))),
    dailyDate: String(localState.dailyDate || '').slice(0, 20),
    wrongQuizIds: Array.isArray(localState.wrongQuizIds) ? localState.wrongQuizIds.slice(0, 60) : [],
    quizHistory: Array.isArray(localState.quizHistory) ? localState.quizHistory.slice(0, 25) : [],
    pillarStats: localState.pillarStats && typeof localState.pillarStats === 'object' ? localState.pillarStats : {},
    calcsUsed: Array.isArray(localState.calcsUsed) ? localState.calcsUsed.slice(0, 12) : [],
    casesCompleted: Array.isArray(localState.casesCompleted) ? localState.casesCompleted.slice(0, 20) : [],
    flashDirection: String(localState.flashDirection || 'term-first').slice(0, 20),
    srsDue: localState.srsDue && typeof localState.srsDue === 'object' ? localState.srsDue : {},
    updatedAt: Date.now(),
  };

  const leaderboardPayload = {
    ownerId: uid,
    displayName: safeName,
    level: Math.max(1, Math.min(6, Math.round(Number(levelNum) || 1))),
    xp: profilePayload.xp,
    masteredCount: Math.min(60, profilePayload.mastered.length),
    streak: profilePayload.streak,
    updatedAt: profilePayload.updatedAt,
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

function clampNotes(notesObj) {
  if (!notesObj || typeof notesObj !== 'object') return {};
  const out = {};
  const keys = Object.keys(notesObj).slice(0, 60);
  for (const k of keys) {
    if (typeof notesObj[k] === 'string' && notesObj[k].trim()) {
      out[k] = notesObj[k].trim().slice(0, 1000);
    }
  }
  return out;
}
