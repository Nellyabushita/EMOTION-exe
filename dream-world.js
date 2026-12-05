import { auth, authReady } from "./firebase-auth.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { DREAM_WORKER_URL } from "./dream-config.js";

const promptInput = document.getElementById("dream-prompt");
const countLabel = document.getElementById("dream-count");
const generateButton = document.getElementById("dream-generate");
const generateLabel = generateButton.querySelector("span");
const statusLabel = document.getElementById("dream-status");
const statusPanel = document.querySelector(".dream-world-status");
const errorLabel = document.getElementById("dream-error");
const downloadButton = document.getElementById("download-dream");
const fullscreenButton = document.getElementById("fullscreen-dream");
const dreamPreview = document.getElementById("dream-preview");
const stage = document.querySelector(".dream-preview-stage");
const effectsCanvas = document.getElementById("dream-canvas");
const effectsContext = effectsCanvas.getContext("2d", { alpha: true });
const placeholder = document.getElementById("dream-placeholder");
const loader = document.getElementById("dream-loading");
const images = [document.getElementById("dream-artwork-a"), document.getElementById("dream-artwork-b")];
const motionReduced = window.matchMedia("(prefers-reduced-motion: reduce)");

let activeImageIndex = -1;
let activeImageUrl = "";
let generatedDream = "";
let isGenerating = false;
let pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
let effectState = { kinds: ["glow"], color: "#c8a8ff", particles: [], time: 0, width: 1, height: 1, dpr: 1 };
let animationFrame = 0;

const effectPalette = [
    [/(ocean|sea|underwater|river|lake|rain|storm|blue|ice|snow)/i, "#85dff3"],
    [/(sunset|desert|fire|ember|gold|orange|dawn|warm)/i, "#ffc07d"],
    [/(forest|flower|garden|green|moss|jungle)/i, "#a6f0ae"],
    [/(pink|rose|love|heart|blossom)/i, "#ff9ac9"],
    [/(space|star|galaxy|moon|cosmic|purple|violet)/i, "#c8a8ff"]
];

function setStatus(message, isError = false) {
    statusLabel.textContent = message;
    statusPanel.classList.toggle("error", isError);
    errorLabel.textContent = isError ? message : "";
}

function setLoading(loading) {
    isGenerating = loading;
    generateButton.disabled = loading;
    generateButton.setAttribute("aria-busy", String(loading));
    loader.hidden = !loading;
    if (activeImageIndex < 0) placeholder.hidden = loading;
    generateLabel.textContent = loading ? "Dreaming..." : "Build dream world";
    stage.classList.toggle("is-generating", loading);
}

function chooseAtmosphere(prompt) {
    const kinds = [];
    if (/\b(rain|raining|rainstorm|downpour|storm|stormy|thunder|lightning)\b/i.test(prompt)) kinds.push("rain");
    if (/\b(snow|snowy|snowing|blizzard|ice|icy)\b/i.test(prompt)) kinds.push("snow");
    if (/\b(underwater|beneath the sea|beneath the ocean|submarine|bubble|bubbles|diving)\b/i.test(prompt)) kinds.push("bubbles");
    if (/\b(star|stars|galaxy|galaxies|space|cosmic|universe|moon|planet|constellation)\b/i.test(prompt)) kinds.push("stars");
    if (/\b(fog|foggy|mist|misty|haze|hazy|cloud|clouds|smoke)\b/i.test(prompt)) kinds.push("fog");
    if (/\b(sunbeam|sunbeams|rays|ray of light|light rays|sunlight|sunrise|sunset|dawn)\b/i.test(prompt)) kinds.push("rays");
    if (/\b(magic|magical|glow|glowing|spark|sparks|sparkle|sparkles|crystal|crystals|fairy|fairies|enchanted)\b/i.test(prompt)) kinds.push("glow");
    if (!kinds.length) kinds.push("glow", "stars");
    const color = effectPalette.find(([pattern]) => pattern.test(prompt))?.[1] || "#c8a8ff";
    return { kinds: [...new Set(kinds)].slice(0, 4), color };
}

