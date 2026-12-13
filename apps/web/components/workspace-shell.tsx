'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  Bot,
  Building2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock,
  Code2,
  Command,
  Cpu,
  CreditCard,
  Database,
  Droplets,
  FileSpreadsheet,
  FileText,
  Flag,
  FlaskConical,
  FolderArchive,
  Fuel,
  Gauge,
  GitBranch,
  Globe,
  HardDrive,
  HeartHandshake,
  History,
  KeyRound,
  Layers3,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Megaphone,
  Menu,
  Network,
  Package,
  PanelLeft,
  Plug,
  Radio,
  Rocket,
  Scale,
  Search,
  Server,
  Settings,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Store,
  Terminal,
  Truck,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useBusinessLanguage, type AppLanguage } from '@/lib/i18n';
import { BUSINESS_ROUTE_BY_ROLE, homeForUser } from '@/lib/routing';
import { useFirebaseSession } from '@/lib/use-firebase-session';

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  group?: string;
  num?: string;
};

const superAdminLinks: NavItem[] = [
  { num: '01', href: '/super-admin', label: 'Dashboard', icon: LayoutDashboard },
  { num: '02', href: '/organizations', label: 'Organisation Management', icon: Building2 },
  { num: '03', href: '/stations', label: 'Station Management', icon: Fuel },
  { num: '04', href: '/administrators', label: 'Admin Management', icon: UserCog },
  { num: '05', href: '/users', label: 'User Management', icon: Users },
  { num: '06', href: '/subscriptions', label: 'Subscription & Plans', icon: CreditCard },
  { num: '07', href: '/billing', label: 'Billing & Payments', icon: Wallet },
  { num: '08', href: '/revenue', label: 'Revenue & Finance', icon: BarChart3 },
  { num: '09', href: '/modules', label: 'Module Management', icon: Boxes },
  { num: '10', href: '/support', label: 'Support Centre', icon: LifeBuoy },
  { num: '11', href: '/onboarding', label: 'Onboarding Centre', icon: UserCheck },
  { num: '12', href: '/analytics', label: 'Platform Analytics', icon: Activity },
  { num: '13', href: '/notifications', label: 'Notifications', icon: Bell },
  { num: '14', href: '/announcements', label: 'Announcements', icon: Megaphone },
  { num: '15', href: '/feature-control', label: 'Feature & Access Control', icon: Flag },
  { num: '16', href: '/audit-logs', label: 'Audit Logs', icon: History },
  { num: '17', href: '/security-centre', label: 'Security Centre', icon: ShieldCheck },
  { num: '18', href: '/settings', label: 'Global Settings', icon: Settings },
  { num: '19', href: '/integrations', label: 'Integrations', icon: Plug },
  { num: '20', href: '/cms', label: 'Website & CMS', icon: Globe },
  { num: '21', href: '/help', label: 'Help & Documentation', icon: BookOpen },
  { num: '22', href: '/data-recovery', label: 'Data & Recovery', icon: HardDrive },
  { num: '23', href: '/profile', label: 'My Profile & Preferences', icon: SlidersHorizontal },
];

