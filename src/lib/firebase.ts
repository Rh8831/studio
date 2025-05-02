// Import the functions you need from the SDKs you need
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
// IMPORTANT: Ensure your .env.local file has the correct Firebase configuration values.
// The 'auth/invalid-api-key' error often means NEXT_PUBLIC_FIREBASE_API_KEY is missing, incorrect,
// or not properly authorized for your domain in the Firebase console.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID // Optional
};

// Initialize Firebase
// Check if Firebase config is provided before initializing
let app;
let auth: ReturnType<typeof getAuth>;
let db: ReturnType<typeof getFirestore>;
let storage: ReturnType<typeof getStorage>;

if (firebaseConfig.apiKey && firebaseConfig.projectId) {
  app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);
} else {
  console.error("Firebase configuration is missing. Please check your environment variables.");
  // You might want to handle this case more gracefully depending on your app's needs
  // For now, we'll create dummy variables to avoid crashing the app during build/SSR
  // where auth might not be immediately needed. Client-side components attempting
  // to use Firebase will still fail if config is missing.
  app = undefined;
  // @ts-ignore - Assigning dummy value
  auth = undefined;
  // @ts-ignore - Assigning dummy value
  db = undefined;
  // @ts-ignore - Assigning dummy value
  storage = undefined;
}


export { app, auth, db, storage };
