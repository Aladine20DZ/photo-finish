/**
 * Stage 3 — Route Resolver unit tests
 * Covers: path parsing (/field/*, /portal/*), legacy query deep links,
 * role aliases, tab aliases, canonicalization, and URL builders.
 */
import { describe, it, expect } from 'vitest';
import {
  parseRoute,
  canonicalizeUrl,
  resolveRoleAlias,
  buildFieldRoleUrl,
  buildFieldDutyUrl,
  buildPortalTabUrl,
  FIELD_TABS,
  PORTAL_TABS,
  LEAGUE_SUB_TABS,
} from '../src/routing/routeResolver';

describe('resolveRoleAlias', () => {
  it('passes through canonical roles', () => {
    expect(resolveRoleAlias('start')).toBe('start');
    expect(resolveRoleAlias('finish')).toBe('finish');
    expect(resolveRoleAlias('judge')).toBe('judge');
    expect(resolveRoleAlias('checkpoint_judge')).toBe('checkpoint_judge');
    expect(resolveRoleAlias('athletics_manager')).toBe('athletics_manager');
    expect(resolveRoleAlias('manual_timing')).toBe('manual_timing');
  });

  it('maps all legacy aliases', () => {
    expect(resolveRoleAlias('chambre')).toBe('chambre_dappel');
    expect(resolveRoleAlias('chambre-dappel')).toBe('chambre_dappel');
    expect(resolveRoleAlias('call_room')).toBe('chambre_dappel');
    expect(resolveRoleAlias('checkpoint')).toBe('checkpoint_judge');
    expect(resolveRoleAlias('cp')).toBe('checkpoint_judge');
    expect(resolveRoleAlias('manager')).toBe('athletics_manager');
    expect(resolveRoleAlias('cross_country')).toBe('athletics_manager');
    expect(resolveRoleAlias('athletics')).toBe('athletics_manager');
    expect(resolveRoleAlias('manual')).toBe('manual_timing');
    expect(resolveRoleAlias('timing')).toBe('manual_timing');
  });

  it('is case-insensitive and rejects unknown roles', () => {
    expect(resolveRoleAlias('FINISH')).toBe('finish');
    expect(resolveRoleAlias('unknown_role')).toBeNull();
    expect(resolveRoleAlias(null)).toBeNull();
    expect(resolveRoleAlias(undefined)).toBeNull();
    expect(resolveRoleAlias('')).toBeNull();
  });
});

describe('parseRoute — canonical path forms', () => {
  it('parses / as the public root shell', () => {
    const r = parseRoute({ pathname: '/', search: '' });
    expect(r.world).toBe('root');
    expect(r.role).toBeNull();
    expect(r.fieldSpace).toBe(false);
    expect(r.isAdminPortal).toBe(false);
    expect(r.fieldTab).toBeNull();
    expect(r.portalTab).toBeNull();
  });

  it('parses /field as the independent field space', () => {
    const r = parseRoute({ pathname: '/field', search: '' });
    expect(r.world).toBe('field');
    expect(r.fieldSpace).toBe(true);
  });

  it('parses /field/space alias as the field space', () => {
    expect(parseRoute({ pathname: '/field/space', search: '' }).fieldSpace).toBe(true);
  });

  it('parses /field/role/<role> with detail params', () => {
    const r = parseRoute({ pathname: '/field/role/start', search: '?role=start&room=RACE1&token=abc&cp=CP1' });
    expect(r.world).toBe('field');
    expect(r.role).toBe('start');
    expect(r.params.get('room')).toBe('RACE1');
    expect(r.params.get('token')).toBe('abc');
    expect(r.params.get('cp')).toBe('CP1');
  });

  it('resolves path role segments through the alias table', () => {
    expect(parseRoute({ pathname: '/field/role/chambre', search: '' }).role).toBe('chambre_dappel');
    expect(parseRoute({ pathname: '/field/role/cp', search: '' }).role).toBe('checkpoint_judge');
    expect(parseRoute({ pathname: '/field/role/timing', search: '' }).role).toBe('manual_timing');
  });

  it('parses /field/duty/<code> and keeps the duty param behaviour', () => {
    const r = parseRoute({ pathname: '/field/duty/DUTY-AB12-CD34-5678', search: '?duty=DUTY-AB12-CD34-5678' });
    expect(r.world).toBe('field');
    expect(r.duty).toBe('DUTY-AB12-CD34-5678');
    expect(r.fieldTab).toBe('judge-workspace');
  });

  it('parses field tabs by path segment', () => {
    for (const tab of FIELD_TABS) {
      const r = parseRoute({ pathname: `/field/${tab}`, search: '' });
      expect(r.world).toBe('field');
      expect(r.fieldTab).toBe(tab);
    }
  });

  it('parses /portal/league with sub param', () => {
    const r = parseRoute({ pathname: '/portal/league', search: '?sub=events' });
    expect(r.world).toBe('portal');
    expect(r.portalTab).toBe('league');
    expect(r.sub).toBe('events');
  });

  it('accepts the stage-2 sub tabs (events, recycle_bin) that were missing from the legacy whitelist', () => {
    expect(parseRoute({ pathname: '/portal/league', search: '?sub=events' }).sub).toBe('events');
    expect(parseRoute({ pathname: '/portal/league', search: '?sub=recycle_bin' }).sub).toBe('recycle_bin');
  });

  it('rejects unknown league sub values', () => {
    expect(parseRoute({ pathname: '/portal/league', search: '?sub=not_real' }).sub).toBeNull();
  });

  it('parses /portal/admin (bare and with segment) as the admin gate', () => {
    expect(parseRoute({ pathname: '/portal/admin', search: '' }).isAdminPortal).toBe(true);
    expect(parseRoute({ pathname: '/portal', search: '' }).isAdminPortal).toBe(true);
  });

  it('parses every portal tab by path segment', () => {
    for (const tab of PORTAL_TABS) {
      const r = parseRoute({ pathname: `/portal/${tab}`, search: '' });
      expect(r.world).toBe('portal');
      expect(r.portalTab).toBe(tab);
    }
  });

  it('treats unknown portal segments as the public tab', () => {
    expect(parseRoute({ pathname: '/portal/whatever', search: '' }).portalTab).toBe('public');
  });
});

