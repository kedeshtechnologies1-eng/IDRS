
import { initializeApp, getApps } from 'firebase/app';
import { getMessaging, getToken, onMessage } from 'firebase/messaging';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

// Use a named app: src/Firebase.js already creates the '[DEFAULT]' app with a
// different config, and initializing '[DEFAULT]' twice crashed the whole page.
const app =
  getApps().find((a) => a.name === 'messaging') ||
  initializeApp(firebaseConfig, 'messaging');

// Messaging needs the VITE_FIREBASE_* settings; without them, keep the app
// running and just disable push notifications.
let messaging = null;
try {
  messaging = getMessaging(app);
} catch (err) {
  console.warn('Firebase messaging disabled:', err.message);
}
export { messaging };

export const requestFCMToken = async () => {
  if (!messaging) return null;
  try {
    const token = await getToken(messaging, {
      vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
    });
    return token;
  } catch (err) {
    console.error('Error getting FCM token:', err);
    return null;
  }
};

export const onMessageListener = (c) => {
  if (!messaging) return () => {};
  return onMessage(messaging, c);
};
