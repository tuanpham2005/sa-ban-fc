import { useState } from 'react';
import type { FormEvent } from 'react';
import { Archive, Bookmark, Copy, ExternalLink, FileUp, Newspaper, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Dialog, Empty, ErrorNotice, Field, Heading, ModeSwitch, Panel, Skeleton, useNotices } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { api, message, upload } from '../services/api';
import { usePreferences, useWorkspace } from '../stores/workspace';
import type { CommunityPost, MetaEntry, Mode, SavedSquad } from '../types';
import { day, downloadJson, modeLabels, statusLabels, value } from '../utils/format';

export function Teams() {
  const user = useWorkspace((s) => s.user);
  const squad = useWorkspace((s) => s.squad)!;
  const saved = useWorkspace((s) => s.saved);
  const navigate = useNavigate();
  const toast = useNotices((s) => s.trigger);
  const [revision, refresh] = useState(0);
  const [working, setWorking] = useState(false);
  const [history, setHistory] = useState<SavedSquad | null>(null);
  const [remove, setRemove] = useState<SavedSquad | null>(null);
  const list = useApi<SavedSquad[]>(user ? '/squads' : null, revision);
  const versions = useApi<{ revision: number; created_at: string; snapshot: object }[]>(history ? `/squads/${history.id}/versions` : null);

  async function action(run: () => Promise<void>) {
    setWorking(true);
    try { await run(); refresh((n) => n + 1); } catch (error) { toast(message(error), 'error'); } finally { setWorking(false); }
  }
  return <div className="stack"><Heading title="Đội hình của tôi" actions={user && <Button variant="primary" disabled={working} onClick={() => void action(async () => {
    const team = await useWorkspace.getState().save(); toast(`Đã lưu ${team.name}.`);
  })}>Lưu đội đang mở</Button>}>Mở lại đội đã lưu, sao chép hoặc xem lịch sử cấu hình.</Heading>
    {!user ? <Empty title="Đăng nhập để lưu đội" action={<Link className="button button--primary" to="/account">Đăng nhập</Link>}>Bạn vẫn có thể chỉnh đội demo trong phiên hiện tại.</Empty> : <>
      <Panel><div className="panel-heading"><div><h2>{squad.name}</h2><p>{squad.formation_id} · {saved ? `Đã lưu bản ${saved.revision}` : 'Bản nháp'}</p></div>
        <Link className="button button--secondary" to="/builder">Mở xếp đội</Link></div></Panel>
      {list.loading ? <Skeleton tall /> : list.error ? <ErrorNotice error={list.error} /> : list.data?.length ? <Panel className="stack">
        <h2>Đội đã lưu</h2><ul className="saved-teams">{list.data.map((team) => <li key={team.id}>
          <div><strong>{team.name}</strong><small>{team.formation_id} · Bản {team.revision} · {day(team.updated_at)}</small></div>
          <div className="row-actions"><Button disabled={working} onClick={() => void action(async () => { await useWorkspace.getState().load(team); navigate('/builder'); })}>Mở</Button>
            <Button disabled={working} onClick={() => void action(async () => { const copy = await api<SavedSquad>(`/squads/${team.id}/copy`, { method: 'POST' }); toast(`Đã tạo ${copy.name}.`); })}><Copy size={15} /> Sao chép</Button>
            <Button onClick={() => setHistory(team)}><Archive size={15} /> Phiên bản</Button><Button className="icon-button" aria-label={`Xóa ${team.name}`} onClick={() => setRemove(team)}><Trash2 size={16} /></Button></div></li>)}</ul>
      </Panel> : <Empty title="Chưa có đội nào">Chỉnh đội hình rồi lưu vào tài khoản.</Empty>}
    </>}
    {history && <Dialog title={`Phiên bản · ${history.name}`} onClose={() => setHistory(null)}>
      {versions.loading ? <Skeleton /> : versions.error ? <ErrorNotice error={versions.error} /> : <ul className="saved-teams">{versions.data?.map((item) => <li key={item.revision}>
        <div><b>Bản {item.revision}</b><small>{day(item.created_at)}</small></div><Button onClick={() => downloadJson(`doi-hinh-ban-${item.revision}.json`, item.snapshot)}>Xuất JSON</Button></li>)}</ul>}</Dialog>}
    {remove && <Dialog title="Xóa đội đã lưu?" onClose={() => setRemove(null)}><p>{remove.name} và các bản cấu hình của đội sẽ bị xóa.</p>
      <Button variant="danger" disabled={working} onClick={() => void action(async () => { await api(`/squads/${remove.id}`, { method: 'DELETE' });
        if (remove.id === saved?.id) await useWorkspace.getState().reset(); setRemove(null); toast('Đã xóa đội.'); })}>Xóa đội</Button></Dialog>}
  </div>;
}

