import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api, ApiError } from '../services/api';
import type { Catalog, Member, Mode, Option, PlayerCard, SavedSquad, Squad, Tactics, User } from '../types';

export const usePreferences = create<{ theme: 'light' | 'dark'; mode: Mode; toggleTheme: () => void; setMode: (mode: Mode) => void }>()(
  persist((set) => ({ theme: 'dark', mode: 'manager', toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
    setMode: (mode) => set({ mode }) }), { name: 'fc-tactics-preferences' }),
);

interface Workspace {
  catalog: Catalog | null; cards: Record<number, PlayerCard>; squad: Squad | null; saved: SavedSquad | null;
  tactics: Record<Mode, Tactics> | null; gameplay: string; user: User | null; llm: boolean;
  setUser: (user: User | null) => void; setSquad: (changes: Partial<Squad>) => void;
  setTactics: (mode: Mode, tactics: Tactics) => void; setGameplay: (id: string) => void;
  remember: (cards: PlayerCard[]) => void; hydrate: () => Promise<void>; load: (team: SavedSquad) => Promise<void>;
  save: () => Promise<SavedSquad>; saveTactics: (mode: Mode) => Promise<SavedSquad>;
  setFormation: (id: string) => string | null; place: (card: PlayerCard, slot: string) => string | null;
  remove: (slot: string) => void; apply: (option: Option, mode: Mode) => Promise<void>; reset: () => Promise<void>;
}

function core(squad: Squad): Squad {
  return { name: squad.name, formation_id: squad.formation_id, color_id: squad.color_id, salary_cap: squad.salary_cap,
    budget: squad.budget, members: squad.members };
}

function managerTactics(catalog: Catalog) {
  const base = catalog.presets.find((preset) => preset.id === 'balanced')!.settings;
  return { manager: structuredClone(base), manual: structuredClone(base) };
}

const makeMember = (card_id: number, slot: string): Member => ({ slot, card_id, upgrade: 1, level: 1, locked: false });
const cardIndex = (cards: PlayerCard[]) => Object.fromEntries(cards.map((card) => [card.id, card]));

