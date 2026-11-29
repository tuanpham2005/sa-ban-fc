import { useState } from 'react';
import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import { Archive, Camera, Download, LockKeyhole, Save, Search, Sparkles, UnlockKeyhole } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Bench, Pitch, PoolCard } from '../../components/Pitch';
import { Button, Dialog, Empty, ErrorNotice, Field, Heading, ModeSwitch, Panel, Skeleton, Warnings, useNotices } from '../../components/ui';
import { useAnalysis, useApi } from '../../hooks/useApi';
import { api, message, upload } from '../../services/api';
import { usePreferences, useWorkspace } from '../../stores/workspace';
import type { Optimization, PageResult, PlayerCard, VisibleCard } from '../../types';
import { downloadJson, fitLabels, footLabels, initials, shortBp, statusLabels, value } from '../../utils/format';
import { Options } from '../ai-coach/Options';

export default function Builder() {
  const catalog = useWorkspace((s) => s.catalog)!;
  const squad = useWorkspace((s) => s.squad)!;
  const saved = useWorkspace((s) => s.saved);
  const tactics = useWorkspace((s) => s.tactics)!;
  const gameplay = useWorkspace((s) => s.gameplay);
  const cards = useWorkspace((s) => s.cards);
  const user = useWorkspace((s) => s.user);
  const llm = useWorkspace((s) => s.llm);
  const mode = usePreferences((s) => s.mode);
  const setMode = usePreferences((s) => s.setMode);
  const toast = useNotices((s) => s.trigger);
  const formation = catalog.formations.find((item) => item.id === squad.formation_id)!;
  const [selected, setSelected] = useState('gk');
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState('');
  const [source, setSource] = useState('');
  const [working, setWorking] = useState('');
  const [optimizeAll, setOptimizeAll] = useState(false);
  const [requireColor, setRequireColor] = useState(false);
  const [result, setResult] = useState<{ key: string; data: Optimization } | null>(null);
  const [camera, setCamera] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [recognized, setRecognized] = useState<VisibleCard[]>([]);
  const [visionError, setVisionError] = useState('');
  const analysis = useAnalysis(mode);
  const poolParams = new URLSearchParams({ limit: '12', q: query, position });
  if (source) poolParams.set(source === 'fifaaddict_vn' ? 'provider' : 'status', source);
  const pool = useApi<PageResult<PlayerCard>>(`/players?${poolParams}`);
  const fingerprint = JSON.stringify({ squad, mode, gameplay, tactic: tactics[mode] });
  const member = squad.members.find((item) => item.slot === selected);
  const current = member ? cards[member.card_id] : undefined;
  const slot = formation.positions.find((item) => item.id === selected);
  const score = analysis.data?.slot_scores[selected];
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 130, tolerance: 6 } }), useSensor(KeyboardSensor));

  function place(card: PlayerCard, position: string) {
    const issue = useWorkspace.getState().place(card, position);
    if (issue) toast(issue, 'error');
    else { setSelected(position); toast(`Đã đặt ${card.name} vào bản nháp.`); }
  }

  function drop(event: DragEndEvent) {
    const card = event.active.data.current?.card as PlayerCard | undefined;
    const target = event.over?.data.current?.slot as string | undefined;
    if (card && target) place(card, target);
  }

  async function save() {
    setWorking('save');
    try { const team = await useWorkspace.getState().save(); toast(`Đã lưu ${team.name} · bản ${team.revision}.`); }
    catch (error) { toast(message(error), 'error'); } finally { setWorking(''); }
  }

  async function optimize() {
    setWorking('optimize');
    try {
      const all = optimizeAll ? (await api<PageResult<PlayerCard>>('/players?limit=32')).items : undefined;
      const poolIds = all ? [...new Set([...squad.members.map((item) => item.card_id), ...all.map((card) => card.id)])].slice(0, 32) : undefined;
      const data = await api<Optimization>('/optimizer', { method: 'POST', body: { mode, squad, tactics: tactics[mode], gameplay_id: gameplay,
        require_team_color: requireColor && Boolean(squad.color_id), ...(poolIds && { pool: poolIds }) } });
      setResult({ key: fingerprint, data });
    } catch (error) { toast(message(error), 'error'); } finally { setWorking(''); }
  }

  async function recognize() {
    if (!image) return;
    setWorking('vision'); setVisionError(''); setRecognized([]);
    try { const response = await api<{ items: VisibleCard[] }>('/coach/vision', { method: 'POST', body: upload(image) }); setRecognized(response.items); }
    catch (error) { setVisionError(message(error)); } finally { setWorking(''); }
  }

  function editMember(changes: { upgrade?: number; level?: number; locked?: boolean }) {
    useWorkspace.getState().setSquad({ members: squad.members.map((item) => item.slot === selected ? { ...item, ...changes } : item) });
  }

  return <div className="stack"><Heading title="Xếp đội hình" actions={<><ModeSwitch mode={mode} onChange={setMode} />
    <Button onClick={() => { setImage(null); setRecognized([]); setVisionError(''); setCamera(true); }}><Camera size={17} /> Nhập ảnh</Button>
    {user ? <Button variant="primary" disabled={Boolean(working)} onClick={() => void save()}><Save size={17} />{working === 'save' ? 'Đang lưu…' : 'Lưu đội'}</Button>
      : <Link to="/account" className="button button--primary"><Save size={17} /> Đăng nhập để lưu</Link>}</>}>Kéo thẻ lên sân hoặc chọn vị trí rồi bấm thêm cầu thủ.</Heading>
    <Panel className="builder-controls"><Field label="Tên đội"><input value={squad.name} maxLength={80} required onChange={(event) => useWorkspace.getState().setSquad({ name: event.target.value })} /></Field>
      <Field label="Sơ đồ"><select value={squad.formation_id} onChange={(event) => {
        const error = useWorkspace.getState().setFormation(event.target.value);
        if (error) toast(error, 'error'); else setSelected('gk');
      }}>{catalog.formations.map((item) => <option key={item.id}>{item.id}</option>)}</select></Field>
      <Field label="Team Color"><select value={squad.color_id || ''} onChange={(event) => useWorkspace.getState().setSquad({ color_id: event.target.value || null })}>
        <option value="">Chưa chọn</option>{catalog.colors.map((color) => <option key={color.id} value={color.id}>{color.name} {color.status === 'demo' ? '· demo' : ''}</option>)}</select></Field>
      <Field label="Giới hạn lương"><input type="number" min={1} max={999} value={squad.salary_cap} onChange={(event) => {
        const next = event.target.valueAsNumber; if (next >= 1 && next <= 999) useWorkspace.getState().setSquad({ salary_cap: next });
      }} /></Field><Field label="Ngân sách BP"><input type="number" min={0} step={1} max={9e15} value={squad.budget ?? ''} placeholder="Không giới hạn" onChange={(event) => {
        const next = event.target.valueAsNumber; if (next >= 0 && next <= 9e15) useWorkspace.getState().setSquad({ budget: next });
        if (!event.target.value) useWorkspace.getState().setSquad({ budget: null });
      }} /></Field>
    </Panel>
    {analysis.error && <ErrorNotice error={analysis.error} />}
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={drop}>
      <div className="builder-grid">
        <Panel className="builder-pitch"><div className="panel-heading"><div><h2>Đội xuất phát</h2><p>{formation.description}</p></div><span className="badge badge--formation">{formation.id}</span></div>
          <Pitch formation={formation} squad={squad} selected={selected} scores={analysis.data?.slot_scores} onSelect={setSelected} />
          <div className="pitch-meta"><span>Lương <b>{analysis.data ? `${analysis.data.salary}/${analysis.data.salary_cap}` : '—'}</b></span><span>OVR gốc <b>{value(analysis.data?.avg_ovr)}</b></span><span>Giá <b>{shortBp(analysis.data?.bp)} BP</b></span></div>
          <div className="section-label"><Archive size={16} /><span>Dự bị</span></div><Bench squad={squad} selected={selected} onSelect={setSelected} />
        </Panel>
        <div className="stack builder-side"><Panel><div className="panel-heading"><div><h2>Vị trí {slot?.position || `dự bị ${selected.slice(-1)}`}</h2>
          <p>{current ? fitLabels[score?.fit ?? ''] || statusLabels[current.status] : 'Chọn thẻ trong danh sách bên dưới'}</p></div>{score?.score != null && <span className="badge">{value(score.score)}/100</span>}</div>
          {current && member && <div className="stack"><div className="selected-player"><span className="avatar">{initials(current.name)}</span><div><b>{current.name}</b><p>{current.season} · {current.positions.join('/')} · {footLabels[current.foot] ?? '—'}</p></div></div>
            {score != null && score.coverage < 100 && <p className="micro">Có dữ liệu cho {score.coverage}% trọng số của vị trí này.</p>}
            <div className="form-pair"><Field label="Mức cộng"><input type="number" min={1} max={13} value={member.upgrade} onChange={(event) => {
              const next = event.target.valueAsNumber; if (next >= 1 && next <= 13) editMember({ upgrade: next });
            }} /></Field><Field label="Cấp độ"><input type="number" min={1} max={30} value={member.level} onChange={(event) => {
              const next = event.target.valueAsNumber; if (next >= 1 && next <= 30) editMember({ level: next });
            }} /></Field></div>
            <p className="micro">Điểm hiện dùng chỉ số gốc của mùa thẻ. Mức cộng và cấp độ được lưu để đối chiếu.</p>
            <div className="row-actions">{slot && <Button onClick={() => editMember({ locked: !member.locked })}>{member.locked ? <UnlockKeyhole size={16} /> : <LockKeyhole size={16} />}
              {member.locked ? 'Mở khóa' : 'Khóa vị trí'}</Button>}<Button variant="quiet" disabled={member.locked} onClick={() => useWorkspace.getState().remove(selected)}>Bỏ khỏi đội</Button></div>
          </div>}</Panel>
          <Panel><div className="panel-heading"><div><h2>Chọn cầu thủ</h2><p>Danh mục thẻ có ghi nguồn dữ liệu.</p></div></div>
            <div className="player-filter"><label className="inline-search"><Search size={17} /><input aria-label="Lọc cầu thủ" value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} placeholder="Tên cầu thủ" /></label>
              <select aria-label="Vị trí tự nhiên" value={position} onChange={(event) => setPosition(event.target.value)}><option value="">Mọi vị trí</option>{Object.keys(catalog.roles).map((item) => <option key={item}>{item}</option>)}</select></div>
            <Field label="Nguồn thẻ"><select value={source} onChange={(event) => setSource(event.target.value)}><option value="">Mọi nguồn</option><option value="verified">Đã xác minh</option><option value="fifaaddict_vn">FIFAAddict VN</option><option value="demo">Demo</option></select></Field>
            {pool.loading ? <Skeleton /> : pool.error ? <ErrorNotice error={pool.error} /> : pool.data?.items.length ? <div className="player-pool">{pool.data.items.map((card) => <PoolCard key={card.id} card={card} onPlace={() => place(card, selected)} />)}</div>
              : <Empty title="Không có cầu thủ khớp">Thử bỏ bộ lọc vị trí hoặc đổi tên tìm kiếm.</Empty>}
          </Panel></div>
      </div>
    </DndContext>
    <div className="dashboard-grid"><Panel><div className="panel-heading"><div><h2>Đề xuất sơ đồ</h2><p>Thử phương án theo bộ trọng số của chế độ đang chọn.</p></div></div>
      <label className="check-line"><input type="checkbox" checked={optimizeAll} onChange={(event) => setOptimizeAll(event.target.checked)} /> Xem thêm tối đa 32 thẻ trong danh mục</label>
      <label className="check-line"><input type="checkbox" disabled={!squad.color_id} checked={requireColor && Boolean(squad.color_id)} onChange={(event) => setRequireColor(event.target.checked)} /> Bắt buộc đủ điều kiện Team Color đã chọn</label>
      <div className="row-actions"><Button variant="primary" disabled={Boolean(working)} onClick={() => void optimize()}><Sparkles size={17} />{working === 'optimize' ? 'Đang xếp đội…' : 'Tìm sơ đồ phù hợp'}</Button>
        <Button onClick={() => downloadJson('fc-tactics-squad.json', { ...squad, gameplay, tactics })}><Download size={17} /> Xuất JSON</Button></div>
      {saved && <p className="micro">Đội đã lưu · phiên bản {saved.revision}</p>}
      {result && <Options result={result.data} mode={result.data.mode} canApply={result.key === fingerprint} />}</Panel>
      <Panel><div className="panel-heading"><div><h2>Cảnh báo đội hình</h2><p>Vị trí, lương và cự ly chiến thuật</p></div></div>
        {analysis.data ? <Warnings items={analysis.data.conflicts} /> : <Skeleton />}</Panel></div>
    {camera && <Dialog title="Nhận diện ảnh đội hình" onClose={() => setCamera(false)}><div className="stack">
      {!user ? <Link className="button button--primary" to="/account">Đăng nhập để nhận diện ảnh</Link> : !llm ? <p>Cần cấu hình OPENAI_API_KEY trên máy chủ để nhận diện ảnh.</p> : <>
        <p>Ảnh bạn chọn sẽ được gửi đến OpenAI để đọc chữ. Bạn xác nhận từng thẻ trước khi đưa vào đội.</p>
        <Field label="Ảnh PNG, JPEG hoặc WebP tối đa 5 MB"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => setImage(event.target.files?.[0] ?? null)} /></Field>
        <Button variant="primary" disabled={!image || Boolean(working)} onClick={() => void recognize()}>{working === 'vision' ? 'Đang nhận diện…' : 'Gửi ảnh để nhận diện'}</Button></>}
      {visionError && <ErrorNotice error={visionError} />}
      {recognized.map((row, index) => <div className="vision-row" key={index}><b>{row.name || 'Tên không đọc được'}</b> <small>{row.season} {row.position}</small>
        {row.matches.length ? row.matches.map((match) => <Button key={match.card_id} onClick={() => {
          const matchedPosition = formation.positions.find((item) => item.position === row.position && !squad.members.some((slot) => slot.slot === item.id));
          void api<PlayerCard>(`/players/${match.card_id}`).then((card) => place(card, matchedPosition?.id ?? selected)).catch((error: unknown) => toast(message(error), 'error'));
        }}>Xác nhận {match.name} · {match.season}</Button>) : <p className="micro">Không có thẻ khớp trong cơ sở dữ liệu. Hãy chọn thủ công.</p>}</div>)}
    </div></Dialog>}
  </div>;
}
