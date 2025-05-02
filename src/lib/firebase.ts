// Import the functions you need from the SDKs you need
import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
// import { getAuth } from "firebase/auth"; // Auth is no longer needed
import { getFirestore, Firestore } from "firebase/firestore";
import { getStorage, FirebaseStorage } from "firebase/storage";

// Your web app's Firebase configuration
// IMPORTANT: Ensure your .env.local file has the correct Firebase configuration values.
// These NEXT_PUBLIC_ variables are required for client-side Firebase services (like Storage uploads).
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY, // Required for most services
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, // Required for Auth (if used)
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, // Required for Firestore/Storage
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET, // Required for Storage
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID, // Required for Messaging (if used)
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID, // Required for Analytics/AppCheck (if used)
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID // Optional for Analytics
};

// Initialize Firebase
let app: FirebaseApp | undefined;
// let auth: ReturnType<typeof getAuth>; // Auth removed
let db: Firestore | undefined;
let storage: FirebaseStorage | undefined;

// Check for essential configuration keys needed for this app (Firestore and Storage)
const hasEssentialConfig = firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.storageBucket;

if (hasEssentialConfig) {
  try {
    app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
    // auth = getAuth(app); // Auth removed
    db = getFirestore(app);
    storage = getStorage(app);
     console.log("Firebase initialized successfully.");
  } catch (error: any) {
      console.error("Firebase initialization error:", error.message || error);
       // Set to undefined if initialization fails
       app = undefined;
       db = undefined;
       storage = undefined;
  }
} else {
  console.error(
      "Firebase configuration is missing or incomplete in .env.local. " +
      "Required: NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_PROJECT_ID, NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET. " +
      "Features like payment proof upload and admin panel will not work."
  );
  app = undefined;
  db = undefined;
  storage = undefined;
}

// Export the potentially undefined services.
// Code using these exports should handle the possibility of them being undefined.
export { app, db, storage };
