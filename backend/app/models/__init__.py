from datetime import UTC, date, datetime

from sqlalchemy import (
    JSON,
    BigInteger,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    String,
    Unicode,
    UnicodeText,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utc_now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


class Timestamps:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class Role(Base, Timestamps):
    __tablename__ = 'roles'
    name: Mapped[str] = mapped_column(String(24), primary_key=True)


class User(Base, Timestamps):
    __tablename__ = 'users'
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(Unicode(240), unique=True, index=True)
    display_name: Mapped[str] = mapped_column(Unicode(60))
    password_hash: Mapped[str] = mapped_column(String(255))
    role_name: Mapped[str] = mapped_column(ForeignKey('roles.name'), default='member')


class Club(Base, Timestamps):
    __tablename__ = 'clubs'
    id: Mapped[str] = mapped_column(String(60), primary_key=True)
    name: Mapped[str] = mapped_column(Unicode(100), unique=True)


class Nationality(Base, Timestamps):
    __tablename__ = 'nationalities'
    code: Mapped[str] = mapped_column(String(3), primary_key=True)
    name: Mapped[str] = mapped_column(Unicode(80))


class CardSeason(Base, Timestamps):
    __tablename__ = 'card_seasons'
    code: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(Unicode(80))


class Player(Base, Timestamps):
    __tablename__ = 'players'
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(Unicode(120), index=True)
    search_name: Mapped[str] = mapped_column(Unicode(120), index=True)
    nationality_code: Mapped[str] = mapped_column(ForeignKey('nationalities.code'), index=True)
    club_id: Mapped[str] = mapped_column(ForeignKey('clubs.id'), index=True)
    height_cm: Mapped[int] = mapped_column()
    weight_kg: Mapped[int] = mapped_column()
    body: Mapped[str] = mapped_column(Unicode(28))
    foot: Mapped[str] = mapped_column(String(8))
    weak_foot: Mapped[int] = mapped_column()
    skill: Mapped[int] = mapped_column()
    nationality: Mapped[Nationality] = relationship(lazy='joined')
    club: Mapped[Club] = relationship(lazy='joined')
    __table_args__ = (
        CheckConstraint('weak_foot BETWEEN 1 AND 5', name='ck_player_weak'),
        CheckConstraint('skill BETWEEN 1 AND 5', name='ck_player_skill'),
        CheckConstraint('height_cm BETWEEN 140 AND 230 AND weight_kg BETWEEN 40 AND 140', name='ck_player_size'),
    )


class PlayerCard(Base, Timestamps):
    __tablename__ = 'player_cards'
    id: Mapped[int] = mapped_column(primary_key=True)
    player_id: Mapped[int] = mapped_column(ForeignKey('players.id'))
    season_code: Mapped[str] = mapped_column(ForeignKey('card_seasons.code'), index=True)
    ovr: Mapped[int] = mapped_column(index=True)
    salary: Mapped[int] = mapped_column(index=True)
    bp: Mapped[int | None] = mapped_column(BigInteger)
    attack_work: Mapped[int | None] = mapped_column()
    defense_work: Mapped[int | None] = mapped_column()
    status: Mapped[str] = mapped_column(String(16))
    source: Mapped[str] = mapped_column(Unicode(240))
    published_on: Mapped[date | None] = mapped_column(Date)
    player: Mapped[Player] = relationship(lazy='joined')
    positions: Mapped[list['CardPosition']] = relationship(order_by='CardPosition.priority', lazy='selectin')
    stats: Mapped[list['PlayerStat']] = relationship(lazy='selectin')
    traits: Mapped[list['PlayerTrait']] = relationship(lazy='selectin')
    colors: Mapped[list['TeamColorMember']] = relationship(lazy='selectin')
    __table_args__ = (
        UniqueConstraint('player_id', 'season_code', name='uq_card_player_season'),
        CheckConstraint('ovr BETWEEN 1 AND 160 AND salary BETWEEN 1 AND 99', name='ck_card_rating_salary'),
        CheckConstraint('bp IS NULL OR bp >= 0', name='ck_card_bp'),
        CheckConstraint('attack_work BETWEEN 1 AND 3 AND defense_work BETWEEN 1 AND 3', name='ck_card_work'),
        CheckConstraint("status IN ('demo','unverified','verified')", name='ck_card_status'),
    )


class CardPosition(Base, Timestamps):
    __tablename__ = 'card_positions'
    card_id: Mapped[int] = mapped_column(ForeignKey('player_cards.id'), primary_key=True)
    position: Mapped[str] = mapped_column(String(5), primary_key=True, index=True)
    priority: Mapped[int] = mapped_column()
    __table_args__ = (UniqueConstraint('card_id', 'priority', name='uq_card_position_order'),)


class PlayerStat(Base, Timestamps):
    __tablename__ = 'player_stats'
    card_id: Mapped[int] = mapped_column(ForeignKey('player_cards.id'), primary_key=True)
    key: Mapped[str] = mapped_column(String(32), primary_key=True)
    value: Mapped[int] = mapped_column()
    __table_args__ = (CheckConstraint('value BETWEEN 0 AND 160', name='ck_player_stat_range'),)


class PlayerTrait(Base, Timestamps):
    __tablename__ = 'player_traits'
    card_id: Mapped[int] = mapped_column(ForeignKey('player_cards.id'), primary_key=True)
    name: Mapped[str] = mapped_column(Unicode(70), primary_key=True)


class TeamColor(Base, Timestamps):
    __tablename__ = 'team_colors'
    id: Mapped[str] = mapped_column(String(60), primary_key=True)
    name: Mapped[str] = mapped_column(Unicode(100), unique=True)
    required: Mapped[int] = mapped_column()
    status: Mapped[str] = mapped_column(String(16))
    __table_args__ = (CheckConstraint('required BETWEEN 1 AND 11', name='ck_color_required'),)


class TeamColorMember(Base, Timestamps):
    __tablename__ = 'team_color_members'
    color_id: Mapped[str] = mapped_column(ForeignKey('team_colors.id'), primary_key=True)
    card_id: Mapped[int] = mapped_column(ForeignKey('player_cards.id'), primary_key=True, index=True)


class Formation(Base, Timestamps):
    __tablename__ = 'formations'
    id: Mapped[str] = mapped_column(String(12), primary_key=True)
    name: Mapped[str] = mapped_column(Unicode(60))
    description: Mapped[str] = mapped_column(Unicode(200))
    positions: Mapped[list['FormationPosition']] = relationship(
        order_by='FormationPosition.ordering', lazy='selectin'
    )


class FormationPosition(Base, Timestamps):
    __tablename__ = 'formation_positions'
    formation_id: Mapped[str] = mapped_column(ForeignKey('formations.id'), primary_key=True)
    id: Mapped[str] = mapped_column(String(8), primary_key=True)
    position: Mapped[str] = mapped_column(String(5))
    x: Mapped[int] = mapped_column()
    y: Mapped[int] = mapped_column()
    ordering: Mapped[int] = mapped_column()
    __table_args__ = (
        UniqueConstraint('formation_id', 'ordering', name='uq_formation_order'),
        CheckConstraint('x BETWEEN 0 AND 100 AND y BETWEEN 0 AND 100', name='ck_formation_coord'),
    )


class GameplayVersion(Base, Timestamps):
    __tablename__ = 'gameplay_versions'
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(Unicode(100))
    released_on: Mapped[date] = mapped_column(Date)
    salary_cap: Mapped[int] = mapped_column()
    source: Mapped[str] = mapped_column(Unicode(240))
    config: Mapped[dict] = mapped_column(JSON)
    __table_args__ = (CheckConstraint('salary_cap BETWEEN 1 AND 999', name='ck_gameplay_cap'),)


class Coach(Base, Timestamps):
    __tablename__ = 'coaches'
    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    name: Mapped[str] = mapped_column(Unicode(80))
    modes: Mapped[list] = mapped_column(JSON)
    styles: Mapped[list] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(16))
    source: Mapped[str] = mapped_column(Unicode(240))
    rationale: Mapped[str] = mapped_column(Unicode(240))


