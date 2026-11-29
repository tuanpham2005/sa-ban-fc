import json
import unicodedata
from datetime import date
from pathlib import Path
from random import Random

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import ROOT
from app.engine.weights import MODES, POSITION_GROUPS, STATS, default_weights
from app.models import (
    CardPosition,
    CardSeason,
    Club,
    Coach,
    Formation,
    FormationPosition,
    GameplayVersion,
    Nationality,
    Player,
    PlayerCard,
    PlayerStat,
    PlayerTrait,
    Role,
    ScoringWeight,
    SkillCoach,
    TacticalPreset,
    TeamColor,
    TeamColorMember,
)
from app.providers.definitions import (
    COACHES,
    DEMO_SOURCE,
    FORMATION_LABELS,
    FORMATION_ROWS,
    GAME_CONFIG,
    GAMEPLAY_DATE,
    GAMEPLAY_ID,
    GAMEPLAY_SOURCE,
    PRESETS,
    SKILLS,
    formation_positions,
)
from app.schemas import Tactics

CLUBS = {'iberia': 'Iberia FC', 'atlantique': 'Atlantique FC', 'han-river': 'Sông Hàn FC'}
COUNTRIES = {'ESP': 'Tây Ban Nha', 'FRA': 'Pháp', 'VNM': 'Việt Nam', 'BRA': 'Brazil', 'JPN': 'Nhật Bản'}
ATTACK = {'finishing', 'shot_power', 'long_shots', 'positioning', 'heading'}
DEFENSE = {'interceptions', 'marking', 'tackle', 'strength', 'heading'}
PASS = {'short_pass', 'long_pass', 'vision', 'ball_control'}
PACE = {'speed', 'acceleration', 'dribbling', 'balance', 'crossing', 'stamina'}
KEEPER = {key for key in STATS if key.startswith('gk_')}
BOOSTS = {
    'keeper': KEEPER | {'reactions'},
    'central_defense': DEFENSE | {'reactions'},
    'fullback': DEFENSE | PACE,
    'anchor': DEFENSE | PASS | {'stamina'},
    'midfield': PASS | {'stamina', 'reactions'},
    'creator': PASS | {'dribbling', 'positioning', 'long_shots'},
    'wide': PACE | PASS,
    'wing': PACE | {'finishing', 'positioning'},
    'forward': ATTACK | PASS,
    'striker': ATTACK | {'reactions', 'ball_control'},
}


def search_key(text: str) -> str:
    return ''.join(
        char
        for char in unicodedata.normalize('NFD', text.casefold().replace('đ', 'd'))
        if not unicodedata.combining(char)
    ).strip()


def seed_catalog(db: Session, demo: bool) -> None:
    for name in ('member', 'admin'):
        if not db.get(Role, name):
            db.add(Role(name=name))
    version = db.get(GameplayVersion, GAMEPLAY_ID)
    if not version:
        db.add(
            GameplayVersion(
                id=GAMEPLAY_ID,
                name='FC Online VN · 04/11/2026',
                released_on=GAMEPLAY_DATE,
                salary_cap=310,
                source=GAMEPLAY_SOURCE,
                config=GAME_CONFIG,
            )
        )
    elif 'selectors' not in version.config:
        version.config = {**version.config, 'selectors': GAME_CONFIG['selectors']}
    for code in FORMATION_ROWS:
        if not db.get(Formation, code):
            db.add(
                Formation(
                    id=code,
                    name=code,
                    description=FORMATION_LABELS[code],
                    positions=[FormationPosition(**row) for row in formation_positions(code)],
                )
            )
    for (mode, position), weights in default_weights().items():
        if not db.get(ScoringWeight, (mode, position)):
            db.add(ScoringWeight(mode=mode, position=position, values=weights))
    for code, name, description, settings in PRESETS:
        if not db.get(TacticalPreset, code):
            db.add(
                TacticalPreset(
                    id=code, name=name, description=description, settings=Tactics(**settings).model_dump()
                )
            )
    if demo:
        seed_demo_cards(db, ROOT / 'database' / 'seeds' / 'demo_players.json')
        for code, name, modes, styles, reason in COACHES:
            if not db.get(Coach, code):
                db.add(
                    Coach(
                        id=code,
                        name=name,
                        modes=modes,
                        styles=styles,
                        status='demo',
                        source=DEMO_SOURCE,
                        rationale=reason,
                    )
                )
        for code, name, groups, stats, reason in SKILLS:
            if not db.get(SkillCoach, code):
                positions = [position for position, group in POSITION_GROUPS.items() if group in groups]
                db.add(
                    SkillCoach(
                        id=code,
                        name=name,
                        positions=positions,
                        modes=list(MODES),
                        stats=stats,
                        status='demo',
                        source=DEMO_SOURCE,
                        rationale=reason,
                    )
                )
    seeds = ROOT / 'database' / 'seeds'
    seed_card_snapshots(db, seeds / 'garena_vn_cards.json', status='verified')
    seed_card_snapshots(db, seeds / 'fifaaddict_vn_cards.json', status='unverified')
    db.commit()