export function MetaCenter() {
  const catalog = useWorkspace((s) => s.catalog)!;
  const user = useWorkspace((s) => s.user);
  const toast = useNotices((s) => s.trigger);
  const [mode, setMode] = useState<Mode>('manager');
  const [version, setVersion] = useState(catalog.gameplay[0].id);
  const [revision, refresh] = useState(0);
  const [file, setFile] = useState<File | null>(null);
  const [working, setWorking] = useState(false);
  const query = useApi<MetaEntry[]>(`/meta?mode=${mode}&gameplay_id=${encodeURIComponent(version)}`, revision);
  const patch = catalog.gameplay.find((item) => item.id === version)!;
  return <div className="stack"><Heading title="Meta Center" actions={<ModeSwitch mode={mode} onChange={setMode} />}>Đối chiếu phiên bản và xu hướng từ nguồn có ghi rõ thời điểm, rank và số trận.</Heading>
    <div className="dashboard-grid"><Panel className="stack"><div className="panel-heading"><div><h2>Phiên bản gameplay</h2><p>{patch.name}</p></div><Newspaper size={20} /></div>
      <Field label="Gameplay"><select value={version} onChange={(event) => setVersion(event.target.value)}>{catalog.gameplay.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      <dl className="detail-list"><div><dt>Ngày cập nhật</dt><dd>{day(patch.released_on)}</dd></div><div><dt>Giới hạn lương</dt><dd>{patch.salary_cap}</dd></div></dl>
      <a className="button button--secondary" href={patch.source} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Bản tin Garena</a></Panel>
      <Panel className="stack"><h2>Nguồn dữ liệu</h2><p>Cầu thủ và HLV demo dùng để thử hệ thống. Bảng xu hướng chỉ hiển thị dữ liệu đã được nhập kèm nguồn.</p>
        <a className="button button--secondary" href="https://dc.fconline.garena.vn/lineup" target="_blank" rel="noreferrer"><ExternalLink size={16} /> FC Online Data Center</a>
        {user?.role === 'admin' && <div className="stack"><Field label="Nguồn CSV/JSON đã được phép sử dụng"><input type="file" accept=".csv,.json" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></Field>
          <Button disabled={!file || working} onClick={() => {
            if (!file) return; setWorking(true);
            void api<{ imported: number }>('/admin/meta/import', { method: 'POST', body: upload(file) })
              .then((result) => { setFile(null); refresh((state) => state + 1); toast(`Đã nhập ${result.imported} quan sát.`); })
              .catch((error: unknown) => toast(message(error), 'error')).finally(() => setWorking(false));
          }}><FileUp size={17} /> Nhập dữ liệu meta</Button></div>}</Panel></div>
    {query.loading ? <Skeleton /> : query.error ? <ErrorNotice error={query.error} /> : query.data?.length ? <Panel className="stack"><h2>Xu hướng sơ đồ · {modeLabels[mode]}</h2>
      <div className="table-scroll"><table><thead><tr><th>Sơ đồ</th><th>Tỷ lệ dùng</th><th>Số trận</th><th>Rank</th><th>Quan sát</th><th>Nguồn</th></tr></thead>
        <tbody>{query.data.map((row) => <tr key={row.id}><td>{row.formation_id}</td><td>{value(row.usage_pct, '%')}</td><td>{value(row.matches)}</td><td>{row.rank}</td>
          <td>{day(row.observed_on)}</td><td>{statusLabels[row.status]}<small>{row.source}</small>{row.note && <small>{row.note}</small>}</td></tr>)}</tbody></table></div></Panel>
      : <Empty title={`Chưa có dữ liệu meta cho ${modeLabels[mode]}`}>Điểm đội hình bỏ qua thành phần meta cho đến khi có dữ liệu đã xác minh và đủ mẫu.</Empty>}
  </div>;
}

export function Community() {
  const user = useWorkspace((s) => s.user);
  const squad = useWorkspace((s) => s.saved);
  const toast = useNotices((s) => s.trigger);
  const [revision, refresh] = useState(0);
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const posts = useApi<CommunityPost[]>('/community', revision);

  function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setError('');
    void api('/community', { method: 'POST', body: { title: form.get('title'), body: form.get('body'), squad_id: form.has('share') ? squad?.id : null } })
      .then(() => { setWriting(false); refresh((i) => i + 1); toast('Đã đăng bài công khai.'); })
      .catch((error: unknown) => setError(message(error))).finally(() => setBusy(false));
  }
  return <div className="stack"><Heading title="Cộng đồng" actions={user ? <Button variant="primary" onClick={() => { setWriting(true); setError(''); }}>Viết bài</Button>
    : <Link className="button button--secondary" to="/account">Đăng nhập để viết bài</Link>}>Chia sẻ một cách bố trí hoặc bài thử chiến thuật với người chơi khác.</Heading>
    {posts.loading ? <Skeleton tall /> : posts.error ? <ErrorNotice error={posts.error} /> : posts.data?.length ? posts.data.map((post) => <Panel className="post stack" key={post.id}>
      <div className="panel-heading"><div><h2>{post.title}</h2><p>{post.author} · {day(post.created_at)}</p></div>{post.formation_id && <span className="badge">{post.formation_id}</span>}</div>
      <p>{post.body}</p><div className="row-actions">{user ? <Button aria-pressed={post.favorite} onClick={() => {
        void api(`/community/${post.id}/favorite`, { method: post.favorite ? 'DELETE' : 'PUT' }).then(() => refresh((n) => n + 1))
          .catch((error: unknown) => toast(message(error), 'error'));
      }}><Bookmark size={16} />{post.favorite ? 'Đã lưu' : 'Lưu bài'} · {post.favorites}</Button> : <span className="micro">{post.favorites} lượt lưu</span>}
      {post.formation_id && <Button onClick={() => { void api(`/community/${post.id}/tactics`).then((item) => downloadJson('chien-thuat-cong-dong.json', item))
        .catch((error: unknown) => toast(message(error), 'error')); }}>Tải cấu hình JSON</Button>}</div></Panel>) : <Empty title="Chưa có bài chia sẻ">Các bài người chơi đăng sẽ xuất hiện ở đây.</Empty>}
    {writing && <Dialog title="Viết bài cộng đồng" onClose={() => setWriting(false)}><form className="stack" onSubmit={publish}>
      <Field label="Tiêu đề"><input name="title" minLength={3} maxLength={100} required /></Field>
      <Field label="Nội dung"><textarea name="body" minLength={3} maxLength={1200} rows={5} required /></Field>
      {squad && <label className="check-line"><input name="share" type="checkbox" /> Đính kèm cấu hình của {squad.name}</label>}
      {error && <ErrorNotice error={error} />}<Button variant="primary" type="submit" disabled={busy}>Đăng công khai</Button>
    </form></Dialog>}
  </div>;
}