function resizeEffects() {
    const bounds = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    effectState.width = Math.max(1, bounds.width);
    effectState.height = Math.max(1, bounds.height);
    effectState.dpr = dpr;
    effectsCanvas.width = Math.round(effectState.width * dpr);
    effectsCanvas.height = Math.round(effectState.height * dpr);
    effectsCanvas.style.width = `${effectState.width}px`;
    effectsCanvas.style.height = `${effectState.height}px`;
    effectsContext.setTransform(dpr, 0, 0, dpr, 0, 0);
    createParticles();
}

function createParticles() {
    const { width, height, kinds } = effectState;
    const count = Math.min(92, Math.max(30, Math.round(width * height / 10500)));
    const mainKind = kinds[0];
    effectState.particles = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: .6 + Math.random() * 2.1,
        speed: .14 + Math.random() * .7,
        drift: (Math.random() - .5) * .34,
        phase: Math.random() * Math.PI * 2,
        length: 7 + Math.random() * 17,
        kind: kinds[Math.floor(Math.random() * kinds.length)] || mainKind
    }));
}

function drawFog() {
    const { width, height, time, color } = effectState;
    effectsContext.save();
    effectsContext.globalCompositeOperation = "screen";
    for (let i = 0; i < 3; i++) {
        const x = width * (.22 + i * .3 + Math.sin(time * .08 + i * 2) * .06);
        const y = height * (.56 + Math.cos(time * .06 + i) * .06);
        const radius = Math.max(width, height) * (.3 + i * .07);
        const fog = effectsContext.createRadialGradient(x, y, 0, x, y, radius);
        fog.addColorStop(0, `${effectState.color}12`);
        fog.addColorStop(1, `${effectState.color}00`);
        effectsContext.fillStyle = fog;
        effectsContext.fillRect(0, 0, width, height);
    }
    effectsContext.restore();
}

function drawLightRays() {
    const { width, height, time, color } = effectState;
    effectsContext.save();
    effectsContext.globalCompositeOperation = "screen";
    for (let i = 0; i < 4; i++) {
        const x = width * (.18 + i * .21 + Math.sin(time * .045 + i) * .025);
        const beam = effectsContext.createLinearGradient(x, 0, x + width * .18, height * .7);
        beam.addColorStop(0, `${color}00`);
        beam.addColorStop(.52, `${color}0c`);
        beam.addColorStop(1, `${color}00`);
        effectsContext.fillStyle = beam;
        effectsContext.beginPath();
        effectsContext.moveTo(x - width * .035, 0);
        effectsContext.lineTo(x + width * .055, 0);
        effectsContext.lineTo(x + width * .25, height * .76);
        effectsContext.lineTo(x + width * .06, height * .76);
        effectsContext.closePath();
        effectsContext.fill();
    }
    effectsContext.restore();
}

function renderEffects() {
    if (!effectsContext) return;
    const { width, height, color, particles, kinds } = effectState;
    effectState.time += motionReduced.matches ? .2 : .65;
    effectsContext.clearRect(0, 0, width, height);
    if (kinds.includes("fog")) drawFog();
    if (kinds.includes("rays")) drawLightRays();
    effectsContext.save();
    effectsContext.globalCompositeOperation = "screen";
    for (const particle of particles) {
        const twinkle = .36 + (Math.sin(effectState.time * .025 + particle.phase) + 1) * .2;
        effectsContext.globalAlpha = particle.kind === "stars" || particle.kind === "glow" ? twinkle : .46;
        effectsContext.strokeStyle = color;
        effectsContext.fillStyle = color;
        effectsContext.shadowColor = color;
        effectsContext.shadowBlur = particle.kind === "glow" || particle.kind === "stars" ? 10 : 3;
        if (particle.kind === "rain") {
            effectsContext.lineWidth = .8;
            effectsContext.beginPath();
            effectsContext.moveTo(particle.x, particle.y);
            effectsContext.lineTo(particle.x - 2, particle.y + particle.length);
            effectsContext.stroke();
            particle.y += particle.speed * 8;
            particle.x -= .8;
        } else if (particle.kind === "snow") {
            effectsContext.beginPath();
            effectsContext.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
            effectsContext.fill();
            particle.y += particle.speed * 1.5;
            particle.x += Math.sin(effectState.time * .02 + particle.phase) * .45;
        } else if (particle.kind === "bubbles") {
            effectsContext.lineWidth = .8;
            effectsContext.beginPath();
            effectsContext.arc(particle.x, particle.y, particle.radius * 2.2, 0, Math.PI * 2);
            effectsContext.stroke();
            particle.y -= particle.speed * 1.8;
            particle.x += Math.sin(effectState.time * .015 + particle.phase) * .5;
        } else {
            effectsContext.beginPath();
            effectsContext.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
            effectsContext.fill();
            particle.y -= particle.speed * .34;
            particle.x += particle.drift;
        }
        if (particle.y < -24) particle.y = height + 24;
        if (particle.y > height + 24) particle.y = -24;
        if (particle.x < -24) particle.x = width + 24;
        if (particle.x > width + 24) particle.x = -24;
    }
    effectsContext.restore();
    animationFrame = window.requestAnimationFrame(renderEffects);
}

