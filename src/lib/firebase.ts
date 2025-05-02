// Import the functions you need from the SDKs you need
import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
// import { getAuth } from "firebase/auth"; // Auth is no longer needed
import { getFirestore, Firestore } from "firebase/firestore";
import { getStorage, FirebaseStorage } from "firebase/storage";

// Your web app's Firebase configuration
// IMPORTANT: Ensure your .env.local file has the correct Firebase configuration values.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY, // Still needed for other services potentially
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID // Optional
};

// Initialize Firebase
let app: FirebaseApp | undefined;
// let auth: ReturnType<typeof getAuth>; // Removed auth
let db: Firestore | undefined;
let storage: FirebaseStorage | undefined;

if (firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.storageBucket) {
  try {
    app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
    // auth = getAuth(app); // Removed auth initialization
    db = getFirestore(app);
    storage = getStorage(app);
     console.log("Firebase initialized successfully.");
  } catch (error) {
      console.error("Firebase initialization error:", error);
       // Set to undefined if initialization fails
       app = undefined;
       db = undefined;
       storage = undefined;
  }
} else {
  console.error("Firebase configuration is missing or incomplete (API Key, Project ID, Storage Bucket required). Firebase services will not be available.");
  app = undefined;
  db = undefined;
  storage = undefined;
}

export { app, db, storage }; // Export db and storage
