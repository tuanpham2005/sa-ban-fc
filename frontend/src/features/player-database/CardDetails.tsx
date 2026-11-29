import { SkillRadar } from '../../components/Charts';
import { Panel } from '../../components/ui';
import type { Catalog, PlayerCard } from '../../types';
import { day, footLabels, shortBp, statusLabels, value } from '../../utils/format';

const groups = [
  ['Tốc độ', 'speed', 'acceleration'], ['Tấn công', 'finishing', 'shot_power', 'long_shots', 'positioning', 'heading'],
  ['Chuyền bóng', 'short_pass', 'long_pass', 'vision', 'crossing'], ['Kỹ thuật', 'dribbling', 'ball_control', 'balance', 'reactions'],
  ['Phòng ngự', 'interceptions', 'marking', 'tackle'], ['Thể chất', 'strength', 'stamina'],
];
const colors = ['var(--accent-chart)', 'var(--blue-chart)', 'var(--warn)'];

export function PlayerRadar({ cards }: { cards: PlayerCard[] }) {
  const allKeepers = cards.every((card) => card.positions[0] === 'GK');
  const axes = allKeepers ? [['Đổ người', 'gk_diving'], ['Phản xạ', 'gk_reflexes'], ['Bắt bóng', 'gk_handling'], ['Chọn vị trí', 'gk_positioning'], ['Phát bóng', 'gk_kicking']] : groups;
  const rows = axes.map(([axis, ...fields]) => Object.fromEntries([['axis', axis], ...cards.map((card): [string, number | null] => {
    const known = fields.map((name) => card.stats[name]).filter((score) => score != null);
    return [`p${card.id}`, known.length ? Math.round(known.reduce((sum, score) => sum + score, 0) / known.length) : null];
  })]));
  return <SkillRadar data={rows} series={cards.map((card, index) => ({ key: `p${card.id}`, name: `${card.name} · ${card.season}`, color: colors[index] }))} />;
}

export function CardDetails({ card, catalog }: { card: PlayerCard; catalog: Catalog }) {
  const items = [
    ['Mùa thẻ', card.season], ['Quốc tịch', card.nationality], ['Câu lạc bộ', card.club], ['Chiều cao / Cân nặng', `${card.height_cm} cm / ${card.weight_kg} kg`],
    ['Thể hình', card.body], ['Chân thuận', footLabels[card.foot] ?? '—'], ['Chân không thuận', `${card.weak_foot}/5`],
    ['Kỹ thuật', `${card.skill}/5`], ['Vị trí chính', card.positions[0]], ['Vị trí phụ', card.positions.slice(1).join(', ') || '—'],
    ['Xu hướng công / thủ', card.attack_work == null && card.defense_work == null ? '—' : `${value(card.attack_work)} / ${value(card.defense_work)}`], ['Chỉ số ẩn', card.traits.join(', ') || '—'],
  ];
  return <div className="stack"><div className="panel-heading"><div><h3>{card.name}</h3><p>{card.club} · {card.nationality}</p></div><span className="badge">{statusLabels[card.status]}</span></div>
    <div className="inline-metrics"><strong>{card.ovr} OVR</strong><strong>{card.salary} lương</strong><strong>{card.bp == null ? 'Chưa có giá BP' : `${shortBp(card.bp)} BP`}</strong></div>
    {card.published_on && <p className="micro">Chỉ số gốc ở mức +1, cấp 1 theo ảnh công bố. Dấu — là dữ liệu chưa có.</p>}
    {card.fifaaddict && <p className="micro">Chỉ số tham khảo từ FIFAAddict Việt Nam, đang chờ đối chiếu với Garena. Dấu — là dữ liệu chưa có.</p>}
    <PlayerRadar cards={[card]} />
    <dl className="detail-list">{items.map(([label, val]) => <div key={label}><dt>{label}</dt><dd>{val}</dd></div>)}</dl>
    <details><summary>Tất cả chỉ số</summary><dl className="detail-list">{Object.entries(catalog.statistics).map(([key, title]) => <div key={key}><dt>{title}</dt><dd>{value(card.stats[key])}</dd></div>)}</dl></details>
    <p className="micro">{card.fifaaddict ? <a href={card.source} target="_blank" rel="noreferrer">Xem thẻ trên FIFAAddict Việt Nam ↗</a> : card.published_on ? <a href={card.source} target="_blank" rel="noreferrer">Ảnh Garena Việt Nam công bố ngày {day(card.published_on)} ↗</a> : card.source}</p></div>;
}

export function PlayerCompareTable({ cards, catalog }: { cards: PlayerCard[]; catalog: Catalog }) {
  return <Panel><div className="table-scroll"><table><thead><tr><th>Chỉ số</th>{cards.map((card) => <th key={card.id}>{card.name}<small>{card.season}</small></th>)}</tr></thead>
    <tbody><tr><th>Mức lương</th>{cards.map((card) => <td key={card.id}>{card.salary}</td>)}</tr><tr><th>Giá BP</th>{cards.map((card) => <td key={card.id}>{shortBp(card.bp)}</td>)}</tr>
      {Object.entries(catalog.statistics).map(([key, label]) => <tr key={key}><th>{label}</th>{cards.map((card) => <td key={card.id}>{value(card.stats[key])}</td>)}</tr>)}</tbody></table></div></Panel>;
}
