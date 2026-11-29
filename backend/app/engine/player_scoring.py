from collections.abc import Mapping

import numpy as np

from app.engine.weights import POSITION_GROUPS, STATS

FEATURE_LABELS = {
    **STATS,
    'pace': 'Tốc độ và tăng tốc',
    'physical': 'Thể chất',
    'passing': 'Chuyền bóng',
    'weak_foot': 'Chân không thuận',
    'skill': 'Kỹ thuật',
    'traits': 'Chỉ số ẩn phù hợp',
}
NEAR = {
    frozenset(pair)
    for pair in [
        ('central_defense', 'anchor'),
        ('fullback', 'central_defense'),
        ('fullback', 'wide'),
        ('anchor', 'midfield'),
        ('midfield', 'creator'),
        ('midfield', 'wide'),
        ('creator', 'forward'),
        ('wide', 'wing'),
        ('wing', 'forward'),
        ('wing', 'striker'),
        ('forward', 'striker'),
    ]
}


def mean_stats(card: Mapping, *keys: str) -> float | None:
    values = [card['stats'][key] for key in keys if key in card['stats']]
    return float(np.mean(values)) if values else None


def normalized(card: Mapping, feature: str, position: str) -> float | None:
    partial_snapshot = card.get('published_on') or card.get('fifaaddict')
    if feature in {'weak_foot', 'skill'}:
        return card[feature] / 5
    if feature == 'traits':
        if partial_snapshot:
            return None
        relevant = (
            {'Chạy chỗ chủ động', 'Chọn vị trí chắc'} if position == 'ST' else {'Chọn vị trí chắc', 'Phối hợp gần'}
        )
        return float(bool(relevant.intersection(card['traits'])))
    groups = {
        'pace': ('speed', 'acceleration'),
        'physical': ('strength', 'balance'),
        'passing': ('short_pass', 'vision'),
    }
    keys = groups.get(feature, (feature,))
    if partial_snapshot and any(key not in card['stats'] for key in keys):
        return None
    value = mean_stats(card, *keys)
    return min(value / 140, 1) if value is not None else None


def position_fit(card: Mapping, position: str) -> tuple[str, int]:
    positions = card['positions']
    if positions and positions[0] == position:
        return 'primary', 0
    if position in positions:
        return 'secondary', 4
    if (position == 'GK') != ('GK' in positions):
        return 'incompatible', 100
    group = POSITION_GROUPS[position]
    groups = {POSITION_GROUPS[p] for p in positions}
    if group in groups or any(frozenset((group, candidate)) in NEAR for candidate in groups):
        return 'adjacent', 13
    return 'mismatch', 27


def score_player(card: Mapping, position: str, weights: Mapping[str, float]) -> dict:
    suitability, penalty = position_fit(card, position)
    present = [(key, weight, normalized(card, key, position)) for key, weight in weights.items()]
    available = [(key, weight, v) for key, weight, v in present if v is not None]
    coverage = sum(weight for _, weight, _ in available)
    if not coverage:
        return dict(score=None, fit=suitability, coverage=0, strengths=[], missing=list(weights))
    weighted_score = np.dot([weight for _, weight, _ in available], [v for _, _, v in available]) / coverage
    best = sorted(available, key=lambda part: part[1] * part[2], reverse=True)[:3]
    return dict(
        score=round(max(0, min(100, weighted_score * 100 - penalty)), 1),
        fit=suitability,
        coverage=round(coverage * 100),
        strengths=[FEATURE_LABELS[key] for key, _, _ in best],
        missing=[key for key, _, value in present if value is None],
    )