describe('parseRoute — legacy query deep links (backward compatibility)', () => {
  it('parses legacy ?role=&room=&token= links', () => {
    const r = parseRoute({ pathname: '/', search: '?role=finish&room=RACE9&token=tok123' });
    expect(r.role).toBe('finish');
    expect(r.params.get('room')).toBe('RACE9');
    expect(r.params.get('token')).toBe('tok123');
  });

  it('parses every legacy role alias from the query', () => {
    for (const alias of ['chambre', 'chambre_dappel', 'chambre-dappel', 'call_room']) {
      expect(parseRoute({ pathname: '/', search: `?role=${alias}` }).role).toBe('chambre_dappel');
    }
  });

  it('parses legacy ?space=field and ?space=judging', () => {
    expect(parseRoute({ pathname: '/', search: '?space=field' }).fieldSpace).toBe(true);
    expect(parseRoute({ pathname: '/', search: '?space=judging' }).fieldSpace).toBe(true);
    expect(parseRoute({ pathname: '/', search: '?space=other' }).fieldSpace).toBe(false);
  });

  it('parses legacy ?admin as the admin gate', () => {
    const r = parseRoute({ pathname: '/', search: '?admin' });
    expect(r.isAdminPortal).toBe(true);
    expect(r.world).toBe('portal');
  });

  it('parses legacy tab aliases: judges/assignments → judges-office', () => {
    expect(parseRoute({ pathname: '/', search: '?tab=judges' }).fieldTab).toBe('judges-office');
    expect(parseRoute({ pathname: '/', search: '?tab=assignments' }).fieldTab).toBe('judges-office');
  });

  it('parses legacy tab aliases: workspace/dashboard', () => {
    expect(parseRoute({ pathname: '/', search: '?tab=workspace' }).fieldTab).toBe('judge-workspace');
    expect(parseRoute({ pathname: '/', search: '?tab=dashboard' }).fieldTab).toBe('judge-dashboard');
  });

  it('parses legacy league-folding tabs planning/competitions-bureau', () => {
    const r = parseRoute({ pathname: '/', search: '?tab=planning' });
    expect(r.portalTab).toBe('league');
    expect(r.sub).toBe('planning');
    const r2 = parseRoute({ pathname: '/', search: '?tab=competitions-bureau' });
    expect(r2.portalTab).toBe('league');
    expect(r2.sub).toBe('competitions-bureau');
  });

  it('duty param implies judge-workspace and wins over unknown tabs', () => {
    const r = parseRoute({ pathname: '/', search: '?duty=DUTY-AB12-CD34-9999' });
    expect(r.duty).toBe('DUTY-AB12-CD34-9999');
    expect(r.fieldTab).toBe('judge-workspace');
    const r2 = parseRoute({ pathname: '/', search: '?dutyCode=DUTY-AB12-CD34-8888' });
    expect(r2.duty).toBe('DUTY-AB12-CD34-8888');
    expect(r2.fieldTab).toBe('judge-workspace');
  });

  it('duty with role keeps the role (role wins, no field tab forced)', () => {
    const r = parseRoute({ pathname: '/', search: '?role=start&duty=DUTY-AB12-CD34-7777' });
    expect(r.role).toBe('start');
    expect(r.fieldTab).toBeNull();
  });

  it('unknown tabs degrade to the public shell', () => {
    const r = parseRoute({ pathname: '/', search: '?tab=made_up_tab' });
    expect(r.fieldTab).toBeNull();
    expect(r.portalTab).toBeNull();
    expect(r.world).toBe('root');
  });

  it('bare ?code= deep links stay untouched on root', () => {
    const r = parseRoute({ pathname: '/', search: '?code=JOIN-123' });
    expect(r.world).toBe('root');
    expect(r.params.get('code')).toBe('JOIN-123');
  });
});

