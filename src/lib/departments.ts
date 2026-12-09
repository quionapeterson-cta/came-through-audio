import { ESCALATION_DEPARTMENTS } from "./escalation-departments";

/**
 * Staff roles and departments. Mirrors public.in_department / public.can_manage_staff so the
 * dashboard shows exactly the tabs the database will let each person read.
 */
export const DEPARTMENTS = [
  "registration",
  "royalty_accounts",
  "finance",
  "billing",
  "branding",
  "marketing",
  "marketing_sales",
  "support",
  "ai",
  "software",
  "security",
  "hr",
  "research",
  "launch",
] as const;
export type Department = (typeof DEPARTMENTS)[number];
/**
 * Departments staff can be placed in. "launch" holds the pre-launch milestones (Phase 4, 2026-10-25) and is never
 * assigned, so only super admins (who see every department) see it.
 */
export const ASSIGNABLE_DEPARTMENTS = DEPARTMENTS.filter(
  (d): d is Exclude<Department, "launch"> => d !== "launch",
);

/**
 * Departments only a super admin holds (founder, 2026-11-18): the launch milestones name hosting, secrets and vendors,
 * so the department and its tasks are super-admin only. It is never assignable, a stored value grants nobody else
 * anything here, and public.in_department refuses it too (migration 20261118120000).
 */
export const SUPER_ADMIN_DEPARTMENTS = ["launch"] as const satisfies readonly Department[];

const isSuperAdminOnly = (d: string) => (SUPER_ADMIN_DEPARTMENTS as readonly string[]).includes(d);

export const DEPARTMENT_LABEL: Record<Department, string> = {
  registration: "Registration",
  royalty_accounts: "Royalty Accounts",
  finance: "Finance",
  // Refunds, plan cancellations and billing questions since 2026-11-05; Finance keeps its Purchases tab.
  billing: "Billing",
  branding: "Branding",
  marketing: "Marketing & Social Media",
  // The id predates the separate Marketing department (2026-10-20); it is the Sales team now.
  marketing_sales: "Sales",
  support: "Support",
  ai: "AI",
  software: "Software",
  security: "Security",
  hr: "HR",
  research: "Market Research",
  launch: "Launch (Super Admin)",
};

/** Roles HR can hand out from /admin/staff. super_admin is never granted from the UI. */
export const MANAGED_ROLES = [
  "employee",
  "department_lead",
  "project_manager",
  "hr_admin",
] as const;
export type ManagedRole = (typeof MANAGED_ROLES)[number];
export type StaffRole = "super_admin" | ManagedRole;

export const ROLE_LABEL: Record<StaffRole, string> = {
  super_admin: "Super Admin",
  hr_admin: "HR Admin",
  department_lead: "Department Lead",
  project_manager: "Project Manager",
  employee: "Employee",
};

const ROLE_RANK: StaffRole[] = [
  "super_admin",
  "hr_admin",
  "project_manager",
  "department_lead",
  "employee",
];

/**
 * `allTeams`: sees every team's Task Bank and calendar (super admins and Project Managers, Phase 4 item 8). A Project
 * Manager reads them only; `departments` is still just what they work in and can edit.
 */
export type StaffAccess = {
  role: StaffRole;
  departments: Department[];
  canManageStaff: boolean;
  allTeams?: boolean;
};

/** Resolves a user's user_roles rows into one access summary, or null for non-staff. */
export function resolveAccess(
  rows: { role: string; departments?: string[] | null }[],
): StaffAccess | null {
  const role = ROLE_RANK.find((r) => rows.some((row) => row.role === r));
  if (!role) return null;
  if (role === "super_admin")
    return { role, departments: [...DEPARTMENTS], canManageStaff: true, allTeams: true };
  const set = new Set<Department>();
  for (const row of rows) {
    if (row.role === "employee" || row.role === "department_lead") {
      for (const d of row.departments ?? [])
        if ((DEPARTMENTS as readonly string[]).includes(d) && !isSuperAdminOnly(d))
          set.add(d as Department);
    }
    if (row.role === "hr_admin") set.add("hr");
  }
  const allTeams = rows.some((r) => r.role === "project_manager");
  return {
    role,
    departments: DEPARTMENTS.filter((d) => set.has(d)),
    canManageStaff: role === "hr_admin",
    ...(allTeams && { allTeams }),
  };
}

