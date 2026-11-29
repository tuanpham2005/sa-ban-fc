import { useState } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';
import { Button, Empty, ErrorNotice, Field, Heading, ModeSwitch, Panel, Skeleton, Warnings } from '../../components/ui';
import { api, message } from '../../services/api';
import { usePreferences, useWorkspace } from '../../stores/workspace';
import type { CoachReport } from '../../types';
import { modeLabels, statusLabels } from '../../utils/format';
import { TacticSummary } from '../tactical-center/Tactics';
import { Options } from './Options';

const prompts = ['Giữ nguyên 11 cầu thủ và tìm sơ đồ phù hợp nhất', 'Làm sao để hạn chế bị phản công?', 'Tạo chiến thuật kiểm soát bóng', 'Tìm nguyên nhân tiền đạo ít ghi bàn'];

export default function AiCoach() {
  const catalog = useWorkspace((s) => s.catalog)!;
  const squad = useWorkspace((s) => s.squad)!;
  const tactics = useWorkspace((s) => s.tactics)!;
  const gameplay = useWorkspace((s) => s.gameplay);
  const user = useWorkspace((s) => s.user);
  const llm = useWorkspace((s) => s.llm);
  const mode = usePreferences((s) => s.mode);
  const changeMode = usePreferences((s) => s.setMode);
  const [question, setQuestion] = useState('');
  const [useLlm, setUseLlm] = useState(false);
  const [result, setResult] = useState<{ data: CoachReport; key: string } | null>(null);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const input = { squad, tactics: tactics[mode], mode, gameplay_id: gameplay };
  const fingerprint = JSON.stringify(input);
  const report = result?.data;
  const best = report?.optimization.options[0];

  async function ask() {
    setWorking(true); setError(''); setResult(null);
    try {
      const data = await api<CoachReport>('/coach', { method: 'POST', body: { ...input, question, use_llm: useLlm && Boolean(user && llm) } });
      setResult({ key: fingerprint, data });
    } catch (error) { setError(message(error)); } finally { setWorking(false); }
  }

  return <div className="stack"><Heading title="AI Coach" actions={<ModeSwitch mode={mode} onChange={changeMode} />}>Đặt câu hỏi về đội đang mở. Các đề xuất dựa trên cầu thủ, cấu hình và ràng buộc trong bản nháp.</Heading>
    <div className="coach-grid"><Panel className="stack"><div className="panel-heading"><div><h2>Hỏi về đội của bạn</h2><p>{squad.name} · {squad.formation_id} · {modeLabels[mode]}</p></div><Bot size={20} /></div>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); void ask(); }}><Field label="Câu hỏi"><textarea value={question} maxLength={800} rows={5} required
        placeholder="Ví dụ: Giữ nguyên 11 cầu thủ và tối ưu cho GLXH" onChange={(event) => setQuestion(event.target.value)} /></Field>
        {user && llm && <label className="check-line"><input type="checkbox" checked={useLlm} onChange={(event) => setUseLlm(event.target.checked)} /> Gửi câu hỏi và tóm tắt engine đến OpenAI để chọn mục ưu tiên</label>}
        <Button variant="primary" type="submit" disabled={working || !question.trim()}><Send size={17} />{working ? 'Đang phân tích…' : 'Phân tích đội hình'}</Button></form>
      <div className="coach-prompts">{prompts.map((prompt) => <Button key={prompt} variant="quiet" onClick={() => setQuestion(prompt)}>{prompt}</Button>)}</div>
      <p className="micro">Bộ quy tắc hoạt động độc lập với API key. Chỉ số và tính khả thi luôn lấy từ engine.</p></Panel>
      <Panel className="stack"><div className="panel-heading"><div><h2>{report ? 'Báo cáo chiến thuật' : 'Kết quả phân tích'}</h2>
        <p>{report ? `${modeLabels[report.mode]} · ${report.source === 'rules' ? 'Bộ quy tắc' : 'Bộ quy tắc + OpenAI'} · ${statusLabels[report.initial.data_status]}` : 'Chấm điểm, giải thích và kiểm tra ràng buộc'}</p></div><Sparkles size={20} /></div>
        {working ? <Skeleton tall /> : error ? <ErrorNotice error={error} /> : report ? <>
          <div className="report-overview"><strong>{report.overview}</strong><p>{report.reason}</p></div>
          {report.focus === 'conflicts' && <Warnings items={report.initial.conflicts} />}
          <div className="form-pair"><div><h3>Điểm mạnh</h3><ul className="detail-bullets">{report.strengths.map((item) => <li key={item}>{item}</li>)}</ul></div>
            <div><h3>Điểm yếu</h3><ul className="detail-bullets">{report.weaknesses.map((item) => <li key={item}>{item}</li>)}</ul></div></div>
          {report.focus !== 'conflicts' && <Warnings items={report.initial.conflicts} />}
          {best && <details open={report.focus === 'formation' || undefined}><summary>Chiến thuật đội đề xuất · {best.formation_id}</summary>
            <TacticSummary value={best.tactics} gameplay={catalog.gameplay.find((item) => item.id === gameplay) ?? catalog.gameplay[0]} /></details>}
          <Options result={report.optimization} mode={report.mode} canApply={result?.key === fingerprint} />
          <details><summary>Rủi ro và cách kiểm nghiệm</summary><ul className="detail-bullets">{report.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
            <ol className="detail-bullets">{report.validation.map((item) => <li key={item}>{item}</li>)}</ol></details>
          {report.llm_status && <p className="micro">{report.llm_status}</p>}
        </> : <Empty title="Chưa có báo cáo">Dùng câu hỏi gợi ý hoặc nhập tình huống bạn muốn cải thiện.</Empty>}</Panel>
    </div></div>;
}