describe('canonicalizeUrl', () => {
  it('returns null for already-canonical paths', () => {
    expect(canonicalizeUrl('/field/role/start', '?role=start&room=X')).toBeNull();
    expect(canonicalizeUrl('/portal/league', '?sub=events')).toBeNull();
    expect(canonicalizeUrl('/field', '')).toBeNull();
  });

  it('returns null for unknown paths and bare root', () => {
    expect(canonicalizeUrl('/some/other/page', '')).toBeNull();
    expect(canonicalizeUrl('/', '')).toBeNull();
    expect(canonicalizeUrl('/index.html', '')).toBeNull();
  });

  it('migrates ?admin → /portal/admin', () => {
    expect(canonicalizeUrl('/', '?admin')).toBe('/portal/admin');
    expect(canonicalizeUrl('/', '?admin=1')).toBe('/portal/admin');
  });

  it('migrates ?space=field → /field', () => {
    expect(canonicalizeUrl('/', '?space=field')).toBe('/field');
    expect(canonicalizeUrl('/', '?space=judging')).toBe('/field');
  });

  it('migrates legacy role links keeping detail params', () => {
    const url = canonicalizeUrl('/', '?role=start&room=RACE1&token=tok')!;
    expect(url.startsWith('/field/role/start?')).toBe(true);
    expect(url).toContain('role=start');
    expect(url).toContain('room=RACE1');
    expect(url).toContain('token=tok');
  });

  it('migrates legacy checkpoint links keeping comp/cp/judge params', () => {
    const url = canonicalizeUrl('/', '?role=checkpoint_judge&room=RACE2&comp=C1&cp=CP7&judge=J3')!;
    expect(url.startsWith('/field/role/checkpoint_judge?')).toBe(true);
    expect(url).toContain('comp=C1');
    expect(url).toContain('cp=CP7');
    expect(url).toContain('judge=J3');
    expect(url).toContain('room=RACE2');
  });

  it('migrates legacy duty links to /field/duty/<code>', () => {
    expect(canonicalizeUrl('/', '?duty=DUTY-AB12-CD34-1234')).toBe(
      '/field/duty/DUTY-AB12-CD34-1234?duty=DUTY-AB12-CD34-1234',
    );
    expect(canonicalizeUrl('/', '?dutyCode=DUTY-AB12-CD34-5678')).toBe(
      '/field/duty/DUTY-AB12-CD34-5678?duty=DUTY-AB12-CD34-5678',
    );
  });

  it('migrates legacy tabs to canonical paths with tab aliases', () => {
    expect(canonicalizeUrl('/', '?tab=league')).toBe('/portal/league?tab=league');
    expect(canonicalizeUrl('/', '?tab=judges')).toBe('/field/judges-office');
    expect(canonicalizeUrl('/', '?tab=workspace')).toBe('/field/judge-workspace');
    expect(canonicalizeUrl('/', '?tab=sheets')).toBe('/field/sheets');
    expect(canonicalizeUrl('/', '?tab=results')).toBe('/portal/results?tab=results');
  });

  it('migrates league-folding tabs into /portal/league?tab=league&sub=…', () => {
    expect(canonicalizeUrl('/', '?tab=planning')).toBe('/portal/league?tab=league&sub=planning');
    expect(canonicalizeUrl('/', '?tab=competitions-bureau')).toBe('/portal/league?tab=league&sub=competitions-bureau');
  });

  it('carries judgeId/duty params when migrating field tabs', () => {
    const url = canonicalizeUrl('/', '?tab=judge-workspace&judgeId=J9')!;
    expect(url.startsWith('/field/judge-workspace?')).toBe(true);
    expect(url).toContain('judgeId=J9');
  });

  it('admin precedence beats other params', () => {
    expect(canonicalizeUrl('/', '?admin&space=field')).toBe('/portal/admin');
    expect(canonicalizeUrl('/', '?admin&role=start')).toBe('/portal/admin');
  });

  it('fieldSpace precedence beats role and duty (mirrors App render precedence)', () => {
    expect(canonicalizeUrl('/', '?role=finish&duty=DUTY-AB12-CD34-0001&space=field')).toBe('/field');
  });
});

