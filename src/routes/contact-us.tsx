import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Headphones,
  MessageSquare,
  Mic,
  Newspaper,
  Sparkles,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { submitTicket, ticketSchema } from "@/lib/support.functions";
import { GENERAL_AREA, generalInquiryCategory } from "@/lib/support-topics";

/**
 * Contact Came Through Audio (founder, 2026-11-10; reworked 2026-12-07): the corporate front door for partnerships,
 * press and general inquiries — and a deliberate filter for independent artists.
 *
 * The intent cards are the gatekeeper. Three of them open the corporate form; "Artist Demos & Submissions" never shows
 * that form, and instead sends the artist to the SoundCloud queue the team actually listens to, the business services,
 * and the catalog foundation. A corporate inquiry is still stored as a contact ticket (`kind: "contact"`, a topic under
 * GENERAL_AREA) so it lands in the same Admin → Support Tickets queue, labelled Contact, while the intent rides in the
 * subject line.
 */
export const Route = createFileRoute("/contact-us")({
  head: () => ({
    meta: [
      { title: "Contact Came Through Audio" },
      {
        name: "description",
        content:
          "Contact Came Through Audio for business partnerships and B2B, press and media, or a general inquiry. Artist demos and submissions go through our SoundCloud queue, not this inbox.",
      },
      { property: "og:title", content: "Contact Came Through Audio" },
      {
        property: "og:description",
        content:
          "Partnerships, press and general inquiries reach the right team. Artists: send your music through the SoundCloud submission queue.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ContactUsPage,
});

type Intent = {
  id: string;
  label: string;
  blurb: string;
  icon: typeof Building2;
  /** The general-inquiry topic the contact is stored under; null for the artist path, which never opens the form. */
  topic: string | null;
  /** What the intent adds to the stored subject. */
  prefix: string;
};

const INTENTS: Intent[] = [
  {
    id: "partnerships",
    label: "Business Partnerships & B2B",
    blurb: "Licensing, sync, brand collaborations, agency and B2B requests.",
    icon: Building2,
    topic: "Press, partnership or licensing",
    prefix: "Partnership & B2B",
  },
  {
    id: "press",
    label: "Press & Media",
    blurb: "Interviews, features, press kits, expert commentary and media requests.",
    icon: Newspaper,
    topic: "Press, partnership or licensing",
    prefix: "Press & media",
  },
  {
    id: "general",
    label: "General Inquiries",
    blurb: "Anything else about the company or the platform that isn't a support ticket.",
    icon: MessageSquare,
    topic: "A general company inquiry",
    prefix: "General inquiry",
  },
  {
    id: "artist",
    label: "Artist Demos & Submissions",
    blurb: "You make music and want it heard by our team.",
    icon: Mic,
    topic: null,
    prefix: "Artist demos",
  },
];

function ContactUsPage() {
  const send = useServerFn(submitTicket);
  const [intent, setIntent] = useState<Intent | null>(null);
  const [form, setForm] = useState({
    name: "",
    company: "",
    email: "",
    subject: "",
    message: "",
    website: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failure, setFailure] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!intent || !intent.topic) return;
    setFailure("");
    // The intent prefix made a blank subject pass the ticket schema, so the subject is checked on its own first.
    if (!form.subject.trim()) {
      setErrors({ subject: "Add a subject" });
      return;
    }
    const parsed = ticketSchema.safeParse({
      name: form.name,
      company: form.company,
      email: form.email,
      message: form.message,
      website: form.website,
      area: GENERAL_AREA,
      issue: intent.topic,
      category: generalInquiryCategory(intent.topic),
      subject: `${intent.prefix} · ${form.subject}`.slice(0, 150),
      kind: "contact",
    });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await send({ data: parsed.data });
      setDone(true);
    } catch (err) {
      setFailure(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function choose(next: Intent) {
    setIntent(next);
    setDone(false);
    setFailure("");
    setErrors({});
  }

  return (
    <div className="dark min-h-screen bg-ink text-ink-foreground">
      <header className="border-b border-ink-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <BrandLogo />
          <div className="flex items-center gap-5 text-sm font-semibold">
            <Link to="/contact" className="text-ink-muted transition hover:text-electric">
              Help Center
            </Link>
            <Link to="/" className="text-ink-muted transition hover:text-electric">
              Home
            </Link>
          </div>
        </div>
      </header>

      <main className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[46rem] -translate-x-1/2 rounded-full bg-electric/15 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-5xl px-6 pb-16 pt-12 sm:pt-16">
          <p className="text-xs font-bold uppercase tracking-[3px] text-electric">
            Corporate &amp; general
          </p>
          <h1 className="mt-3 text-4xl font-extrabold leading-tight sm:text-5xl">
            Contact Came Through Audio
          </h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-ink-muted">
            Please select the option that best describes your inquiry so we can route you to the
            correct team.
          </p>

          {/* The gatekeeper: four intents, and only three of them lead to a contact form. */}
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {INTENTS.map((option) => {
              const Icon = option.icon;
              const active = intent?.id === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => choose(option)}
                  aria-pressed={active}
                  className={`group flex items-start gap-4 rounded-2xl border p-5 text-left transition ${
                    active
                      ? "border-electric bg-electric/10 shadow-[0_0_22px_rgba(77,140,255,0.25)]"
                      : "border-ink-border bg-card hover:-translate-y-0.5 hover:border-electric/60"
                  }`}
                >
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                      active ? "bg-electric text-ink" : "bg-electric/10 text-electric"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-bold leading-snug">{option.label}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-ink-muted">
                      {option.blurb}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {!intent ? (
            <p className="mt-8 text-sm text-ink-muted">
              Pick one above. An artist with music to share has a direct route that the team checks
              every week — it is the fourth option.
            </p>
          ) : null}

          {intent && intent.topic ? (
            <CorporateForm
              intent={intent}
              form={form}
              setForm={setForm}
              errors={errors}
              busy={busy}
              done={done}
              failure={failure}
              onSubmit={onSubmit}
              onChangeIntent={() => setIntent(null)}
            />
          ) : null}

          {intent && !intent.topic ? <ArtistFunnel onChangeIntent={() => setIntent(null)} /> : null}

          <p className="mt-12 text-sm text-ink-muted">
            Something in your catalog or account isn't working?{" "}
            <Link to="/contact" className="font-semibold text-electric underline">
              Open a support ticket
            </Link>{" "}
            instead, so Support can look at the right account.
          </p>
          <p className="mt-8 text-center text-xs text-ink-muted">Came Through Audio, LLC</p>
        </div>
      </main>
    </div>
  );
}

function CorporateForm({
  intent,
  form,
  setForm,
  errors,
  busy,
  done,
  failure,
  onSubmit,
  onChangeIntent,
}: {
  intent: Intent;
  form: {
    name: string;
    company: string;
    email: string;
    subject: string;
    message: string;
    website: string;
  };
  setForm: (next: typeof form) => void;
  errors: Record<string, string>;
  busy: boolean;
  done: boolean;
  failure: string;
  onSubmit: (e: React.FormEvent) => Promise<void>;
  onChangeIntent: () => void;
}) {
  if (done) {
    return (
      <section className="mt-8 rounded-2xl border-2 border-electric bg-card p-8 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-electric" />
        <h2 className="mt-3 text-2xl font-bold">Message received</h2>
        <p className="mx-auto mt-2 max-w-md text-ink-muted">
          Thanks, {form.name.split(" ")[0] || "there"}. Our team will reply to {form.email}. Most
          replies go out in about 48 hours, and a busy week or a holiday break can take longer.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button asChild>
            <Link to="/">Back to home</Link>
          </Button>
          <Button type="button" variant="outline" onClick={onChangeIntent}>
            Send another inquiry
          </Button>
        </div>
      </section>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="mt-8 space-y-5 rounded-2xl border border-ink-border bg-card p-6 shadow-[0_0_40px_rgba(0,0,0,0.35)] sm:p-8"
      noValidate
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-[2px] text-electric">{intent.label}</p>
          <h2 className="mt-1 text-xl font-bold">Tell us what you have in mind</h2>
        </div>
        <button
          type="button"
          onClick={onChangeIntent}
          className="inline-flex items-center gap-1 text-sm font-semibold text-ink-muted hover:text-electric"
        >
          <ArrowLeft className="h-4 w-4" /> Change inquiry type
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" error={errors["name"]}>
          <Input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            maxLength={100}
            autoComplete="name"
            className="border-ink-border bg-ink text-ink-foreground placeholder:text-ink-muted"
          />
        </Field>
        <Field label="Company name (optional)" error={errors["company"]}>
          <Input
            value={form.company}
            onChange={(e) => setForm({ ...form, company: e.target.value })}
            maxLength={120}
            autoComplete="organization"
            className="border-ink-border bg-ink text-ink-foreground placeholder:text-ink-muted"
          />
        </Field>
      </div>

      <Field label="Email address" error={errors["email"]}>
        <Input
          type="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          maxLength={255}
          autoComplete="email"
          placeholder="you@company.com"
          className="border-ink-border bg-ink text-ink-foreground placeholder:text-ink-muted"
        />
      </Field>

      <Field label="Subject" error={errors["subject"]}>
        <Input
          value={form.subject}
          onChange={(e) => setForm({ ...form, subject: e.target.value })}
          maxLength={120}
          placeholder="One line: what is this about?"
          className="border-ink-border bg-ink text-ink-foreground placeholder:text-ink-muted"
        />
      </Field>

      <Field label="Message" error={errors["message"]}>
        <Textarea
          rows={6}
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
          maxLength={3000}
          placeholder="A few sentences about the opportunity, the outlet or the question."
          className="border-ink-border bg-ink text-ink-foreground placeholder:text-ink-muted"
        />
      </Field>

      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
        value={form.website}
        onChange={(e) => setForm({ ...form, website: e.target.value })}
      />

      {failure ? <p className="text-sm text-red-400">{failure}</p> : null}
      <Button type="submit" disabled={busy} className="w-full rounded-full">
        {busy ? "Sending…" : "Send Message"}
      </Button>
      <p className="text-center text-xs text-ink-muted">
        This inbox is for business, press and company questions. For payments, open a support ticket
        with <span className="font-semibold">Account &amp; billing</span> so Billing sees it. We
        never ask for a card number.
      </p>
    </form>
  );
}

/**
 * The artist path: no corporate form, and no pretend inbox. Three honest actions — the queue the team listens to, the
 * business services that make an artist look signed, and the catalog foundation that makes the work discoverable.
 */
function ArtistFunnel({ onChangeIntent }: { onChangeIntent: () => void }) {
  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[2px] text-electric">
            For independent artists
          </p>
          <h2 className="mt-2 text-3xl font-extrabold leading-tight sm:text-4xl">
            Let&apos;s Get Your Music Heard &amp; Handled.
          </h2>
        </div>
        <button
          type="button"
          onClick={onChangeIntent}
          className="inline-flex items-center gap-1 text-sm font-semibold text-ink-muted hover:text-electric"
        >
          <ArrowLeft className="h-4 w-4" /> Change inquiry type
        </button>
      </div>
      <p className="mt-4 max-w-3xl leading-relaxed text-ink-muted">
        We love discovering independent artists, but to ensure our team actually hears every track,
        we do not accept demos through our corporate inbox. However, we want to help you build a
        foundation so solid that the industry takes notice! Here is how you can connect with us
        right now:
      </p>

      <div className="mt-7 grid gap-4 lg:grid-cols-3">
        <ActionCard
          icon={<Headphones className="h-6 w-6" />}
          title="SoundCloud & Artist Spotlight Submission"
          text="The one place our editorial team listens. Fifty tracks a week, two per artist, and the strongest track of the week becomes the Artist Spotlight on our homepage."
        >
          <Button asChild className="w-full rounded-full">
            <Link to="/soundcloud-submission">
              Submit a Track <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <p className="mt-2 text-center text-xs text-ink-muted">
            Opens Monday at 7:00 AM ET when the queue is full.
          </p>
        </ActionCard>

        <ActionCard
          icon={<Building2 className="h-6 w-6" />}
          title="Admin, Registration & Branding"
          text="Don't wait to be signed to run your music like a professional business. Let us handle your song registrations, royalty administration, organization, and creative branding sessions so you can focus entirely on making music."
        >
          <Button asChild className="w-full rounded-full">
            <Link to="/plans">
              Explore Business &amp; Brand Services <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <p className="mt-3 rounded-lg border border-ink-border bg-ink px-3 py-2 text-xs leading-relaxed text-ink-muted">
            <span className="font-semibold text-ink-foreground">Branding power sessions:</span> the
            booking flow is being built out. In the meantime, choose{" "}
            <span className="font-semibold">General Inquiries</span> above and start your subject
            with &ldquo;Branding power session&rdquo; — the branding team will reply with the next
            available options.
          </p>
        </ActionCard>

        <ActionCard
          icon={<Sparkles className="h-6 w-6" />}
          title="Build Your Catalog Foundation"
          text="Masters, metadata, cover art, lyrics, credits and split sheets in one catalog — the record a label, a distributor or a sync team can actually work with."
        >
          <Button asChild variant="outline" className="w-full rounded-full">
            <Link to="/plans">
              Start Free <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <p className="mt-2 text-center text-xs text-ink-muted">
            Free to begin. No demo required.
          </p>
        </ActionCard>
      </div>
    </section>
  );
}

function ActionCard({
  icon,
  title,
  text,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <article className="flex h-full flex-col rounded-2xl border border-ink-border bg-card p-6 transition hover:border-electric/50">
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-electric/10 text-electric">
        {icon}
      </span>
      <h3 className="mt-4 text-lg font-bold leading-snug">{title}</h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-muted">{text}</p>
      <div className="mt-5">{children}</div>
    </article>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {error ? <span className="block text-sm text-red-400">{error}</span> : null}
    </label>
  );
}
