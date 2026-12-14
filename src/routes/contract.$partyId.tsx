import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Download,
  FileSignature,
  Loader2,
  LogOut,
  Mail,
  PenLine,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { BrandLogo } from "@/components/BrandLogo";
import { SignupCard } from "@/components/SignupCard";
import { StarSky } from "@/components/StarSky";
import { BadgeWatcher } from "@/components/Badges";
import { SIGNATURE_CSS } from "@/lib/signature-font";
import { requestBadgeCheck } from "@/lib/badge-events";
import { Button } from "@/components/ui/button";
import {
  COMPANY_BLUEPRINTS,
  COMPANY_LEGAL_NAME,
  blueprintById,
  renderContract,
} from "@/lib/contract-blueprints";
import { downloadContractPdf } from "@/lib/contract-pdf";
import {
  isCompanyParty,
  signatureLine,
  templateToHtml,
  templateToSigningHtml,
  tokenValues,
  withoutRepeatedLeadingTitle,
  type BlockValues,
  type TemplateBlock,
} from "@/lib/pdf-templates";
import { templateToPdfBytes } from "@/lib/pdf-template-pdf";
import { saveBlob } from "@/lib/catalog";
import { contractBrand } from "@/lib/brand-load";
import { getContractInvite, signContract, type ContractInvite } from "@/lib/contracts";
import {
  isSignTokenShape,
  readSignStep,
  signLinkPartyId,
  signLinkProblem,
  signLinkToken,
  traceSignStep,
  withinSignWait,
} from "@/lib/contract-sign-link";
import { clearReturn, rememberReturn } from "@/lib/password";
import { useServerFn } from "@tanstack/react-start";
import { grantCollaboratorTrial } from "@/lib/collab-trial.functions";
import { getPaymentsEnvironment } from "@/lib/checkout";
import { openSignLink, sendSignCode, signByLink } from "@/lib/contract-sign.functions";