const developerLinks: NavItem[] = [
  { group: 'OVERVIEW', href: '/developer', label: 'Developer Dashboard', icon: LayoutDashboard },
  { group: 'OVERVIEW', href: '/developer/copilot', label: 'AI Ops Copilot', icon: Bot },
  { group: 'OVERVIEW', href: '/developer/system', label: 'System Health', icon: Activity },
  { group: 'OVERVIEW', href: '/developer/monitoring', label: 'Monitoring & Observability', icon: Cpu },
  { group: 'OVERVIEW', href: '/developer/alerts', label: 'Incident Command Centre', icon: ShieldAlert },
  { group: 'ENGINEERING & SERVICES', href: '/developer/engines', label: 'Engine Management', icon: Wrench },
  { group: 'ENGINEERING & SERVICES', href: '/developer/apis', label: 'Backend & API Centre', icon: Network },
  { group: 'ENGINEERING & SERVICES', href: '/developer/integrations', label: 'Integration Hub', icon: Plug },
  { group: 'ENGINEERING & SERVICES', href: '/developer/events', label: 'Event & Queue Intelligence', icon: Radio },
  { group: 'ENGINEERING & SERVICES', href: '/developer/databases', label: 'Database Intelligence', icon: Database },
  { group: 'ENGINEERING & SERVICES', href: '/developer/logs', label: 'Logs & Error Intelligence', icon: Terminal },
  { group: 'ENGINEERING & SERVICES', href: '/developer/architecture', label: 'Architecture Intelligence', icon: Layers3 },
  { group: 'AUTOMATION & DEVELOPMENT', href: '/developer/jobs', label: 'Automation Studio', icon: Workflow },
  { group: 'AUTOMATION & DEVELOPMENT', href: '/developer/workflows', label: 'Workflow Builder', icon: PanelLeft },
  { group: 'AUTOMATION & DEVELOPMENT', href: '/developer/testing', label: 'Testing Intelligence', icon: FlaskConical },
  { group: 'AUTOMATION & DEVELOPMENT', href: '/developer/versions', label: 'Code & Dependency Mgmt', icon: GitBranch },
  { group: 'AUTOMATION & DEVELOPMENT', href: '/developer/deployments', label: 'CI/CD & Release Centre', icon: Rocket },
  { group: 'AUTOMATION & DEVELOPMENT', href: '/developer/environments', label: 'Environment Manager', icon: KeyRound },
  { group: 'AUTOMATION & DEVELOPMENT', href: '/developer/feature-flags', label: 'Feature Flag Engineering', icon: Flag },
  { group: 'SECURITY & RELIABILITY', href: '/developer/devsecops', label: 'DevSecOps Centre', icon: ShieldCheck },
  { group: 'SECURITY & RELIABILITY', href: '/developer/security', label: 'Security & Vulnerabilities', icon: ShieldAlert },
  { group: 'SECURITY & RELIABILITY', href: '/developer/infrastructure', label: 'Infrastructure Management', icon: Server },
  { group: 'SECURITY & RELIABILITY', href: '/developer/capacity', label: 'Capacity & Cost Intelligence', icon: Gauge },
  { group: 'SECURITY & RELIABILITY', href: '/developer/backups', label: 'Backup & Disaster Recovery', icon: HardDrive },
  { group: 'DEVELOPER ADMINISTRATION', href: '/developer/team', label: 'Developer Team & Access', icon: Users },
  { group: 'DEVELOPER ADMINISTRATION', href: '/audit-logs', label: 'Audit & Activity Logs', icon: History },
  { group: 'DEVELOPER ADMINISTRATION', href: '/developer/docs', label: 'Technical Documentation', icon: FileText },
  { group: 'DEVELOPER ADMINISTRATION', href: '/developer/packages', label: 'SDK & Package Registry', icon: Package },
  { group: 'DEVELOPER ADMINISTRATION', href: '/developer/compliance', label: 'Compliance Engineering', icon: Scale },
  { group: 'DEVELOPER ADMINISTRATION', href: '/developer/workspace', label: 'Developer Workspace', icon: Code2 },
  { group: 'DEVELOPER ADMINISTRATION', href: '/developer/tools', label: 'Diagnostic Bundle Tools', icon: Wrench },
  { group: 'DEVELOPER ADMINISTRATION', href: '/developer/profile', label: 'Developer Profile', icon: UserCog },
  { group: 'DEVELOPER ADMINISTRATION', href: '/developer/settings', label: 'Developer Settings', icon: Settings2 },
];

