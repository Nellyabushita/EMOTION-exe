import {
    createUserWithEmailAndPassword,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { auth, authReady, saveUserLogin } from "./firebase-auth.js";

const form = document.getElementById("auth-form");
const loginTab = document.getElementById("login-tab");
const signupTab = document.getElementById("signup-tab");
const title = document.getElementById("auth-title");
const subtitle = document.getElementById("auth-subtitle");
const submit = document.getElementById("auth-submit");
const errorBox = document.getElementById("auth-error");
const password = document.getElementById("password");
const passwordToggle = document.getElementById("password-toggle");
const accountState = document.getElementById("account-state");
const accountEmail = document.getElementById("account-email");
const accountError = document.getElementById("account-error");
let mode = "login";

function setMode(nextMode) {
    mode = nextMode;
    const signingUp = mode === "signup";
    loginTab.classList.toggle("active", !signingUp);
    signupTab.classList.toggle("active", signingUp);
    loginTab.setAttribute("aria-selected", String(!signingUp));
    signupTab.setAttribute("aria-selected", String(signingUp));
    title.innerHTML = signingUp
        ? '<span>CREATE YOUR</span><span class="gradient-line">ACCOUNT.</span>'
        : '<span>ENTER THE</span><span class="gradient-line">EXPERIENCE.</span>';
    subtitle.textContent = signingUp ? "Create an account to continue your journey." : "Sign in to continue your journey.";
    submit.innerHTML = `${signingUp ? "Create account" : "Log in"} <span aria-hidden="true">↗</span>`;
    password.autocomplete = signingUp ? "new-password" : "current-password";
    errorBox.textContent = "";
}

function friendlyError(error) {
    const messages = {
        "auth/email-already-in-use": "An account with this email already exists. Try logging in.",
        "auth/invalid-email": "Enter a valid email address.",
        "auth/weak-password": "Choose a password with at least 6 characters.",
        "auth/invalid-credential": "Email or password is incorrect.",
        "auth/user-not-found": "No account was found for this email. You can sign up instead.",
        "auth/wrong-password": "Email or password is incorrect.",
        "auth/too-many-requests": "Too many attempts. Wait a moment and try again.",
        "auth/network-request-failed": "Network error. Check your connection and try again."
    };
    return messages[error.code] || "Something went wrong. Please try again.";
}

loginTab.addEventListener("click", () => setMode("login"));
signupTab.addEventListener("click", () => setMode("signup"));
passwordToggle.addEventListener("click", () => {
    const reveal = password.type === "password";
    password.type = reveal ? "text" : "password";
    passwordToggle.textContent = reveal ? "Hide" : "Show";
    passwordToggle.setAttribute("aria-pressed", String(reveal));
});

form.addEventListener("submit", async event => {
    event.preventDefault();
    errorBox.textContent = "";
    accountError.hidden = true;
    accountError.textContent = "";
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    let authenticationSucceeded = false;
    try {
        await authReady;
        const email = form.elements.email.value.trim();
        const value = password.value;
        const credential = mode === "signup"
            ? await createUserWithEmailAndPassword(auth, email, value)
            : await signInWithEmailAndPassword(auth, email, value);
        authenticationSucceeded = true;
        await saveUserLogin(credential.user);
        if (new URLSearchParams(window.location.search).get("returnTo") === "account") {
            window.location.replace("account.html");
        }
    } catch (error) {
        if (authenticationSucceeded) {
            accountError.textContent = "You’re signed in, but we couldn’t save your account information. Check your connection or Firestore access and try logging in again.";
            accountError.hidden = false;
            console.error("Firestore user record write failed:", error);
        } else {
            errorBox.textContent = friendlyError(error);
            console.error("Firebase authentication failed:", error);
        }
    } finally {
        submit.disabled = false;
        submit.removeAttribute("aria-busy");
    }
});

document.getElementById("account-logout").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    errorBox.textContent = "";
    try {
        await authReady;
        await signOut(auth);
        setMode("login");
    } catch (error) {
        errorBox.textContent = "Unable to log out. Please try again.";
        button.disabled = false;
    }
});

onAuthStateChanged(auth, user => {
    const signedIn = Boolean(user);
    form.hidden = signedIn;
    document.querySelector(".auth-tabs").hidden = signedIn;
    accountState.hidden = !signedIn;
    if (user) {
        accountEmail.textContent = user.email || "your account";
        subtitle.textContent = "Your account is ready across EMOTION.exe.";
    } else {
        setMode(location.hash === "#signup" ? "signup" : "login");
    }
});
