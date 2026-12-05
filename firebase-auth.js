// Shared Firebase Authentication setup for EMOTION.exe pages.
// Firebase web API keys identify the project; authentication rules are enforced by Firebase.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
    getAuth,
    setPersistence,
    browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
    doc,
    getFirestore,
    serverTimestamp,
    setDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyAq9FQgq59RITt65fmznUjaeE3PrZsavvk",
    authDomain: "emotion-exe.firebaseapp.com",
    projectId: "emotion-exe",
    storageBucket: "emotion-exe.firebasestorage.app",
    messagingSenderId: "1077748736377",
    appId: "1:1077748736377:web:7ee79ee971df2c55624fa8"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const authReady = setPersistence(auth, browserLocalPersistence);

export async function saveUserLogin(user) {
    if (!user?.uid) throw new Error("A signed-in user is required to save account information.");

    await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        email: user.email,
        lastLogin: serverTimestamp()
    }, { merge: true });
}
