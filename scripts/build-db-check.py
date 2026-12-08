#!/usr/bin/env python3
"""Builds db-check.sql: one query that says, for every file in supabase/migrations, whether the database already has
what it creates (applied) or not (MISSING, with the first thing not found). Run from the repo root:
    python3 scripts/build-db-check.py
Paste the WHOLE db-check.sql into the Supabase SQL editor and run it; run every MISSING file, oldest first.
The project's migrations are pasted by hand, so supabase_migrations can't tell us; this checks the objects themselves:
tables, columns, functions (and the newest body of each), policies, check constraints and table grants."""
import glob, os, re

FILES = sorted(glob.glob("supabase/migrations/*.sql"))
q = lambda x: "'" + x.replace("'", "''") + "'"
ident = r'"?([A-Za-z_][\w]*)"?'

def strip_comments(sql):
    return re.sub(r"--[^\n]*", "", sql)

def function_bodies(sql):
    """(name, body) for each CREATE [OR REPLACE] FUNCTION public.name(...) ... AS $tag$ body $tag$."""
    out = []
    for m in re.finditer(r"CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?" + ident + r"\s*\(", sql, re.I):
        rest = sql[m.end():]
        d = re.search(r"AS\s+(\$\w*\$)", rest, re.I)
        if not d:
            continue
        tag = d.group(1)
        end = rest.find(tag, d.end())
        out.append((m.group(1), rest[d.end():end] if end > 0 else ""))
    return out

# The newest file that defines each function: only its body is checked, since later files replace earlier bodies.
latest_fn = {}
for f in FILES:
    for name, _ in function_bodies(strip_comments(open(f).read())):
        latest_fn[name.lower()] = f

# Later files that drop or redefine a policy, function or constraint make the earlier file's version disappear, so
# only the newest definition is checked.
def later(f, pattern):
    return any(re.search(pattern, strip_comments(open(g).read()), re.I) for g in FILES if g > f)

# Tables that are server-only on purpose: anon and authenticated must not hold a read privilege on them. The newest
# GRANT/REVOKE of a read privilege wins, the way the database applies them in order.
SERVER_ONLY_TABLES = {"soundcloud_spotlights"}

def read_rights():
    """(table, role) -> (file, 'GRANT' | 'REVOKE') for the newest read privilege statement on that table."""
    last = {}
    for f in FILES:
        sql = strip_comments(open(f).read())
        for verb, privs, tables, roles in re.findall(r"(GRANT|REVOKE)\s+([A-Z, ]+?)\s+ON\s+(?:TABLE\s+)?((?:public\.)?\w+(?:\s*,\s*(?:public\.)?\w+)*)\s+(?:TO|FROM)\s+([\w ,]+)", sql, re.I):
            if not re.search(r"\b(SELECT|ALL)\b", privs, re.I):
                continue
            for t in [x.replace("public.", "").strip() for x in tables.split(",")]:
                for role in [r.strip().lower() for r in roles.split(",")]:
                    if role:
                        last[(t, role)] = (f, verb.upper())
    return last

READ_RIGHTS = read_rights()

