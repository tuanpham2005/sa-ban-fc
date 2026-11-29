import { useId, useState } from 'react';
import { ArrowLeftRight, Copy, FlaskConical } from 'lucide-react';
import { Pitch } from '../../components/Pitch';
import { Button, Empty, ErrorNotice, Field, Heading, ModeSwitch, Panel, Skeleton, Warnings } from '../../components/ui';
import { api, message } from '../../services/api';
import { usePreferences, useWorkspace } from '../../stores/workspace';
import type { Analysis, Formation, Tactics } from '../../types';
import { componentLabels, value } from '../../utils/format';
import { TacticFields } from '../tactical-center/Tactics';

function Diagram({ formation, tactics }: { formation: Formation; tactics: Tactics }) {
  const id = useId();
  const field = formation.positions.filter((item) => item.position !== 'GK');
  const shift = (50 - tactics.depth) * 0.23;
  const lateral = 0.6 + tactics.attack_width / 125;
  const left = Math.max(3, 50 - 41 * lateral);
  const right = Math.min(97, 50 + 41 * lateral);
  const top = Math.max(3, 10 + shift);
  const bottom = Math.min(91, 78 + shift);
  return <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="lab-diagram" aria-hidden="true">
    <defs><marker id={id} markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><path d="M0 0L4 2L0 4Z" fill="currentColor" /></marker></defs>
    <rect x={left} y={top} width={right - left} height={bottom - top} rx="3" fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth=".35" strokeDasharray="2 1" />
    {field.filter((_, index) => index % 2 === 0).map((slot) => {
      const x = 50 + (slot.x - 50) * lateral;
      const y = Math.max(6, slot.y + shift - (tactics.transition - 50) * 0.09);
      return <path key={slot.id} d={`M ${slot.x} ${slot.y} L ${x} ${y - 4}`} stroke="currentColor" strokeWidth=".45" markerEnd={`url(#${id})`} />;
    })}
    {field.slice(0, -1).filter((_, index) => index % 3 === 0).map((slot, index) => {
      const next = field[index * 3 + 1];
      return <path key={slot.id} d={`M ${slot.x} ${slot.y} L ${next.x} ${next.y}`} stroke="var(--blue)" strokeDasharray="1.6 1.2" strokeWidth=".35" />;
    })}
  </svg>;
}

export default function Lab() {
  const { catalog, squad, tactics, gameplay } = useWorkspace();
  const mode = usePreferences((s) => s.mode);
  const changeMode = usePreferences((s) => s.setMode);
  const starting = tactics![mode];
  const [variants, set] = useState<[Tactics, Tactics]>([structuredClone(starting), structuredClone(starting)]);
  const [result, setResult] = useState<[Analysis, Analysis] | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const formation = catalog!.formations.find((item) => item.id === squad!.formation_id)!;
  const rules = catalog!.gameplay.find((item) => item.id === gameplay)!;

  function update(index: number, config: Tactics) {
    set(index === 0 ? [config, variants[1]] : [variants[0], config]); setResult(null);
  }

  async function compare() {
    setWorking(true); setError('');
    const analyze = (tactics: Tactics) => api<Analysis>('/analysis', { method: 'POST', body: { mode, gameplay_id: gameplay, squad, tactics } });
    try { setResult(await Promise.all([analyze(variants[0]), analyze(variants[1])])); }
    catch (error) { setError(message(error)); } finally { setWorking(false); }
  }

  return <div className="stack"><Heading title="Tactics Lab" actions={<><ModeSwitch mode={mode} onChange={(next) => {
    changeMode(next); const base = useWorkspace.getState().tactics![next]; set([structuredClone(base), structuredClone(base)]); setResult(null);
  }} /><Button variant="primary" disabled={working} onClick={() => void compare()}><FlaskConical size={17} />{working ? 'Đang so sánh…' : 'So sánh A và B'}</Button></>}>
    Thử hai chiến thuật trên cùng đội hình. Sân vẽ vùng hoạt động và hướng di chuyển minh họa.</Heading>
    <div className="row-actions"><Button onClick={() => update(1, structuredClone(variants[0]))}><Copy size={17} /> Sao chép A sang B</Button>
      <Button onClick={() => { set([structuredClone(starting), structuredClone(starting)]); setResult(null); }}><ArrowLeftRight size={17} /> Lấy cấu hình đang dùng</Button></div>
    <div className="dashboard-grid lab-grid">{variants.map((config, index) => <Panel key={index} className="stack">
      <div className="panel-heading"><div><h2>Chiến thuật {index ? 'B' : 'A'}</h2><p>{formation.id} · Vùng xanh và đường nét đứt là dự kiến</p></div>
        {result && <span className="badge">{value(result[index].score)}/100</span>}</div>
      <Field label="Áp dụng mẫu vào bản thử"><select value="" onChange={(event) => {
        const preset = catalog!.presets.find((item) => item.id === event.target.value);
        if (preset) update(index, structuredClone(preset.settings));
      }}><option value="">Chọn mẫu</option>{catalog!.presets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      <Pitch formation={formation} squad={squad!} mini overlay={<Diagram formation={formation} tactics={config} />} />
      <TacticFields value={config} gameplay={rules} onChange={(value) => update(index, value)} compact />
      {result && <Warnings items={result[index].conflicts} />}
    </Panel>)}</div>
    {error ? <ErrorNotice error={error} /> : working ? <Skeleton /> : result ? <Panel className="stack"><h2>Chênh lệch theo thành phần</h2>
      <div className="table-scroll"><table><thead><tr><th>Thành phần</th><th>A</th><th>B</th><th>B − A</th></tr></thead><tbody>
        {Object.keys(componentLabels).map((key) => { const a = result[0].components[key]; const b = result[1].components[key]; return <tr key={key}>
          <th>{componentLabels[key]}</th><td>{value(a)}</td><td>{value(b)}</td><td>{value(a != null && b != null ? b - a : null)}</td></tr>; })}</tbody></table></div></Panel>
      : <Empty title="Chưa so sánh">Thay một thông số ở B rồi chạy so sánh để thấy chênh lệch.</Empty>}
  </div>;
}
