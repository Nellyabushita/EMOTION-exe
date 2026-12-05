import { DurableObject } from "cloudflare:workers";

const FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const MODEL_ID = "@cf/black-forest-labs/flux-1-schnell";
const MAX_PROMPT_LENGTH = 1000;
const MAX_REQUEST_BYTES = 16_000;
const USER_LIMITS = { perMinute: 2, perDay: 8, minuteMs: 60_000, dayMs: 86_400_000 };
let lastJwksRefresh = 0;

export class UserGenerationLimit extends DurableObject {
    constructor(ctx, env) {
        super(ctx, env);
        this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS generation_log (created_at_ms INTEGER NOT NULL)");
    }

    async consume(now) {
        const dayStart = now - USER_LIMITS.dayMs;
        const minuteStart = now - USER_LIMITS.minuteMs;
        this.ctx.storage.sql.exec("DELETE FROM generation_log WHERE created_at_ms <= ?", dayStart);
        const dailyCount = this.ctx.storage.sql.exec("SELECT COUNT(*) AS count FROM generation_log").toArray()[0].count;
        if (dailyCount >= USER_LIMITS.perDay) return { allowed: false, reason: "daily" };
        const minuteCount = this.ctx.storage.sql.exec("SELECT COUNT(*) AS count FROM generation_log WHERE created_at_ms > ?", minuteStart).toArray()[0].count;
        if (minuteCount >= USER_LIMITS.perMinute) return { allowed: false, reason: "minute" };
        this.ctx.storage.sql.exec("INSERT INTO generation_log (created_at_ms) VALUES (?)", now);
        return { allowed: true };
    }
}

function responseJson(body, status, origin) {
    const headers = new Headers({
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
    });
    if (origin) {
        headers.set("Access-Control-Allow-Origin", origin);
        headers.set("Vary", "Origin");
    }
    return new Response(JSON.stringify(body), { status, headers });
}

function allowedOrigin(origin, env) {
    if (!origin) return false;
    const allowlist = (env.ALLOWED_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean);
    return allowlist.includes(origin);
}

