import { useDraggable, useDroppable } from '@dnd-kit/core';
import { GripVertical, LockKeyhole, Plus } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { useWorkspace } from '../stores/workspace';
import type { Formation, Member, PlayerCard, PositionScore, Slot, Squad } from '../types';
import { initials, lastName, value } from '../utils/format';

function Lines() {
  return <div className="pitch-lines" aria-hidden="true"><span className="pitch-middle" /><span className="pitch-center" />
    <span className="pitch-box pitch-top" /><span className="pitch-box pitch-bottom" /><span className="pitch-small pitch-top" />
    <span className="pitch-small pitch-bottom" /></div>;
}

function CardMark({ card, member, score, mini }: { card: PlayerCard; member: Member; score?: PositionScore; mini?: boolean }) {
  return <><span className="player-emblem" data-position={card.positions[0]}><small>{card.ovr}</small><b>{initials(card.name)}</b></span>
    <strong className="card-name" title={card.name}>{lastName(card.name)}</strong>
    {!mini && <small className="card-data">{card.season} · +{member.upgrade} · L{card.salary}{score?.score != null && ` · ${value(score.score)}`}</small>}
    {member.locked && <LockKeyhole className="player-lock" size={12} aria-hidden="true" />}</>;
}

function EditableSlot({ id, label, member, card, score, selected, onClick }: { id: string; label: string; member?: Member; card?: PlayerCard;
  score?: PositionScore; selected?: boolean; onClick: () => void }) {
  const drop = useDroppable({ id: `slot:${id}`, data: { slot: id }, disabled: member?.locked });
  const drag = useDraggable({ id: `player:${id}`, data: { card }, disabled: !card || member?.locked });
  const transform = drag.transform ? { transform: `translate3d(${drag.transform.x}px,${drag.transform.y}px,0)` } : {};
  return <div ref={drop.setNodeRef} className={`drop-card${drop.isOver ? ' is-over' : ''}${drag.isDragging ? ' is-dragging' : ''}`} style={transform}>
    <button type="button" ref={drag.setNodeRef} className={`pitch-card${selected ? ' is-selected' : ''}${!card ? ' is-empty' : ''}`}
      {...(card && !member?.locked ? drag.attributes : {})} aria-label={`${label}, ${card?.name ?? 'vị trí trống'}`} onClick={onClick} {...drag.listeners}>
      {card && member ? <CardMark card={card} member={member} score={score} /> : <Plus size={17} aria-hidden="true" />}
      <span className="position-tag">{label}</span></button></div>;
}

export function PoolCard({ card, onPlace }: { card: PlayerCard; onPlace: () => void }) {
  const drag = useDraggable({ id: `pool:${card.id}`, data: { card } });
  return <div className="pool-card" ref={drag.setNodeRef} style={drag.transform ? { transform: `translate3d(${drag.transform.x}px,${drag.transform.y}px,0)`, zIndex: 4 } : {}}>
    <button type="button" className="pool-grip" aria-label={`Kéo ${card.name}`} {...drag.attributes} {...drag.listeners}><GripVertical size={17} /></button>
    <span className="pool-ovr">{card.ovr}</span><div><strong>{card.name}</strong><small>{card.season} · {card.positions.join('/')} · L{card.salary}</small></div>
    <button type="button" className="pool-add" aria-label={`Thêm ${card.name} vào vị trí đã chọn`} onClick={onPlace}><Plus size={17} /></button></div>;
}

export function Pitch({ formation, squad, scores, selected, onSelect, mini = false, overlay }: {
  formation: Formation; squad: Squad; scores?: Record<string, PositionScore>; selected?: string;
  onSelect?: (slot: string) => void; mini?: boolean; overlay?: ReactNode;
}) {
  const cards = useWorkspace((state) => state.cards);
  return <div className={`pitch${mini ? ' pitch--mini' : ''}`} aria-label={`Sân bóng ${formation.id}`}><Lines />{overlay}
    {formation.positions.map((slot: Slot) => {
      const member = squad.members.find((item) => item.slot === slot.id);
      const card = member ? cards[member.card_id] : undefined;
      const style = { '--px': `${slot.x}%`, '--py': `${slot.y}%` } as CSSProperties;
      return <div key={slot.id} className="pitch-slot" style={style}>{onSelect
        ? <EditableSlot id={slot.id} label={slot.position} member={member} card={card} score={scores?.[slot.id]} selected={selected === slot.id} onClick={() => onSelect(slot.id)} />
        : <div className={`pitch-card pitch-card--preview${!card ? ' is-empty' : ''}`}>
          {card && member && <CardMark card={card} member={member} score={scores?.[slot.id]} mini={mini} />}
          <span className="position-tag">{slot.position}</span></div>}</div>;
    })}</div>;
}

export function Bench({ squad, onSelect, selected }: { squad: Squad; onSelect: (slot: string) => void; selected?: string }) {
  const cards = useWorkspace((state) => state.cards);
  return <div className="bench" aria-label="Cầu thủ dự bị">{Array.from({ length: 7 }, (_, i) => {
    const slot = `bench-${i + 1}`;
    const member = squad.members.find((item) => item.slot === slot);
    return <EditableSlot key={slot} id={slot} label={`DB ${i + 1}`} member={member} card={member ? cards[member.card_id] : undefined}
      selected={selected === slot} onClick={() => onSelect(slot)} />;
  })}</div>;
}
