import { useState } from 'react';
import { Download, Save, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, Empty, ErrorNotice, Field, Heading, ModeSwitch, Panel, Skeleton, Warnings, useNotices } from '../../components/ui';
import { useAnalysis } from '../../hooks/useApi';
import { message } from '../../services/api';
import { usePreferences, useWorkspace } from '../../stores/workspace';
import type { Gameplay, Slider, Tactics as Config } from '../../types';
import { downloadJson, statusLabels } from '../../utils/format';

const selectFields = { style: 'Phong cách', defense: 'Cách phòng thủ', build_up: 'Xây dựng lối chơi', chance_creation: 'Tạo cơ hội' } as const;
const sliders: Record<Slider, string> = { defense_width: 'Độ rộng phòng ngự', depth: 'Độ sâu phòng ngự', attack_width: 'Độ rộng tấn công',
  players_in_box: 'Cầu thủ vào vòng cấm', pressing: 'Cường độ pressing', transition: 'Tốc độ chuyển trạng thái', corners: 'Phạt góc', free_kicks: 'Đá phạt' };

export function TacticFields({ value, gameplay, onChange, compact = false }: { value: Config; gameplay: Gameplay; onChange: (value: Config) => void; compact?: boolean }) {
  return <div className="tactic-fields">
    <div className="tactic-selects">{(Object.keys(selectFields) as (keyof typeof selectFields)[]).map((field) => <Field key={field} label={selectFields[field]}>
      <select value={value[field]} onChange={(event) => onChange({ ...value, [field]: event.target.value })}>
        {Object.entries(gameplay.config.selectors[field] ?? {}).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select></Field>)}</div>
    <div className="slider-grid">{(Object.keys(sliders) as Slider[]).filter((key) => !compact || !['corners', 'free_kicks'].includes(key)).map((key) => {
      const bounds = gameplay.config.controls[key];
      return bounds && <div className="slider" key={key}><label><span>{sliders[key]}</span><b>{value[key]}</b>
        <input type="range" min={bounds[0]} max={bounds[1]} step={1} value={value[key]} onChange={(event) => onChange({ ...value, [key]: event.target.valueAsNumber })} /></label></div>;
    })}</div>
  </div>;
}

export function TacticSummary({ value, gameplay }: { value: Config; gameplay: Gameplay }) {
  return <dl className="detail-list">{(Object.keys(selectFields) as (keyof typeof selectFields)[]).map((key) =>
    <div key={key}><dt>{selectFields[key]}</dt><dd>{gameplay.config.selectors[key][value[key]] ?? value[key]}</dd></div>)}
    <div><dt>Độ sâu phòng ngự (Lab)</dt><dd>{value.depth}</dd></div><div><dt>Độ rộng tấn công (Lab)</dt><dd>{value.attack_width}</dd></div></dl>;
}

export default function TacticalCenter() {
  const catalog = useWorkspace((s) => s.catalog)!;
  const squad = useWorkspace((s) => s.squad)!;
  const versions = useWorkspace((s) => s.tactics)!;
  const gameplayId = useWorkspace((s) => s.gameplay);
  const user = useWorkspace((s) => s.user);
  const saved = useWorkspace((s) => s.saved);
  const mode = usePreferences((s) => s.mode);
  const setMode = usePreferences((s) => s.setMode);
  const change = useWorkspace((s) => s.setTactics);
  const toast = useNotices((s) => s.trigger);
  const [working, setWorking] = useState(false);
  const [activeSlot, setActiveSlot] = useState('gk');
  const analysis = useAnalysis(mode);
  const [presetId, setPresetId] = useState('');
  const formation = catalog.formations.find((item) => item.id === squad.formation_id)!;
  const gameplay = catalog.gameplay.find((item) => item.id === gameplayId) ?? catalog.gameplay[0];
  const value = versions[mode];
  const slot = formation.positions.find((item) => item.id === activeSlot) ?? formation.positions[0];
  const instruction = value.individual[slot.id] ?? { role: 'balanced', skills: [] };
  const skills = catalog.skills.filter((skill) => skill.positions.includes(slot.position) && skill.modes.includes(mode));
  const verified = gameplay.config.verified_role_hints.find((item) => item.position === slot.position && item.role === instruction.role);
  const maximum = gameplay.config.skill_suggestions_per_player;
  const changeValue = (value: Config) => { setPresetId(''); change(mode, value); };

  async function save() {
    setWorking(true);
    try { const team = await useWorkspace.getState().saveTactics(mode); toast(`Đã lưu chiến thuật · phiên bản ${team.revision}.`); }
    catch (error) { toast(message(error), 'error'); } finally { setWorking(false); }
  }

  return <div className="stack"><Heading title="Trung tâm chiến thuật" actions={<ModeSwitch mode={mode} onChange={(next) => { setMode(next); setPresetId(''); }} />}>
    Thiết lập riêng chiến thuật đội, vai trò và HLV cho từng chế độ.</Heading>
    <div className="dashboard-grid tactic-grid"><Panel className="stack"><div className="panel-heading"><div><h2>Chiến thuật đội</h2><p>{formation.id} · {squad.name}</p></div><SlidersHorizontal size={19} /></div>
      <div className="form-pair"><Field label="Phiên bản gameplay"><select value={gameplay.id} onChange={(event) => useWorkspace.getState().setGameplay(event.target.value)}>{catalog.gameplay.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Mẫu chiến thuật"><select value={presetId} onChange={(event) => {
          const preset = catalog.presets.find((item) => item.id === event.target.value); setPresetId(event.target.value);
          if (preset) change(mode, { ...preset.settings, coach_id: value.coach_id, individual: value.individual });
        }}><option value="">Thiết lập đang chỉnh</option>{catalog.presets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field></div>
      <p className="analysis-note">Các thanh điều chỉnh là tham số mô hình. Tên tùy chọn đã đối chiếu nằm trong nguồn phiên bản{mode === 'manager' ? ' và có thể khác menu Giả lập' : ''}.</p>
      <TacticFields value={value} gameplay={gameplay} onChange={changeValue} />
      <div className="row-actions">{user ? <Button variant="primary" disabled={working} onClick={() => void save()}><Save size={17} />{working ? 'Đang lưu…' : 'Lưu chiến thuật'}</Button>
        : <Link className="button button--primary" to="/account">Đăng nhập để lưu chiến thuật</Link>}
        <Button onClick={() => downloadJson(`chien-thuat-${mode}.json`, { mode, gameplay_id: gameplay.id, formation_id: formation.id, tactics: value })}><Download size={17} /> Xuất cấu hình</Button></div>
      {saved && <p className="micro">Đội đã lưu phiên bản {saved.revision}.</p>}</Panel>
      <div className="stack"><Panel className="stack"><div className="panel-heading"><div><h2>Chiến thuật đơn và HLV</h2><p>Chọn theo vai trò ở từng vị trí.</p></div></div>
        <Field label="HLV trưởng"><select value={value.coach_id ?? ''} onChange={(event) => changeValue({ ...value, coach_id: event.target.value || null })}>
          <option value="">Chưa chọn</option>{catalog.coaches.filter((coach) => coach.modes.includes(mode)).map((coach) => <option key={coach.id} value={coach.id}>{coach.name} · {statusLabels[coach.status]}</option>)}</select></Field>
        {value.coach_id && <p className="micro">{catalog.coaches.find((coach) => coach.id === value.coach_id)?.rationale}</p>}
        <div className="form-pair"><Field label="Vị trí"><select value={slot.id} onChange={(event) => setActiveSlot(event.target.value)}>{formation.positions.map((item, i) => <option key={item.id} value={item.id}>{item.position} · {i + 1}</option>)}</select></Field>
          <Field label="Vai trò"><select value={instruction.role} onChange={(event) => changeValue({ ...value, individual: { ...value.individual, [slot.id]: { ...instruction, role: event.target.value } } })}>
            {catalog.roles[slot.position].map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></Field></div>
        {verified && <a className="badge" href={verified.url} target="_blank" rel="noreferrer">{verified.code} · {verified.label} (nguồn Garena)</a>}
        <div className="section-label">HLV kỹ năng · {instruction.skills.length}/{maximum}</div>
        {skills.length ? <ul className="skill-list">{skills.map((skill) => <li key={skill.id}><label className="check-line"><input type="checkbox" checked={instruction.skills.includes(skill.id)}
          disabled={instruction.skills.length >= maximum && !instruction.skills.includes(skill.id)} onChange={(event) => {
            const next = event.target.checked ? [...instruction.skills, skill.id] : instruction.skills.filter((id) => id !== skill.id);
            changeValue({ ...value, individual: { ...value.individual, [slot.id]: { ...instruction, skills: next } } });
          }} /><span><b>{skill.name}</b><small>{statusLabels[skill.status]} · {skill.rationale}</small></span></label></li>)}</ul>
          : <Empty title="Chưa có kỹ năng phù hợp">Chọn vị trí khác để xem danh mục kỹ năng.</Empty>}
        <p className="micro">Tổ hợp được kiểm tra theo cấu hình của ứng dụng. Thẻ HLV demo cần được đối chiếu trong game.</p></Panel>
        <Panel><div className="panel-heading"><div><h2>Xung đột chiến thuật</h2><p>Phản hồi theo thiết lập đang chỉnh.</p></div></div>
          {analysis.error ? <ErrorNotice error={analysis.error} /> : analysis.data ? <Warnings items={analysis.data.conflicts} /> : <Skeleton />}</Panel></div>
    </div>
  </div>;
}
