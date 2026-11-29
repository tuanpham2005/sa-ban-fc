import { useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { Button, Empty, useNotices } from '../../components/ui';
import { message } from '../../services/api';
import { useWorkspace } from '../../stores/workspace';
import type { Mode, Optimization } from '../../types';
import { shortBp, value } from '../../utils/format';

export function Options({ result, mode, canApply = true }: { result: Optimization; mode: Mode; canApply?: boolean }) {
  const [working, setWorking] = useState('');
  const toast = useNotices((state) => state.trigger);
  const apply = useWorkspace((state) => state.apply);
  const catalog = useWorkspace((state) => state.catalog)!;
  if (!result.options.length) return <Empty title="Chưa tìm được đội hình khả thi">{result.reason}</Empty>;
  return <div className="stack options"><div className="section-label"><Sparkles size={16} /><span>{result.options.length} phương án trong {result.formations_tested} sơ đồ đã thử</span></div>
    {result.options.map((option) => <article key={option.formation_id} className="option-row">
      <div className="option-title"><div><strong>{option.formation_id}</strong><span>{catalog.presets.find((preset) => preset.id === option.preset)?.name ?? 'Cấu hình hiện tại'}</span></div>
        <span className="option-score">{value(option.analysis.score)} <small>/ 100</small></span></div>
      <p className="micro">{option.analysis.salary}/{option.analysis.salary_cap} lương · {shortBp(option.analysis.bp)} BP · {option.changes} cầu thủ thay đổi</p>
      <details><summary>Vị trí, HLV và đánh đổi</summary><ul>{catalog.formations.find((formation) => formation.id === option.formation_id)?.positions.map(({ id, position }) => {
        const role = catalog.roles[position]?.find((item) => item.id === option.tactics.individual[id]?.role);
        const skills = option.skills[id]?.map((skill) => skill.name).join(', ');
        return <li key={id}>{position} · {option.player_names[id]} · {role?.label ?? 'Cân bằng'}{skills && ` · ${skills}`}</li>;
      })}</ul>
        {option.coach && <p><b>{option.coach.name}</b>{option.coach.status === 'demo' ? ' · demo' : ''} · {option.coach.rationale}</p>}
        <p>{option.tradeoffs.join(' ')}</p></details>
      <Button variant="quiet" disabled={!canApply || Boolean(working)} onClick={() => {
        setWorking(option.formation_id);
        void apply(option, mode).then(() => toast(`Đã áp dụng sơ đồ ${option.formation_id}.`))
          .catch((error: unknown) => toast(message(error), 'error')).finally(() => setWorking(''));
      }}><Check size={16} />{working === option.formation_id ? 'Đang tải đội…' : 'Áp dụng vào bản nháp'}</Button>
    </article>)}
    {!canApply && <p className="micro">Đội hình đã thay đổi. Chạy lại đề xuất để áp dụng.</p>}
  </div>;
}
