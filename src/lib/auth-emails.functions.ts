import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authLink } from "./auth-links";
import { emailLayout, escapeHtml } from "./email-layout";
import { mailKey, sendMail } from "./mailer";

/**
 * Branded account emails (founder, 2026-11-05). A reset mail used to come straight from the auth provider: default
 * template, no brand, and a link that dropped people on a page with no instructions. We now mint the link ourselves and
 * send our own email, so the shell, the sender and the destination are the same as every other email we write.
 */

async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Emails a password-reset link. Answers the same way whether or not the address exists. */
export const sendPasswordResetEmail = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({ email: z.string().trim().toLowerCase().min(3, "Enter your email").max(320) })
      .parse(d),
  )
  .handler(async ({ data }): Promise<{ ok: true; emailed: boolean }> => {
    const admin = await db();
    const link = await admin.auth.admin.generateLink({ type: "recovery", email: data.email });
    // The token, not the provider's action link (founder, 2026-12-04): the email carries our own address, and our
    // /auth/verify page exchanges the token for a session before handing over to /reset-password.
    const token = link.data?.properties?.hashed_token;
    if (link.error || !token) {
      // Never let this page say whether an account exists.
      console.warn("Password reset link not generated:", link.error?.message ?? "no link");
      return { ok: true, emailed: false };
    }
    const url = authLink(token, "recovery");
    const html = emailLayout(
      `<p style="font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#004AAD;margin:0">Password reset</p>
<h1 style="font-size:24px;margin:8px 0 16px">Choose a new password</h1>
<p style="font-size:15px;line-height:1.6">Use the button below to set a new password for your Came Through Audio account. The link works once and expires in one hour.</p>
<p style="font-size:15px;line-height:1.6">Open <b>Profile → Manage billing</b> afterwards if you also need to update the card on file. We never ask for a password by email.</p>
<p style="margin:24px 0"><a href="${url}" style="background:#004AAD;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:8px;display:inline-block">Choose a new password</a></p>
<p style="font-size:13px;line-height:1.6;color:#666">If the button doesn't work, paste this address into your browser:<br/><span style="word-break:break-all">${url}</span></p>`,
      {
        reason:
          "You're receiving this because someone asked to reset the password for this Came Through Audio account.",
      },
    );
    // One link per hour per address: a double click sends one email, and a genuine retry later still arrives.
    const res = await sendMail({
      from: "admin",
      to: [data.email],
      subject: "Choose a new Came Through Audio password",
      html,
      key: mailKey("password-reset", data.email, Math.floor(Date.now() / 3_600_000)),
    });
    if (!res.ok)
      console.error(`Password reset email failed [${res.status ?? res.detail ?? "network"}]`);
    return { ok: true, emailed: res.ok };
  });

/**
 * Emails a new account's confirmation link, from our own mailer (founder, 2026-12-05). Sign-up used to leave the mail to
 * the auth provider's hosted template, so the one member-facing email every new account receives was the last one naming
 * a company they had never heard of. The account is created by the same call that mints the token, and the link is ours:
 * `/auth/verify` confirms it and hands over to `/verified`, which carries on to the workspace (or to the plan's checkout).
 *
 * With no password this is a resend: an address that has no account is never given one here, so the button in the
 * workspace cannot quietly create a second account.
 */
export const sendSignupConfirmation = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        email: z.string().trim().toLowerCase().min(3, "Enter your email").max(320),
        // Only the sign-up form has it. Without it this is a resend of an existing account's link.
        password: z.string().min(1).max(200).optional(),
        next: z.string().trim().max(300).optional(),
        stageName: z.string().trim().max(120).optional(),
        legalName: z.string().trim().max(120).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }): Promise<{ ok: true; emailed: boolean }> => {
    const admin = await db();
    if (!data.password) {
      const { data: found } = await admin.rpc(
        "billing_find_user" as never,
        { _email: data.email } as never,
      );
      if (typeof found !== "string" || !found) return { ok: true, emailed: false };
    }
    const meta =
      data.stageName || data.legalName
        ? {
            ...(data.stageName ? { stage_name: data.stageName } : {}),
            ...(data.legalName ? { legal_name: data.legalName } : {}),
          }
        : undefined;
    const link = await admin.auth.admin.generateLink({
      type: "signup",
      email: data.email,
      // Read only when the address is new; an account that already exists keeps the password it has.
      password: data.password ?? crypto.randomUUID(),
      ...(meta ? { options: { data: meta } } : {}),
    });
    const token = link.data?.properties?.hashed_token;
    if (link.error || !token) {
      // Answer the same way either way, so this can't be used to ask which addresses have accounts.
      console.warn("Sign-up link not generated:", link.error?.message ?? "no link");
      return { ok: true, emailed: false };
    }
    const url = authLink(token, "signup", data.next);
    const html = emailLayout(
      `<p style="font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#004AAD;margin:0">Welcome</p>
<h1 style="font-size:24px;margin:8px 0 16px">Confirm your email address</h1>
<p style="font-size:15px;line-height:1.6">One click confirms <b>${escapeHtml(data.email)}</b> as the address on your Came Through Audio account.</p>
<p style="font-size:15px;line-height:1.6">Confirming is what keeps your login and your password reset reaching you. Everything on your account already works — this is the address you'll be recognised by. The link works once and expires in one hour.</p>
<p style="margin:24px 0"><a href="${url}" style="background:#004AAD;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:8px;display:inline-block">Confirm my email address</a></p>
<p style="font-size:13px;line-height:1.6;color:#666">If the button doesn't work, paste this address into your browser:<br/><span style="word-break:break-all">${url}</span></p>`,
      {
        reason:
          "You're receiving this because this address was used to create a Came Through Audio account.",
      },
    );
    // One link per hour per address, so a double click sends one email and a genuine resend later still arrives.
    const res = await sendMail({
      from: "admin",
      to: [data.email],
      subject: "Confirm your Came Through Audio email address",
      html,
      key: mailKey("email-confirm", data.email, Math.floor(Date.now() / 3_600_000)),
    });
    if (!res.ok)
      console.error(`Confirmation email failed [${res.status ?? res.detail ?? "network"}]`);
    return { ok: true, emailed: res.ok };
  });
