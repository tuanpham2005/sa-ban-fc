import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Activity, Bell, Bot, CircleUserRound, ClipboardList, FlaskConical, Goal, LayoutDashboard, LogOut, Menu, Moon, Route, ScanSearch, Search, Settings, ShieldCheck, Sun, UserRound, Users, X } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Button, Dialog, ErrorNotice, ModeSwitch, Skeleton, Toast, Warnings, useNotices } from '../components/ui';
import { messages as t } from '../i18n/messages';
import { api, message } from '../services/api';
import { usePreferences, useWorkspace } from '../stores/workspace';
import type { Analysis } from '../types';
import { initials, modeLabels } from '../utils/format';

const navigation = [
  ['/', t.dashboard, LayoutDashboard], ['/builder', t.builder, Goal], ['/players', t.players, ScanSearch],
  ['/tactics', t.tactics, Route], ['/coach', t.coach, Bot], ['/lab', t.lab, FlaskConical],
  ['/matches', t.matches, Activity], ['/meta', t.meta, ShieldCheck], ['/comparison', t.comparison, ClipboardList],
  ['/community', t.community, Users], ['/teams', t.teams, CircleUserRound], ['/settings', t.settings, Settings],
] as const;

export default function Shell() {
  const workspace = useWorkspace((s) => s.catalog);
  const user = useWorkspace((s) => s.user);
  const hydrate = useWorkspace((s) => s.hydrate);
  const theme = usePreferences((s) => s.theme);
  const toggleTheme = usePreferences((s) => s.toggleTheme);
  const mode = usePreferences((s) => s.mode);
  const setMode = usePreferences((s) => s.setMode);
  const toast = useNotices((s) => s.trigger);
  const [menu, setMenu] = useState(false);
  const [alerts, setAlerts] = useState<{ open: boolean; loading: boolean; data?: Analysis; error?: string }>({ open: false, loading: false });
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => { void hydrate().catch((error: unknown) => setError(message(error))); }, [hydrate]);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [location.pathname]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); searchRef.current?.focus(); } };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  function find(event: FormEvent) {
    event.preventDefault();
    navigate(`/players${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''}`);
  }

  async function showAlerts() {
    const { squad, tactics, gameplay } = useWorkspace.getState();
    if (!squad || !tactics) return;
    setAlerts({ open: true, loading: true });
    try {
      const data = await api<Analysis>('/analysis', { method: 'POST', body: { squad, tactics: tactics[mode], gameplay_id: gameplay, mode } });
      setAlerts((current) => ({ ...current, data, loading: false }));
    } catch (error) { setAlerts((current) => ({ ...current, error: message(error), loading: false })); }
  }

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
      useWorkspace.getState().setUser(null);
      await useWorkspace.getState().reset();
      toast('Đã đăng xuất.');
      navigate('/');
    } catch (error) { toast(message(error), 'error'); }
  }

  return <div className="app-layout">
    <a className="skip-link" href="#main">Bỏ qua điều hướng</a>
    {menu && <button className="nav-backdrop" type="button" aria-label={t.closeMenu} onClick={() => setMenu(false)} />}
    <aside className={`sidebar ${menu ? 'sidebar--open' : ''}`}>
      <Link className="brand" to="/" onClick={() => setMenu(false)}><span className="brand-mark"><Goal size={22} /></span>
        <span>FC Tactics <b>AI</b><small>Trợ lý chiến thuật FC Online</small></span></Link>
      <Button className="icon-button close-nav" onClick={() => setMenu(false)} aria-label={t.closeMenu}><X size={18} /></Button>
      <nav aria-label="Điều hướng chính" className="side-nav">
        {navigation.map(([to, text, Icon], index) => <div key={to} className={index === 9 ? 'nav-divider' : ''}>
          <NavLink to={to} end={to === '/'} onClick={() => setMenu(false)}><Icon size={18} /><span>{text}</span></NavLink></div>)}
      </nav>
      <div className="sidebar-footer"><span>Chế độ phân tích</span><ModeSwitch mode={mode} onChange={setMode} /></div>
    </aside>
    <div className="app-main">
      <header className="topbar">
        <Button className="icon-button hamburger" onClick={() => setMenu(true)} aria-label={t.openMenu} aria-expanded={menu}><Menu size={22} /></Button>
        <form className="search-bar" onSubmit={find}><Search size={18} aria-hidden="true" /><input ref={searchRef} aria-label={t.search} placeholder="Tìm tên cầu thủ…"
          value={search} onChange={(event) => setSearch(event.target.value)} maxLength={100} />
          <button type="submit" aria-label="Tìm kiếm"><kbd>Ctrl K</kbd><Search size={17} /></button></form>
        <div className="header-actions">
          <Button className="icon-button" onClick={() => void showAlerts()} aria-label="Thông báo chiến thuật" title="Thông báo chiến thuật"><Bell size={19} /></Button>
          <Button className="icon-button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
            title={theme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}>{theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}</Button>
          {user ? <><Link className="account-link" aria-label={`Tài khoản ${user.display_name}`} title={user.display_name} to="/settings"><span className="avatar" aria-hidden="true">{initials(user.display_name)}</span><span>{user.display_name}</span></Link>
            <Button className="icon-button logout" variant="quiet" onClick={() => void logout()} aria-label="Đăng xuất" title="Đăng xuất"><LogOut size={17} /></Button></>
            : <Link className="button button--secondary login-link" aria-label={t.login} to="/account"><UserRound size={17} /><span>{t.login}</span></Link>}
        </div>
      </header>
      <main id="main" className="content" tabIndex={-1}>
        {workspace ? <Outlet /> : error ? <ErrorNotice error={error} retry={() => { setError(null); void hydrate().catch((error: unknown) => setError(message(error))); }} /> : <Skeleton tall />}
        <footer className="app-footer"><span>FC Tactics AI · Công cụ cộng đồng</span><Link to="/meta">Nguồn và phiên bản dữ liệu</Link></footer>
      </main>
    </div>
    {alerts.open && <Dialog title={`Thông báo chiến thuật · ${modeLabels[mode]}`} onClose={() => setAlerts((current) => ({ ...current, open: false }))}>
      {alerts.loading ? <Skeleton /> : alerts.error ? <ErrorNotice error={alerts.error} /> : <Warnings items={alerts.data?.conflicts || []} />}</Dialog>}
    <Toast />
  </div>;
}