export const useWorkspace = create<Workspace>((set, get) => ({
  catalog: null, cards: {}, squad: null, saved: null, tactics: null, gameplay: '', user: null, llm: false,
  setUser: (user) => set({ user }), setGameplay: (gameplay) => set({ gameplay }),
  setSquad: (changes) => set((state) => state.squad ? { squad: { ...state.squad, ...changes } } : {}),
  setTactics: (mode, value) => set((state) => state.tactics ? { tactics: { ...state.tactics, [mode]: value } } : {}),
  remember: (cards) => set((state) => ({ cards: { ...state.cards, ...cardIndex(cards) } })),
  hydrate: async () => {
    const [catalog, starter, user, health] = await Promise.all([api<Catalog>('/catalog'), api<Squad & { cards: PlayerCard[] }>('/catalog/starter'),
      api<User | null>('/auth/me'), api<{ llm_configured: boolean }>('/health')]);
    set({ catalog, cards: cardIndex(starter.cards), squad: core(starter), tactics: managerTactics(catalog), gameplay: catalog.gameplay[0].id,
      user, llm: health.llm_configured });
    if (user) {
      const teams = await api<SavedSquad[]>('/squads');
      if (teams.length) await get().load(teams[0]);
    }
  },
  load: async (team) => {
    const { catalog, cards } = get();
    if (!catalog) return;
    const missing = team.members.filter((member) => !cards[member.card_id]);
    const extra = await Promise.all(missing.map((member) => api<PlayerCard>(`/players/${member.card_id}`)));
    get().remember(extra);
    const tactics = managerTactics(catalog);
    for (const mode of ['manager', 'manual'] as const) {
      if (team.tactics[mode]) tactics[mode] = team.tactics[mode].tactics;
    }
    set({ squad: core(team), saved: team, tactics, gameplay: team.tactics[usePreferences.getState().mode]?.gameplay_id || catalog.gameplay[0].id });
  },
  reset: async () => {
    const catalog = get().catalog;
    if (!catalog) return;
    const demo = await api<Squad & { cards: PlayerCard[] }>('/catalog/demo');
    get().remember(demo.cards);
    set({ squad: core(demo), saved: null, tactics: managerTactics(catalog) });
  },
  save: async () => {
    const { squad, saved } = get();
    if (!squad) throw new Error('No active squad');
    const team = await api<SavedSquad>(saved ? `/squads/${saved.id}` : '/squads', {
      method: saved ? 'PUT' : 'POST', body: saved ? { ...core(squad), revision: saved.revision } : core(squad),
    });
    set({ saved: team });
    return team;
  },
  saveTactics: async (mode) => {
    const { tactics, gameplay, squad, saved } = get();
    if (!tactics) throw new Error('No active tactics');
    const team = saved && squad && JSON.stringify(core(squad)) === JSON.stringify(core(saved)) ? saved : await get().save();
    const updated = await api<SavedSquad>(`/squads/${team.id}/tactics/${mode}`, { method: 'PUT',
      body: { revision: team.revision, gameplay_id: gameplay, tactics: tactics[mode] } });
    set({ saved: updated });
    return updated;
  },
  setFormation: (id) => {
    const { catalog, squad, tactics, cards } = get();
    if (!catalog || !squad || !tactics || id === squad.formation_id) return null;
    const from = catalog.formations.find((item) => item.id === squad.formation_id)!;
    const target = catalog.formations.find((item) => item.id === id);
    if (!target) return 'Sơ đồ chưa có trong danh mục.';
    const locked = squad.members.filter((member) => member.locked);
    if (locked.some((member) => target.positions.find((slot) => slot.id === member.slot)?.position !== from.positions.find((slot) => slot.id === member.slot)?.position)) {
      return 'Mở khóa vị trí không tương thích trước khi đổi sơ đồ.';
    }
    const members = [...locked, ...squad.members.filter((member) => member.slot.startsWith('bench-'))];
    const available = target.positions.filter((slot) => !locked.some((member) => member.slot === slot.id));
    for (const member of squad.members.filter((item) => !item.locked && !item.slot.startsWith('bench-'))) {
      const position = from.positions.find((slot) => slot.id === member.slot)?.position;
      const exact = available.find((slot) => slot.position === position) || available.find((slot) => cards[member.card_id]?.positions.includes(slot.position));
      const index = exact ? available.indexOf(exact) : 0;
      const [slot] = available.splice(index, 1);
      if (slot) members.push({ ...member, slot: slot.id });
    }
    const preserve = (mode: Mode) => ({ ...tactics[mode], individual: Object.fromEntries(target.positions.flatMap((slot) =>
      from.positions.find((previous) => previous.id === slot.id)?.position === slot.position && tactics[mode].individual[slot.id]
        ? [[slot.id, tactics[mode].individual[slot.id]]] : [])) });
    set({ squad: { ...squad, formation_id: id, members }, tactics: { manager: preserve('manager'), manual: preserve('manual') } });
    return null;
  },
  place: (card, slot) => {
    const { squad, cards, catalog } = get();
    if (!squad) return 'Chưa tải đội hình.';
    if (!/^bench-[1-7]$/.test(slot) && !catalog?.formations.find((item) => item.id === squad.formation_id)?.positions.some((position) => position.id === slot)) {
      return 'Chọn một vị trí trong sơ đồ hiện tại trước khi thêm cầu thủ.';
    }
    const source = squad.members.find((member) => member.card_id === card.id);
    const target = squad.members.find((member) => member.slot === slot);
    if (source?.slot === slot) return null;
    if (source?.locked || target?.locked) return 'Mở khóa cầu thủ trước khi di chuyển.';
    if (squad.members.some((member) => member.slot !== slot && member.card_id !== card.id && cards[member.card_id]?.player_id === card.player_id)) {
      return 'Đội đã có một mùa thẻ khác của cầu thủ này.';
    }
    const members = squad.members.filter((member) => member.card_id !== card.id && member.slot !== slot);
    if (source && target) members.push({ ...target, slot: source.slot });
    members.push(source ? { ...source, slot } : makeMember(card.id, slot));
    get().remember([card]);
    get().setSquad({ members });
    return null;
  },
  remove: (slot) => set((state) => state.squad ? { squad: { ...state.squad, members: state.squad.members.filter((member) => member.slot !== slot || member.locked) } } : {}),
  apply: async (option, mode) => {
    const { squad, cards } = get();
    if (!squad) return;
    const extra = await Promise.all(option.members.filter((member) => !cards[member.card_id]).map((member) => api<PlayerCard>(`/players/${member.card_id}`)));
    if (get().squad !== squad) throw new ApiError(409, 'Đội hình đã thay đổi. Chạy lại đề xuất trước khi áp dụng.');
    get().remember(extra);
    const selected = new Set(option.members.map((member) => member.card_id));
    const usedPeople = new Set(option.members.map((member) => get().cards[member.card_id]?.player_id));
    const bench = squad.members.filter((member) => member.slot.startsWith('bench-') && !selected.has(member.card_id) && !usedPeople.has(cards[member.card_id]?.player_id));
    const error = get().setFormation(option.formation_id);
    if (error) throw new ApiError(422, error);
    get().setSquad({ formation_id: option.formation_id, members: [...option.members, ...bench] });
    get().setTactics(mode, option.tactics);
  },
}));