interface WeightRow { mode: Mode; position: string; weights: Record<string, number> }

export function Settings() {
  const user = useWorkspace((s) => s.user);
  const llm = useWorkspace((s) => s.llm);
  const { theme, toggleTheme, mode, setMode } = usePreferences();
  const toast = useNotices((s) => s.trigger);
  const [revision, refresh] = useState(0);
  const [current, setCurrent] = useState('');
  const [weights, setWeights] = useState('');
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const records = useApi<{ items: WeightRow[]; labels: Record<string, string> }>(user?.role === 'admin' ? '/admin/weights' : null, revision);

  return <div className="stack"><Heading title="Cài đặt">Tùy chọn hiển thị, trạng thái tích hợp và quản trị mô hình.</Heading>
    <div className="dashboard-grid"><Panel className="stack"><h2>Giao diện</h2><p>Ngôn ngữ hiển thị · Tiếng Việt</p>
      <Button onClick={toggleTheme}>{theme === 'dark' ? 'Dùng giao diện sáng' : 'Dùng giao diện tối'}</Button><ModeSwitch mode={mode} onChange={setMode} /></Panel>
      <Panel className="stack"><h2>Tài khoản và AI</h2><p>{user ? `${user.display_name} · ${user.role === 'admin' ? 'Quản trị' : 'Thành viên'}` : 'Đang sử dụng chế độ khách.'}</p>
        <span className="badge">{llm ? 'Đã cấu hình OpenAI' : 'Đang dùng bộ quy tắc'}</span>{!user && <Link className="button button--secondary" to="/account">Đăng nhập hoặc đăng ký</Link>}</Panel></div>
    {user?.role === 'admin' && <Panel className="stack"><h2>Bộ trọng số mô hình</h2><p>Nhập trọng số từ 0 đến 1. Tổng bằng 1. Thay đổi áp dụng cho lần phân tích tiếp theo.</p>
      {records.loading ? <Skeleton /> : records.error ? <ErrorNotice error={records.error} /> : records.data && <>
        <Field label="Chế độ và vị trí"><select value={current} onChange={(event) => {
          setCurrent(event.target.value); setError('');
          const item = records.data?.items.find((item) => `${item.mode}/${item.position}` === event.target.value);
          setWeights(item ? JSON.stringify(item.weights, null, 2) : '');
        }}><option value="">Chọn bộ trọng số</option>{records.data.items.map((row) => <option key={`${row.mode}/${row.position}`} value={`${row.mode}/${row.position}`}>{modeLabels[row.mode]} · {row.position}</option>)}</select></Field>
        {current && <><Field label="Trọng số dạng JSON"><textarea rows={8} value={weights} onChange={(event) => setWeights(event.target.value)} /></Field>
          {error && <ErrorNotice error={error} />}<Button variant="primary" disabled={working} onClick={() => {
            let parsed: unknown;
            try { parsed = JSON.parse(weights); } catch { setError('JSON không hợp lệ.'); return; }
            setError(''); setWorking(true);
            void api(`/admin/weights/${current}`, { method: 'PUT', body: { weights: parsed } }).then(() => { toast('Đã cập nhật trọng số.'); refresh((value) => value + 1); })
              .catch((error: unknown) => setError(message(error))).finally(() => setWorking(false));
          }}>Lưu bộ trọng số</Button></>}</>}
    </Panel>}
  </div>;
}
