// Firebase Authentication (Google Sign-In) & Cloud Save persistence.
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map((provider) => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
  testConnection();
}

// Recursively remove undefined fields and non-finite numbers so native Firestore Maps stay valid.
export function sanitizeForFirestore(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'boolean' || typeof val === 'string') return val;
  if (Array.isArray(val)) return val.map((item) => sanitizeForFirestore(item));
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (v === undefined || typeof v === 'function' || typeof v === 'symbol') continue;
      out[k] = sanitizeForFirestore(v);
    }
    return out;
  }
  return null;
}

export function subscribeAuth(cb) {
  return onAuthStateChanged(auth, (user) => cb(user));
}

export async function signInWithGoogle() {
  const res = await signInWithPopup(auth, googleProvider);
  if (res.user) await ensureUserProfile(res.user);
  return res.user;
}

export async function logOut() {
  return signOut(auth);
}

export async function ensureUserProfile(user) {
  if (!user?.uid) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = String(user.displayName || 'Village Elder').trim().slice(0, 80) || 'Village Elder';
  const email = String(user.email || '').trim().slice(0, 120);
  const photoURL = user.photoURL ? String(user.photoURL).slice(0, 500) : '';
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload = {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      await setDoc(ref, payload);
    } else {
      const patch = {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      };
      if (photoURL) patch.photoURL = photoURL;
      await updateDoc(ref, patch);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveGameToCloud(user, slotNumber, gameState, summaryText) {
  if (!user?.uid) throw new Error('Sign in with Google first to save to the cloud.');
  const slot = Math.max(1, Math.min(3, Math.round(Number(slotNumber) || 1)));
  const slotId = `slot_${slot}`;
  const path = `users/${user.uid}/saves/${slotId}`;
  await ensureUserProfile(user);

  const cleanState = sanitizeForFirestore(gameState);
  const name = String(gameState?.name || 'M’mudzi').trim().slice(0, 40) || 'M’mudzi';
  const summary = String(summaryText || `${name} · Year ${gameState?.year || 1}`).trim().slice(0, 160);
  const biome = String(gameState?.biome || 'valley').trim().slice(0, 32) || 'valley';
  const year = Math.max(1, Math.min(9999, Math.round(Number(gameState?.year) || 1)));
  const pop = Math.max(0, Math.min(1000000, Math.round(Number(gameState?.pop) || 0)));
  const tier = Math.max(1, Math.min(3, Math.round(Number(gameState?.tier) || 1)));
  const version = Math.max(1, Math.min(100, Math.round(Number(gameState?.version) || 1)));

  const ref = doc(db, 'users', user.uid, 'saves', slotId);
  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        slot,
        name,
        summary,
        biome,
        year,
        pop,
        tier,
        version,
        gameState: cleanState,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        slot,
        name,
        summary,
        biome,
        year,
        pop,
        tier,
        version,
        gameState: cleanState,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, existingSnapOperation(ref), path);
  }
}

function existingSnapOperation() {
  return OperationType.WRITE;
}