function setParallax(event) {
    if (motionReduced.matches || event.pointerType !== "mouse") return;
    const bounds = stage.getBoundingClientRect();
    pointer.targetX = ((event.clientX - bounds.left) / bounds.width - .5) * -13;
    pointer.targetY = ((event.clientY - bounds.top) / bounds.height - .5) * -9;
}

function updateParallax() {
    pointer.x += (pointer.targetX - pointer.x) * .045;
    pointer.y += (pointer.targetY - pointer.y) * .045;
    const transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0) scale(1.055)`;
    for (const image of images) image.style.transform = transform;
    effectsCanvas.style.transform = `translate3d(${pointer.x * .55}px, ${pointer.y * .55}px, 0)`;
    window.requestAnimationFrame(updateParallax);
}

function resetParallax() {
    pointer.targetX = 0;
    pointer.targetY = 0;
}

function activateImage(url, prompt) {
    return new Promise((resolve, reject) => {
        const nextIndex = activeImageIndex === 0 ? 1 : 0;
        const nextImage = images[nextIndex];
        nextImage.onload = () => {
            const oldIndex = activeImageIndex;
            requestAnimationFrame(() => {
                nextImage.classList.add("is-visible");
                nextImage.setAttribute("alt", `AI generated dream: ${prompt}`);
                nextImage.removeAttribute("aria-hidden");
                if (oldIndex >= 0) images[oldIndex].classList.remove("is-visible");
                if (oldIndex >= 0) images[oldIndex].setAttribute("aria-hidden", "true");
                activeImageIndex = nextIndex;
                activeImageUrl = url;
                generatedDream = prompt;
                placeholder.hidden = true;
                downloadButton.disabled = false;
                stage.classList.add("has-artwork", "is-revealing");
                window.setTimeout(() => stage.classList.remove("is-revealing"), 1000);
                resolve();
            });
        };
        nextImage.onerror = () => reject(new Error("The generated image could not be displayed. Please try again."));
        nextImage.src = url;
        if (nextImage.complete && nextImage.naturalWidth) nextImage.onload();
    });
}

async function generateDream() {
    const prompt = promptInput.value.trim();
    if (!prompt || isGenerating) {
        if (!prompt) {
            setStatus("Describe your dream before generating an image.", true);
            promptInput.focus();
        }
        return;
    }
    if (!DREAM_WORKER_URL) {
        setStatus("The Dream image service is not connected yet. Finish the Cloudflare Worker setup to enable generation.", true);
        return;
    }
    setLoading(true);
    setStatus("Gathering the dream into an image...", false);
    effectState = { ...effectState, ...chooseAtmosphere(prompt) };
    createParticles();
    try {
        await authReady;
        await auth.authStateReady();
        const user = auth.currentUser;
        if (!user) throw new Error("Sign in with your EMOTION.exe account before generating a dream.");
        const idToken = await user.getIdToken();
        const response = await fetch(new URL("/generate", DREAM_WORKER_URL), {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
            body: JSON.stringify({ prompt })
        });
        if (!response.ok) {
            const result = await response.json().catch(() => ({}));
            const messages = {
                401: "Your login has expired. Sign in again, then retry.",
                403: "This request was not accepted. Check the Dream service's allowed website origins.",
                429: "You've reached the short-term generation limit. Wait a minute and try again.",
                503: "The image service is busy or its free daily allowance has been reached. Try again later. No paid service was started."
            };
            throw new Error(result.error || messages[response.status] || "The Dream service could not generate an image.");
        }
        const result = await response.json();
        if (!result.dataURI || !result.dataURI.startsWith("data:image/")) throw new Error("The Dream service returned an invalid image. Please retry.");
        await activateImage(result.dataURI, prompt);
        setStatus("Your dream is ready. Move your pointer to explore its atmosphere.", false);
    } catch (error) {
        console.error("Dream image generation failed:", error);
        setStatus(`${error?.message || "Dream image generation failed."}${activeImageIndex >= 0 ? " Showing your last completed dream." : ""}`, true);
    } finally {
        setLoading(false);
    }
}

async function downloadImage() {
    if (activeImageIndex < 0) return;
    const bounds = stage.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 1.5);
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = Math.round(bounds.width * scale);
    exportCanvas.height = Math.round(bounds.height * scale);
    const context = exportCanvas.getContext("2d");
    if (!context) {
        setStatus("Your browser could not prepare the screenshot.", true);
        return;
    }
    context.scale(scale, scale);
    const image = images[activeImageIndex];
    const imageRatio = image.naturalWidth / image.naturalHeight;
    const stageRatio = bounds.width / bounds.height;
    let drawWidth = bounds.width, drawHeight = bounds.height;
    if (imageRatio > stageRatio) drawWidth = bounds.height * imageRatio;
    else drawHeight = bounds.width / imageRatio;
    context.drawImage(image, (bounds.width - drawWidth) / 2 + pointer.x, (bounds.height - drawHeight) / 2 + pointer.y, drawWidth, drawHeight);
    context.drawImage(effectsCanvas, 0, 0, bounds.width, bounds.height);
    try {
        const blob = await new Promise((resolve, reject) => exportCanvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Screenshot export failed.")), "image/png"));
        const link = document.createElement("a");
        const href = URL.createObjectURL(blob);
        link.href = href;
        link.download = `emotion-dream-${Date.now()}.png`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(href), 1000);
        setStatus("Dream screenshot downloaded.", false);
    } catch (error) {
        setStatus(error?.message || "Screenshot export failed.", true);
    }
}

function updateFullscreenButton() {
    const active = document.fullscreenElement === dreamPreview || document.webkitFullscreenElement === dreamPreview;
    fullscreenButton.setAttribute("aria-label", active ? "Exit fullscreen" : "Enter fullscreen");
    fullscreenButton.querySelector(".dream-action-label").textContent = active ? "Exit fullscreen" : "Fullscreen";
    fullscreenButton.querySelector("[aria-hidden='true']").textContent = active ? "⤢" : "⛶";
    window.setTimeout(resizeEffects, 80);
}

async function toggleFullscreen() {
    try {
        const active = document.fullscreenElement === dreamPreview || document.webkitFullscreenElement === dreamPreview;
        if (active) {
            if (document.exitFullscreen) await document.exitFullscreen();
            else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        } else if (dreamPreview.requestFullscreen) await dreamPreview.requestFullscreen();
        else if (dreamPreview.webkitRequestFullscreen) dreamPreview.webkitRequestFullscreen();
    } catch (error) {
        setStatus(`Fullscreen could not start: ${error?.message || String(error)}`, true);
    }
}

function updateCount() {
    countLabel.textContent = `${promptInput.value.length} / ${promptInput.maxLength}`;
}

generateButton.addEventListener("click", generateDream);
promptInput.addEventListener("input", updateCount);
downloadButton.addEventListener("click", downloadImage);
fullscreenButton.addEventListener("click", toggleFullscreen);
stage.addEventListener("pointermove", setParallax);
stage.addEventListener("pointerleave", resetParallax);
document.addEventListener("fullscreenchange", updateFullscreenButton);
document.addEventListener("webkitfullscreenchange", updateFullscreenButton);
window.addEventListener("resize", resizeEffects);
onAuthStateChanged(auth, user => {
    if (!user && !isGenerating) setStatus("Sign in with your EMOTION.exe account to generate a dream.", false);
    else if (user && activeImageIndex < 0 && !DREAM_WORKER_URL) setStatus("Your image engine is ready for Cloudflare setup.", false);
});

updateCount();
resizeEffects();
renderEffects();
updateParallax();
if (!DREAM_WORKER_URL) setStatus("The image engine is ready; connect its Cloudflare Worker URL to start generating.", false);