/** HR Admins only ever hold the HR department; everyone else needs at least one. */
export function normalizeDepartments(
  role: ManagedRole,
  departments: readonly string[],
): Department[] {
  if (role === "hr_admin") return ["hr"];
  // Project Managers see every team without being placed in one.
  if (role === "project_manager") return [];
  // Never launch: it is the super admin's own department, whatever a form posts.
  return ASSIGNABLE_DEPARTMENTS.filter((d) => departments.includes(d));
}

/**
 * Why a staff change isn't allowed, or null when it is. Nobody edits themselves or a super admin,
 * and only a super admin can grant, change or remove HR Admin, so HR can't escalate its own power.
 */
export function staffChangeError(o: {
  actorId: string;
  actorIsSuper: boolean;
  targetId: string;
  targetRoles: string[];
  nextRole?: ManagedRole;
}): string | null {
  if (o.actorId === o.targetId) return "You can't change your own access.";
  if (o.targetRoles.includes("super_admin")) return "Super admins can't be changed here.";
  if (!o.actorIsSuper && (o.nextRole === "hr_admin" || o.targetRoles.includes("hr_admin")))
    return "Only a super admin can manage HR Admins.";
  return null;
}

/** Departments that see and control badges in Admin → Badges (super admins hold every department). Mirrors public.can_manage_badges. */
export const BADGE_DEPARTMENTS = [
  "branding",
  "marketing",
  "support",
] as const satisfies readonly Department[];

/**
 * Departments that run the billing console (super admins hold every department). Mirrors public.can_see_billing.
 * Billing is the dedicated seat (founder, 2026-11-05); Finance keeps it too, so nobody lost access when it was split out.
 */
export const BILLING_DEPARTMENTS = ["billing", "finance"] as const satisfies readonly Department[];

/**
 * Who may see the live-price check and the payment-mode banner (founder, 2026-11-20): the teams that answer a purchase
 * that failed. Billing owns the console, Support hears from the member, and Software owns the build and its keys.
 * Finance keeps the console but not this check, which is why it lists software rather than reusing BILLING_DEPARTMENTS.
 */
export const PAYMENTS_AUDIT_DEPARTMENTS = [
  "billing",
  "support",
  "software",
] as const satisfies readonly Department[];

/** super admins and the departments above; a member (no access) never sees it. The server enforces the same rule. */
export function canAuditPayments(access: StaffAccess | null | undefined): boolean {
  if (!access) return false;
  if (access.role === "super_admin") return true;
  return PAYMENTS_AUDIT_DEPARTMENTS.some((d) => access.departments.includes(d));
}

/**
 * Who sends a signature packet (founder, 2026-11-22): a super admin, or HR — and for HR, only the send. A packet leaves
 * from admin@ and carries an agreement, so the HR desk may put one out; reading what came back, the reply inbox and the
 * counter-signature stay with a super admin (`canWorkPackets`). The server asks this before `sendPacket`,
 * `emailPacketLink` and `emailPacketCopy`, and migration 20261122200000 narrows the table to the same split.
 */
export const PACKET_SENDER_DEPARTMENTS = ["hr"] as const satisfies readonly Department[];

/** A super admin, or HR — the two seats that send a packet and read what came back. */
function packetSeat(access: StaffAccess | null | undefined): boolean {
  if (!access) return false;
  if (access.role === "super_admin") return true;
  return PACKET_SENDER_DEPARTMENTS.some((d) => access.departments.includes(d));
}

export function canSendPackets(access: StaffAccess | null | undefined): boolean {
  return packetSeat(access);
}

/**
 * Who may read Sent & Inbox (founder, 2026-11-22): HR receives a packet as well as sending one, so both seats read the
 * sent and completed lists. Building, the reply inbox and the counter-signature stay a super admin's.
 */
export function canReceivePackets(access: StaffAccess | null | undefined): boolean {
  return packetSeat(access);
}

/**
 * Who keeps Sent & Inbox (founder, 2026-11-22): a super admin alone reads a sent packet, builds one, sets the reply
 * inbox and counter-signs. HR sends and stops there. The server and migration 20261122200000 enforce the same split, so
 * the hidden section is the second lock, never the rule.
 */
export function canWorkPackets(access: StaffAccess | null | undefined): boolean {
  return access?.role === "super_admin";
}