export async function listCloudSaves(user) {
  if (!user?.uid) return [];
  const path = `users/${user.uid}/saves`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'saves'),
      where('ownerId', '==', user.uid),
      limit(10),
    );
    const snap = await getDocs(q);
    const bySlot = new Map();
    for (const d of snap.docs) {
      const data = d.data();
      if (data?.slot >= 1 && data?.slot <= 3) bySlot.set(data.slot, { id: d.id, ...data });
    }
    return [1, 2, 3].map((slot) => bySlot.get(slot) || null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadCloudSave(user, slotNumber) {
  if (!user?.uid) return null;
  const slot = Math.max(1, Math.min(3, Math.round(Number(slotNumber) || 1)));
  const slotId = `slot_${slot}`;
  const path = `users/${user.uid}/saves/${slotId}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid, 'saves', slotId));
    return snap.exists() ? snap.data() : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteCloudSave(user, slotNumber) {
  if (!user?.uid) return;
  const slot = Math.max(1, Math.min(3, Math.round(Number(slotNumber) || 1)));
  const slotId = `slot_${slot}`;
  const path = `users/${user.uid}/saves/${slotId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'saves', slotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function publishPublicVillage(user, gameState, summaryText) {
  if (!user?.uid) throw new Error('Sign in with Google first to share your village.');
  const path = `publicVillages/${user.uid}`;
  const ref = doc(db, 'publicVillages', user.uid);
  const cleanState = sanitizeForFirestore(gameState);
  const creatorName = String(user.displayName || 'Village Elder').trim().slice(0, 60) || 'Village Elder';
  const name = String(gameState?.name || 'M’mudzi').trim().slice(0, 40) || 'M’mudzi';
  const motto = String(gameState?.motto || 'Warm Heart of the Valley').trim().slice(0, 80);
  const summary = String(summaryText || `${name} · Year ${gameState?.year || 1}`).trim().slice(0, 160);
  const biome = String(gameState?.biome || 'valley').trim().slice(0, 32) || 'valley';
  const year = Math.max(1, Math.min(9999, Math.round(Number(gameState?.year) || 1)));
  const pop = Math.max(0, Math.min(1000000, Math.round(Number(gameState?.pop) || 0)));
  const tier = Math.max(1, Math.min(3, Math.round(Number(gameState?.tier) || 1)));
  const happiness = Math.max(0, Math.min(100, Math.round(Number(gameState?.happiness ?? gameState?.happy) || 0)));
  const water = Math.max(0, Math.min(100, Math.round(Number(gameState?.water) || 0)));
  const cups = Math.max(0, Math.min(10000, Math.round(Number(gameState?.cups) || 0)));
  const version = Math.max(1, Math.min(100, Math.round(Number(gameState?.version) || 1)));

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        creatorName,
        name,
        motto,
        summary,
        biome,
        year,
        pop,
        tier,
        happiness,
        water,
        cups,
        version,
        gameState: cleanState,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        creatorName,
        name,
        motto,
        summary,
        biome,
        year,
        pop,
        tier,
        happiness,
        water,
        cups,
        version,
        gameState: cleanState,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listPublicVillages(maxResults = 12) {
  const path = 'publicVillages';
  try {
    const q = query(
      collection(db, 'publicVillages'),
      where('tier', '>=', 1),
      where('tier', '<=', 3),
      limit(Math.max(1, Math.min(20, maxResults))),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.pop || 0) - (a.pop || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadPublicVillage(ownerId) {
  if (!ownerId) return null;
  const cleanId = String(ownerId).trim();
  const path = `publicVillages/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'publicVillages', cleanId));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function unpublishPublicVillage(user) {
  if (!user?.uid) return;
  const path = `publicVillages/${user.uid}`;
  try {
    await deleteDoc(doc(db, 'publicVillages', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const VALID_GIFT_KINDS = new Set(['applause', 'maize', 'seeds', 'chambo', 'kwacha']);

export async function sendVillageGift(user, targetOwnerId, kind = 'applause', message = '') {
  if (!user?.uid) throw new Error('Sign in with Google first to leave cheers or a welcome basket.');
  const target = String(targetOwnerId || '').trim();
  if (!target) throw new Error('Missing village ID.');
  if (target === user.uid) throw new Error('You cannot send a visitor basket to your own village.');
  const cleanKind = VALID_GIFT_KINDS.has(kind) ? kind : 'applause';
  const fromName = String(user.displayName || 'Friendly Chief').trim().slice(0, 60) || 'Friendly Chief';
  const cleanMsg = String(message || 'Warm greetings from a neighbouring village!').trim().slice(0, 100)
    || 'Warm greetings from a neighbouring village!';
  const path = `publicVillages/${target}/gifts`;
  try {
    const ref = await addDoc(collection(db, 'publicVillages', target, 'gifts'), {
      fromUid: user.uid,
      fromName,
      kind: cleanKind,
      message: cleanMsg,
      claimed: false,
      createdAt: serverTimestamp(),
    });
    return { id: ref.id, fromUid: user.uid, fromName, kind: cleanKind, message: cleanMsg, claimed: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listVillageGifts(ownerId, maxResults = 16) {
  if (!ownerId) return [];
  const cleanId = String(ownerId).trim();
  const path = `publicVillages/${cleanId}/gifts`;
  try {
    const q = query(
      collection(db, 'publicVillages', cleanId, 'gifts'),
      where('kind', 'in', ['applause', 'maize', 'seeds', 'chambo', 'kwacha']),
      limit(Math.max(1, Math.min(25, maxResults))),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markVillageGiftClaimed(user, giftId) {
  if (!user?.uid || !giftId) return;
  const cleanGiftId = String(giftId).trim();
  const path = `publicVillages/${user.uid}/gifts/${cleanGiftId}`;
  try {
    await updateDoc(doc(db, 'publicVillages', user.uid, 'gifts', cleanGiftId), {
      claimed: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