describe('canonical URL builders', () => {
  it('buildFieldRoleUrl keeps role/room/token as query params', () => {
    const url = buildFieldRoleUrl('start', { room: 'RACE1', token: 'tok1' });
    expect(url).toBe('/field/role/start?role=start&room=RACE1&token=tok1');
  });

  it('buildFieldRoleUrl carries extra params (comp/cp/judge)', () => {
    const url = buildFieldRoleUrl('checkpoint_judge', {
      room: 'RACE2',
      extraParams: { comp: 'C1', cp: 'CP7', judge: 'J3' },
    });
    expect(url.startsWith('/field/role/checkpoint_judge?')).toBe(true);
    expect(url).toContain('comp=C1');
    expect(url).toContain('cp=CP7');
    expect(url).toContain('judge=J3');
    expect(url).toContain('role=checkpoint_judge');
  });

  it('buildFieldRoleUrl skips empty extra params', () => {
    const url = buildFieldRoleUrl('judge', { room: 'R1', extraParams: { cp: '' } });
    expect(url).toBe('/field/role/judge?role=judge&room=R1');
  });

  it('buildFieldDutyUrl keeps the duty param for DutyCodeCheckIn', () => {
    expect(buildFieldDutyUrl('DUTY-AB12-CD34-4321')).toBe(
      '/field/duty/DUTY-AB12-CD34-4321?duty=DUTY-AB12-CD34-4321',
    );
  });

  it('buildPortalTabUrl embeds the sub param only when provided', () => {
    expect(buildPortalTabUrl('league')).toBe('/portal/league');
    expect(buildPortalTabUrl('league', 'events')).toBe('/portal/league?sub=events');
    expect(buildPortalTabUrl('results')).toBe('/portal/results');
  });
});

describe('parseRoute — canonicalization round-trip', () => {
  it('every legacy deep link parses identically before and after canonicalization', () => {
    const legacyCases: string[] = [
      '?role=start&room=RACE1&token=tok',
      '?role=checkpoint_judge&room=R&comp=C&cp=CP&judge=J',
      '?duty=DUTY-AB12-CD34-1111',
      '?space=field',
      '?admin',
      '?tab=league&sub=events',
      '?tab=planning',
      '?tab=judges',
      '?tab=sheets',
    ];
    for (const search of legacyCases) {
      const before = parseRoute({ pathname: '/', search });
      const canonical = canonicalizeUrl('/', search);
      expect(canonical, `canonical for ${search}`).not.toBeNull();
      const [path, qs = ''] = canonical!.split('?');
      const after = parseRoute({ pathname: path, search: qs ? `?${qs}` : '' });
      expect(after.role, `role for ${search}`).toBe(before.role);
      expect(after.duty, `duty for ${search}`).toBe(before.duty);
      expect(after.fieldSpace, `fieldSpace for ${search}`).toBe(before.fieldSpace);
      expect(after.isAdminPortal, `admin for ${search}`).toBe(before.isAdminPortal);
      expect(after.fieldTab, `fieldTab for ${search}`).toBe(before.fieldTab);
      expect(after.portalTab, `portalTab for ${search}`).toBe(before.portalTab);
    }
  });

  it('sub-tab values in parseRoute match the LEAGUE_SUB_TABS registry', () => {
    for (const sub of LEAGUE_SUB_TABS) {
      const r = parseRoute({ pathname: '/portal/league', search: `?sub=${sub}` });
      expect(r.sub).toBe(sub);
    }
  });
});