def checks(f):
    sql = strip_comments(open(f).read())
    out = []  # (label, boolean SQL)
    for t in re.findall(r"CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?" + ident, sql, re.I):
        out.append((f"table {t}", f"to_regclass({q('public.' + t)}) IS NOT NULL"))
    for m in re.finditer(r"ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(?:public\.)?" + ident + r"(.*?);", sql, re.I | re.S):
        table, body = m.group(1), m.group(2)
        for c in re.findall(r"ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?" + ident, body, re.I):
            out.append((f"column {table}.{c}", f"EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = {q(table)} AND column_name = {q(c)})"))
        for name, rule in re.findall(r"ADD\s+CONSTRAINT\s+" + ident + r"\s+CHECK\s*\((.*)\)", body, re.I | re.S):
            vals = re.findall(r"'([^']+)'", rule)
            if vals and not later(f, r"(ADD|DROP)\s+CONSTRAINT\s+(IF\s+EXISTS\s+)?\"?" + re.escape(name) + r"\b"):
                out.append((f"constraint {name}", f"EXISTS (SELECT 1 FROM pg_constraint WHERE conname = {q(name)} AND pg_get_constraintdef(oid) LIKE {q('%' + vals[-1] + '%')})"))
    for name, body in function_bodies(sql):
        if later(f, r"DROP\s+FUNCTION\s+(IF\s+EXISTS\s+)?(public\.)?" + re.escape(name) + r"\s*\("):
            continue
        out.append((f"function {name}", f"EXISTS (SELECT 1 FROM pg_proc WHERE proname = {q(name.lower())} AND pronamespace = 'public'::regnamespace)"))
        if latest_fn.get(name.lower()) == f:
            lines = [l.strip() for l in body.splitlines() if 30 <= len(l.strip()) <= 200 and "'" not in l and "\\" not in l]
            if lines:
                line = max(lines, key=len)
                out.append((f"newest version of {name}", f"EXISTS (SELECT 1 FROM pg_proc WHERE proname = {q(name.lower())} AND pronamespace = 'public'::regnamespace AND prosrc LIKE {q('%' + line.replace('%', '_') + '%')})"))
    for p, schema, t in re.findall(r"CREATE\s+POLICY\s+\"([^\"]+)\"\s+ON\s+(?:(\w+)\.)?" + ident, sql, re.I):
        if later(f, r"DROP\s+POLICY\s+(IF\s+EXISTS\s+)?\"" + re.escape(p) + r"\""):
            continue
        schema = schema or "public"
        out.append((f"policy {p}", f"EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = {q(schema)} AND tablename = {q(t)} AND policyname = {q(p)})"))
    for privs, tables, role in re.findall(r"GRANT\s+([A-Z, ]+?)\s+ON\s+(?:TABLE\s+)?((?:public\.)?\w+(?:\s*,\s*(?:public\.)?\w+)*)\s+TO\s+(\w+)", sql, re.I):
        if "FUNCTION" in tables.upper() or privs.upper().strip() in ("EXECUTE", "USAGE"):
            continue
        for t in re.split(r"\s*,\s*", tables):
            t = t.replace("public.", "")
            # Only SELECT is checked: some files grant broadly, then revoke writes.
            if not re.search(r"\b(SELECT|ALL)\b", privs, re.I):
                continue
            # A later file that revokes or re-grants this pair is the statement that counts.
            if READ_RIGHTS.get((t, role.strip().lower())) != (f, "GRANT"):
                continue
            priv = "SELECT"
            out.append((f"{priv} grant on {t} to {role}", f"coalesce(has_table_privilege({q(role)}, to_regclass({q('public.' + t)}), {q(priv)}), false)"))
    # A revoked read is checked the other way round: the migration that took it away is only satisfied while the role
    # still cannot read the table. This is what keeps a server-only table from quietly becoming readable again.
    for verb, privs, tables, roles in re.findall(r"(GRANT|REVOKE)\s+([A-Z, ]+?)\s+ON\s+(?:TABLE\s+)?((?:public\.)?\w+(?:\s*,\s*(?:public\.)?\w+)*)\s+(?:TO|FROM)\s+([\w ,]+)", sql, re.I):
        if verb.upper() != "REVOKE" or not re.search(r"\b(SELECT|ALL)\b", privs, re.I):
            continue
        for t in [x.replace("public.", "").strip() for x in tables.split(",")]:
            for role in [r.strip().lower() for r in roles.split(",")]:
                if role not in ("anon", "authenticated", "service_role"):
                    continue
                if READ_RIGHTS.get((t, role)) != (f, "REVOKE"):
                    continue
                has = f"coalesce(has_table_privilege({q(role)}, to_regclass({q('public.' + t)}), 'SELECT'), false)"
                out.append((f"no SELECT on {t} for {role}", f"(to_regclass({q('public.' + t)}) IS NOT NULL AND NOT {has})"))
    # New enum values (ALTER TYPE ... ADD VALUE).
    for typ, val in re.findall(r"ALTER\s+TYPE\s+(?:public\.)?" + ident + r"\s+ADD\s+VALUE\s+(?:IF\s+NOT\s+EXISTS\s+)?'([^']+)'", sql, re.I):
        out.append((f"{typ} value {val}", f"EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = {q(typ)} AND e.enumlabel = {q(val)})"))
    # Function permissions, when no later file changes them again.
    for verb, fn, args, roles in re.findall(r"(GRANT|REVOKE)\s+EXECUTE\s+ON\s+FUNCTION\s+(?:public\.)?(\w+)\s*\(([^)]*)\)\s+(?:TO|FROM)\s+([\w ,]+)", sql, re.I):
        if later(f, r"(GRANT|REVOKE)\s+EXECUTE\s+ON\s+FUNCTION\s+(public\.)?" + re.escape(fn) + r"\s*\(") or later(f, r"FUNCTION\s+(public\.)?" + re.escape(fn) + r"\s*\("):
            continue
        sig = f"public.{fn}({args.strip()})"
        for role in [r.strip() for r in roles.split(",")]:
            if role.lower() not in ("anon", "authenticated", "service_role"):
                continue
            has = f"coalesce(has_function_privilege({q(role.lower())}, to_regprocedure({q(sig)}), 'EXECUTE'), false)"
            granted = verb.upper() == "GRANT"
            out.append((f"{fn} {'callable by' if granted else 'blocked for'} {role.lower()}", has if granted else f"(to_regprocedure({q(sig)}) IS NOT NULL AND NOT {has})"))
    # One check per label, in file order.
    seen, uniq = set(), []
    for label, expr in out:
        if label not in seen:
            seen.add(label); uniq.append((label, expr))
    return uniq

