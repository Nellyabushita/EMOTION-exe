import { client } from "https://cdn.jsdelivr.net/npm/@gradio/client/+esm";
import * as THREE from "https://esm.sh/three@0.169.0";
import { EffectComposer } from "https://esm.sh/three@0.169.0/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "https://esm.sh/three@0.169.0/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "https://esm.sh/three@0.169.0/examples/jsm/postprocessing/UnrealBloomPass.js";

const HUGGING_FACE_SPACE = "cirimus/emotion-detection-demo";
const HUGGING_FACE_MODEL = "UltraBERT 380M (Recommended)";

const canvas = document.getElementById("art-canvas");
const form = document.getElementById("generator-form");
const textarea = document.getElementById("emotion-input");
const counter = document.getElementById("character-count");
const button = document.getElementById("generate-button");
const motionToggle = document.getElementById("sound-toggle");
const motionLabel = document.getElementById("sound-label");
const apiStatus = document.getElementById("api-status");
const tokenInput = document.getElementById("hf-token");
const tokenSettings = document.getElementById("token-settings");

let huggingFaceToken = "";
let activeApiClient = null;
let activeApiClientToken = "";

let width = 0;
let height = 0;
let dpr = 1;
let motionEnabled = true;
let particles = [];
let pointer = { x: 0, y: 0, active: false };
let landingFrameId = null;

const ctx = canvas.getContext("2d");

function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = Math.min(110, Math.floor((width * height) / 13000));
    particles = Array.from({ length: count }, (_, index) => createParticle(index));
}

function createParticle(index) {
    const palette = ["154,92,255", "255,59,189", "93,134,255", "220,190,255"];
    return {
        x: Math.random() * width,
        y: Math.random() * height,
        radius: Math.random() * 1.25 + .18,
        vx: (Math.random() - .5) * .12,
        vy: (Math.random() - .5) * .12,
        alpha: Math.random() * .55 + .12,
        color: palette[index % palette.length]
    };
}

function draw() {
    ctx.clearRect(0, 0, width, height);

    const centerX = width * .5;
    const centerY = height * .48;
    const glow = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, Math.min(width, height) * .42);
    glow.addColorStop(0, "rgba(120,74,175,.025)");
    glow.addColorStop(.5, "rgba(77,48,126,.012)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    for (const particle of particles) {
        if (motionEnabled) {
            particle.x += particle.vx;
            particle.y += particle.vy;

            if (particle.x < -10) particle.x = width + 10;
            if (particle.x > width + 10) particle.x = -10;
            if (particle.y < -10) particle.y = height + 10;
            if (particle.y > height + 10) particle.y = -10;

            if (pointer.active) {
                const dx = particle.x - pointer.x;
                const dy = particle.y - pointer.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                if (distance < 150) {
                    particle.x += dx / distance * .18;
                    particle.y += dy / distance * .18;
                }
            }
        }

        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.radius * 3.2, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${particle.color},.025)`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${particle.color},.82)`;
        ctx.fill();
    }

    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const a = particles[i];
            const b = particles[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance < 95) {
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(b.x, b.y);
                ctx.strokeStyle = `rgba(150,120,210,${(1 - distance / 95) * .09})`;
                ctx.lineWidth = .5;
                ctx.stroke();
            }
        }
    }

    if (typeof artworkActive !== "undefined" && artworkActive) {
        landingFrameId = null;
        return;
    }

    landingFrameId = requestAnimationFrame(draw);
}

function startLandingAnimation() {
    if (landingFrameId !== null) cancelAnimationFrame(landingFrameId);
    landingFrameId = requestAnimationFrame(draw);
}

function stopLandingAnimation() {
    if (landingFrameId !== null) cancelAnimationFrame(landingFrameId);
    landingFrameId = null;
}

// Interactive generative artwork experience
const artworkScreen = document.getElementById("artwork-screen");
const artCanvas = document.getElementById("emotion-art-canvas");
const fallbackCanvas = document.getElementById("emotion-fallback-canvas");
const fallbackContext = fallbackCanvas?.getContext("2d") || null;
const backButton = document.getElementById("back-button");
const detectedEmotion = document.getElementById("detected-emotion");
const emotionCaption = document.getElementById("emotion-caption");
const artworkId = document.getElementById("artwork-id");
const modeButtons = document.querySelectorAll(".mode-button");

let webglRenderer = null;
let webglScene = null;
let webglCamera = null;
let composer = null;
let bloomPass = null;
let fluidMesh = null;
let particlePoints = null;
let particleGeometry = null;
let particleMaterial = null;
let fluidMaterial = null;
let webglAvailable = false;
let adaptiveScale = 1;
let lastFrameTime = 0;
let lowFrameSamples = 0;

let artWidth = 0;
let artHeight = 0;
let artDpr = 1;
let artMode = "fluid";
let artworkActive = false;
let artworkFrameId = null;
let artResizeFrameId = null;
let artIntensity = 0.72;
let artRenderTime = 0;

let artLayers = [];
let artSeed = 1;
let artworkNonce = 0;