def seed_card_snapshots(db: Session, path: Path, *, status: str) -> None:
    data = json.loads(path.read_text(encoding='utf-8'))
    for code, name in data['countries'].items():
        if db.get(Nationality, code) is None:
            db.add(Nationality(code=code, name=name))
    for code, name in data['clubs'].items():
        if db.get(Club, code) is None:
            db.add(Club(id=code, name=name))
    for season in data['seasons']:
        code = season['code']
        if db.get(CardSeason, code) is None:
            db.add(CardSeason(code=code, name=season['name']))
        published_on = date.fromisoformat(season['published_on']) if season.get('published_on') else None
        for entry in season['cards']:
            profile = entry['player']
            search_name = search_key(profile['name'])
            player = db.scalar(
                select(Player).where(
                    Player.search_name == search_name, Player.nationality_code == profile['nationality_code']
                )
            )
            if player is None:
                player = Player(search_name=search_name, **profile)
                db.add(player)
                db.flush()
            if db.scalar(
                select(PlayerCard.id).where(PlayerCard.player_id == player.id, PlayerCard.season_code == code)
            ):
                continue
            stats = entry['stats']
            positions = entry['positions']
            if set(stats) - STATS.keys() or set(positions) - POSITION_GROUPS.keys() or not positions:
                raise ValueError(f'Unknown stat or position in the publication for {player.name}, {code}.')
            db.add(
                PlayerCard(
                    player_id=player.id,
                    season_code=code,
                    ovr=entry['ovr'],
                    salary=entry['salary'],
                    status=status,
                    source=entry['source'],
                    published_on=published_on,
                    positions=[
                        CardPosition(position=position, priority=i) for i, position in enumerate(positions)
                    ],
                    stats=[PlayerStat(key=key, value=value) for key, value in stats.items()],
                    traits=[PlayerTrait(name=name) for name in entry.get('traits', [])],
                )
            )


def seed_demo_cards(db: Session, path: Path) -> None:
    if db.scalar(select(PlayerCard.id).where(PlayerCard.status == 'demo').limit(1)):
        return
    seeds = json.loads(path.read_text(encoding='utf-8'))
    for key, name in CLUBS.items():
        if not db.get(Club, key):
            db.add(Club(id=key, name=name))
        if not db.get(TeamColor, key):
            db.add(TeamColor(id=key, name=name, required=8, status='demo'))
    for key, name in COUNTRIES.items():
        if not db.get(Nationality, key):
            db.add(Nationality(code=key, name=name))
    for key, name in [('DEMO-26', 'Mùa mẫu 26'), ('DEMO-X', 'Mùa mẫu X')]:
        if not db.get(CardSeason, key):
            db.add(CardSeason(code=key, name=name))
    db.flush()
    for index, (name, nationality, club, positions, ovr, salary, foot) in enumerate(seeds):
        rng = Random(47 + index)
        group = POSITION_GROUPS[positions[0]]
        height = rng.randint(185, 199) if group == 'keeper' else rng.randint(166, 193)
        player = Player(
            name=name,
            search_name=search_key(name),
            nationality_code=nationality,
            club_id=club,
            height_cm=height,
            weight_kg=rng.randint(62, 89),
            body='Cân đối' if index % 2 else 'Gọn',
            foot=foot,
            weak_foot=rng.randint(3, 5),
            skill=rng.randint(3, 5) if group != 'keeper' else 1,
        )
        db.add(player)
        db.flush()
        seasons = [('DEMO-26', 0)] + ([('DEMO-X', 3)] if index in {2, 8, 10, 18, 21} else [])
        for season, bonus in seasons:
            stats = []
            for key in STATS:
                penalty = 6 if key in BOOSTS[group] else 23
                if (key in KEEPER) != (group == 'keeper'):
                    penalty += 37
                stats.append(PlayerStat(key=key, value=max(10, ovr + bonus - penalty + rng.randint(-10, 13))))
            traits = (
                ['Chạy chỗ chủ động']
                if group in {'striker', 'forward'}
                else ['Chọn vị trí chắc']
                if group in {'keeper', 'central_defense', 'anchor'}
                else ['Phối hợp gần']
            )
            db.add(
                PlayerCard(
                    player_id=player.id,
                    season_code=season,
                    ovr=ovr + bonus,
                    salary=salary + bonus,
                    bp=(ovr - 98 + bonus * 3) * 4_200_000_000 + index * 27_000_000,
                    attack_work=2 + (group in {'striker', 'wing', 'creator'}),
                    defense_work=2 + (group in {'central_defense', 'anchor', 'fullback'}),
                    status='demo',
                    source=DEMO_SOURCE,
                    positions=[
                        CardPosition(position=position, priority=priority)
                        for priority, position in enumerate(positions)
                    ],
                    stats=stats,
                    traits=[PlayerTrait(name=trait) for trait in traits],
                    colors=[TeamColorMember(color_id=club)],
                )
            )
