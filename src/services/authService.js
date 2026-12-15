import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getIdTokenResult,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, firebaseConfigError } from '../components/firebase';

const authErrorMessages = {
  'auth/configuration-not-ready':
    'Authentication is not configured. Please configure Firebase environment variables.',
  'auth/admin-required': 'This account does not have administrator access.',
  'auth/email-already-in-use': 'An account with this email address already exists.',
  'auth/invalid-credential': 'Invalid email or password.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/invalid-login-credentials': 'Invalid email or password.',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'auth/operation-not-allowed':
    'Email and password sign-in is disabled. Enable it in Firebase Authentication settings.',
  'auth/too-many-requests': 'Too many attempts. Wait a little and try again.',
  'auth/unauthorized-domain':
    'This domain is not authorized for Firebase Authentication.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/user-not-found': 'Invalid email or password.',
  'auth/weak-password': 'Choose a stronger password with at least 6 characters.',
  'auth/wrong-password': 'Invalid email or password.',
};

function createAuthorizationError() {
  const error = new Error('Administrator access is required.');
  error.code = 'auth/admin-required';
  return error;
}

function createConfigurationError() {
  const error = new Error(firebaseConfigError || 'Firebase authentication is unavailable.');
  error.code = 'auth/configuration-not-ready';
  return error;
}

export function getAuthErrorMessage(error, action = 'sign in') {
  return authErrorMessages[error?.code] || `Unable to ${action}. Please try again.`;
}

export async function signInAdmin(email, password, rememberMe) {
  if (!auth) throw createConfigurationError();

  await setPersistence(
    auth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence
  );

  const credential = await signInWithEmailAndPassword(auth, email, password);
  const tokenResult = await getIdTokenResult(credential.user, true);

  if (tokenResult.claims.admin !== true) {
    await signOut(auth);
    throw createAuthorizationError();
  }

  return credential.user;
}

export async function createAccount(email, password, displayName) {
  if (!auth) throw createConfigurationError();

  await setPersistence(auth, browserLocalPersistence);
  const credential = await createUserWithEmailAndPassword(auth, email, password);

  if (displayName) {
    await updateProfile(credential.user, { displayName });
  }

  return credential.user;
}

export function signOutUser() {
  if (!auth) throw createConfigurationError();
  return signOut(auth);
}