const emotionProfiles = {
    admiration: { colors: ["255,190,120", "255,219,160", "205,151,255"], speed: .9, motion: "spiral" },
    anxiety: { colors: ["179,128,255", "122,103,218", "235,151,255"], speed: 1.32, motion: "tangle" },
    amusement: { colors: ["255,225,105", "255,139,190", "173,139,255"], speed: 1.35, motion: "spark" },
    anger: { colors: ["255,52,58", "255,112,38", "255,190,55"], speed: 1.9, motion: "jagged" },
    annoyance: { colors: ["255,91,82", "230,78,116", "255,156,73"], speed: 1.55, motion: "jitter" },
    approval: { colors: ["170,255,205", "255,218,124", "112,196,255"], speed: .82, motion: "ripple" },
    caring: { colors: ["255,151,198", "255,196,154", "168,220,255"], speed: .68, motion: "breath" },
    confusion: { colors: ["164,137,255", "109,183,255", "214,180,255"], speed: 1.05, motion: "tangle" },
    curiosity: { colors: ["108,215,255", "173,148,255", "255,190,225"], speed: 1.12, motion: "orbit" },
    desire: { colors: ["255,91,173", "255,155,111", "202,116,255"], speed: 1.18, motion: "pulse" },
    disappointment: { colors: ["91,112,180", "116,91,158", "183,150,178"], speed: .52, motion: "fall" },
    disapproval: { colors: ["204,74,103", "245,137,91", "116,86,145"], speed: 1.12, motion: "staccato" },
    disgust: { colors: ["137,190,91", "206,154,90", "158,105,170"], speed: 1.18, motion: "jagged" },
    embarrassment: { colors: ["255,150,181", "197,133,211", "255,205,170"], speed: .78, motion: "tremble" },
    excitement: { colors: ["255,228,82", "255,92,172", "255,159,67"], speed: 1.75, motion: "expand" },
    fear: { colors: ["137,91,255", "193,93,219", "91,151,255"], speed: 1.48, motion: "tremble" },
    gratitude: { colors: ["255,205,111", "255,181,170", "151,231,210"], speed: .75, motion: "breath" },
    grief: { colors: ["48,68,145", "75,91,174", "132,99,158"], speed: .38, motion: "fall" },
    joy: { colors: ["255,224,90", "255,248,176", "255,111,183"], speed: 1.5, motion: "rise" },
    love: { colors: ["255,112,176", "255,164,203", "222,133,255"], speed: .88, motion: "orbit" },
    nervousness: { colors: ["179,128,255", "122,103,218", "235,151,255"], speed: 1.32, motion: "tangle" },
    optimism: { colors: ["255,213,96", "117,226,205", "125,174,255"], speed: 1.05, motion: "rise" },
    pride: { colors: ["255,184,73", "255,122,109", "171,135,255"], speed: 1.05, motion: "expand" },
    realization: { colors: ["111,211,255", "183,188,255", "255,218,128"], speed: 1.15, motion: "spark" },
    relief: { colors: ["99,226,198", "138,222,232", "168,255,214"], speed: .62, motion: "breath" },
    remorse: { colors: ["79,96,174", "111,78,155", "173,123,148"], speed: .42, motion: "fall" },
    sadness: { colors: ["62,91,201", "70,124,231", "105,77,180"], speed: .48, motion: "fall" },
    surprise: { colors: ["255,193,112", "139,179,255", "224,133,255"], speed: 1.38, motion: "burst" },
    calmness: { colors: ["116,190,206", "148,216,224", "185,207,223"], speed: .42, motion: "calm" },
    neutral: { colors: ["154,170,205", "117,201,205", "188,164,220"], speed: .55, motion: "breath" }
};

// Behavior codes select genuinely different geometry and time evolution in
// both shaders; colors remain purely a rendering layer.
const emotionBehaviors = {
    excitement: "explosion", amusement: "explosion", surprise: "explosion", pride: "explosion", realization: "explosion", admiration: "spiral",
    joy: "joy", optimism: "joy", approval: "joy", gratitude: "joy", love: "joy", caring: "joy",
    sadness: "sadness", grief: "sadness", disappointment: "sadness", remorse: "sadness",
    anger: "anger", annoyance: "anger", disapproval: "anger", disgust: "anger",
    relief: "relief", anxiety: "anxiety", nervousness: "anxiety", confusion: "anxiety", curiosity: "anxiety", desire: "anxiety",
    fear: "fear", embarrassment: "fear", calmness: "calm", neutral: "calm"
};
const behaviorCodes = { explosion: 0, joy: 1, sadness: 2, anger: 3, relief: 4, anxiety: 5, fear: 6, calm: 7, spiral: 8 };

function behaviorForEmotion(name) {
    return emotionBehaviors[name] || emotionBehaviors[emotionProfiles[name]?.motion] || "calm";
}

function parseEmotionHtml(html) {
    if (typeof html !== "string" || !html.trim()) throw new Error("The emotion service returned an empty response.");

    const parsed = new DOMParser().parseFromString(html, "text/html");
    const dominantLabel = parsed.querySelector(".emo-top-label")?.textContent?.trim() || "";
    const rows = Array.from(parsed.querySelectorAll(".emo-row"));
    const emotions = [];

    for (const row of rows) {
        const nameElement = row.querySelector(".emo-name");
        const percentElement = row.querySelector(".emo-pct");
        if (!nameElement || !percentElement) continue;

        const name = nameElement.textContent
            .replace(/^[^\p{L}\p{N}]+/u, "")
            .trim()
            .toLowerCase();
        const match = percentElement.textContent.match(/([0-9]+(?:\.[0-9]+)?)/);
        if (name && match) emotions.push({ name, score: Math.max(0, Math.min(100, Number(match[1]))) / 100 });
    }

    if (!emotions.length && dominantLabel) {
        emotions.push({ name: dominantLabel.toLowerCase(), score: 1 });
    }

    const recognized = emotions.filter((emotion) => emotionProfiles[emotion.name]);
    const source = recognized.length ? recognized : emotions;

    const significant = source
        .filter((emotion) => emotion.score >= 0.08)
        .sort((a, b) => b.score - a.score)
        .slice(0, 6);

    const selected = significant.length ? significant : source.slice(0, 1);
    const scoreTotal = selected.reduce((sum, emotion) => sum + emotion.score, 0) || 1;
    const layers = selected.map((emotion) => ({
        name: emotion.name,
        score: emotion.score,
        weight: emotion.score / scoreTotal,
        profile: emotionProfiles[emotion.name] || emotionProfiles.neutral
    }));

    const dominant = selected[0] || { name: "neutral", score: 0.25 };

    return {
        emotions,
        layers,
        dominantLabel: dominantLabel || dominant.name,
        dominantEmotion: dominant.name,
        dominantScore: dominant.score
    };
}

