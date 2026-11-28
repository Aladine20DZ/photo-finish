/**
 * PHOTO FINISH PRO AI — Route Resolver (Stage 3)
 * ================================================
 * Single Source of Truth for URL routing: maps path-based canonical routes
 * (/field/* for judging devices, /portal/* for league/management surfaces)
 * and keeps 100% backward compatibility with every legacy query-param deep
 * link (?role=, ?tab=, ?sub=, ?duty=, ?dutyCode=, ?space=field, ?admin=).
 *
 * Design rules:
 * - Pure module: no DOM access, no React — every function takes explicit
 *   location-like inputs so it is unit-testable in a node environment.
 * - Canonical field-role links KEEP their detail params as query params
 *   (role/room/token/cp/comp/judge) so URL parsers in QrScannerModal and
 *   DutyCodeCheckIn keep working on both old and new link shapes.
 * - Detail params (room, token, cp, comp, judge, judgeId, code) survive
 *   any canonicalization — only structural params (tab/sub/space/admin)
 *   are absorbed into the path.
 */

// ─── Path scheme ────────────────────────────────────────────────────────────
//
//   /                          → public shell (root)
//   /field                     → independent field space (entry screen)
//   /field/role/<role>         → phone role device (start/finish/judge/…)
//   /field/duty/<dutyCode>     → judge workspace opened via duty code
//   /field/judges-office       → judges management office
//   /field/judge-workspace     → judge workspace
//   /field/judge-dashboard     → chief judge dashboard
//   /field/sheets              → race sheets
//   /field/entries             → entries
//   /portal/league?sub=<sub>   → league executive suite (sub-tab deep link)
//   /portal/admin              → admin license suite
//   /portal/<tab>              → any other portal tab (public, coach, …)

// ─── Types ──────────────────────────────────────────────────────────────────

export type RouteWorld = 'field' | 'portal' | 'root';

export interface ParsedRoute {
  /** coarse world the route belongs to */
  world: RouteWorld;
  /** canonical phone role (e.g. 'start' | 'finish' | 'judge' | …) or null */
  role: string | null;
  /** duty code when present in path or query */
  duty: string | null;
  /** independent field space (no NavShell) */
  fieldSpace: boolean;
  /** field-side nav tab (judges-office, judge-workspace, …) or null */
  fieldTab: string | null;
  /** portal-side nav tab or null */
  portalTab: string | null;
  /** league sub-tab when relevant */
  sub: string | null;
  /** admin gate active */
  isAdminPortal: boolean;
  /** raw detail params (room, token, cp, comp, judge, judgeId, code, …) */
  params: URLSearchParams;
}

// ─── Tab registries ─────────────────────────────────────────────────────────

/** Field-side tabs — surfaces used on judging devices in the field */
export const FIELD_TABS = [
  'judges-office', 'judge-workspace', 'judge-dashboard', 'sheets', 'entries',
] as const;
export type FieldTab = typeof FIELD_TABS[number];

/** Portal-side tabs — public and management surfaces */
export const PORTAL_TABS = [
  'public', 'competitions', 'competition', 'results', 'league', 'coach',
  'analytics', 'admin', 'login', 'design-system',
] as const;
export type PortalTab = typeof PORTAL_TABS[number];

/** Legacy top-level tabs that folded into the league suite (Stage 2) */
export const LEAGUE_ALIAS_TABS = ['planning', 'competitions-bureau'] as const;

/** League sub-tabs — mirrors LeagueSubTab union in LeagueExecutiveSuite */
export const LEAGUE_SUB_TABS = [
  'overview', 'events', 'competitions', 'planning', 'competitions-bureau',
  'clubs_athletes', 'judges', 'reports', 'identity', 'records',
  'announcements', 'roles_audit', 'recycle_bin',
] as const;
export type LeagueSubTabRoute = typeof LEAGUE_SUB_TABS[number];

// ─── Role aliases ───────────────────────────────────────────────────────────
// Must stay identical to the legacy ?role= mapping (App.tsx before Stage 3).

const ROLE_ALIASES: Record<string, string> = {
  start: 'start',
  finish: 'finish',
  judge: 'judge',
  chambre: 'chambre_dappel',
  chambre_dappel: 'chambre_dappel',
  'chambre-dappel': 'chambre_dappel',
  call_room: 'chambre_dappel',
  checkpoint: 'checkpoint_judge',
  checkpoint_judge: 'checkpoint_judge',
  cp: 'checkpoint_judge',
  athletics_manager: 'athletics_manager',
  manager: 'athletics_manager',
  cross_country: 'athletics_manager',
  athletics: 'athletics_manager',
  manual: 'manual_timing',
  manual_timing: 'manual_timing',
  timing: 'manual_timing',
};

/** Legacy tab aliases → canonical NavTab */
const TAB_ALIASES: Record<string, string> = {
  judges: 'judges-office',
  assignments: 'judges-office',
  workspace: 'judge-workspace',
  dashboard: 'judge-dashboard',
};

export function resolveRoleAlias(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return ROLE_ALIASES[raw.trim().toLowerCase()] || null;
}