class SkillCoach(Base, Timestamps):
    __tablename__ = 'skill_coaches'
    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    name: Mapped[str] = mapped_column(Unicode(80))
    positions: Mapped[list] = mapped_column(JSON)
    modes: Mapped[list] = mapped_column(JSON)
    stats: Mapped[list] = mapped_column(JSON)
    rationale: Mapped[str] = mapped_column(Unicode(240))
    status: Mapped[str] = mapped_column(String(16))
    source: Mapped[str] = mapped_column(Unicode(240))


class Squad(Base, Timestamps):
    __tablename__ = 'squads'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    name: Mapped[str] = mapped_column(Unicode(80))
    formation_id: Mapped[str] = mapped_column(ForeignKey('formations.id'))
    color_id: Mapped[str | None] = mapped_column(ForeignKey('team_colors.id'))
    salary_cap: Mapped[int] = mapped_column()
    budget: Mapped[int | None] = mapped_column(BigInteger)
    revision: Mapped[int] = mapped_column(default=1)
    __mapper_args__ = {'version_id_col': revision, 'version_id_generator': False}
    members: Mapped[list['SquadPlayer']] = relationship(lazy='selectin', cascade='all, delete-orphan')
    tactics: Mapped[list['TeamTactics']] = relationship(lazy='selectin', cascade='all, delete-orphan')
    versions: Mapped[list['SquadVersion']] = relationship(cascade='all, delete-orphan')
    __table_args__ = (
        CheckConstraint('salary_cap BETWEEN 1 AND 999', name='ck_squad_cap'),
        CheckConstraint('budget IS NULL OR budget >= 0', name='ck_squad_budget'),
    )