/**
 * Who publishes the Weekly Artist Spotlight (founder, 2026-12-07): a super admin, or the Marketing department's lead.
 * The pick becomes the homepage's public face for a week, so it sits with the seat that answers for the homepage rather
 * than every staff member who can vote. `publishWeeklySpotlight` asks the same rule server-side.
 */
export function canPublishArtistSpotlight(access: StaffAccess | null | undefined): boolean {
  if (!access) return false;
  if (access.role === "super_admin") return true;
  return access.role === "department_lead" && access.departments.includes("marketing");
}

/**
 * Task Bank → Plans (Phase 4 item 9) are the super admin's alone (founder, 2026-11-21). A plan is its department's
 * scorecard: the quarter's targets and the goals behind them, so it sits with Legal and Company Contracts rather than
 * with the department that carries it out. Staff keep their Task Bank, and a plan's milestones stay ordinary tasks.
 * Mirrors "Super admins manage department plans" in migration 20261121210000; never widen it to a department.
 */
export function canViewDepartmentPlans(access: StaffAccess | null | undefined): boolean {
  return access?.role === "super_admin";
}

/**
 * Who answers tickets (founder, 2026-11-05). Support is its own department and owns the queue for everything else;
 * Billing answers its own billing tickets and never the rest. The database enforces the same split, and the inbox
 * routing already sends "Account & billing" to billing@.
 */
export const TICKET_DEPARTMENTS = ["support", "billing"] as const satisfies readonly Department[];

/**
 * Who works a retired ISRC through (founder, 2026-11-12): Registration and Royalty Accounts chase the change with the
 * agencies, Support sees the queue because a member often raises it in a ticket first.
 */
export const RETIRED_ISRC_DEPARTMENTS = [
  "registration",
  "royalty_accounts",
  "support",
] as const satisfies readonly Department[];

export const ADMIN_TABS = [
  { value: "ai", label: "AI Protection", departments: ["ai"] },
  { value: "reg", label: "Registrations", departments: ["registration"] },
  // The super admin message board (founder, 2026-11-18): reported registration issues and the escalations that follow
  // them. Super admins hold every department, so they see it in every view.
  { value: "board", label: "Message Board", departments: ["registration"] },
  { value: "splits", label: "Split Sheets", departments: ["royalty_accounts"] },
  // The queue of songs carrying an old code, so the team can work the agency update (founder, 2026-11-12).
  { value: "retired", label: "Retired ISRCs", departments: RETIRED_ISRC_DEPARTMENTS },
  { value: "purchases", label: "Purchases", departments: ["finance"] },
  // Refunds and plan cancellations without a Stripe login (founder, 2026-11-05).
  { value: "billing", label: "Billing", departments: BILLING_DEPARTMENTS },
  // Support owns the queue; Billing answers its own billing tickets. An escalated department's lead gets the tab from
  // visibleTabs, since its employees never read an escalated thread.
  { value: "support", label: "Support Tickets", departments: TICKET_DEPARTMENTS },
  // Account help (founder, 2026-11-05): Support corrects a member's names, Billing sends the card-update link.
  { value: "accounts", label: "Accounts", departments: TICKET_DEPARTMENTS },
  { value: "badges", label: "Badges", departments: BADGE_DEPARTMENTS },
  { value: "homepage", label: "Homepage", departments: ["marketing", "branding"] },
  // Terms, Privacy and Refund wording (founder, 2026-10-27, narrowed 2026-11-20): the super admin's alone. It holds no
  // department, so visibleTabs adds it by role; `can_edit_legal` in the database carries the same rule.
  { value: "legal", label: "Legal", departments: [] },
] as const satisfies readonly {
  value: string;
  label: string;
  departments: readonly Department[];
}[];

/** Departments in view: all of the caller's, or the one the super admin switcher picked. */
export function viewDepartments(access: StaffAccess, view: Department | "all" = "all") {
  return access.departments.filter((d) => view === "all" || d === view);
}

