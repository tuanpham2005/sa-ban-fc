import { useState } from 'react';
import { ArrowLeft, ArrowRight, ScanSearch } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Dialog, Empty, ErrorNotice, Field, Heading, Panel, Skeleton } from '../../components/ui';
import { useApi } from '../../hooks/useApi';
import { useWorkspace } from '../../stores/workspace';
import type { PageResult, PlayerCard } from '../../types';
import { initials, shortBp, statusLabels } from '../../utils/format';
import { CardDetails, PlayerCompareTable, PlayerRadar } from './CardDetails';

export default function Players() {
  const catalog = useWorkspace((s) => s.catalog)!;
  const [search, setSearch] = useSearchParams();
  const [filters, setFilters] = useState({ position: '', club: '', nationality: '', season: '', status: '', min_ovr: '', max_salary: '', max_bp: '' });
  const [page, setPage] = useState(1);
  const [checked, setChecked] = useState<number[]>([]);
  const [selected, setSelected] = useState<PlayerCard | null>(null);
  const query = search.get('q') ?? '';
  const provider = search.get('provider') === 'fifaaddict_vn' ? 'fifaaddict_vn' : '';
  const status = search.get('status') ?? '';
  const source = provider || status;
  const url = new URLSearchParams({ q: query, page: String(page), limit: '12', status: provider ? '' : status });
  if (provider) url.set('provider', provider);
  Object.entries(filters).forEach(([key, value]) => { if (value) url.set(key, value); });
  const results = useApi<PageResult<PlayerCard>>(`/players?${url}`);
  const choices = [
    ['position', 'Vị trí', Object.keys(catalog.roles).map((id) => ({ id, name: id }))], ['club', 'CLB', catalog.clubs],
    ['nationality', 'Quốc tịch', catalog.countries], ['season', 'Mùa thẻ', catalog.seasons],
    ['status', 'Nguồn', [{ id: 'verified', name: 'Đã xác minh' }, { id: 'fifaaddict_vn', name: 'FIFAAddict VN' }, { id: 'unverified', name: 'Chưa xác minh' }, { id: 'demo', name: 'Demo' }]],
  ] as const;
  function filter(key: keyof typeof filters, value: string) {
    if (key === 'status') {
      const next = new URLSearchParams(search);
      next.delete('status');
      next.delete('provider');
      if (value === 'fifaaddict_vn') next.set('provider', value);
      else if (value) next.set('status', value);
      setSearch(next, { replace: true });
    } else setFilters({ ...filters, [key]: value });
    setPage(1);
  }
  return <div className="stack"><Heading title="Cơ sở cầu thủ" actions={<Link className="button button--secondary" to={`/comparison${checked.length ? `?players=${checked.join(',')}` : ''}`}>So sánh {checked.length || ''} thẻ</Link>}>
    Tra cứu chỉ số gốc theo Garena Việt Nam và FIFAAddict VN. Mở chi tiết thẻ để xem nguồn.</Heading>
    <Panel className="stack"><div className="filters"><Field label="Tên cầu thủ"><input value={query} placeholder="Nhập tên…" maxLength={100} onChange={(event) => {
      const next = new URLSearchParams(search);
      if (event.target.value) next.set('q', event.target.value); else next.delete('q');
      setPage(1); setSearch(next, { replace: true });
    }} /></Field>
      {choices.map(([key, label, options]) => <Field key={key} label={label}><select value={key === 'status' ? source : filters[key]} onChange={(event) => filter(key, event.target.value)}><option value="">Tất cả</option>
        {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></Field>)}</div>
      <div className="numeric-filters"><Field label="OVR tối thiểu"><input type="number" min={1} max={160} value={filters.min_ovr} placeholder="Bất kỳ" onChange={(event) => filter('min_ovr', event.target.value)} /></Field>
        <Field label="Lương tối đa"><input type="number" min={1} max={99} value={filters.max_salary} placeholder="Bất kỳ" onChange={(event) => filter('max_salary', event.target.value)} /></Field>
        <Field label="Giá BP tối đa"><input type="number" min={0} max={9e15} value={filters.max_bp} placeholder="Bất kỳ" onChange={(event) => filter('max_bp', event.target.value)} /></Field></div>
    </Panel>
    {results.loading ? <Skeleton tall /> : results.error ? <ErrorNotice error={results.error} /> : results.data?.items.length ? <Panel className="stack">
      <div className="panel-heading"><div><h2>Danh mục thẻ</h2><p>{results.data.total} thẻ phù hợp</p></div>{checked.length > 0 && <span className="badge">{checked.length}/3 đã chọn</span>}</div>
      <div className="table-scroll"><table><thead><tr><th>So sánh</th><th>Cầu thủ</th><th>Vị trí</th><th>OVR</th><th>Lương</th><th>Giá BP</th><th>Nguồn</th></tr></thead>
        <tbody>{results.data.items.map((card) => <tr key={card.id}><td><input type="checkbox" aria-label={`So sánh ${card.name} ${card.season}`} checked={checked.includes(card.id)} disabled={checked.length >= 3 && !checked.includes(card.id)}
          onChange={() => setChecked(checked.includes(card.id) ? checked.filter((id) => id !== card.id) : [...checked, card.id])} /></td>
          <td><button type="button" className="table-player" onClick={() => setSelected(card)}><span className="avatar">{initials(card.name)}</span><span><b>{card.name}</b><small>{card.season} · {card.club}</small></span></button></td>
          <td>{card.positions.join(' / ')}</td><td><b>{card.ovr}</b></td><td>{card.salary}</td><td>{shortBp(card.bp)}</td><td><span className="badge">{card.fifaaddict ? 'FIFAAddict VN' : card.published_on ? 'Garena VN' : statusLabels[card.status]}</span></td></tr>)}</tbody></table></div>
      <div className="pager"><Button aria-label="Trang trước" disabled={page <= 1} onClick={() => setPage(page - 1)}><ArrowLeft size={16} /> Trước</Button>
        <span>Trang {page} / {Math.ceil(results.data.total / results.data.limit)}</span><Button aria-label="Trang sau" disabled={page * results.data.limit >= results.data.total} onClick={() => setPage(page + 1)}>Sau <ArrowRight size={16} /></Button></div>
    </Panel> : <Empty title="Không tìm thấy thẻ">Thử bỏ bớt bộ lọc hoặc tìm bằng tên khác.</Empty>}
    {selected && <Dialog title="Chi tiết thẻ cầu thủ" onClose={() => setSelected(null)}><CardDetails card={selected} catalog={catalog} /></Dialog>}
  </div>;
}

export function Comparison() {
  const catalog = useWorkspace((s) => s.catalog)!;
  const [params, setParams] = useSearchParams();
  const ids = new Set((params.get('players') || '').split(',').map(Number).filter((id) => Number.isSafeInteger(id) && id > 0).slice(0, 3));
  const all = useApi<PageResult<PlayerCard>>('/players?limit=80');
  const missing = [...ids].filter((id) => !all.data?.items.some((card) => card.id === id));
  const selected = useApi<PageResult<PlayerCard>>(all.data && missing.length ? `/players?${missing.map((id) => `card_id=${id}`).join('&')}` : null);
  const choices = [...(all.data?.items ?? []), ...(selected.data?.items ?? []).filter((card) => missing.includes(card.id))];
  const cards = [...ids].flatMap((id) => choices.find((card) => card.id === id) ?? []);
  const loadError = all.error ?? selected.error;
  return <div className="stack"><Heading title="So sánh cầu thủ" actions={<Link to="/players" className="button button--secondary"><ScanSearch size={17} /> Danh mục cầu thủ</Link>}>Chọn tối đa ba thẻ, kể cả các mùa của cùng một cầu thủ.</Heading>
    {all.loading || selected.loading ? <Skeleton tall /> : loadError ? <ErrorNotice error={loadError} /> : <Panel className="stack"><div className="form-pair comparison-filters">{[0, 1, 2].map((index) =>
      <Field key={index} label={`Thẻ ${index + 1}`}><select value={[...ids][index] || ''} onChange={(event) => {
        const next = [...ids]; next[index] = Number(event.target.value);
        setParams({ players: [...new Set(next.filter(Boolean))].join(',') }, { replace: true });
      }}><option value="">Chọn thẻ</option>{choices.map((card) => <option key={card.id} value={card.id}>{card.name} · {card.season}</option>)}</select></Field>)}</div>
      {cards.length ? <PlayerRadar cards={cards} /> : <Empty title="Chưa có thẻ để so sánh">Chọn thẻ ở trên hoặc đánh dấu trong cơ sở cầu thủ.</Empty>}</Panel>}
    {cards.length > 0 && <PlayerCompareTable cards={cards} catalog={catalog} />}
  </div>;
}