async function getEmotionClient() {
    if (activeApiClient && activeApiClientToken === huggingFaceToken) return activeApiClient;

    const options = huggingFaceToken ? { hf_token: huggingFaceToken } : undefined;
    activeApiClient = await client(HUGGING_FACE_SPACE, options);
    activeApiClientToken = huggingFaceToken;
    return activeApiClient;
}

async function analyzeEmotionWithHuggingFace(text) {
    const app = await getEmotionClient();
    const result = await app.predict("/analyze", [text, HUGGING_FACE_MODEL]);
    const html = Array.isArray(result?.data) ? result.data[0] : result?.data;
    return parseEmotionHtml(html);
}

function isAuthenticationError(error) {
    const message = `${error?.message || ""} ${error?.status || ""}`.toLowerCase();
    return message.includes("401") || message.includes("403") || message.includes("auth") || message.includes("gated");
}

function resizeArtworkCanvas() {
    artWidth = window.innerWidth;
    artHeight = window.innerHeight;

    if (!webglAvailable || !webglRenderer) {
        artDpr = Math.min(window.devicePixelRatio || 1, 1);
        fallbackCanvas.width = Math.floor(artWidth * artDpr);
        fallbackCanvas.height = Math.floor(artHeight * artDpr);
        fallbackCanvas.style.width = `${artWidth}px`;
        fallbackCanvas.style.height = `${artHeight}px`;
        fallbackContext?.setTransform(artDpr, 0, 0, artDpr, 0, 0);
        return;
    }

    artDpr = Math.min(window.devicePixelRatio || 1, 1.35) * adaptiveScale;
    webglRenderer.setPixelRatio(artDpr);
    webglRenderer.setSize(artWidth, artHeight, false);
    composer?.setPixelRatio(artDpr);
    composer?.setSize(artWidth, artHeight);
    webglCamera.aspect = artWidth / artHeight;
    webglCamera.updateProjectionMatrix();
    const viewHeight = 2 * (webglCamera.position.z - (fluidMesh?.position.z || 0)) * Math.tan(THREE.MathUtils.degToRad(webglCamera.fov * .5));
    if (fluidMesh) fluidMesh.scale.set(viewHeight * webglCamera.aspect / 7.2, viewHeight / 7.2, 1);
}

function drawArtwork(time = performance.now()) {
    artworkFrameId = null;
    if (!artworkActive) return;

    if (webglAvailable) {
        const elapsed = Math.max(0, time - lastFrameTime);
        lastFrameTime = time;
        if (elapsed > 28) lowFrameSamples++; else lowFrameSamples = Math.max(0, lowFrameSamples - 1);
        if (lowFrameSamples > 120 && adaptiveScale > 0.72) {
            adaptiveScale = Math.max(0.72, adaptiveScale - 0.08);
            lowFrameSamples = 0;
            resizeArtworkCanvas();
        }

        if (motionEnabled) artRenderTime = time;
        const seconds = artRenderTime * 0.001;
        if (fluidMaterial) {
            fluidMaterial.uniforms.uTime.value = seconds;
            fluidMesh.visible = artMode === "fluid";
        }
        if (particleMaterial) {
            particleMaterial.uniforms.uTime.value = seconds;
            particlePoints.visible = artMode === "particles";
        }
        composer.render();
    } else {
        if (motionEnabled) artRenderTime = time;
        drawFallback(artRenderTime);
    }

    artworkFrameId = requestAnimationFrame(drawArtwork);
}

