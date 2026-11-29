import { useState } from 'react';
import type { FormEvent } from 'react';
import { FileUp, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FormChart } from '../../components/Charts';
import { Button, Dialog, Empty, ErrorNotice, Field, Heading, Panel, Skeleton, useNotices } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import { api, message, upload } from '../../services/api';
import { usePreferences, useWorkspace } from '../../stores/workspace';
import type { Match, MatchData, MatchInput, MatchSummary, Mode } from '../../types';
import { day, downloadJson, localToday, modeLabels, value } from '../../utils/format';

const resultLabels = { win: 'Thắng', draw: 'Hòa', loss: 'Thua' };

function MatchForm({ initial, onSubmit, working, error }: { initial: Partial<MatchInput>; onSubmit: (event: FormEvent<HTMLFormElement>) => void; working: boolean; error: string }) {
  const catalog = useWorkspace((s) => s.catalog)!;
  const goalFields = [['goals_for', 'Bàn ghi', 99, 1], ['goals_against', 'Bàn thua', 99, 1], ['shots', 'Cú sút', 250, 1],
    ['on_target', 'Sút trúng đích', 250, 1], ['possession', 'Kiểm soát bóng (%)', 100, '0.1'], ['pass_accuracy', 'Chuyền chính xác (%)', 100, '0.1']] as const;
  return <form className="stack" onSubmit={onSubmit}>
    <div className="form-pair"><Field label="Chế độ"><select name="mode" defaultValue={initial.mode}><option value="manager">GLXH</option><option value="manual">1vs1</option></select></Field>
      <Field label="Ngày thi đấu"><input name="played_on" type="date" required defaultValue={initial.played_on} /></Field>
      <Field label="Phiên bản gameplay"><select name="gameplay_id" defaultValue={initial.gameplay_id}>{catalog.gameplay.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      <Field label="Sơ đồ"><select name="formation_id" defaultValue={initial.formation_id}>{catalog.formations.map((item) => <option key={item.id}>{item.id}</option>)}</select></Field>
      <Field label="Phiên bản chiến thuật"><input name="tactic_version" defaultValue={initial.tactic_version} maxLength={60} required /></Field>
      <Field label="Bậc xếp hạng"><input name="rank" defaultValue={initial.rank} maxLength={50} placeholder="VD: Tinh Anh I" /></Field>
      <Field label="Tên bài thử A/B"><input name="experiment" defaultValue={initial.experiment} maxLength={70} placeholder="Để trống nếu là trận thường" /></Field>
      <Field label="Nhóm thử"><select name="variant" defaultValue={initial.variant ?? ''}><option value="">Trận thường</option><option>A</option><option>B</option></select></Field>
    </div>
    <div className="form-pair">{goalFields.map(([key, label, max, step], index) => <Field key={key} label={label}>
      <input name={key} type="number" min={0} max={max} step={step} required={index < 2} defaultValue={initial[key] ?? ''} /></Field>)}</div>
    <Field label="Cầu thủ ghi bàn"><input name="scorers" maxLength={300} defaultValue={initial.scorers} /></Field>
    <Field label="Lỗi phòng ngự"><input name="defensive_errors" maxLength={500} defaultValue={initial.defensive_errors} /></Field>
    <Field label="Ghi chú"><textarea name="note" maxLength={1200} rows={3} defaultValue={initial.note} /></Field>
    {error && <ErrorNotice error={error} />}
    <Button type="submit" variant="primary" disabled={working}>{working ? 'Đang lưu…' : 'Lưu kết quả'}</Button>
  </form>;
}

function Summary({ summary }: { summary: MatchSummary }) {
  const metrics = [ ['Trận', value(summary.matches)], ['Thắng', value(summary.win_rate, '%')], ['Bàn ghi/trận', value(summary.goals_per_match)],
    ['Bàn thua/trận', value(summary.conceded_per_match)], ['Hiệu số', value(summary.goal_difference)], ['Giữ sạch lưới', value(summary.clean_sheet_rate, '%')],
    ['Chuyển hóa cú sút', value(summary.shot_conversion, '%')]];
  return <dl className="summary-grid">{metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export default function Matches() {
  const user = useWorkspace((s) => s.user);
  const squad = useWorkspace((s) => s.squad)!;
  const saved = useWorkspace((s) => s.saved);
  const catalog = useWorkspace((s) => s.catalog)!;
  const gameplay = useWorkspace((s) => s.gameplay);
  const current = usePreferences((s) => s.mode);
  const toast = useNotices((s) => s.trigger);
  const [mode, setMode] = useState('');
  const [patch, setPatch] = useState('');
  const [rank, setRank] = useState('');
  const [revision, refresh] = useState(0);
  const [edit, setEdit] = useState<Match | 'new' | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [remove, setRemove] = useState<Match | null>(null);
  const query = new URLSearchParams();
  if (mode) query.set('mode', mode);
  if (patch) query.set('gameplay_id', patch);
  if (rank) query.set('rank', rank);
  const report = useApi<MatchData>(user ? `/matches?${query}` : null, revision);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const kind = edit && edit !== 'new' ? edit : null;
    const numeric = (name: string) => raw[name] === '' ? null : Number(raw[name]);
    const body: MatchInput = { squad_id: kind ? kind.squad_id : saved?.id ?? null, mode: raw.mode as Mode, played_on: raw.played_on,
      gameplay_id: raw.gameplay_id, formation_id: raw.formation_id, tactic_version: raw.tactic_version, rank: raw.rank,
      experiment: raw.experiment, variant: (raw.variant || null) as 'A' | 'B' | null, goals_for: Number(raw.goals_for), goals_against: Number(raw.goals_against),
      shots: numeric('shots'), on_target: numeric('on_target'), possession: numeric('possession'), pass_accuracy: numeric('pass_accuracy'),
      scorers: raw.scorers, defensive_errors: raw.defensive_errors, note: raw.note };
    setWorking(true); setError('');
    try {
      await api(kind ? `/matches/${kind.id}` : '/matches', { method: kind ? 'PUT' : 'POST', body });
      setEdit(null); refresh((value) => value + 1); toast('Đã lưu kết quả trận đấu.');
    } catch (error) { setError(message(error)); } finally { setWorking(false); }
  }

  async function importFile() {
    if (!file) return;
    setWorking(true);
    try { const data = await api<{ imported: number }>('/matches/import', { method: 'POST', body: upload(file) });
      setFile(null); refresh((value) => value + 1); toast(`Đã nhập ${data.imported} trận.`);
    } catch (error) { toast(message(error), 'error'); } finally { setWorking(false); }
  }

  async function removeMatch() {
    if (!remove) return;
    setWorking(true);
    try { await api(`/matches/${remove.id}`, { method: 'DELETE' }); setRemove(null); refresh((value) => value + 1); toast('Đã xóa trận.'); }
    catch (error) { toast(message(error), 'error'); } finally { setWorking(false); }
  }

  const example = [{ mode: 'manager', played_on: localToday(), gameplay_id: gameplay, formation_id: squad.formation_id,
    tactic_version: 'Bản thử', rank: 'Tinh Anh I', goals_for: 2, goals_against: 1, shots: 8, on_target: 4, note: 'Ví dụ định dạng nhập' }];
  return <div className="stack"><Heading title="Lịch sử thi đấu" actions={user && <Button variant="primary" onClick={() => { setError(''); setEdit('new'); }}><Plus size={17} /> Ghi trận đấu</Button>}>
    Theo dõi kết quả thực tế theo sơ đồ, chiến thuật, chế độ và bậc xếp hạng.</Heading>
    {!user ? <Empty title="Đăng nhập để mở nhật ký" action={<Link className="button button--primary" to="/account">Đăng nhập</Link>}>Các trận và thử nghiệm được lưu riêng theo tài khoản.</Empty> : <>
      <Panel className="stack"><div className="filters match-filters"><Field label="Chế độ"><select value={mode} onChange={(event) => setMode(event.target.value)}><option value="">Tất cả</option><option value="manager">GLXH</option><option value="manual">1vs1</option></select></Field>
        <Field label="Gameplay"><select value={patch} onChange={(event) => setPatch(event.target.value)}><option value="">Tất cả</option>{catalog.gameplay.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Rank chính xác"><input value={rank} maxLength={50} onChange={(event) => setRank(event.target.value)} placeholder="Tất cả" /></Field></div>
        <details><summary>Nhập kết quả từ CSV hoặc JSON</summary><div className="row-actions">
          <input type="file" accept=".csv,.json" aria-label="Tệp kết quả" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
          <Button disabled={!file || working} onClick={() => void importFile()}><FileUp size={17} /> Nhập kết quả</Button>
          <Button variant="quiet" onClick={() => downloadJson('mau-nhap-tran.json', example)}>Mẫu JSON</Button></div></details></Panel>
      {report.loading ? <Skeleton tall /> : report.error ? <ErrorNotice error={report.error} /> : report.data && <>
        <Panel className="stack"><h2>Chỉ số từ lịch sử thi đấu</h2><Summary summary={report.data.analytics.summary} />
          {report.data.analytics.timeline.length ? <FormChart timeline={report.data.analytics.timeline} /> : <Empty title="Chưa có trận phù hợp">Ghi một trận mới hoặc đổi bộ lọc.</Empty>}
        </Panel>
        {report.data.analytics.experiments.map((trial) => <Panel key={`${trial.experiment}-${trial.mode}-${trial.gameplay_id}-${trial.rank}`} className="stack">
          <div className="panel-heading"><div><h2>{trial.experiment}</h2><p>{modeLabels[trial.mode]} · {trial.gameplay_id} · {trial.rank || 'Chưa có rank'}</p></div><span className="badge">A/B</span></div>
          <div className="form-pair"><div><h3>Nhóm A · {trial.a.matches} trận</h3><p>Thắng {value(trial.a.win_rate, '%')} · Bàn ghi {value(trial.a.goals_per_match)}/trận</p></div>
          <div><h3>Nhóm B · {trial.b.matches} trận</h3><p>Thắng {value(trial.b.win_rate, '%')} · Bàn ghi {value(trial.b.goals_per_match)}/trận</p></div></div>
          {trial.warnings.map((warning) => <p key={warning} className="analysis-note">{warning}</p>)}</Panel>)}
        {report.data.total > 0 && <Panel className="stack"><div className="panel-heading"><div><h2>Các trận đã ghi</h2><p>{report.data.total} trận trong bộ lọc · hiển thị tối đa 100 trận gần nhất</p></div></div>
          <div className="table-scroll"><table><thead><tr><th>Ngày</th><th>Tỉ số</th><th>Chế độ và sơ đồ</th><th>Bản chiến thuật</th><th>Rank</th><th>Ghi chú</th><th>Thao tác</th></tr></thead>
            <tbody>{report.data.items.map((row) => <tr key={row.id}><td>{day(row.played_on)}</td><td><b>{row.goals_for}–{row.goals_against}</b><small>{resultLabels[row.result]}</small></td>
              <td>{modeLabels[row.mode]} · {row.formation_id}</td><td>{row.tactic_version}{row.variant && <small>{row.experiment} · {row.variant}</small>}</td><td>{row.rank || '—'}</td>
              <td>{row.note || row.defensive_errors || '—'}</td><td><div className="row-actions"><Button onClick={() => { setError(''); setEdit(row); }}>Sửa</Button>
                <Button className="icon-button" variant="quiet" aria-label="Xóa trận" onClick={() => setRemove(row)}><Trash2 size={16} /></Button></div></td></tr>)}</tbody></table></div></Panel>}
        {report.data.total > 0 && <div className="dashboard-grid">{[ ['Theo sơ đồ', report.data.analytics.by_formation], ['Theo chiến thuật', report.data.analytics.by_tactic], ['Theo chế độ', report.data.analytics.by_mode] ].map(([label, entries]) =>
          <Panel key={label as string} className="stack"><h2>{label as string}</h2><dl className="detail-list">{(entries as MatchData['analytics']['by_formation']).map((item) =>
            <div key={item.key}><dt>{modeLabels[item.key as Mode] ?? item.key}</dt><dd>{item.matches} trận · {value(item.win_rate, '%')} thắng</dd></div>)}</dl></Panel>)}</div>}
      </>}
    </>}
    {edit && <Dialog title={edit === 'new' ? 'Ghi trận đấu' : 'Sửa kết quả'} onClose={() => setEdit(null)}><MatchForm initial={edit === 'new' ? { mode: current, played_on: localToday(), gameplay_id: gameplay,
      formation_id: squad.formation_id, tactic_version: saved ? `Bản ${saved.revision}` : 'Bản thử' } : edit} error={error} working={working} onSubmit={(event) => void submit(event)} /></Dialog>}
    {remove && <Dialog title="Xóa trận đấu?" onClose={() => setRemove(null)}><p>Trận {remove.goals_for}–{remove.goals_against} ngày {day(remove.played_on)} sẽ bị xóa khỏi thống kê.</p>
      <Button variant="danger" disabled={working} onClick={() => void removeMatch()}>Xóa trận</Button></Dialog>}
  </div>;
}
