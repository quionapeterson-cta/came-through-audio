import { createServerFn } from "@tanstack/react-start";

/** Only these two public browser credentials may be returned; never the OAuth client secret. */
export const getGoogleDriveConfig = createServerFn({ method: "GET" }).handler(async () => {
  const apiKey = process.env["GOOGLE_API_KEY"] || process.env["VITE_GOOGLE_API_KEY"];
  const clientId = process.env["GOOGLE_CLIENT_ID"] || process.env["VITE_GOOGLE_CLIENT_ID"];
  return apiKey && clientId ? { apiKey, clientId } : null;
});