function drawFallback(time) {
    if (!fallbackContext) return;
    fallbackContext.clearRect(0, 0, artWidth, artHeight);
    const t = time * .001;
    const dominant = artLayers[0]?.profile || emotionProfiles.neutral;
    const gradient = fallbackContext.createRadialGradient(artWidth * .5, artHeight * .5, 10, artWidth * .5, artHeight * .5, Math.max(artWidth, artHeight) * .72);
    gradient.addColorStop(0, `rgba(${dominant.colors[0]},.22)`);
    gradient.addColorStop(.55, `rgba(${dominant.colors[1]},.08)`);
    gradient.addColorStop(1, "rgba(5,3,10,0)");
    fallbackContext.fillStyle = gradient;
    fallbackContext.fillRect(0, 0, artWidth, artHeight);

    if (artMode === "particles") {
        const count = Math.min(520, Math.floor(artWidth * artHeight / 2500));
        for (let i = 0; i < count; i++) {
            const layer = artLayers[i % Math.max(1, artLayers.length)] || { profile: dominant, weight: 1 };
            const angle = (i * 2.399963 + artSeed) % (Math.PI * 2);
            const radius = Math.sqrt((i + .5) / count);
            const pulse = Math.sin(t * layer.profile.speed + i * .17) * 8;
            const x = artWidth * .5 + Math.cos(angle + t * .025) * (artWidth * .46 * radius + pulse);
            const y = artHeight * .5 + Math.sin(angle + t * .025) * (artHeight * .43 * radius + pulse);
            fallbackContext.beginPath();
            fallbackContext.arc(x, y, 1 + (i % 5) * .38, 0, Math.PI * 2);
            fallbackContext.fillStyle = `rgba(${layer.profile.colors[i % layer.profile.colors.length]},${.18 + layer.weight * .5})`;
            fallbackContext.shadowBlur = 3;
            fallbackContext.shadowColor = `rgb(${layer.profile.colors[0]})`;
            fallbackContext.fill();
        }
        fallbackContext.shadowBlur = 0;
        return;
    }

    artLayers.slice(0, 6).forEach((layer, layerIndex) => {
        const profile = layer.profile;
        const color = profile.colors[0];
        const phase = t * profile.speed * .35 + layerIndex * 1.7 + artSeed;
        for (let strand = 0; strand < 4; strand++) {
            fallbackContext.beginPath();
            for (let x = -10; x <= artWidth + 10; x += 9) {
                const nx = (x / artWidth - .5) * 2;
                const envelope = Math.sqrt(Math.max(.05, 1 - nx * nx));
                const y = artHeight * (.5 + layerIndex * .035) + Math.sin(nx * (5 + strand) + phase + strand) * artHeight * (.08 + .05 * layer.weight) * envelope + Math.sin(nx * 15 - phase * 1.4) * artHeight * .018;
                if (x === -10) fallbackContext.moveTo(x, y);
                else fallbackContext.lineTo(x, y);
            }
            fallbackContext.strokeStyle = `rgba(${profile.colors[strand % profile.colors.length]},${.10 + layer.weight * .22})`;
            fallbackContext.lineWidth = 1 + layer.weight * (strand + 1);
            fallbackContext.shadowBlur = 12 + layer.weight * 24;
            fallbackContext.shadowColor = `rgb(${color})`;
            fallbackContext.stroke();
        }
    });
    fallbackContext.shadowBlur = 0;
}

function startArtworkAnimation() {
    stopArtworkAnimation();
    if (!artworkActive) return;
    artworkFrameId = requestAnimationFrame(drawArtwork);
}

function stopArtworkAnimation() {
    if (artworkFrameId !== null) cancelAnimationFrame(artworkFrameId);
    artworkFrameId = null;
}

