import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { auth, authReady } from "./firebase-auth.js";

const logoutButton = document.getElementById("logout-button");

if (logoutButton) {
    onAuthStateChanged(auth, user => {
        logoutButton.hidden = !user;
    });

    logoutButton.addEventListener("click", async () => {
        logoutButton.disabled = true;
        try {
            await authReady;
            await signOut(auth);
            window.location.href = "login.html";
        } catch (error) {
            logoutButton.disabled = false;
            window.alert("Unable to log out right now. Please try again.");
            console.error("Firebase sign-out failed:", error);
        }
    });
}