class SquadPlayer(Base, Timestamps):
    __tablename__ = 'squad_players'
    squad_id: Mapped[int] = mapped_column(ForeignKey('squads.id'), primary_key=True)
    slot: Mapped[str] = mapped_column(String(12), primary_key=True)
    card_id: Mapped[int] = mapped_column(ForeignKey('player_cards.id'), index=True)
    upgrade: Mapped[int] = mapped_column(default=1)
    level: Mapped[int] = mapped_column(default=1)
    locked: Mapped[bool] = mapped_column(default=False)
    __table_args__ = (
        UniqueConstraint('squad_id', 'card_id', name='uq_squad_card'),
        CheckConstraint('upgrade BETWEEN 1 AND 13 AND level BETWEEN 1 AND 30', name='ck_squad_player_levels'),
    )


class SquadVersion(Base, Timestamps):
    __tablename__ = 'squad_versions'
    squad_id: Mapped[int] = mapped_column(ForeignKey('squads.id'), primary_key=True)
    revision: Mapped[int] = mapped_column(primary_key=True)
    snapshot: Mapped[dict] = mapped_column(JSON)


class TeamTactics(Base, Timestamps):
    __tablename__ = 'team_tactics'
    id: Mapped[int] = mapped_column(primary_key=True)
    squad_id: Mapped[int] = mapped_column(ForeignKey('squads.id'), index=True)
    mode: Mapped[str] = mapped_column(String(12))
    gameplay_id: Mapped[str] = mapped_column(ForeignKey('gameplay_versions.id'))
    coach_id: Mapped[str | None] = mapped_column(ForeignKey('coaches.id'))
    settings: Mapped[dict] = mapped_column(JSON)
    instructions: Mapped[list['IndividualTactics']] = relationship(lazy='selectin', cascade='all, delete-orphan')
    __table_args__ = (
        UniqueConstraint('squad_id', 'mode', name='uq_squad_mode_tactic'),
        CheckConstraint("mode IN ('manager','manual')", name='ck_tactic_mode'),
    )


class IndividualTactics(Base, Timestamps):
    __tablename__ = 'individual_tactics'
    tactic_id: Mapped[int] = mapped_column(ForeignKey('team_tactics.id'), primary_key=True)
    slot: Mapped[str] = mapped_column(String(8), primary_key=True)
    role: Mapped[str] = mapped_column(String(20))
    skills: Mapped[list['PlayerSkillCoach']] = relationship(lazy='selectin', cascade='all, delete-orphan')


class PlayerSkillCoach(Base, Timestamps):
    __tablename__ = 'player_skill_coaches'
    tactic_id: Mapped[int] = mapped_column(primary_key=True)
    slot: Mapped[str] = mapped_column(String(8), primary_key=True)
    skill_id: Mapped[str] = mapped_column(ForeignKey('skill_coaches.id'), primary_key=True)
    __table_args__ = (
        ForeignKeyConstraint(['tactic_id', 'slot'], ['individual_tactics.tactic_id', 'individual_tactics.slot']),
    )


class TacticalPreset(Base, Timestamps):
    __tablename__ = 'tactical_presets'
    id: Mapped[str] = mapped_column(String(30), primary_key=True)
    name: Mapped[str] = mapped_column(Unicode(80))
    description: Mapped[str] = mapped_column(Unicode(240))
    settings: Mapped[dict] = mapped_column(JSON)


class ScoringWeight(Base, Timestamps):
    __tablename__ = 'scoring_weights'
    mode: Mapped[str] = mapped_column(String(12), primary_key=True)
    position: Mapped[str] = mapped_column(String(5), primary_key=True)
    values: Mapped[dict] = mapped_column(JSON)


