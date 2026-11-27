import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { auth, authReady } from "./firebase-auth.js";

const loginLink = document.getElementById("auth-nav-link");
const logoutButton = document.getElementById("logout-button");

if (loginLink && logoutButton) {
    onAuthStateChanged(auth, user => {
        loginLink.textContent = user ? "Account" : "Login";
        loginLink.href = user ? "login.html#account" : "login.html";
        logoutButton.hidden = !user;
    });

    logoutButton.addEventListener("click", async () => {
        logoutButton.disabled = true;
        try {
            await authReady;
            await signOut(auth);
            window.location.href = "index.html";
        } catch (error) {
            logoutButton.disabled = false;
            window.alert("Unable to log out right now. Please try again.");
            console.error("Firebase sign-out failed:", error);
        }
    });
}