/** Tabs for the caller, optionally narrowed to one department. Every department gets the Task Bank; super admins also get Company Contracts and Plans. */
export function visibleTabs(
  access: StaffAccess,
  view: Department | "all" = "all",
): { value: string; label: string }[] {
  // A thread escalated to a department is its lead's, so the Support Tickets tab is the lead's too — the department's
  // employees never get it, because only the lead and a super admin read an escalated thread (founder, 2026-11-19).
  const escalatedLead =
    access.role === "department_lead" &&
    access.departments.some(
      (d) =>
        (ESCALATION_DEPARTMENTS as readonly Department[]).includes(d) &&
        (view === "all" || d === view),
    );
  const tabs = ADMIN_TABS.filter(
    (t) =>
      t.departments.some(
        (d: Department) => access.departments.includes(d) && (view === "all" || d === view),
      ) ||
      (t.value === "support" && escalatedLead) ||
      // Legal is a role, not a department (founder, 2026-11-20), so no department can hand it to its staff. Like
      // Company Contracts and Plans it sits in the all-departments view rather than following the switcher.
      (t.value === "legal" && access.role === "super_admin" && view === "all"),
  );
  const base =
    viewDepartments(access, view).length || (access.allTeams && view === "all")
      ? [...tabs, { value: "tasks", label: "Task Bank" }]
      : tabs;
  // Everyone on the team gets the Calendar (Phase 4 item 8) and their own staff badges (item 6); nobody with no access
  // at all gets a tab.
  // My Queue and the Handbook (item 10) come first for everyone working in Admin; PDF Tools is for everyone too.
  // Support Scripts is for every staff member, whichever department: the words to send are shared (founder, 2026-11-05).
  // Team Board (founder, 2026-11-05): what every department has in progress, plus the coordination notices. Every staff
  // member reads it, whichever department they hold, so nobody works behind a wall.
  const withTasks = base.length
    ? [
        { value: "queue", label: "My Queue" },
        { value: "team", label: "Team Board" },
        { value: "submissions", label: "Idea Box" },
        ...base,
        { value: "calendar", label: "Calendar" },
        { value: "handbook", label: "Handbook" },
        { value: "staff-plan", label: "Staff Plan" },
        { value: "scripts", label: "Support Scripts" },
        { value: "prices", label: "Price List" },
        { value: "pdf", label: "PDF Tools" },
        { value: "email", label: "Email" },
        { value: "recognition", label: "My Recognition" },
      ]
    : base;
  // Holiday Cover is the rota and the pay plan: super admins and department leads only (founder, 2026-11-05).
  // It is cross-department, so a super admin sees it in the all-departments view rather than inside a narrowed one.
  const holiday =
    access.role === "department_lead" || (access.role === "super_admin" && view === "all")
      ? [{ value: "holiday", label: "Holiday Cover" }]
      : [];
  // Company Contracts is the super admin's own (founder, 2026-11-17, narrowing 2026-11-16): the LLC's agreements, its
  // contract templates and the launch tools. Like Plans it sits in the all-departments view.
  const company =
    access.role === "super_admin" && view === "all"
      ? [{ value: "company", label: "Company Contracts" }]
      : [];
  const plans =
    access.role === "super_admin" && view === "all" ? [{ value: "plans", label: "Plans" }] : [];
  // The company inbox (founder, 2026-11-17): admin@ and contracts@ mail is the company's, so only a super admin reads it,
  // in every view rather than only the all-departments one.
  // The registration desk answers registrations@ from the same tab (founder, 2026-11-18); the server shows it that
  // mailbox only, and a super admin keeps all three.
  // The marketing team answers marketing@, partners@, info@ and collaborate@ from the same tab (founder, 2026-11-19):
  // the server shows it those four only, the registration desk its one, and a super admin all seven.
  const inbox =
    access.role === "super_admin" ||
    access.departments.includes("registration") ||
    access.departments.includes("marketing") ||
    access.departments.includes("billing")
      ? [{ value: "inbox", label: "Inbox" }]
      : [];
  // Platform Insights (founder, 2026-12-06): traffic, sign-ups and how each product and workspace tab is actually used,
  // read from the activity log this app writes. The founder's alone — no department grants it, and the database refuses
  // the read (and the RPC) to anyone but a super admin, so the hidden tab is the second lock, never the rule.
  const insights =
    access.role === "super_admin" && view === "all"
      ? [{ value: "insights", label: "Platform Insights" }]
      : [];
  // Sync review and the split ledger (founder, 2026-12-09): both read what only CTA can see — a producer's declaration
  // and the money each sale split into — so they sit in the all-departments view like Plans, and the server asks
  // `requireStaffAccess` before either read.
  const beats =
    access.role === "super_admin" && view === "all"
      ? [
          { value: "sync-review", label: "Sync Review" },
          { value: "ledger", label: "Split Ledger" },
        ]
      : [];
  return [...withTasks, ...inbox, ...insights, ...holiday, ...company, ...plans, ...beats];
}