rows = []
for f in FILES:
    name = os.path.basename(f)
    cs = checks(f)
    if not cs:
        body = re.sub(r"\s+", " ", strip_comments(open(f).read())).strip().rstrip(";").strip()
        note = "empty file, nothing to run" if body.upper() in ("", "SELECT 1") else "data only (starter rows), nothing to check" if re.match(r"^(INSERT|UPDATE)\b", body, re.I) else "nothing to check automatically: open the file to confirm"
        rows.append(f"({q(name)}, NULL::text, {q(note)})")
        continue
    missing = " ".join(f"WHEN NOT {expr} THEN {q(label)}" for label, expr in cs)
    rows.append(f"({q(name)}, CASE {missing} ELSE NULL END, {q(f'{len(cs)} checks')})")

sql = f"""-- Came Through Audio: which migrations has this database already got? Generated by scripts/build-db-check.py.
-- Copy the WHOLE file (Ctrl+A, Ctrl+C), paste into the Supabase SQL editor and Run. It only reads; it changes nothing.
-- Run every MISSING file from supabase/migrations, oldest first, then run this again.
SELECT migration,
       CASE WHEN missing IS NULL AND note LIKE 'nothing to check automatically%' THEN 'check by hand' WHEN missing IS NULL AND note NOT LIKE '%checks' THEN 'ok' WHEN missing IS NULL THEN 'applied' ELSE 'MISSING' END AS status,
       coalesce('not found: ' || missing, note) AS details
FROM (VALUES
  {(","+chr(10)+"  ").join(rows)}
) AS m(migration, missing, note)
ORDER BY (missing IS NULL), migration;
"""
open("db-check.sql", "w").write(sql)
print(f"db-check.sql: {len(FILES)} migrations")

# Refuse to bless a migration that hands a server-only table back to the public roles. db-check.sql would report the
# grant as applied; this makes the regression fail the build instead of passing quietly.
reopened = sorted(
    f"{t} to {role}"
    for (t, role), (_, verb) in READ_RIGHTS.items()
    if t in SERVER_ONLY_TABLES and role in ("anon", "authenticated") and verb == "GRANT"
)
if reopened:
    raise SystemExit(
        "error: a migration grants a read on a server-only table: "
        + ", ".join(reopened)
        + ". Server-only tables keep anon/authenticated revoked; read them through an access-checked server function instead."
    )
