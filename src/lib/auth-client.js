import { createAuthClient } from "better-auth/react";

// In the browser the auth endpoints always live on the same origin the page
// was loaded from. Using that origin avoids pointing mobile/LAN/preview
// visitors at localhost or a different deployment host.
export const authClient = createAuthClient({
  baseURL:
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_BETTER_AUTH_URL ||
        process.env.BETTER_AUTH_URL ||
        "http://localhost:3000",
});
