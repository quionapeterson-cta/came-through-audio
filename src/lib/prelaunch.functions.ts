import { createServerFn } from "@tanstack/react-start";
import { useSession } from "@tanstack/react-start/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const getTesterAccess = createServerFn({ method: "GET" }).handler(async () => {
  const secret = process.env["SESSION_SECRET"];
  if (!secret) return { unlocked: false };
  const session = await useSession<{ unlocked?: boolean }>({
    password: secret,
    name: "cta-tester-access",
    cookie: { httpOnly: true, secure: true, sameSite: "lax", path: "/" },
  });
  return { unlocked: session.data.unlocked === true };
});

export const unlockTesterAccess = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ passkey: z.string().max(200) }).parse(input))
  .handler(async ({ data }) => {
    const expected = process.env["PRELAUNCH_TESTER_PASSKEY"];
    const secret = process.env["SESSION_SECRET"];
    if (!expected || !secret) return { ok: false };
    const given = createHash("sha256").update(data.passkey.trim()).digest();
    const wanted = createHash("sha256").update(expected.trim()).digest();
    if (!timingSafeEqual(given, wanted)) return { ok: false };
    const session = await useSession<{ unlocked?: boolean }>({
      password: secret,
      name: "cta-tester-access",
      cookie: { httpOnly: true, secure: true, sameSite: "lax", path: "/" },
    });
    await session.update({ unlocked: true });
    return { ok: true };
  });