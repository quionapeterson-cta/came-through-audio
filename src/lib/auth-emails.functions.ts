import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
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

/**
 * Emails a change of sign-in address, from our own mailer (founder, 2026-12-05). The provider's own change mail was the
 * last member-facing email still naming a supabase.co address, so both sides' links are minted here and travel to our
 * `/auth/verify`, which confirms the token and hands over to Profile.
 *
 * Sometimes there are two sides: when the project asks for a change to be confirmed from both addresses, one link is
 * emailed to the new address and one to the address in use now. The provider refuses to mint the second unless that
 * protection is on, which is how this knows whether to send one email or two.
 */
export const requestEmailChange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        newEmail: z.string().trim().toLowerCase().email("Enter a valid email address").max(320),
      })
      .parse(d),
  )
  .handler(async ({ data, context }): Promise<{ ok: true; twoSided: boolean }> => {
    const admin = await db();
    const { data: found, error: readError } = await admin.auth.admin.getUserById(context.userId);
    const current = (found?.user?.email ?? "").trim().toLowerCase();
    if (readError || !current) throw new Error("We couldn't read this account's email. Try again.");
    if (current === data.newEmail) throw new Error("That's already your email.");

    const newSide = await admin.auth.admin.generateLink({
      type: "email_change_new",
      email: current,
      newEmail: data.newEmail,
    });
    const newToken = newSide.data?.properties?.hashed_token;
    if (newSide.error || !newToken) {
      const message = newSide.error?.message ?? "";
      console.warn("Email change link not generated:", message || "no link");
      throw new Error(
        /already|registered|exists/i.test(message)
          ? "That address is already used by another account. Try a different one."
          : "We couldn't start that change. Try again.",
      );
    }

    // Refused when a change only needs the new address confirmed, so this is the answer to "one email or two", not a
    // failure.
    const hereSide = await admin.auth.admin.generateLink({
      type: "email_change_current",
      email: current,
      newEmail: data.newEmail,
    });
    const hereToken = hereSide.error ? null : (hereSide.data?.properties?.hashed_token ?? null);

    // One key per hour per change, so a double click sends one email and a genuine retry later still arrives.
    const hour = Math.floor(Date.now() / 3_600_000);
    const newUrl = authLink(newToken, "email_change");
    const newHtml = emailLayout(
      `<p style="font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#004AAD;margin:0">Email change</p>
<h1 style="font-size:24px;margin:8px 0 16px">Confirm your new email address</h1>
<p style="font-size:15px;line-height:1.6">You asked to make <b>${escapeHtml(data.newEmail)}</b> the sign-in email on your Came Through Audio account. Open the button to confirm this address is yours.</p>
<p style="font-size:15px;line-height:1.6">Your email changes once it's confirmed. Until then, keep signing in with the address you use now, and keep your password somewhere safe. The link works once and expires in one hour.</p>
<p style="margin:24px 0"><a href="${newUrl}" style="background:#004AAD;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:8px;display:inline-block">Confirm this address</a></p>
<p style="font-size:13px;line-height:1.6;color:#666">If the button doesn't work, paste this address into your browser:<br/><span style="word-break:break-all">${newUrl}</span></p>`,
      {
        reason:
          "You're receiving this because someone asked to change the sign-in email on a Came Through Audio account to this address.",
      },
    );
    const sent = await sendMail({
      from: "admin",
      to: [data.newEmail],
      subject: "Confirm your new Came Through Audio email address",
      html: newHtml,
      key: mailKey("email-change-new", current, data.newEmail, hour),
    });
    if (!sent.ok) {
      console.error(`Email change mail failed [${sent.status ?? sent.detail ?? "network"}]`);
      throw new Error(`We couldn't email ${data.newEmail}. Check the address and try again.`);
    }

    if (!hereToken) return { ok: true, twoSided: false };

    const hereUrl = authLink(hereToken, "email_change");
    const hereHtml = emailLayout(
      `<p style="font-size:12px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#004AAD;margin:0">Email change</p>
<h1 style="font-size:24px;margin:8px 0 16px">Confirm the change from this address</h1>
<p style="font-size:15px;line-height:1.6">Someone asked to move your Came Through Audio account to <b>${escapeHtml(data.newEmail)}</b>. Confirm it from the address you use now, so we know the request is yours.</p>
<p style="font-size:15px;line-height:1.6">The change completes only when this link and the one sent to the new address are both opened. Neither one changes anything on its own, and both expire in one hour.</p>
<p style="margin:24px 0"><a href="${hereUrl}" style="background:#004AAD;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:8px;display:inline-block">Confirm the change</a></p>
<p style="font-size:13px;line-height:1.6;color:#666">If the button doesn't work, paste this address into your browser:<br/><span style="word-break:break-all">${hereUrl}</span></p>
<p style="font-size:13px;line-height:1.6;color:#666">If you didn't ask for this, do nothing: your sign-in email stays as it is, and we'd suggest changing your password.</p>`,
      {
        reason:
          "You're receiving this because the sign-in email on this Came Through Audio account was asked to change.",
      },
    );
    const sentHere = await sendMail({
      from: "admin",
      to: [current],
      subject: "Confirm the email change on your Came Through Audio account",
      html: hereHtml,
      key: mailKey("email-change-current", current, data.newEmail, hour),
    });
    if (!sentHere.ok) {
      // This project asks for both addresses, so one email alone can never finish the change: say so rather than leave
      // the member waiting on a link that was never sent. Starting again mints a fresh pair.
      console.error(
        `Email change mail failed [${sentHere.status ?? sentHere.detail ?? "network"}]`,
      );
      throw new Error(
        `We couldn't email the address you use now. Nothing has changed — try again in a moment.`,
      );
    }
    return { ok: true, twoSided: true };
  });
