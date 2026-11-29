import { lazy, Suspense } from 'react';
import { Activity, Bot, Goal, Layers3, Settings2, ShieldCheck, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Pitch } from '../components/Pitch';
import { Empty, ErrorNotice, InfoTip, ModeSwitch, Panel, Skeleton, Warnings } from '../components/ui';
import { useAnalysis, useApi } from '../hooks/useApi';
import { usePreferences, useWorkspace } from '../stores/workspace';
import type { MatchData } from '../types';
import { modeLabels, shortBp, statusLabels, value } from '../utils/format';

const axes = { attack: 'Tấn công', defense: 'Phòng ngự', control: 'Kiểm soát bóng', balance: 'Cân bằng đội hình' } as const;
const FormChart = lazy(() => import('../components/Charts').then((module) => ({ default: module.FormChart })));

export default function Dashboard() {
  const squad = useWorkspace((s) => s.squad)!;
  const catalog = useWorkspace((s) => s.catalog)!;
  const user = useWorkspace((s) => s.user);
  const saved = useWorkspace((s) => s.saved);
  const tactics = useWorkspace((s) => s.tactics)!;
  const gameplayId = useWorkspace((s) => s.gameplay);
  const mode = usePreferences((s) => s.mode);
  const setMode = usePreferences((s) => s.setMode);
  const manager = useAnalysis('manager');
  const manual = useAnalysis('manual');
  const active = mode === 'manager' ? manager : manual;
  const a = active.data;
  const match = useApi<MatchData>(user ? `/matches?mode=${mode}` : null);
  const stats = match.data?.analytics.summary;
  const formation = catalog.formations.find((item) => item.id === squad.formation_id)!;
  const gameplay = catalog.gameplay.find((item) => item.id === gameplayId) ?? catalog.gameplay[0];
  const modeName = mode === 'manager' ? 'Giả lập xếp hạng' : 'Xếp hạng 1vs1';
  const lineupStatus = a ? statusLabels[a.data_status] : 'Đang phân tích';
  const metrics = [
    { label: 'Giá đội hình', display: shortBp(a?.bp), info: a?.bp != null ? 'BP · 11 vị trí xuất phát' : a?.missing_prices ? `${a.missing_prices} thẻ chưa có giá BP` : 'Giá thẻ trong danh mục', Icon: Wallet },
    { label: 'Tổng lương', display: a ? `${a.salary} / ${a.salary_cap}` : '—', info: a && a.salary > a.salary_cap ? 'Vượt trần lương' : 'Lương đội hình xuất phát', Icon: Layers3 },
    { label: 'OVR trung bình', display: value(a?.avg_ovr), info: `${a?.starters ?? 0}/11 cầu thủ · OVR gốc`, Icon: Goal },
    { label: 'Tỷ lệ thắng', display: value(stats?.win_rate, '%'), info: stats?.matches ? `${stats.matches} trận đã ghi · ${modeLabels[mode]}` : 'Chưa có trận đã ghi', Icon: Activity },
  ];

  return <div className="stack dashboard">
    <section className="dashboard-intro"><div><h1>Bảng điều khiển</h1><p>Phân tích đội hình FC Online cho {modeName}.</p>
      <div className="intro-actions"><Link className="button button--primary" to="/builder"><Goal size={18} /> Xếp đội hình</Link>
        <Link className="button intro-secondary" to="/coach"><Bot size={18} /> Hỏi AI Coach</Link></div></div>
      <div className="intro-mode"><ModeSwitch mode={mode} onChange={setMode} /></div>
    </section>
    {active.error && <ErrorNotice error={active.error} />}
    <div className="metric-grid">{metrics.map(({ label, display, info, Icon }) => <Panel key={label} className="metric"><div className="metric-header">
      <span>{label}</span><Icon size={18} aria-hidden="true" /></div><strong>{display}</strong><small>{info}</small></Panel>)}</div>
    <div className="dashboard-grid">
      <Panel className="dashboard-pitch"><div className="panel-heading"><div><h2>Đội hình đang dùng</h2><p>{squad.name}</p></div><span className="badge badge--formation">{formation.id}</span></div>
        <Pitch formation={formation} squad={squad} mini />
        <div className="pitch-footer"><div><small>Team Color</small><strong>{a?.team_color ? `${a.team_color.name} · ${a.team_color.eligible}/${a.team_color.required}` : 'Chưa chọn'}</strong></div>
          <div><small>Chiến thuật</small><strong>{gameplay.config.selectors.style[tactics[mode].style]}</strong></div>
          <div><small>Nguồn cầu thủ</small><strong>{a?.data_status === 'verified' ? <Link to="/players?status=verified">Garena Việt Nam ↗</Link> : lineupStatus}</strong></div>
          <Link className="button button--quiet" to="/tactics"><Settings2 size={17} /> Chiến thuật</Link></div></Panel>
      <Panel><div className="panel-heading"><div><h2>Phân tích chiến thuật</h2><p>Điểm theo đội hình và thiết lập hiện tại</p></div>
        <InfoTip>Thang điểm mô hình từ 0 đến 100. Mỗi chế độ có bộ trọng số riêng.</InfoTip></div>
        <div className="mode-scores"><div data-active={mode === 'manager'}><span>Giả lập xếp hạng</span><strong>{value(manager.data?.score)}<small>/100</small></strong></div>
          <div data-active={mode === 'manual'}><span>Xếp hạng 1vs1</span><strong>{value(manual.data?.score)}<small>/100</small></strong></div></div>
        <div className="axis-list">{Object.entries(axes).map(([key, label]) => { const score = a?.axes[key as keyof typeof axes]; return <div key={key}>
          <div><span>{label}</span><strong>{value(score)}</strong></div><progress value={score ?? 0} max={100} aria-label={label} /></div>; })}</div>
        <div className="analysis-note"><ShieldCheck size={18} /><span>{a?.components.meta_compatibility == null ? 'Chưa có mẫu meta đã xác minh cho sơ đồ này.' : 'Điểm meta dựa trên độ phổ biến trong nguồn đã nhập.'}</span></div>
      </Panel>
    </div>
    <div className="dashboard-grid">
      <Panel><div className="panel-heading"><div><h2>Phong độ gần đây</h2><p>{modeName}</p></div><Link className="button button--quiet" to="/matches">Xem trận đấu</Link></div>
        {match.loading ? <Skeleton /> : match.error ? <ErrorNotice error={match.error} /> : match.data?.analytics.timeline.length
          ? <Suspense fallback={<Skeleton />}><FormChart timeline={match.data.analytics.timeline} /></Suspense> : <Empty title="Chưa có trận đã ghi">{user ? 'Nhập tỉ số sau khi thử chiến thuật để xem biểu đồ.' : 'Đăng nhập để lưu và xem lịch sử thi đấu.'}</Empty>}</Panel>
      <Panel><div className="panel-heading"><div><h2>Cảnh báo và đề xuất</h2><p>{saved ? `Đội đã lưu · phiên bản ${saved.revision}` : 'Đội đang chỉnh trong phiên này'}</p></div><Link className="button button--quiet" to="/coach">Mở AI Coach</Link></div>
        {a ? <Warnings items={a.conflicts} /> : <Skeleton />}
        {a && !a.conflicts.length && <p className="analysis-note">Thử một thay đổi trong Tactics Lab và ghi kết quả để kiểm chứng.</p>}
      </Panel>
    </div>
  </div>;
}