const adminLinks: NavItem[] = [
  { href: '/admin', label: 'Admin workspace', icon: ShieldCheck },
  { href: '/admin/operations', label: 'Scoped operations', icon: Layers3 },
  { href: '/storage', label: 'Document vault', icon: FolderArchive },
  { href: '/preferences', label: 'Preferences', icon: SlidersHorizontal },
];

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, signOut } = useAuth();
  const { lang, setLang } = useBusinessLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [navSearch, setNavSearch] = useState('');
  const fbSession = useFirebaseSession(user);

  const panel = user?.platformRole ?? 'BUSINESS';
  const primaryRole = user?.memberships[0]?.role ?? 'OWNER';
  const isDeveloper = panel === 'DEVELOPER';
  const isBusiness = panel === 'BUSINESS';

  const navigation = useMemo<NavItem[]>(() => {
    if (panel === 'SUPER_ADMIN') return superAdminLinks;
    if (panel === 'DEVELOPER') return developerLinks;
    if (panel === 'ADMIN') return adminLinks;

    const roleRoute = BUSINESS_ROUTE_BY_ROLE[primaryRole] ?? '/owner';
    if (primaryRole === 'ATTENDANT') {
      return [
        { href: roleRoute, label: 'Attendant Console', icon: LayoutDashboard },
        { href: '/business/fuel', label: 'Nozzle Readings', icon: Fuel },
        { href: '/business/shifts', label: 'Shift Handover', icon: Clock },
        { href: '/preferences', label: 'Preferences', icon: SlidersHorizontal },
      ];
    }
    if (primaryRole === 'FLEET_CUSTOMER') {
      return [
        { href: roleRoute, label: 'Fleet Portal', icon: Truck },
        { href: '/business/fleet', label: 'Vehicles & Credit Slips', icon: CreditCard },
        { href: '/business/intelligence', label: 'Fleet Intelligence', icon: Sparkles },
        { href: '/preferences', label: 'Preferences', icon: SlidersHorizontal },
      ];
    }
    if (primaryRole === 'CUSTOMER') {
      return [
        { href: roleRoute, label: 'Customer Portal', icon: HeartHandshake },
        { href: '/business/crm', label: 'Loyalty & Receipts', icon: ShoppingBag },
        { href: '/preferences', label: 'Preferences', icon: SlidersHorizontal },
      ];
    }
    if (primaryRole === 'ACCOUNTANT') {
      return [
        { href: roleRoute, label: 'Accountant Desk', icon: LayoutDashboard },
        { href: '/business/command-centre', label: 'Command Centre', icon: Sparkles },
        { href: '/business/finance', label: 'Finance & GST ERP', icon: Wallet },
        { href: '/business/shifts', label: 'Shift Settlements', icon: Clock },
        { href: '/business/fleet', label: 'Fleet Credit Ledger', icon: Truck },
        { href: '/business/procurement', label: 'Suppliers & POs', icon: ShoppingBag },
        { href: '/business/exceptions', label: 'Exception Centre', icon: ShieldAlert },
        { href: '/business/approvals', label: 'Approvals', icon: UserCheck },
        { href: '/business/documents', label: 'Imports & Evidence', icon: FileSpreadsheet },
        { href: '/business/intelligence', label: 'Financial Intelligence', icon: BarChart3 },
        { href: '/storage', label: 'Document Vault', icon: FolderArchive },
        { href: '/preferences', label: 'Preferences', icon: SlidersHorizontal },
      ];
    }

    // OWNER, MANAGER, SUPERVISOR
    const links: NavItem[] = [
      { href: roleRoute, label: 'Role Home', icon: LayoutDashboard },
      { href: '/business/command-centre', label: 'Command Centre & Brief', icon: Sparkles },
      { href: '/business/copilot', label: 'AI Business Copilot', icon: Bot },
      { href: '/business/intelligence', label: '15 Intelligence Systems', icon: BarChart3 },
      { href: '/business/fuel', label: 'Fuel Operations', icon: Fuel },
      { href: '/business/tanks', label: 'Tanks & Inventory', icon: Droplets },
      { href: '/business/shifts', label: 'Shift Management', icon: Clock },
      { href: '/business/finance', label: 'Finance & Accounting ERP', icon: Wallet },
      { href: '/business/hr', label: 'Employees & HR', icon: Users },
      { href: '/business/fleet', label: 'Fleet & Credit', icon: Truck },
      { href: '/business/crm', label: 'Customer CRM & Loyalty', icon: HeartHandshake },
      { href: '/business/procurement', label: 'Suppliers & POs', icon: ShoppingBag },
      { href: '/business/store', label: 'Lubricants & Store', icon: Store },
      { href: '/business/maintenance', label: 'Maintenance & Safety', icon: Wrench },
      { href: '/business/exceptions', label: 'Exception Centre', icon: ShieldAlert },
      { href: '/business/approvals', label: 'Approval Engine', icon: UserCheck },
      { href: '/business/automation', label: 'Automation Studio', icon: Workflow },
      { href: '/business/documents', label: 'Docs & Import Studio', icon: FileSpreadsheet },
      { href: '/business/marketplace', label: 'Business Marketplace', icon: Globe },
      { href: '/storage', label: 'Cloud Vault', icon: FolderArchive },
      { href: '/preferences', label: 'Preferences', icon: SlidersHorizontal },
    ];
    return links;
  }, [panel, primaryRole]);

  const extraAllowedRoutes = useMemo(() => {
    if (panel === 'SUPER_ADMIN') return ['/preferences', '/storage', '/change-password'];
    if (panel === 'DEVELOPER') return ['/preferences', '/change-password'];
    return ['/change-password'];
  }, [panel]);

  const filteredNav = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return navigation;
    return navigation.filter((item) => item.label.toLowerCase().includes(q) || item.group?.toLowerCase().includes(q));
  }, [navigation, navSearch]);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
    if (!loading && user) {
      const base = homeForUser(user);
      if (user.mustChangePassword && pathname !== '/change-password') {
        router.replace('/change-password');
        return;
      }
      const allowed =
        extraAllowedRoutes.includes(pathname) ||
        navigation.some((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
      if (!allowed) router.replace(base);
    }
  }, [loading, user, pathname, navigation, extraAllowedRoutes, router]);

  const handleSignOut = async () => {
    await signOut();
    router.replace('/login');
  };

  if (loading || !user) {
    return (
      <main className="full-loader">
        <span className="loader-dot" />
        Securing your workspace
      </main>
    );
  }

  const panelLabel =
    panel === 'SUPER_ADMIN'
      ? 'Platform Administration'
      : panel === 'DEVELOPER'
        ? 'Engineering Intelligence & Ops'
        : panel === 'ADMIN'
          ? 'Administration'
          : `${primaryRole.replaceAll('_', ' ').toLowerCase()} workspace`;

  const PanelIcon = panel === 'SUPER_ADMIN' ? ShieldCheck : panel === 'DEVELOPER' ? Code2 : panel === 'ADMIN' ? Settings2 : Fuel;
  const connectionText = fbSession.rtdbConnected
    ? 'Live · Synced session'
    : fbSession.serverConfigured
      ? 'Connected · Ready'
      : 'Connected session';

  const currentNavItem = navigation.find((item) => pathname === item.href || (item.href !== '/developer' && item.href !== '/super-admin' && pathname.startsWith(`${item.href}/`)));

  const groupedDeveloper = isDeveloper
    ? ['OVERVIEW', 'ENGINEERING & SERVICES', 'AUTOMATION & DEVELOPMENT', 'SECURITY & RELIABILITY', 'DEVELOPER ADMINISTRATION'].map((groupName) => ({
        groupName,
        items: filteredNav.filter((i) => i.group === groupName),
      }))
    : [];

  return (
    <div className={`workspace-layout ${isDeveloper ? 'theme-developer' : ''}`}>
      {mobileOpen ? <button className="mobile-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} /> : null}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''} ${collapsed ? 'sidebar-collapsed' : ''}`}>
        <div className="brand-lockup" style={{ paddingBottom: 16 }}>
          <div className="brand-mark">
            {isDeveloper ? <Terminal size={20} strokeWidth={2.2} /> : <Fuel size={21} strokeWidth={2.2} />}
          </div>
          <div className="brand-copy">
            <div className="brand-name">{isDeveloper ? 'FUELVERSE DEV' : 'FUELVERSE'}</div>
            <div className="brand-caption">{isDeveloper ? 'ENGINEERING CENTRE' : panel === 'SUPER_ADMIN' ? 'SUPER ADMIN' : 'CONTROL THE FLOW'}</div>
          </div>
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>
          <button className="icon-button mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <div className="workspace-switcher">
          <div className="workspace-switcher-icon">
            <PanelIcon size={17} />
          </div>
          <div className="workspace-switcher-copy">
            <span>{isDeveloper ? 'COMMAND CENTRE' : 'WORKSPACE'}</span>
            <strong>{panelLabel}</strong>
          </div>
        </div>

        {isDeveloper ? (
          <div style={{ marginTop: 12 }}>
            {groupedDeveloper.map(({ groupName, items }) =>
              items.length ? (
                <div className="nav-group" key={groupName}>
                  {!collapsed ? <div className="nav-group-title">{groupName}</div> : null}
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <Link
                        href={item.href}
                        key={item.href}
                        className={`nav-link ${active ? 'active' : ''}`}
                        title={item.label}
                        onClick={() => setMobileOpen(false)}
                      >
                        <Icon size={16} strokeWidth={1.85} />
                        <span>{item.label}</span>
                        {active ? <span className="nav-active-dot" /> : null}
                      </Link>
                    );
                  })}
                </div>
              ) : null,
            )}
          </div>
        ) : (
          <>
            <div className="nav-section-label">{panel === 'SUPER_ADMIN' ? 'PLATFORM CONSOLE' : 'WORKSPACE'}</div>
            <nav className="side-nav">
              {filteredNav.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href || (item.href !== '/super-admin' && pathname.startsWith(`${item.href}/`));
                return (
                  <Link
                    href={item.href}
                    key={item.href}
                    className={`nav-link ${active ? 'active' : ''}`}
                    title={item.label}
                    onClick={() => setMobileOpen(false)}
                  >
                    {item.num ? <span className="nav-num">{item.num}</span> : null}
                    <Icon size={16} strokeWidth={1.8} />
                    <span>{item.label}</span>
                    {active ? <span className="nav-active-dot" /> : null}
                  </Link>
                );
              })}
            </nav>
          </>
        )}

        <div className="sidebar-bottom" style={{ paddingTop: 14 }}>
          {panel === 'SUPER_ADMIN' ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="nav-link"
              style={{ width: '100%', border: 0, background: 'transparent', textAlign: 'left', marginBottom: 8 }}
            >
              <LogOut size={16} />
              <span>Logout</span>
            </button>
          ) : (
            <div className="help-card">
              <div className="help-icon">
                <CircleHelp size={17} />
              </div>
              <div>
                <strong>{isDeveloper ? 'Runbooks & Docs' : 'Need a hand?'}</strong>
                <span>{isDeveloper ? 'Architecture guides' : 'Workspace support'}</span>
              </div>
            </div>
          )}
          <div className="sidebar-version">
            <span className="online-indicator" />
            FUELVERSE Platform <span>v1.0</span>
          </div>
        </div>
      </aside>

      <div className={`workspace-main ${collapsed ? 'main-collapsed' : ''}`}>
        <header className="topbar">
          <div className="topbar-left" style={{ gap: 14 }}>
            <button className="icon-button mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <Menu size={19} />
            </button>
            <div className="breadcrumb">
              <span>{isDeveloper ? 'DEVELOPER' : 'FUELVERSE'}</span>
              <span className="breadcrumb-separator">/</span>
              <strong>{currentNavItem?.label ?? 'Workspace'}</strong>
            </div>
            {(isDeveloper || panel === 'SUPER_ADMIN' || isBusiness) ? (
              <div className="topbar-search">
                <Search size={14} style={{ opacity: 0.6 }} />
                <input
                  value={navSearch}
                  onChange={(e) => setNavSearch(e.target.value)}
                  placeholder="Quick filter modules…"
                  aria-label="Filter navigation"
                />
              </div>
            ) : null}
          </div>
          <div className="topbar-right">
            {isBusiness ? (
              <div className="date-chip" style={{ gap: 4, padding: '4px 8px' }}>
                {(['en', 'hi', 'or'] as AppLanguage[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    className={`text-action ${lang === code ? 'active' : ''}`}
                    style={{
                      padding: '3px 7px',
                      background: lang === code ? 'rgba(67,185,154,.18)' : 'transparent',
                      color: lang === code ? '#177564' : undefined,
                    }}
                    onClick={() => setLang(code)}
                  >
                    {code === 'en' ? 'EN' : code === 'hi' ? 'हिं' : 'ଓ'}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="system-status">
              <span className="online-indicator" />
              {connectionText}
            </div>
            <div className="topbar-divider" />
            <div className="user-menu">
              <div className="avatar">
                {user.fullName
                  .split(' ')
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </div>
              <div className="user-copy">
                <strong>{user.fullName}</strong>
                <span>{user.platformRole ?? user.memberships[0]?.role ?? 'User'}</span>
              </div>
              <button className="icon-button signout-button" onClick={handleSignOut} title="Sign out" aria-label="Sign out">
                <LogOut size={17} />
              </button>
            </div>
          </div>
        </header>

        <main className="workspace-content">{children}</main>
        <footer className="workspace-footer">
          <span>FUELVERSE · Fuel Retail Operating System</span>
          <span>
            <Command size={13} /> {isDeveloper ? 'Technical Command Centre' : 'Secure workspace'}
          </span>
        </footer>
      </div>
    </div>
  );
}
