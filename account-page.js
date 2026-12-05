import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, authReady, db } from "./firebase-auth.js";

const status = document.getElementById("account-status");
const details = document.getElementById("account-details");
const emailField = document.getElementById("account-email");
const uidField = document.getElementById("account-uid");
const lastLoginField = document.getElementById("account-last-login");
const retryButton = document.getElementById("account-retry");
const signoutButton = document.getElementById("account-signout");
let signedInUser = null;

function showStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle("error", isError);
}

async function loadAccount(user) {
    showStatus("Loading your account details...");
    retryButton.hidden = true;
    details.hidden = false;
    emailField.textContent = user.email || "Not available";
    uidField.textContent = user.uid;
    lastLoginField.textContent = "Loading...";

    try {
        // Read exactly the signed-in user's document. Firestore rules also
        // restrict this read to the matching authenticated UID.
        const userSnapshot = await getDoc(doc(db, "users", user.uid));
        const userRecord = userSnapshot.exists() ? userSnapshot.data() : null;
        const lastLogin = userRecord?.uid === user.uid ? userRecord.lastLogin : null;

        if (lastLogin?.toDate) {
            lastLoginField.textContent = new Intl.DateTimeFormat(undefined, {
                dateStyle: "medium",
                timeStyle: "short"
            }).format(lastLogin.toDate());
        } else {
            lastLoginField.textContent = "Not available yet";
        }
        showStatus("Your account details are up to date.");
    } catch (error) {
        lastLoginField.textContent = "Unavailable";
        showStatus("I couldn't load your last login time. Check Firestore access and try again.", true);
        retryButton.hidden = false;
        console.error("Unable to load the signed-in user's Firestore record:", error);
    }
}

async function logOut() {
    signoutButton.disabled = true;
    showStatus("Logging out...");
    try {
        await authReady;
        await signOut(auth);
        window.location.replace("login.html");
    } catch (error) {
        signoutButton.disabled = false;
        showStatus("I couldn't log you out. Please try again.", true);
        console.error("Firebase sign-out failed:", error);
    }
}

retryButton.addEventListener("click", () => {
    if (signedInUser) loadAccount(signedInUser);
});
signoutButton.addEventListener("click", logOut);

authReady.then(() => {
    onAuthStateChanged(auth, user => {
        if (!user) {
            window.location.replace("login.html?returnTo=account");
            return;
        }
        signedInUser = user;
        signoutButton.hidden = false;
        loadAccount(user);
    }, error => {
        showStatus("I couldn't check your sign-in. Please log in again.", true);
        console.error("Firebase auth state check failed:", error);
        window.location.replace("login.html?returnTo=account");
    });
}).catch(error => {
    showStatus("I couldn't check your sign-in. Please log in again.", true);
    console.error("Firebase auth setup failed:", error);
    window.location.replace("login.html?returnTo=account");
});