function decodeBase64Url(value) {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
    const binary = atob(base64);
    return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function decodeJsonPart(value) {
    return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}

async function loadFirebaseKeys() {
    const cache = caches.default;
    const cacheKey = new Request(FIREBASE_JWKS_URL);
    let response = await cache.match(cacheKey);
    if (!response) {
        const upstream = await fetch(FIREBASE_JWKS_URL, { headers: { Accept: "application/json" } });
        if (!upstream.ok) throw new Error("Firebase signing keys are temporarily unavailable.");
        const body = await upstream.text();
        response = new Response(body, {
            headers: {
                "Content-Type": "application/json",
                "Cache-Control": "public, max-age=3600"
            }
        });
        await cache.put(cacheKey, response.clone());
    }
    return response.json();
}

async function getFirebaseKey(kid) {
    let keySet = await loadFirebaseKeys();
    let jwk = keySet.keys?.find(key => key.kid === kid && key.kty === "RSA");
    if (!jwk && Date.now() - lastJwksRefresh > 300_000) {
        lastJwksRefresh = Date.now();
        await caches.default.delete(new Request(FIREBASE_JWKS_URL));
        keySet = await loadFirebaseKeys();
        jwk = keySet.keys?.find(key => key.kid === kid && key.kty === "RSA");
    }
    if (!jwk) throw new Error("Firebase signing key was not found.");
    return crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
}

async function verifyFirebaseIdToken(request, projectId) {
    const authorization = request.headers.get("Authorization") || "";
    const tokenMatch = /^Bearer\s+([^\s]+)$/i.exec(authorization);
    if (!tokenMatch || !projectId) throw new Error("Sign in with your EMOTION.exe account to generate a dream.");

    const tokenParts = tokenMatch[1].split(".");
    if (tokenParts.length !== 3) throw new Error("Your login token is invalid. Sign in again.");
    const [encodedHeader, encodedPayload, encodedSignature] = tokenParts;
    const header = decodeJsonPart(encodedHeader);
    const claims = decodeJsonPart(encodedPayload);
    if (header.alg !== "RS256" || typeof header.kid !== "string") throw new Error("Your login token is invalid. Sign in again.");

    const key = await getFirebaseKey(header.kid);
    const signedData = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`);
    const validSignature = await crypto.subtle.verify({ name: "RSASSA-PKCS1-v1_5" }, key, decodeBase64Url(encodedSignature), signedData);
    const now = Math.floor(Date.now() / 1000);
    const validClaims = claims.aud === projectId
        && claims.iss === `https://securetoken.google.com/${projectId}`
        && typeof claims.sub === "string"
        && claims.sub.length > 0
        && claims.sub.length <= 128
        && Number.isFinite(claims.exp)
        && claims.exp > now
        && Number.isFinite(claims.iat)
        && claims.iat <= now + 60
        && Number.isFinite(claims.auth_time)
        && claims.auth_time <= now + 60;
    if (!validSignature || !validClaims) throw new Error("Your login has expired or is invalid. Sign in again.");
    return claims.sub;
}

function makeDreamPrompt(description) {
    return [
        "Create one richly detailed, cinematic dream image from the complete description below.",
        "Treat every described subject, relationship, color, setting, and surreal detail as important. Invent a coherent composition for anything unusual rather than replacing it with a generic landscape.",
        "Use immersive depth, atmospheric perspective, tactile materials, expressive lighting, nuanced shadows, layered foreground and background, and an artistic, mysterious dreamlike mood.",
        "Make the image feel like a polished frame from an original fantasy film. No captions, lettering, borders, or watermarks.",
        `Full dream description: ${description}`
    ].join("\n\n");
}

export default {
    async fetch(request, env) {
        const origin = request.headers.get("Origin") || "";
        const isAllowed = allowedOrigin(origin, env);
        if (request.method === "OPTIONS") {
            if (!isAllowed) return new Response(null, { status: 403 });
            return new Response(null, {
                status: 204,
                headers: {
                    "Access-Control-Allow-Origin": origin,
                    "Access-Control-Allow-Methods": "POST, OPTIONS",
                    "Access-Control-Allow-Headers": "Authorization, Content-Type",
                    "Access-Control-Max-Age": "600",
                    "Vary": "Origin"
                }
            });
        }

        const url = new URL(request.url);
        if (request.method === "GET" && url.pathname === "/health") {
            return responseJson({ ok: true, service: "emotion-dream-image" }, 200, isAllowed ? origin : "");
        }
        if (request.method !== "POST" || url.pathname !== "/generate") {
            return responseJson({ error: "This Dream service route was not found." }, 404, isAllowed ? origin : "");
        }
        if (!isAllowed) return responseJson({ error: "This website origin is not allowed." }, 403, "");
        if (!env.AI || !env.USER_LIMITS) {
            return responseJson({ error: "The image service is not fully configured." }, 503, origin);
        }

        let userId;
        try {
            userId = await verifyFirebaseIdToken(request, env.FIREBASE_PROJECT_ID);
        } catch (error) {
            const message = error?.message || "Sign in before generating a dream.";
            const status = /sign in|login|token/i.test(message) ? 401 : 503;
            return responseJson({ error: message }, status, origin);
        }

        try {
            const contentLength = Number(request.headers.get("Content-Length") || 0);
            if (contentLength > MAX_REQUEST_BYTES) return responseJson({ error: "Dream descriptions must be 1000 characters or fewer." }, 413, origin);
            let body;
            try {
                const rawBody = await request.text();
                if (rawBody.length > MAX_REQUEST_BYTES) return responseJson({ error: "Dream descriptions must be 1000 characters or fewer." }, 413, origin);
                body = JSON.parse(rawBody);
            } catch {
                return responseJson({ error: "Send the dream description as JSON." }, 400, origin);
            }
            const description = typeof body?.prompt === "string" ? body.prompt.trim() : "";
            if (!description) return responseJson({ error: "Describe your dream before generating an image." }, 400, origin);
            if (description.length > MAX_PROMPT_LENGTH) return responseJson({ error: `Dream descriptions must be ${MAX_PROMPT_LENGTH} characters or fewer.` }, 413, origin);

            const userLimiterId = env.USER_LIMITS.idFromName(userId);
            const userLimiter = env.USER_LIMITS.get(userLimiterId);
            const allowance = await userLimiter.consume(Date.now());
            if (!allowance.allowed) {
                const message = allowance.reason === "daily"
                    ? "You've reached the 24-hour limit of 8 dream images for this account. Try again later."
                    : "Please wait a minute before generating another dream image.";
                return responseJson({ error: message }, 429, origin);
            }

            const result = await env.AI.run(MODEL_ID, {
                prompt: makeDreamPrompt(description),
                steps: 4
            });
            if (typeof result?.image !== "string" || !result.image.length) throw new Error("The image model returned no image.");

            return responseJson({ dataURI: `data:image/jpeg;charset=utf-8;base64,${result.image}` }, 200, origin);
        } catch (error) {
            console.error("Dream generation failed:", error);
            return responseJson({ error: "The image service is busy or its free daily allowance has been reached. Try again later." }, 503, origin);
        }
    }
};
