import { Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Empty, Skeleton } from './components/ui';
import { language } from './i18n/messages';
import Shell from './layouts/Shell';
import Dashboard from './pages/Dashboard';
import '@fontsource-variable/inter';
import './styles.css';

const Account = lazy(() => import('./pages/Account'));
const Builder = lazy(() => import('./features/squad-builder/Builder'));
const Players = lazy(() => import('./features/player-database/Players'));
const Comparison = lazy(() => import('./features/player-database/Players').then((module) => ({ default: module.Comparison })));
const TacticalCenter = lazy(() => import('./features/tactical-center/Tactics'));
const Coach = lazy(() => import('./features/ai-coach/Coach'));
const Lab = lazy(() => import('./features/tactics-lab/Lab'));
const Matches = lazy(() => import('./features/match-analytics/Matches'));
const Teams = lazy(() => import('./pages/More').then((module) => ({ default: module.Teams })));
const Meta = lazy(() => import('./pages/More').then((module) => ({ default: module.MetaCenter })));
const Community = lazy(() => import('./pages/More').then((module) => ({ default: module.Community })));
const Settings = lazy(() => import('./pages/More').then((module) => ({ default: module.Settings })));

document.documentElement.lang = language;
createRoot(document.getElementById('root')!).render(<BrowserRouter><Suspense fallback={<Skeleton tall />}><Routes><Route element={<Shell />}>
  <Route index element={<Dashboard />} /><Route path="builder" element={<Builder />} /><Route path="players" element={<Players />} />
  <Route path="tactics" element={<TacticalCenter />} /><Route path="coach" element={<Coach />} /><Route path="lab" element={<Lab />} />
  <Route path="matches" element={<Matches />} /><Route path="meta" element={<Meta />} /><Route path="comparison" element={<Comparison />} />
  <Route path="community" element={<Community />} /><Route path="teams" element={<Teams />} /><Route path="settings" element={<Settings />} />
  <Route path="account" element={<Account />} /><Route path="*" element={<Empty title="Trang không tồn tại" action={<Link className="button button--primary" to="/">Về tổng quan</Link>} />} />
</Route></Routes></Suspense></BrowserRouter>);