function initWebGLArtwork() {
    if (webglRenderer) return true;
    try {
        webglRenderer = new THREE.WebGLRenderer({ canvas: artCanvas, antialias: false, alpha: false, powerPreference: "high-performance" });
        webglRenderer.debug.checkShaderErrors = true;
        artCanvas.addEventListener("webglcontextlost", (event) => {
            event.preventDefault();
            webglAvailable = false;
            artCanvas.style.display = "none";
            fallbackCanvas.style.display = "block";
        }, { once: true });
        webglRenderer.setClearColor(0x05030a, 1);
        webglRenderer.outputColorSpace = THREE.SRGBColorSpace;
        webglScene = new THREE.Scene();
        webglScene.background = new THREE.Color(0x05030a);
        webglCamera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
        webglCamera.position.z = 5;

        composer = new EffectComposer(webglRenderer);
        composer.addPass(new RenderPass(webglScene, webglCamera));
        bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.32, 0.55, 0.72);
        bloomPass.threshold = 0.62;
        bloomPass.strength = 0.30;
        bloomPass.radius = 0.42;
        composer.addPass(bloomPass);

        fluidMaterial = new THREE.ShaderMaterial({
            vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
            fragmentShader: `precision highp float;
            varying vec2 vUv;
            uniform float uTime,uSeed,uEnergy;
            uniform vec3 uColors[6];
            uniform float uWeights[6],uModes[6],uSpeeds[6];
            uniform vec2 uOrigins[6];
            float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
            float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
            float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<3;i++){v+=a*noise(p);p=mat2(.8,-.6,.6,.8)*p*2.03+17.1;a*=.5;}return v;}
            void main(){
                vec2 p=(vUv-.5)*vec2(2.15,2.0);
                vec3 color=vec3(.004,.003,.01);
                float total=0.;
                for(int i=0;i<6;i++){
                    float w=uWeights[i];
                    if(w>.002){
                        float mode=uModes[i],t=uTime*uSpeeds[i],field=0.;
                        vec2 q=p-uOrigins[i];
                        float base=fbm(q*2.8+vec2(t*.09,-t*.06)+uSeed);
                        float warpX=fbm(q*2.2+vec2(4.1,-2.7)+t*.07);
                        float warpY=fbm(q*2.2+vec2(-3.4,5.2)+vec2(-t*.05,t*.08));
                        q+=(vec2(warpX,warpY)-.5)*(.20+.08*base);
                        float r=length(q),a=atan(q.y,q.x);
                        float detail=fbm(q*7.2+vec2(t*.17,-t*.12)+uSeed);
                        float fine=fbm(q*15.5-vec2(t*.21,t*.14)+uSeed*1.7);
                        float mist=smoothstep(.25,.76,base)*exp(-max(r-.12,0.)*1.8);
                        if(mode<.5){
                            float pulse=fract(t*.29+float(i)*.137);
                            float front=.12+pulse*1.04+(detail-.5)*.16+(base-.5)*.1;
                            float shock=exp(-abs(r-front)*(13.+pulse*5.));
                            float brokenEdge=smoothstep(.38,.72,detail);
                            field=shock*(.55+.45*brokenEdge)+mist*.24;
                        }else if(mode<1.5){
                            float spiral=a-4.25*log(r+.045)-t*1.22+(detail-.5)*1.4;
                            float ribbon=exp(-pow(sin(spiral)*r*10.5,2.));
                            float lift=1.-smoothstep(-.72,.8,q.y+.18*sin(a*2.4-t*1.3));
                            field=ribbon*(.3+.7*lift)*(.72+.28*sin(t*1.8+a*1.6))+mist*.2;
                        }else if(mode<2.5){
                            vec2 ink=q+vec2(.10*sin(q.y*5.+t*.7),t*.22);
                            float veins=fbm(ink*vec2(3.3,5.2)+vec2(0.,t*.13));
                            float softDrips=fbm(ink*vec2(8.,2.3)+vec2(uSeed,-t*.2));
                            field=smoothstep(.34,.7,veins)*(.62+.38*smoothstep(.32,.74,softDrips))*(1.-smoothstep(-.22,1.,q.y));
                        }else if(mode<3.5){
                            vec2 turbulence=q+vec2(fbm(q*6.+vec2(t*1.4,-t*1.8)),fbm(q*7.-vec2(t*1.9,t*1.2)))*.38;
                            float jagged=1.-smoothstep(.08,.42,abs(sin(turbulence.x*12.+t*2.+detail*7.)));
                            float burst=exp(-abs(r-(.28+.38*fract(t*.17+float(i)*.29)+(base-.5)*.2))*13.);
                            field=fbm(turbulence*7.+t*.8)*.54+jagged*.22+burst*.42;
                        }else if(mode<4.5){
                            float breath=.5+.5*sin(t*.62+float(i)*.73);
                            float contour=length(q*vec2(.9,1.08))+.065*sin(q.x*4.3+detail*5.)+.045*sin(q.y*5.1-base*4.);
                            float wave=exp(-abs(contour-(.16+breath*.68))*11.);
                            field=wave*(1.-smoothstep(.74,1.1,r))*(.58+.42*detail);
                        }else if(mode<5.5){
                            vec2 tangled=q;
                            tangled+=vec2(fbm(q*4.8+vec2(t*.45,-t*.7)),fbm(q.yx*5.4-vec2(t*.8,t*.38)))*(.24+.14*sin(t*.71+base*5.));
                            float thread=abs(fbm(tangled*8.+vec2(t*.13,-t*.19))-fbm(tangled.yx*7.2-vec2(t*.17,t*.11)));
                            field=exp(-thread*10.)*(1.-smoothstep(.78,1.14,length(tangled)))*(.4+.6*detail);
                        }else if(mode<6.5){
                            float contraction=.16+.12*(.5+.5*sin(t*.74+base*7.));
                            float tremor=.035*sin(t*7.+detail*13.)+.022*sin(t*11.+q.x*17.);
                            float edge=abs(r-(contraction+tremor));
                            field=exp(-edge*19.)*(.5+.5*fbm(q*9.+t*1.3));
                        }else if(mode<7.5){
                            float bands=sin((q.y+.08*sin(q.x*1.7+t*.2))*7.2-t*.38);
                            field=exp(-bands*bands*2.2)*(.42+.58*base);
                        }else{
                            float spiral=a-3.3*log(r+.05)-t*.55+(detail-.5)*.8;
                            field=exp(-pow(sin(spiral)*r*8.5,2.))*(.58+.42*base);
                        }
                        float ink=clamp(field,0.,1.);
                        float filament=exp(-abs(detail-(.48+.12*(fine-.5)))*18.);
                        float volume=mist*(.10+.22*detail);
                        color+=uColors[i]*w*(ink*(.36+uEnergy*.5)+volume+filament*ink*.24);
                        total+=ink*w;
                    }
                }
                float halo=exp(-length(p)*2.1)*.045;
                color+=vec3(.16,.11,.24)*(halo+min(total,.55)*.08);
                float vignette=1.-smoothstep(.68,1.48,length((vUv-.5)*vec2(1.05,1.)));
                gl_FragColor=vec4(color*vignette,1.);
            }`,
            uniforms: {
                uTime: { value: 0 }, uSeed: { value: artSeed * .001 }, uEnergy: { value: artIntensity },
                uModes: { value: new Float32Array(6) }, uSpeeds: { value: new Float32Array(6) },
                uOrigins: { value: new Float32Array(12) },
                uColors: { value: Array.from({ length: 6 }, () => new THREE.Color(.08, .04, .12)) },
                uWeights: { value: new Float32Array(6) }
            },
            depthWrite: false
        });
        fluidMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), fluidMaterial);
        fluidMesh.position.z = -1.2;
        webglScene.add(fluidMesh);

        particleGeometry = new THREE.BufferGeometry();
        const count = Math.min(1400, Math.max(300, Math.floor(window.innerWidth * window.innerHeight / 2800)));
        particleGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
        particleGeometry.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
        particleGeometry.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(count), 1));
        particleGeometry.setAttribute("aPhase", new THREE.BufferAttribute(new Float32Array(count), 1));
        particleGeometry.setAttribute("aBehavior", new THREE.BufferAttribute(new Float32Array(count), 1));
        particleGeometry.setAttribute("aOrigin", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
        particleGeometry.setAttribute("aVelocity", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
        particleGeometry.setAttribute("aSpeed", new THREE.BufferAttribute(new Float32Array(count), 1));
        particleMaterial = new THREE.ShaderMaterial({
            vertexShader: `precision highp float;attribute float aSize,aPhase,aBehavior,aSpeed;attribute vec3 aColor;attribute vec2 aOrigin,aVelocity;varying vec3 vColor;varying vec2 vTrail;varying float vAlpha,vBehavior,vPhase;uniform float uTime;void main(){vec3 p=position;float t=uTime*aSpeed;vec2 radial=normalize(p.xy-aOrigin+vec2(.0001));float b=aBehavior;
            if(b<.5){float wave=fract(t*.38+aPhase*.159);float kick=wave*wave*3.7;p.xy=aOrigin+radial*kick+aVelocity*(wave*wave*1.6);p.z+=sin(wave*18.+aPhase)*.12;vAlpha=1.-smoothstep(.7,1.,wave);}
            else if(b<1.5){float r=length(p.xy);float a=atan(p.y,p.x)+t*.92+aPhase*.025;p.xy=vec2(cos(a),sin(a))*r;p.y=mod(position.y+t*.28+2.0,4.0)-2.0+sin(t*2.1+aPhase)*.17;p.x+=sin(t*1.05+aPhase)*.08;vAlpha=.65+.35*sin(t*2.1+aPhase);}
            else if(b<2.5){p.x=position.x*.94+sin(t*.35+aPhase)*.025;p.y=mod(position.y-t*(.34+.2*fract(aPhase*3.)),3.9)-1.95;p.z+=sin(t*.2+aPhase)*.04;vAlpha=(.32+.68*smoothstep(-1.8,.85,position.y))*(1.-.28*fract(t*.22+aPhase*.159));}
            else if(b<3.5){float wave=fract(t*.3+aPhase*.159);float accel=wave*wave*4.4;p.xy=aOrigin+radial*accel+aVelocity*(wave*wave*2.4);float shard=sin(t*18.+aPhase*9.)*cos(t*13.+position.x*12.);p.xy+=vec2(-radial.y,radial.x)*shard*.16;p.z+=shard*.22;vAlpha=.55+.45*sin(wave*3.14159);}
            else if(b<4.5){float r=length(position.xy);float breath=.94+.08*(.5+.5*sin(t*.48+aPhase));float ring=mod(r+t*.13,3.3)*breath;float a=atan(position.y,position.x)+sin(t*.21+aPhase)*.08;p.xy=vec2(cos(a),sin(a))*ring;p.z+=sin(t*.3+aPhase)*.08;vAlpha=1.-smoothstep(2.6,3.3,ring);}
            else if(b<5.5){float cluster=0.35+.2*sin(t*.77+aPhase*4.);float jx=sin(t*8.7+aPhase*29.)*cos(t*5.9+position.y*13.);float jy=cos(t*9.3+aPhase*23.)*sin(t*6.7+position.x*11.);p.xy=aOrigin+(position.xy-aOrigin)*cluster+vec2(jx,jy)*(.1+.08*sin(t*1.9+aPhase));p.z+=sin(t*7.+aPhase*19.)*.12;vAlpha=.65+.35*sin(t*4.+aPhase);}
            else if(b<6.5){float contraction=.14+.86*abs(sin(t*.42+aPhase*.2));float scatter=smoothstep(.88,1.,fract(t*.16+aPhase*.159));float tremor=sin(t*11.+aPhase*17.)*.065;p.xy=aOrigin+(position.xy-aOrigin)*(contraction+scatter*.9)+radial*tremor;p.z+=scatter*sin(aPhase*11.)*.3;vAlpha=.5+.5*contraction;}
            else if(b<7.5){p.x+=sin(t*.42+position.y*1.8+aPhase)*.08;p.y+=sin(t*.31+position.x*1.3+aPhase)*.06;p.z+=sin(t*.24+aPhase)*.08;vAlpha=.72+.28*sin(t*.5+aPhase);}
            else {float r=length(position.xy);float a=atan(position.y,position.x)+t*.48+log(r+.08)*.16;p.xy=vec2(cos(a),sin(a))*r;p.y+=t*.08;vAlpha=.7+.3*sin(t+aPhase);}
            vPhase=aPhase;
            if(b>1.5&&b<2.5)vTrail=vec2(0.,-1.);else vTrail=normalize(p.xy-position.xy+aVelocity*.025+vec2(.0001));
            vec4 mv=modelViewMatrix*vec4(p,1.);
            float elongation=(b<.5||b>2.5&&b<3.5)?1.28:(b>1.5&&b<2.5?1.5:(b>5.5&&b<6.5?1.12:1.));
            gl_PointSize=aSize*elongation*(3.2/(1.-max(-mv.z,1.)*-.18));
            gl_Position=projectionMatrix*mv;vColor=aColor;vBehavior=b;}`,
            fragmentShader: `precision highp float;varying vec3 vColor;varying vec2 vTrail;varying float vAlpha,vBehavior,vPhase;uniform float uTime;
            void main(){vec2 q=gl_PointCoord-.5;vec2 dir=normalize(vTrail+vec2(.0001));vec2 sideDir=vec2(-dir.y,dir.x);float along=dot(q,dir),side=dot(q,sideDir);float trail=0.;
            if(vBehavior<.5)trail=.72;else if(vBehavior>1.5&&vBehavior<2.5)trail=.82;else if(vBehavior>2.5&&vBehavior<3.5)trail=.78;else if(vBehavior>5.5&&vBehavior<6.5)trail=.34;else if(vBehavior>3.5&&vBehavior<4.5)trail=.22;
            float bodyDistance=length(vec2(side*2.15,along*(1.35-trail*.92)));float body=1.-smoothstep(.16,.5,bodyDistance);float tail=1.-smoothstep(-.47,.08,along);tail*=1.-smoothstep(.025,.25,abs(side));float core=1.-smoothstep(.015,.17,length(q));float glow=1.-smoothstep(.08,.5,length(q));
            float sparkle=0.;if(vBehavior<.5)sparkle=pow(max(0.,1.-abs(along)*22.),7.)*pow(max(0.,1.-abs(side)*34.),5.)*(.45+.55*abs(sin(uTime*13.+vPhase*23.)));
            float alpha=clamp((body+tail*trail*.72)*(vAlpha*.72+.18)+core*.2+glow*.12*vAlpha,0.,1.);
            vec3 light=vColor*(.72+core*.65+glow*.18)+vec3(sparkle*.72);gl_FragColor=vec4(light,alpha);}`,
            uniforms: { uTime: { value: 0 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
        });
        particlePoints = new THREE.Points(particleGeometry, particleMaterial);
        particlePoints.visible = artMode === "particles";
        webglScene.add(particlePoints);

        webglAvailable = true;
        artCanvas.style.display = "block";
        fallbackCanvas.style.display = "none";
        resizeArtworkCanvas();
        updateWebGLEmotionData();
        return true;
    } catch (error) {
        console.warn("WebGL unavailable; using lightweight fallback.", error);
        webglAvailable = false;
        artCanvas.style.display = "none";
        fallbackCanvas.style.display = "block";
        return false;
    }
}

function updateWebGLEmotionData() {
    if (!webglAvailable) return;
    const layers = artLayers.length ? artLayers : [{ name: "neutral", weight: 1, profile: emotionProfiles.neutral }];
    const modes = fluidMaterial.uniforms.uModes.value;
    const speeds = fluidMaterial.uniforms.uSpeeds.value;
    const origins = fluidMaterial.uniforms.uOrigins.value;
    for (let i = 0; i < 6; i++) {
        const layer = layers[i];
        if (!layer) {
            fluidMaterial.uniforms.uColors.value[i].setRGB(.025, .018, .04);
            fluidMaterial.uniforms.uWeights.value[i] = 0;
            modes[i] = 7; speeds[i] = .5; origins[i * 2] = 0; origins[i * 2 + 1] = 0;
            continue;
        }
        const rgb = layer.profile.colors[0].split(",").map(v => Number(v) / 255);
        fluidMaterial.uniforms.uColors.value[i].setRGB(rgb[0], rgb[1], rgb[2]);
        fluidMaterial.uniforms.uWeights.value[i] = layer.weight;
        modes[i] = behaviorCodes[behaviorForEmotion(layer.name)];
        speeds[i] = layer.profile.speed;
        const originSeed = artSeed + i * 971;
        origins[i * 2] = (hashRandom(originSeed * 1.17) - .5) * 1.15;
        origins[i * 2 + 1] = (hashRandom(originSeed * 2.31) - .5) * .72;
    }
    fluidMaterial.uniforms.uSeed.value = artSeed * .001;
    fluidMaterial.uniforms.uEnergy.value = artIntensity;

    const count = particleGeometry.attributes.position.count;
    for (let i = 0; i < count; i++) {
        const roll = hashRandom(i * 17.17 + artSeed * 1.71);
        let cumulative = 0, li = layers.length - 1;
        for (let j = 0; j < layers.length; j++) { cumulative += layers[j].weight; if (roll <= cumulative) { li = j; break; } }
        const layer = layers[li], profile = layer.profile;
        const pos = particleGeometry.attributes.position.array;
        const rx = hashRandom(i * 91.73 + artSeed * 1.13);
        const ry = hashRandom(i * 47.11 + artSeed * 2.29);
        const rz = hashRandom(i * 131.97 + artSeed * 3.71);
        pos[i * 3] = (rx - .5) * Math.min(6.1, 3.6 * artWidth / Math.max(artHeight, 1));
        pos[i * 3 + 1] = (ry - .5) * 3.7;
        pos[i * 3 + 2] = (rz - .5) * .7;
        const rgb = profile.colors[i % profile.colors.length].split(",").map(v => Number(v) / 255);
        const colors = particleGeometry.attributes.aColor.array;
        const sizes = particleGeometry.attributes.aSize.array;
        const phases = particleGeometry.attributes.aPhase.array;
        const behaviors = particleGeometry.attributes.aBehavior.array;
        const origins = particleGeometry.attributes.aOrigin.array;
        const velocities = particleGeometry.attributes.aVelocity.array;
        const layerSeed = artSeed + li * 919;
        const mode = behaviorCodes[behaviorForEmotion(layer.name)];
        const theta = hashRandom(i * 71.3 + layerSeed) * Math.PI * 2;
        const originX = (hashRandom(layerSeed * 1.19) - .5) * 1.45 + (mode === 0 || mode === 3 ? (hashRandom(i * 5.7 + layerSeed) - .5) * 1.5 : 0);
        const originY = (hashRandom(layerSeed * 2.41) - .5) * .9 + (mode === 0 || mode === 3 ? (hashRandom(i * 8.9 + layerSeed) - .5) * 1.0 : 0);
        colors[i * 3] = rgb[0]; colors[i * 3 + 1] = rgb[1]; colors[i * 3 + 2] = rgb[2];
        sizes[i] = (1.8 + hashRandom(i * 11 + artSeed) * 5.2) * (.65 + layer.weight * .72);
        phases[i] = hashRandom(i * 13 + artSeed) * Math.PI * 2;
        behaviors[i] = mode;
        origins[i * 2] = originX; origins[i * 2 + 1] = originY;
        velocities[i * 2] = Math.cos(theta) * (.3 + hashRandom(i * 3.3 + layerSeed) * .8);
        velocities[i * 2 + 1] = Math.sin(theta) * (.3 + hashRandom(i * 4.7 + layerSeed) * .8);
        particleGeometry.attributes.aSpeed.array[i] = profile.speed;
    }
    for (const name of ["position", "aColor", "aSize", "aPhase", "aBehavior", "aOrigin", "aVelocity", "aSpeed"]) particleGeometry.attributes[name].needsUpdate = true;
}

function disposeWebGLArtwork() {
    stopArtworkAnimation();
    particleGeometry?.dispose(); particleMaterial?.dispose(); fluidMaterial?.dispose();
    if (fluidMesh) { fluidMesh.geometry?.dispose(); webglScene?.remove(fluidMesh) }
    if (particlePoints) webglScene?.remove(particlePoints);
    composer?.passes.forEach(pass => pass.dispose?.()); composer = null; bloomPass = null; fluidMesh = null; particlePoints = null; particleGeometry = null; particleMaterial = null; fluidMaterial = null; webglScene = null; webglCamera = null; webglRenderer?.dispose(); webglRenderer = null; webglAvailable = false;
}

function openArtwork(analysis) {
    artLayers = analysis.layers;
    // Mix a prompt-independent nonce into the stable emotion signature so every
    // rendering has its own composition, including repeated identical inputs.
    artSeed = (Math.floor(Math.random() * 100000) + (++artworkNonce * 7919) + analysis.emotions.reduce((seed, e) => seed + Math.round(e.score * 1000), 0)) % 100000 + 1;
    artIntensity = Math.max(.25, analysis.dominantScore || .25);
    const dominantName = analysis.dominantLabel.replace(/^./, c => c.toUpperCase()); detectedEmotion.textContent = dominantName.toUpperCase();
    const secondary = artLayers.slice(1, 3).map(l => l.name.charAt(0).toUpperCase() + l.name.slice(1)); emotionCaption.textContent = secondary.length ? `${dominantName} with ${secondary.join(" + ")} layers` : `${dominantName} emotional field`;
    artworkId.textContent = `ART_${String(Math.floor(Math.random() * 900) + 100)}`;
    stopLandingAnimation(); artworkActive = true; document.body.classList.add("artwork-active"); artworkScreen.classList.add("active"); artworkScreen.setAttribute("aria-hidden", "false");
    initWebGLArtwork(); resizeArtworkCanvas(); updateWebGLEmotionData(); adaptiveScale = 1; lowFrameSamples = 0; lastFrameTime = performance.now(); startArtworkAnimation();
}

function closeArtwork() {
    stopArtworkAnimation();
    artworkActive = false;
    artworkScreen.classList.remove("active");
    artworkScreen.setAttribute("aria-hidden", "true");
    document.body.classList.remove("artwork-active");
    disposeWebGLArtwork();
    artLayers = [];
    textarea.focus();
    startLandingAnimation();
}

form.addEventListener("submit", async event => { event.preventDefault(); const text = textarea.value.trim(); if (!text) { textarea.focus(); form.classList.add("needs-emotion"); window.setTimeout(() => form.classList.remove("needs-emotion"), 500); return; } const label = button.querySelector("span"); label.textContent = "Analyzing your emotions..."; button.disabled = true; apiStatus.className = "api-status"; apiStatus.textContent = "Connecting to UltraBERT 380M..."; try { const analysis = await analyzeEmotionWithHuggingFace(text); apiStatus.textContent = ""; openArtwork(analysis); } catch (error) { console.error("Hugging Face emotion analysis failed:", error); apiStatus.className = "api-status error"; if (isAuthenticationError(error)) { apiStatus.textContent = "Authentication required. Add an optional token below."; tokenSettings.open = true; } else apiStatus.textContent = "Emotion service unavailable. Please try again shortly."; } finally { label.textContent = "Generate Art"; button.disabled = false; } });

backButton.addEventListener("click", closeArtwork);
modeButtons.forEach(modeButton => modeButton.addEventListener("click", () => { artMode = modeButton.dataset.mode; modeButtons.forEach(buttonItem => { const active = buttonItem === modeButton; buttonItem.classList.toggle("active", active); buttonItem.setAttribute("aria-pressed", String(active)); }); if (particlePoints) particlePoints.visible = artMode === `particles`; if (fluidMesh) fluidMesh.visible = artMode === `fluid`; startArtworkAnimation(); }));
textarea.addEventListener("input", () => { counter.textContent = `${String(textarea.value.length).padStart(2, "0")} / 280`; });
motionToggle.addEventListener("click", () => {
    motionEnabled = !motionEnabled;
    motionToggle.setAttribute("aria-pressed", String(motionEnabled));
    motionLabel.textContent = motionEnabled ? "Motion on" : "Motion off";
    if (motionEnabled) artRenderTime = performance.now();
});
window.addEventListener("resize", () => { if (!artworkActive) return; if (artResizeFrameId !== null) cancelAnimationFrame(artResizeFrameId); artResizeFrameId = requestAnimationFrame(() => { artResizeFrameId = null; resizeArtworkCanvas(); startArtworkAnimation(); }); });
window.addEventListener("resize", () => { if (!artworkActive) resizeCanvas(); });
window.addEventListener("keydown", event => { if (event.key === `Escape` && artworkActive) closeArtwork(); });
tokenInput.addEventListener("input", () => { huggingFaceToken = tokenInput.value.trim(); if (activeApiClient && activeApiClientToken !== huggingFaceToken) { activeApiClient = null; activeApiClientToken = ""; } });

initWebGLArtwork(); resizeCanvas(); startLandingAnimation(); resizeArtworkCanvas();

function hashRandom(value) {
    const x = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
}
