export type Mode = 'manager' | 'manual';
export type DataStatus = 'demo' | 'verified' | 'unverified';

export interface PlayerCard {
  id: number; player_id: number; name: string; nationality: string; nationality_code: string; club: string; club_id: string;
  season: string; ovr: number; salary: number; bp: number | null; height_cm: number; weight_kg: number; body: string;
  foot: string; weak_foot: number; skill: number; positions: string[]; attack_work: number | null; defense_work: number | null;
  stats: Partial<Record<string, number>>; traits: string[]; team_colors: string[]; status: DataStatus; source: string;
  published_on: string | null; fifaaddict: boolean;
}

export interface Slot { id: string; position: string; x: number; y: number }
export interface Formation { id: string; name: string; description: string; positions: Slot[] }
export interface Member { slot: string; card_id: number; upgrade: number; level: number; locked: boolean }
export interface Squad {
  name: string; formation_id: string; color_id: string | null; salary_cap: number; budget: number | null; members: Member[];
}
export interface SavedSquad extends Squad {
  id: number; revision: number; updated_at: string;
  tactics: Partial<Record<Mode, { gameplay_id: string; tactics: Tactics }>>;
}
export interface Individual { role: string; skills: string[] }
export interface Tactics {
  style: string; defense: string; defense_width: number; depth: number; build_up: string; chance_creation: string;
  attack_width: number; players_in_box: number; corners: number; free_kicks: number; pressing: number; transition: number;
  coach_id: string | null; individual: Record<string, Individual>;
}
export type Slider = 'defense_width' | 'depth' | 'attack_width' | 'players_in_box' | 'corners' | 'free_kicks' | 'pressing' | 'transition';
export interface Item { id: string; name: string }
export interface Coach extends Item { modes: Mode[]; styles: string[]; status: DataStatus; source: string; rationale: string }
export interface SkillCoach extends Item { modes: Mode[]; positions: string[]; stats: string[]; status: DataStatus; source: string; rationale: string }
export interface Preset extends Item { description: string; settings: Tactics }
export interface Gameplay extends Item {
  released_on: string; salary_cap: number; source: string;
  config: {
    controls: Partial<Record<Slider, [number, number]>>; limits_status: DataStatus; skill_suggestions_per_player: number;
    selectors: Record<'style' | 'defense' | 'build_up' | 'chance_creation', Record<string, string>>;
    verified_role_hints: { position: string; role: string; code: string; label: string; url: string }[];
    gameplay: { field: string; label: string; url: string; mode: Mode; status: DataStatus }[];
  };
}
export interface Catalog {
  formations: Formation[]; presets: Preset[]; coaches: Coach[]; skills: SkillCoach[];
  colors: (Item & { required: number; status: DataStatus })[]; gameplay: Gameplay[];
  roles: Record<string, { id: string; label: string }[]>; statistics: Record<string, string>;
  clubs: Item[]; countries: Item[]; seasons: Item[];
}
export interface PageResult<T> { items: T[]; total: number; page: number; limit: number }
export interface User { id: number; email: string; display_name: string; role: 'member' | 'admin' }

export interface Conflict { code: string; severity: 'high' | 'warning' | 'info'; title: string; cause: string; remedy: string }
export interface PositionScore { score: number | null; fit: string; strengths: string[]; missing: string[]; coverage: number }
export interface Analysis {
  mode: Mode; score: number | null; components: Record<string, number | null>; slot_scores: Record<string, PositionScore>;
  conflicts: Conflict[]; starters: number; salary: number; salary_cap: number; bp: number | null; known_bp: number;
  missing_prices: number; avg_ovr: number | null; axes: Record<'attack' | 'defense' | 'control' | 'balance', number | null>;
  team_color: { name: string; eligible: number; required: number; status: DataStatus } | null; data_status: DataStatus | 'empty';
}
export interface Option {
  formation_id: string; members: Member[]; player_names: Record<string, string>; tradeoffs: string[]; changes: number;
  preset: string; tactics: Tactics; analysis: Analysis; coach: Coach | null; skills: Record<string, SkillCoach[]>;
}
export interface Optimization { mode: Mode; candidates: number; formations_tested: number; options: Option[]; method: string; reason?: string }
export interface CoachReport {
  source: 'rules' | 'rules+openai'; mode: Mode; focus: string; initial: Analysis; optimization: Optimization;
  overview: string; strengths: string[]; weaknesses: string[]; reason: string; limitations: string[]; validation: string[]; llm_status?: string;
}
export interface Match {
  id: number; squad_id: number | null; mode: Mode; played_on: string; gameplay_id: string; formation_id: string;
  tactic_version: string; rank: string; experiment: string; variant: 'A' | 'B' | null; goals_for: number; goals_against: number;
  shots: number | null; on_target: number | null; possession: number | null; pass_accuracy: number | null;
  scorers: string; defensive_errors: string; note: string; result: 'win' | 'draw' | 'loss';
}
export type MatchInput = Omit<Match, 'id' | 'result'>;
export interface MatchSummary {
  matches: number; wins: number; draws: number; losses: number; win_rate: number | null; goals_per_match: number | null;
  conceded_per_match: number | null; goal_difference: number; clean_sheet_rate: number | null; shot_conversion: number | null;
  shots_sample: number;
}
export interface MatchData {
  items: Match[]; total: number; sample_limit: number;
  analytics: {
    summary: MatchSummary; timeline: { date: string; goals_for: number; goals_against: number; points: number }[];
    experiments: { experiment: string; mode: Mode; gameplay_id: string; rank: string; a: MatchSummary; b: MatchSummary;
      formations: Record<'A' | 'B', string[]>; warnings: string[]; win_rate_delta: number | null }[];
    by_formation: (MatchSummary & { key: string })[]; by_tactic: (MatchSummary & { key: string })[]; by_mode: (MatchSummary & { key: string })[];
  };
}
export interface MetaEntry {
  id: number; mode: Mode; gameplay_id: string; formation_id: string; observed_on: string; source: string;
  rank: string; matches: number; usage_pct: number; status: DataStatus; note: string; updated_at: string;
}
export interface CommunityPost { id: number; title: string; body: string; author: string; created_at: string; formation_id: string | null; favorites: number; favorite: boolean }
export interface VisibleCard { name: string | null; season: string | null; position: string | null; matches: { card_id: number; name: string; season: string }[] }