// ─── Parsing ────────────────────────────────────────────────────────────────

const DEFAULT_ROOM = 'RACE-2026';

/**
 * Parse any location (canonical path form or legacy query form) into a
 * structured route. Unknown paths degrade gracefully to the public shell.
 */
export function parseRoute(loc: { pathname?: string; search?: string }): ParsedRoute {
  const params = new URLSearchParams(loc.search || '');
  const rawPath = (loc.pathname || '/').replace(/\/+$/, '') || '/';
  const segments = rawPath === '/' ? [] : rawPath.slice(1).split('/').filter(Boolean);

  const result: ParsedRoute = {
    world: 'root',
    role: null,
    duty: null,
    fieldSpace: false,
    fieldTab: null,
    portalTab: null,
    sub: null,
    isAdminPortal: false,
    params,
  };

  // Structural params from the query (legacy deep links)
  const qRole = resolveRoleAlias(params.get('role'));
  const qDuty = params.get('duty') || params.get('dutyCode');
  const qSpace = params.get('space');
  const qTab = params.get('tab');
  const qSub = params.get('sub');

  const validSub = (v: string | null): string | null =>
    v && (LEAGUE_SUB_TABS as readonly string[]).includes(v) ? v : null;

  // ── Path-based segments ──
  if (segments[0] === 'field') {
    result.world = 'field';
    const seg1 = segments[1];
    const seg2 = segments[2];
    if (!seg1 || seg1 === 'space') {
      result.fieldSpace = true;
    } else if (seg1 === 'role' && seg2) {
      result.role = resolveRoleAlias(seg2) || qRole;
    } else if (seg1 === 'duty' && seg2) {
      result.duty = decodeURIComponent(seg2) || qDuty;
    } else if ((FIELD_TABS as readonly string[]).includes(seg1)) {
      result.fieldTab = seg1;
    } else {
      // unknown field segment → degrade to field space entry
      result.fieldSpace = true;
    }
  } else if (segments[0] === 'portal') {
    result.world = 'portal';
    const seg1 = segments[1];
    if (!seg1 || seg1 === 'admin') {
      result.isAdminPortal = true;
    } else if ((LEAGUE_ALIAS_TABS as readonly string[]).includes(seg1)) {
      result.portalTab = 'league';
      result.sub = validSub(seg1);
    } else if ((PORTAL_TABS as readonly string[]).includes(seg1)) {
      result.portalTab = seg1;
      if (seg1 === 'admin') result.isAdminPortal = true;
    } else {
      result.portalTab = 'public';
    }
  }

  // ── Query-param fallbacks (work on any path) ──
  if (!result.isAdminPortal && params.has('admin')) result.isAdminPortal = true;
  if (!result.fieldSpace && (qSpace === 'field' || qSpace === 'judging')) result.fieldSpace = true;
  if (!result.role && qRole) result.role = qRole;
  if (!result.duty && qDuty) result.duty = qDuty;
  if (!result.sub && qSub) result.sub = validSub(qSub);

  // Legacy tab param → field/portal tab or league sub
  if (!result.fieldTab && !result.portalTab && qTab) {
    if ((LEAGUE_ALIAS_TABS as readonly string[]).includes(qTab)) {
      result.portalTab = 'league';
      if (!result.sub) result.sub = validSub(qTab);
    } else {
      const canonicalTab = TAB_ALIASES[qTab] || qTab;
      if ((FIELD_TABS as readonly string[]).includes(canonicalTab)) {
        result.fieldTab = canonicalTab;
      } else if ((PORTAL_TABS as readonly string[]).includes(canonicalTab)) {
        result.portalTab = canonicalTab;
        if (canonicalTab === 'admin') result.isAdminPortal = true;
      }
    }
  }

  // Duty implies judge workspace (legacy behaviour: duty beats tab)
  if (result.duty && !result.fieldSpace && !result.role) {
    result.fieldTab = result.fieldTab || 'judge-workspace';
  }

  // Admin world wins the coarse classification (AppRoot renders the gate)
  if (result.isAdminPortal) {
    result.world = 'portal';
    result.portalTab = result.portalTab || 'admin';
  }

  return result;
}

/** Default room code used when no ?room= is provided. */
export function defaultRoomCode(): string {
  return DEFAULT_ROOM;
}

// ─── Canonical URL builders ─────────────────────────────────────────────────

/**
 * Build a canonical field-role deep link. Keeps role/room/token (and any
 * extra detail params) as query params so in-app QR scanners that only read
 * query params keep working with new-format links.
 */
export function buildFieldRoleUrl(
  role: string,
  opts: { room?: string; token?: string; extraParams?: Record<string, string> } = {},
): string {
  const q = new URLSearchParams();
  q.set('role', role);
  if (opts.room) q.set('room', opts.room);
  if (opts.token) q.set('token', opts.token);
  for (const [k, v] of Object.entries(opts.extraParams || {})) {
    if (v) q.set(k, v);
  }
  return `/field/role/${encodeURIComponent(role)}?${q.toString()}`;
}