class Match(Base, Timestamps):
    __tablename__ = 'matches'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'))
    squad_id: Mapped[int | None] = mapped_column(ForeignKey('squads.id'))
    mode: Mapped[str] = mapped_column(String(12))
    played_on: Mapped[date] = mapped_column(Date)
    gameplay_id: Mapped[str] = mapped_column(ForeignKey('gameplay_versions.id'))
    formation_id: Mapped[str] = mapped_column(ForeignKey('formations.id'))
    tactic_version: Mapped[str] = mapped_column(Unicode(60))
    rank: Mapped[str] = mapped_column(Unicode(50))
    experiment: Mapped[str] = mapped_column(Unicode(70), default='')
    variant: Mapped[str | None] = mapped_column(String(1))
    goals_for: Mapped[int] = mapped_column()
    goals_against: Mapped[int] = mapped_column()
    note: Mapped[str] = mapped_column(UnicodeText, default='')
    stats: Mapped['MatchStat | None'] = relationship(lazy='joined', cascade='all, delete-orphan')
    __table_args__ = (
        Index('ix_match_user_date', 'user_id', 'played_on'),
        CheckConstraint('goals_for BETWEEN 0 AND 99 AND goals_against BETWEEN 0 AND 99', name='ck_match_goals'),
        CheckConstraint(
            "mode IN ('manager','manual') AND (variant IS NULL OR variant IN ('A','B'))",
            name='ck_match_mode_variant',
        ),
    )


class MatchStat(Base, Timestamps):
    __tablename__ = 'match_stats'
    match_id: Mapped[int] = mapped_column(ForeignKey('matches.id'), primary_key=True)
    shots: Mapped[int | None] = mapped_column()
    on_target: Mapped[int | None] = mapped_column()
    possession: Mapped[float | None] = mapped_column()
    pass_accuracy: Mapped[float | None] = mapped_column()
    scorers: Mapped[str] = mapped_column(Unicode(300), default='')
    defensive_errors: Mapped[str] = mapped_column(Unicode(500), default='')
    __table_args__ = (
        CheckConstraint('shots >= 0 AND on_target >= 0 AND on_target <= shots', name='ck_match_shots'),
        CheckConstraint(
            'possession BETWEEN 0 AND 100 AND pass_accuracy BETWEEN 0 AND 100', name='ck_match_percent'
        ),
    )


class MetaEntry(Base, Timestamps):
    __tablename__ = 'meta_entries'
    id: Mapped[int] = mapped_column(primary_key=True)
    gameplay_id: Mapped[str] = mapped_column(ForeignKey('gameplay_versions.id'))
    mode: Mapped[str] = mapped_column(String(12))
    formation_id: Mapped[str] = mapped_column(ForeignKey('formations.id'))
    observed_on: Mapped[date] = mapped_column(Date)
    source: Mapped[str] = mapped_column(Unicode(240))
    rank: Mapped[str] = mapped_column(Unicode(50))
    matches: Mapped[int] = mapped_column()
    usage_pct: Mapped[float] = mapped_column()
    status: Mapped[str] = mapped_column(String(16))
    note: Mapped[str] = mapped_column(Unicode(300), default='')
    __table_args__ = (
        Index('ix_meta_version_mode_date', 'gameplay_id', 'mode', 'observed_on'),
        CheckConstraint('matches > 0 AND usage_pct BETWEEN 0 AND 100', name='ck_meta_sample'),
        CheckConstraint("status IN ('demo','unverified','verified')", name='ck_meta_status'),
    )


class AIRecommendation(Base, Timestamps):
    __tablename__ = 'ai_recommendations'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    mode: Mapped[str] = mapped_column(String(12))
    question: Mapped[str] = mapped_column(Unicode(800))
    result: Mapped[dict] = mapped_column(JSON)


class OptimizationRun(Base, Timestamps):
    __tablename__ = 'optimization_runs'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    mode: Mapped[str] = mapped_column(String(12))
    input: Mapped[dict] = mapped_column(JSON)
    result: Mapped[dict] = mapped_column(JSON)


class CommunityPost(Base, Timestamps):
    __tablename__ = 'community_posts'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    title: Mapped[str] = mapped_column(Unicode(100))
    body: Mapped[str] = mapped_column(UnicodeText)
    squad_snapshot: Mapped[dict] = mapped_column(JSON)
    user: Mapped[User] = relationship(lazy='joined')


class Favorite(Base, Timestamps):
    __tablename__ = 'favorites'
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), primary_key=True)
    post_id: Mapped[int] = mapped_column(ForeignKey('community_posts.id'), primary_key=True, index=True)
