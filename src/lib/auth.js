import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { getMongoClient, getDb } from "@/lib/db";
import { USER_ROLES } from "@/lib/constants";

/**
 * Better Auth configuration for IDeons.
 *
 * Security notes:
 * - The customer `role` is server-owned: `input: false` means a public
 *   signup can NEVER send a role field. Only a trusted admin action (or the
 *   provisioning script) may promote a user to `admin`.
 * - Cookies are secure in production and use SameSite=lax so that the session
 *   survives normal same-site navigation while blocking cross-site POSTs.
 */

const globalAuth = Symbol.for("ideons.auth");

function normalizeOrigin(value) {
  if (!value) return null;
  try {
    const url = new URL(String(value).trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

function configuredTrustedOrigins() {
  const candidates = [
    process.env.BETTER_AUTH_URL,
    process.env.NEXT_PUBLIC_BETTER_AUTH_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : null,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null,
    "https://ideons.vercel.app",
    "http://localhost:*",
    "http://127.0.0.1:*",
  ];
  return [...new Set(candidates.map(normalizeOrigin).filter(Boolean))];
}

function resolveTrustedOrigins(request) {
  const origins = configuredTrustedOrigins();
  if (!request) return origins;

  // The public origin of this request is always safe to trust: a browser
  // cross-site request carries the attacker's origin, which will not match
  // the request host. This keeps mobile/LAN, preview and custom-domain
  // deployments working without weakening cross-site protection.
  try {
    const requestOrigin = new URL(request.url).origin;
    if (requestOrigin.startsWith("http://") || requestOrigin.startsWith("https://")) {
      origins.push(requestOrigin);
    }
  } catch {
    // Ignore malformed request URLs.
  }

  const originHeader = request.headers?.get?.("origin");
  const hostHeader =
    request.headers?.get?.("x-forwarded-host") || request.headers?.get?.("host");
  if (originHeader && hostHeader) {
    try {
      const parsedOrigin = new URL(originHeader);
      const requestHost = hostHeader.split(",")[0].trim();
      if (parsedOrigin.host === requestHost) origins.push(parsedOrigin.origin);
    } catch {
      // Ignore malformed Origin headers.
    }
  }

  return [...new Set(origins)];
}

function buildAuth() {
  const client = getMongoClient();
  const db = process.env.MONGODB_DB || "Marcateplace2";

  return betterAuth({
    baseURL: process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_BETTER_AUTH_URL || "http://localhost:3000",
    secret: process.env.BETTER_AUTH_SECRET,
    trustedOrigins: resolveTrustedOrigins,
    database: mongodbAdapter(client.db(db), { client }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      // Accounts are created explicitly through /signup - sign-in requires an
      // existing account.
      disableSignUp: false,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // refresh daily
      cookieCache: {
        enabled: true,
        maxAge: 60 * 60 * 24,
      },
    },
    user: {
      additionalFields: {
        role: {
          type: "string",
          defaultValue: USER_ROLES.CUSTOMER,
          input: false, // never trusted from the client
        },
        phone: {
          type: "string",
          defaultValue: "",
          input: true,
        },
      },
    },
    advanced: {
      // Let Better Auth decide the Secure flag from the configured base URL
      // (https -> Secure, http -> not Secure). Forcing it in production broke
      // sign-in on mobile/LAN when the app is served over plain HTTP.
      cookies: {
        session_token: {
          attributes: {
            httpOnly: true,
            sameSite: "lax",
            path: "/",
          },
        },
      },
      database: {
        generateId: false,
      },
    },
  });
}

export function getAuth() {
  const g = globalThis;
  if (!g[globalAuth]) g[globalAuth] = buildAuth();
  return g[globalAuth];
}

export const auth = getAuth();

/** Invalidate the cached instance (used by tests / HMR safety). */
export function resetAuthCache() {
  delete globalThis[globalAuth];
}

/** Exposed for scripts that need the raw db handle with the same config. */
export async function getAuthDb() {
  await getDb();
  return getAuth();
}