/** Build a canonical duty-code deep link (duty param kept for DutyCodeCheckIn). */
export function buildFieldDutyUrl(dutyCode: string): string {
  return `/field/duty/${encodeURIComponent(dutyCode)}?duty=${encodeURIComponent(dutyCode)}`;
}

/** Build a canonical portal-tab URL, optionally carrying a league sub-tab. */
export function buildPortalTabUrl(tab: string, sub?: string | null): string {
  const q = new URLSearchParams();
  if (sub) q.set('sub', sub);
  const qs = q.toString();
  return `/portal/${encodeURIComponent(tab)}${qs ? `?${qs}` : ''}`;
}

// ─── Boot canonicalization ──────────────────────────────────────────────────

/**
 * Given a legacy deep link (query params on `/` or `/index.html`), return the
 * equivalent canonical URL to migrate to via history.replaceState — or null
 * when the URL is already canonical / needs no migration.
 */
export function canonicalizeUrl(pathname: string, search: string): string | null {
  const p = (pathname || '/').replace(/\/+$/, '') || '/';
  const isRoot = p === '/' || p === '/index.html';
  if (!isRoot) return null; // path forms and unknown paths are left untouched

  const params = new URLSearchParams(search);
  const keys = [...params.keys()];
  if (keys.length === 0) return null;

  const isAdmin = params.has('admin');
  const space = params.get('space');
  const fieldSpace = space === 'field' || space === 'judging';
  const role = resolveRoleAlias(params.get('role'));
  const duty = params.get('duty') || params.get('dutyCode');
  const qTab = params.get('tab');
  const qSub = params.get('sub');

  const out = new URLSearchParams();
  const carry = (keep: string[]) => {
    for (const k of keys) {
      if (keep.includes(k)) out.set(k, params.get(k) || '');
    }
  };

  // Precedence mirrors render precedence: admin > fieldSpace > role > duty > tab
  if (isAdmin) return '/portal/admin';
  if (fieldSpace) return '/field';
  if (role) {
    carry(['room', 'token', 'cp', 'comp', 'judge', 'judgeId']);
    out.set('role', role);
    return `/field/role/${encodeURIComponent(role)}?${out.toString()}`;
  }
  if (duty) {
    carry(['judgeId']);
    out.set('duty', duty);
    return `/field/duty/${encodeURIComponent(duty)}?${out.toString()}`;
  }
  if (qTab) {
    if ((LEAGUE_ALIAS_TABS as readonly string[]).includes(qTab)) {
      out.set('tab', 'league');
      out.set('sub', qTab);
      return `/portal/league?${out.toString()}`;
    }
    const canonicalTab = TAB_ALIASES[qTab] || qTab;
    const knownTab = (FIELD_TABS as readonly string[]).includes(canonicalTab) ||
      (PORTAL_TABS as readonly string[]).includes(canonicalTab);
    if (knownTab) {
      carry(['duty', 'dutyCode', 'judgeId', 'code']);
      if ((FIELD_TABS as readonly string[]).includes(canonicalTab)) {
        return `/field/${canonicalTab}${out.toString() ? `?${out.toString()}` : ''}`;
      }
      out.set('tab', canonicalTab);
      if (qSub) out.set('sub', qSub);
      return `/portal/${canonicalTab}?${out.toString()}`;
    }
    return null; // unknown tab → leave untouched
  }
  return null; // e.g. bare ?code= deep link → leave untouched
}

// ─── Live URL sync helpers (browser-only; called from App effects) ──────────

/**
 * Mirror the role-view state into the canonical URL:
 * - role set → /field/role/<role>?role=<role>&room=…&token=…
 * - role cleared → leave any role path back to root, or just drop the param.
 */
export function syncRoleUrl(role: string | null, roomCode: string, sessionToken: string | null | undefined): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    const onRolePath = url.pathname.startsWith('/field/role/');
    if (!role) {
      if (onRolePath) {
        window.history.replaceState({}, '', '/');
        return;
      }
      if (url.searchParams.has('role')) {
        url.searchParams.delete('role');
        window.history.replaceState({}, '', url.toString());
      }
      return;
    }
    url.pathname = `/field/role/${encodeURIComponent(role)}`;
    url.searchParams.set('role', role);
    url.searchParams.set('room', roomCode);
    if (sessionToken) url.searchParams.set('token', sessionToken);
    window.history.replaceState({}, '', url.toString());
  } catch {
    /* URL manipulation is best-effort */
  }
}

/**
 * Mirror a nav-tab selection into the canonical URL (replaceState — the app
 * intentionally keeps one history entry per session, matching the PWA
 * back-button behaviour that existed before path routing).
 */
export function syncTabUrl(tab: string, sub?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (sub) {
      url.pathname = '/portal/league';
      url.searchParams.set('tab', 'league');
      url.searchParams.set('sub', sub);
    } else if ((FIELD_TABS as readonly string[]).includes(tab)) {
      url.pathname = `/field/${tab}`;
      url.searchParams.delete('tab');
      url.searchParams.delete('sub');
    } else {
      url.pathname = `/portal/${encodeURIComponent(tab)}`;
      url.searchParams.set('tab', tab);
      url.searchParams.delete('sub');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    /* URL manipulation is best-effort */
  }
}