export const Route = createFileRoute("/contract/$partyId")({
  head: () => ({
    meta: [
      { title: "Review & Sign a Contract — Came Through Audio" },
      {
        name: "description",
        content: "Read the full contract and sign it with a free Came Through Audio account.",
      },
      { property: "og:title", content: "You've been asked to sign a contract" },
      {
        property: "og:description",
        content: "Log in or create a free account to read the contract and sign in seconds.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  // Every shape a signing link has ever been sent in is read here (founder, 2026-12-14): `?t=` (the email), `?token=`,
  // `?signerId=` and `?id=`, and the party from the path or from `?id=`, so no link in an inbox can fail to resolve.
  validateSearch: (s: Record<string, unknown>): { t?: string; id?: string } => {
    const token = signLinkToken(s);
    const id = typeof s["id"] === "string" && s["id"].trim() ? s["id"].trim() : undefined;
    if (id || !token) return { ...(id ? { id } : {}) };
    return isSignTokenShape(token) ? { t: token } : {};
  },
  component: ContractSignPage,
});

function ContractSignPage() {
  const { partyId: paramId } = Route.useParams();
  const search = Route.useSearch();
  const partyId = signLinkPartyId(paramId, search) || paramId;
  return search.t ? (
    <LinkSigning partyId={partyId} token={search.t} />
  ) : (
    <AccountSigning partyId={partyId} />
  );
}

function Shell({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="bg-ink text-ink-foreground">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <BrandLogo />
          {right}
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">{children}</main>
    </div>
  );
}

// The sender's brand kit when they have Personal Branding (company agreements and signed-out links keep ours).
const pdf = async (i: ContractInvite) => {
  // A block-built agreement prints as its blocks, with each party's typed signature on its line (founder, 2026-11-16).
  if (i.blocks?.length) {
    const record = (
      p: ContractInvite["parties"][number] | undefined,
      role: "recipient" | "admin",
    ) =>
      p?.signed_at && p.signature_name
        ? {
            kind: "type" as const,
            data: p.signature_name,
            name: p.signature_name,
            signedAt: p.signed_at,
            role,
          }
        : null;
    const bytes = await templateToPdfBytes(
      { name: i.title, tier: "platinum", blocks: i.blocks },
      tokenValues(i.block_values ?? undefined),
      {
        values: i.block_values ?? {},
        signatures: {
          recipient: record(
            i.parties.find((p) => p.signed_at && !isCompanyParty(p)),
            "recipient",
          ),
          admin: record(
            i.parties.find((p) => isCompanyParty(p)),
            "admin",
          ),
        },
        // Each signature finds the line that names its signer, and a signer the template left without a line still
        // gets one (founder, 2026-12-01 — by position, the company signed on the participant's line).
        lineSignatures: i.parties.map((p) =>
          p.signed_at && p.signature_name
            ? signatureLine(
                {
                  name: p.name,
                  role: p.role,
                  isOwner: p.is_owner === true,
                  signedAt: p.signed_at,
                  signatureName: p.signature_name,
                },
                `${COMPANY_LEGAL_NAME} · Company representative`,
              )
            : null,
        ),
      },
    );
    saveBlob(
      new Blob([bytes as unknown as BlobPart], { type: "application/pdf" }),
      `${(i.title.trim() || "contract").replace(/[^\w\- ]+/g, "").trim() || "contract"}${i.status === "signed" ? " - Signed" : ""}.pdf`,
    );
    return;
  }
  await downloadContractPdf({
    title: i.title,
    body: i.body,
    bodyHash: i.body_hash,
    status: i.status,
    brand: i.contract_id ? await contractBrand(i.contract_id) : null,
    company: i.company_title ? { signerTitle: i.company_title } : undefined,
    parties: i.parties.map((p) => ({
      name: p.name,
      role: p.role,
      signedAt: p.signed_at,
      signatureName: p.signature_name,
      signatureHash: p.signature_hash,
      isOwner: p.is_owner === true,
    })),
  });
};

/**
 * The words the signer reads. A contract saved with no body but made from a blueprint prints that blueprint filled with
 * the draft's own details and names, so an empty save never shows a signer a blank agreement (founder, 2026-12-14).
 */
function agreementText(invite: ContractInvite) {
  if (invite.body.trim()) return invite.body;
  const bp =
    blueprintById(invite.blueprint) ?? COMPANY_BLUEPRINTS.find((b) => b.id === invite.blueprint);
  if (!bp) return invite.body;
  return renderContract(
    bp,
    invite.fields ?? {},
    invite.parties.map((p) => ({ role: p.role, legalName: p.name })),
  );
}

/** The agreement, who has signed, and the locked text, shared by both ways of signing. */
function ContractView({
  invite,
  from,
  values,
  doc,
}: {
  invite: ContractInvite;
  from?: string;
  /** Signed-out answers, shown in the document once signing starts. */ values?: BlockValues;
  /** A prebuilt signing document, so typing inside it never reloads the frame. */ doc?: string;
}) {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-primary">
            {from ? `From ${from}` : "Contract"}
          </p>
          <h1 className="mt-1 text-3xl font-bold sm:text-4xl">{invite.title}</h1>
          <p className="text-muted-foreground">You sign as {invite.role}</p>
        </div>
        <Button variant="outline" onClick={() => void pdf(invite)}>
          <Download className="h-4 w-4" />
          {invite.status === "signed" ? "Signed PDF" : "PDF"}
        </Button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border">
        {invite.parties.map((p, i) => (
          <div
            key={i}
            className={`flex items-center justify-between gap-3 px-5 py-3 ${i % 2 ? "bg-muted/50" : ""}`}
          >
            <span className="flex items-center gap-2">
              {p.signed_at ? (
                <Check className="h-4 w-4 text-primary" />
              ) : (
                <span className="h-2 w-2 rounded-full bg-muted-foreground" />
              )}
              <span className="font-semibold">{p.name}</span>
              <span className="text-sm text-muted-foreground">{p.role}</span>
            </span>
            <span className="text-sm text-muted-foreground">
              {p.signed_at ? `Signed ${new Date(p.signed_at).toLocaleDateString()}` : "Waiting"}
            </span>
          </div>
        ))}
      </div>

      {invite.blocks?.length ? (
        <iframe
          data-signing-frame
          title="Agreement"
          sandbox={doc ? "allow-scripts" : ""}
          srcDoc={
            doc ??
            templateToHtml(
              {
                name: invite.title,
                tier: "platinum",
                blocks: withoutRepeatedLeadingTitle(invite.blocks, invite.title),
              },
              tokenValues(invite.block_values ?? undefined),
              invite.signed_at ? (invite.block_values ?? {}) : values,
            )
          }
          className="h-[36rem] w-full rounded-2xl border border-border bg-white"
        />
      ) : (
        <div className="max-h-[36rem] overflow-y-auto whitespace-pre-wrap rounded-2xl border border-border bg-muted/30 p-6 text-sm leading-relaxed">
          {agreementText(invite)}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Contract fingerprint (SHA-256): <span className="break-all">{invite.body_hash}</span>
      </p>
    </>
  );
}

function SignedNote({ invite }: { invite: ContractInvite }) {
  return (
    <div className="rounded-2xl border-2 border-primary p-6 text-center">
      <ShieldCheck className="mx-auto h-10 w-10 text-primary" />
      <p className="mt-3 text-lg font-bold">
        You signed on {new Date(invite.signed_at!).toLocaleString()}.
      </p>
      <p className="text-sm text-muted-foreground">
        {invite.status === "signed"
          ? "Everyone has signed. Download the signed PDF for your records."
          : "We'll email you when everyone has signed, and the signed copy will be here."}
      </p>
    </div>
  );
}

/** What a signer reads when the emailed link is wrong, whatever the check underneath would have said. */
const LINK_PROBLEM = signLinkProblem(new Error(""));

/** Company agreements: no account. The private link opens it; a code emailed to the invited address signs it. */
function LinkSigning({ partyId, token }: { partyId: string; token: string }) {
  const open = useServerFn(openSignLink);
  const sendCode = useServerFn(sendSignCode);
  const signFn = useServerFn(signByLink);
  const [invite, setInvite] = useState<(ContractInvite & { email_hint: string }) | null>(null);
  const [error, setError] = useState("");
  /** The open has finished, answered or not: the spinner shows only until this is true (founder, 2026-12-14). */
  const [loaded, setLoaded] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [consent, setConsent] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  /** What the signer typed into the template's fields and ticked in its choice groups (founder, 2026-11-16). */
  const [values, setValues] = useState<BlockValues>({});
  /** The last signature landed: "It's a done deal!" in the stars (founder, 2026-11-06). */
  const [sky, setSky] = useState(false);
  /** Which step failed and its own reason, small and muted under Try again (founder, 2026-12-14). */
  const [step, setStep] = useState("");

  // A link whose token is too short or badly formed never reaches the server's check: the message says the link is
  // wrong instead of printing the check's own error (founder, 2026-12-12).
  const BAD_LINK = LINK_PROBLEM;
  /**
   * The agreement's own read (founder, 2026-12-14): the private link is the only credential, so nothing here waits on a
   * sign-in or an account. The wait ends after 10 seconds and the spinner always stops, either on the agreement or on a
   * message the signer can act on.
   */
  const load = async () => {
    // The spinner is set in the click that starts a read, so it never waits for the next render to show (founder,
    // 2026-12-14: "loading" that never appears is how the page looked stuck).
    setLoaded(false);
    setStep("");
    if (!isSignTokenShape(token) || !partyId) {
      traceSignStep("linkshape", "bad or missing token");
      setError(BAD_LINK);
      setStep(readSignStep());
      setLoaded(true);
      return;
    }
    traceSignStep("rendering the agreement", "waiting");
    try {
      const i = await withinSignWait(open({ data: { partyId, token } }));
      // A newer field the server left empty reads as "" here, so the page renders instead of stopping on it.
      setInvite(i);
      setError("");
      setValues({ ...(i.block_values ?? {}) });
      traceSignStep("rendering the agreement", "done");
    } catch (e) {
      // Whatever the read answered, the wait is over: the page shows the reason, never a spinner that stays.
      const reason = signLinkProblem(e) || BAD_LINK;
      traceSignStep("rendering the agreement", reason);
      setError(reason);
      setStep(readSignStep());
    } finally {
      setLoaded(true);
    }
  };
  useEffect(() => {
    void load();
  }, [partyId, token]);

  async function requestCode() {
    setBusy(true);
    try {
      await sendCode({ data: { partyId, token } });
      setCodeSent(true);
      toast.success(`Code sent to ${invite?.email_hint}.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't send the code.");
    } finally {
      setBusy(false);
    }
  }

  /** The fields and choice groups this signer fills, taken from the agreement's own blocks. */
  const questions = (invite?.blocks ?? []).flatMap((b) =>
    b.kind === "fields" && b.role === "recipient" ? b.fields : [],
  );
  const groups = (invite?.blocks ?? []).filter(
    (b): b is Extract<TemplateBlock, { kind: "checkboxes" }> =>
      b.kind === "checkboxes" && b.role === "recipient",
  );
  /** What still keeps the Sign button off, named the way the document names it. */
  const unanswered = [
    ...questions
      .filter((f) => f.required && !String(values[f.id] ?? "").trim())
      .map((f) => f.label),
    ...groups
      .filter(
        (g) => g.required && !(Array.isArray(values[g.id]) ? (values[g.id] as string[]).length : 0),
      )
      .map((g) => g.heading),
  ];
  const missing = unanswered.length;

  /**
   * The document itself is the form (founder, 2026-11-16): its fields are typed in place and report every change back.
   * It is built once per agreement on purpose — rebuilding it while the signer types would reload the frame under them.
   */
  const signed = Boolean(invite?.signed_at);
  const doc = useMemo(
    () =>
      invite?.blocks?.length && invite.can_sign && !signed
        ? templateToSigningHtml(
            {
              name: invite.title,
              tier: "platinum",
              blocks: withoutRepeatedLeadingTitle(invite.blocks, invite.title),
            },
            tokenValues(invite.block_values ?? undefined),
            invite.block_values ?? {},
          )
        : "",
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the answers live in the frame, not in this render
    [invite?.contract_id, invite?.title, invite?.can_sign, signed],
  );
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      // Only the signing frame on this page may send answers: its sandbox gives it an opaque ("null") origin.
      const frame =
        document.querySelector<HTMLIFrameElement>("iframe[data-signing-frame]") ??
        document.querySelector("iframe");
      if (!frame || e.source !== frame.contentWindow) return;
      if (e.origin !== "null" && e.origin !== window.location.origin) return;
      const data = e.data as { type?: string; values?: BlockValues } | null;
      // The frame is a sandbox with no access to the app; a message is all it can send.
      if (!data || data.type !== "cta-block-values" || !data.values) return;
      setValues(data.values);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  async function sign() {
    if (!invite) return;
    if (missing > 0) {
      toast.error("Answer the questions marked * first.");
      return;
    }
    if (typed.trim().toLowerCase() !== invite.legal_name.trim().toLowerCase()) {
      toast.error("Type your legal name exactly as listed.");
      return;
    }
    setBusy(true);
    try {
      await signFn({
        data: {
          partyId,
          token,
          code: code.replace(/\D/g, ""),
          signatureName: typed,
          consent: true,
          origin: window.location.origin,
          values,
        },
      });
      const next = await open({ data: { partyId, token } });
      setInvite(next);
      toast.success("Signed! Thank you.");
      // Only the signature that finishes the agreement gets the sky; a partial signature stays a plain confirmation.
      if (next.status === "signed") setSky(true);
      setValues({ ...(next.block_values ?? {}) });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not sign.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      {sky && invite && (
        <StarSky
          rocket
          names={invite.parties.map((p) => p.name)}
          message={invite.parties.map((p) => p.name).join(" X ") || "It's a done deal!"}
          sub="It's a done deal! Every party has signed. The agreement is locked, and the signed copy is ready to download."
          onDone={() => {
            setSky(false);
            requestBadgeCheck();
          }}
        />
      )}
      {error ? (
        <div className="space-y-3 rounded-2xl border border-destructive p-8 text-center">
          <FileSignature className="mx-auto h-8 w-8 text-destructive" />
          <p className="font-semibold">{error}</p>
          <p className="text-sm text-muted-foreground">
            The link may have expired, or an email app may have cut off its end. Open the button in
            your newest email, or ask the sender for a new link.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setError("");
              void load();
            }}
          >
            Try again
          </Button>
          {step && <p className="text-xs text-muted-foreground/70">{step}</p>}
        </div>
      ) : !invite && !loaded ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
      ) : !invite ? (
        <div className="space-y-3 rounded-2xl border border-destructive p-8 text-center">
          <FileSignature className="mx-auto h-8 w-8 text-destructive" />
          <p className="font-semibold">{LINK_PROBLEM}</p>
          <Button
            variant="outline"
            onClick={() => {
              setError("");
              void load();
            }}
          >
            Try again
          </Button>
        </div>
      ) : (
        <div className="space-y-8">
          <ContractView invite={invite} from={COMPANY_LEGAL_NAME} values={values} doc={doc} />
          {!invite.signed_at && invite.can_sign && (questions.length > 0 || groups.length > 0) && (
            <p className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
              <PenLine className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              {missing > 0 ? (
                <>
                  Fill in the agreement above, right where you can read it. Still needed:{" "}
                  <span className="font-semibold text-foreground">{unanswered.join(", ")}</span>.
                </>
              ) : (
                "Everything the agreement asks for is filled in above. Check your answers, then sign below."
              )}
            </p>
          )}
          {invite.signed_at ? (
            <SignedNote invite={invite} />
          ) : invite.can_sign ? (
            <div className="space-y-4 rounded-2xl border-2 border-primary p-6">
              <h2 className="text-xl font-bold">Sign as {invite.role}</h2>
              <p className="text-sm text-muted-foreground">
                No account needed. We'll email a 6-digit code to {invite.email_hint} to confirm it's
                you.
              </p>
              <div className="flex flex-wrap items-end gap-3">
                <Button
                  variant={codeSent ? "outline" : "default"}
                  disabled={busy}
                  onClick={() => void requestCode()}
                >
                  <Mail className="h-4 w-4" />
                  {codeSent ? "Send a new code" : "Send me a code"}
                </Button>
                {codeSent && (
                  <label className="space-y-1 text-sm">
                    <span className="font-medium">Code from your email</span>
                    <input
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={7}
                      placeholder="123 456"
                      className="block w-40 rounded-md border border-input bg-background px-3 py-2 text-lg tracking-widest"
                    />
                  </label>
                )}
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                />
                I've read the full agreement above, agree to its terms, and agree to sign
                electronically. My typed name is my legal signature. If this artist is on an artist
                seat, the account that pays for it can read this agreement and who signed it.
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-medium">
                  Type your legal name to sign:{" "}
                  <span className="font-bold">{invite.legal_name}</span>
                </span>
                <input
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder={invite.legal_name}
                  className="w-full rounded-md border border-input bg-background px-3 py-3 text-2xl"
                  style={{ fontFamily: SIGNATURE_CSS }}
                />
              </label>
              <p className="text-xs text-muted-foreground">
                Your signature is time-stamped and secured with a SHA-256 hash tied to this exact
                agreement text, along with the time you agreed and a private record of the device
                you signed from.
              </p>
              <Button
                size="lg"
                onClick={() => void sign()}
                disabled={
                  busy ||
                  !consent ||
                  !codeSent ||
                  code.replace(/\D/g, "").length !== 6 ||
                  missing > 0
                }
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSignature className="h-4 w-4" />
                )}{" "}
                Sign agreement
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </Shell>
  );
}

function AccountSigning({ partyId }: { partyId: string }) {
  const { user, loading } = useAuth();
  const [invite, setInvite] = useState<ContractInvite | null>();
  const [error, setError] = useState("");
  const [typed, setTyped] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  /** The last signature landed: "It's a done deal!" in the stars, then the badge moment (founder, 2026-11-06). */
  const [sky, setSky] = useState(false);

  const grantTrial = useServerFn(grantCollaboratorTrial);
  /** Set once the read has answered or timed out, so a page never spins forever (founder, 2026-12-14). */
  const [read, setRead] = useState(false);
  const load = () => {
    setError("");
    withinSignWait(getContractInvite(partyId))
      .then((d) => {
        setInvite(d);
        clearReturn();
        // Signers who open their invite get a one-time 30-day Catalog & Collaborate trial (fraud-guarded on the server).
        if (d?.can_sign)
          grantTrial({ data: { partyId, environment: getPaymentsEnvironment() } })
            .then((r) => {
              if (r.granted)
                toast.success(
                  "Welcome! You've unlocked a free 30-day Catalog & Collaborate account.",
                );
            })
            .catch(() => {});
      })
      .catch((e) => setError(signLinkProblem(e) || "Could not open this contract."))
      .finally(() => setRead(true));
  };
  // Only remember this page once we know the visitor is logged out; while auth is still loading `user` is null even for
  // signed-in people, and saving then would send them back here on every later sign-in.
  useEffect(() => {
    if (loading) return;
    if (user) clearReturn();
    else rememberReturn(`/contract/${partyId}`);
  }, [user, loading, partyId]);
  useEffect(() => {
    if (user) load();
  }, [user?.id, partyId]);

  async function sign() {
    if (!invite) return;
    if (typed.trim().toLowerCase() !== invite.legal_name.trim().toLowerCase()) {
      toast.error("Type your legal name exactly as listed.");
      return;
    }
    setBusy(true);
    try {
      await signContract(partyId, typed);
      const next = await getContractInvite(partyId);
      setInvite(next);
      toast.success("Signed! Everyone on the contract can now see your signature.");
      if (next?.status === "signed") setSky(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not sign.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell
      right={
        user && (
          <Button
            variant="ghost"
            size="sm"
            className="text-ink-muted hover:bg-ink-border hover:text-ink-foreground"
            onClick={() => supabase.auth.signOut()}
          >
            <LogOut className="h-4 w-4" /> Log out
          </Button>
        )
      }
    >
      {sky && invite && (
        <StarSky
          rocket
          names={invite.parties.map((p) => p.name)}
          message={invite.parties.map((p) => p.name).join(" X ") || "It's a done deal!"}
          sub="It's a done deal! Every party has signed. The agreement is locked and stored, and the signed copy is ready for you."
          onDone={() => {
            setSky(false);
            requestBadgeCheck();
          }}
        />
      )}
      {user && <BadgeWatcher userId={user.id} />}
      {loading ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
      ) : !user ? (
        <div className="grid gap-8 md:grid-cols-2 md:items-center">
          <div className="space-y-4">
            <FileSignature className="h-10 w-10 text-primary" />
            <h1 className="text-3xl font-bold">You've been asked to sign a contract</h1>
            <p className="text-muted-foreground">
              Log in, or create a free account using the same email the request was sent to. Then
              read the full contract and sign in seconds. Signing is always free.
            </p>
            <p className="rounded-lg border border-primary p-3 text-sm font-medium">
              Bonus: new signers get a free 30-day Catalog & Collaborate account.
            </p>
          </div>
          <SignupCard returnPath={`/contract/${partyId}`} onAuthed={() => {}} inviteMode />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-destructive p-8 text-center">
          <p className="font-semibold">{error}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            You're logged in as {user.email}. Log in with the email the request was sent to.
          </p>
          <Button
            variant="outline"
            className="mt-3"
            onClick={() => {
              setError("");
              setRead(false);
              load();
            }}
          >
            Try again
          </Button>
        </div>
      ) : invite === undefined && !read ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
      ) : !invite ? (
        <div className="rounded-2xl border border-destructive p-8 text-center">
          <p className="font-semibold">We couldn't open this contract.</p>
          <p className="mt-2 text-sm text-muted-foreground">
            The page did not get an answer. Check your connection and try again.
          </p>
          <Button
            variant="outline"
            className="mt-3"
            onClick={() => {
              setRead(false);
              load();
            }}
          >
            Try again
          </Button>
        </div>
      ) : (
        <div className="space-y-8">
          <ContractView invite={invite} />

          {invite.signed_at ? (
            <SignedNote invite={invite} />
          ) : invite.can_sign && invite.status === "sent" ? (
            <div className="space-y-4 rounded-2xl border-2 border-primary p-6">
              <h2 className="text-xl font-bold">Sign as {invite.role}</h2>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                />
                I've read the full contract above and agree to its terms. If this artist is on an
                artist seat, the account that pays for it can read this contract and who signed it;
                only the artist sends it.
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-medium">
                  Type your legal name to sign:{" "}
                  <span className="font-bold">{invite.legal_name}</span>
                </span>
                <input
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder={invite.legal_name}
                  className="w-full rounded-md border border-input bg-background px-3 py-3 text-2xl"
                  style={{ fontFamily: SIGNATURE_CSS }}
                />
              </label>
              <p className="text-xs text-muted-foreground">
                Your signature is time-stamped and secured with a SHA-256 hash tied to this exact
                contract text.
              </p>
              <Button size="lg" onClick={() => void sign()} disabled={busy || !agreed}>
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileSignature className="h-4 w-4" />
                )}{" "}
                Sign contract
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </Shell>
  );
}
