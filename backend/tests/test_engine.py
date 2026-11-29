import pytest

from app.engine.conflict_detector import detect_conflicts
from app.engine.player_scoring import score_player
from app.engine.squad_scoring import aggregate
from app.engine.weights import MODES, POSITION_GROUPS, default_weights
from app.providers.definitions import FORMATION_ROWS, formation_positions
from app.schemas import Individual, Tactics


def sample_card():
    return {
        'positions': ['ST', 'CF'],
        'skill': 4,
        'weak_foot': 4,
        'traits': ['Chạy chỗ chủ động'],
        'stats': {
            'finishing': 125,
            'positioning': 140,
            'reactions': 142,
            'speed': 80,
            'acceleration': 85,
            'strength': 101,
            'balance': 105,
            'short_pass': 95,
            'vision': 108,
            'dribbling': 89,
            'long_shots': 70,
        },
    }


def test_separate_mode_weights_and_all_positions():
    weights = default_weights()
    assert set(weights) == {(mode, position) for mode in MODES for position in POSITION_GROUPS}
    assert all(sum(group.values()) == pytest.approx(1) for group in weights.values())
    assert weights['manager', 'ST']['positioning'] == 0.25
    assert weights['manual', 'ST']['positioning'] == 0.10
    manager, manual = [score_player(sample_card(), 'ST', weights[mode, 'ST'])['score'] for mode in MODES]
    assert manager > manual > 0


def test_position_penalty_and_missing_coverage():
    card = sample_card()
    weights = {'finishing': 0.5, 'gk_handling': 0.5}
    result = score_player(card, 'ST', weights)
    assert result['coverage'] == 50
    assert result['missing'] == ['gk_handling']
    assert result['score'] == pytest.approx(89.3)
    assert score_player(card, 'CF', weights)['score'] == pytest.approx(85.3)
    assert score_player(card, 'GK', weights)['score'] == 0


def test_meta_and_color_missing_are_renormalized():
    base = dict(
        player_quality=80,
        tactical_compatibility=70,
        team_balance=90,
        player_synergy=60,
        meta_compatibility=None,
        team_color=None,
    )
    assert aggregate(base) == pytest.approx(76.5)
    assert aggregate({**base, 'meta_compatibility': 0}) < aggregate(base)
    assert aggregate({}) is None


def test_each_formation_has_unique_valid_positions():
    assert len(FORMATION_ROWS) == 14
    for name in FORMATION_ROWS:
        slots = formation_positions(name)
        assert len(slots) == len({slot['id'] for slot in slots}) == 11
        assert sum(slot['position'] == 'GK' for slot in slots) == 1


def test_conflicts_return_reasons_and_remedies():
    slots = formation_positions('4-2-3-1')
    assigned = {slot['id']: {'stats': {'speed': 85, 'acceleration': 87, 'stamina': 90}} for slot in slots}
    roles = {slot['id']: Individual(role='overlap') for slot in slots if slot['position'] in {'LB', 'RB'}}
    tactics = Tactics(depth=80, pressing=90, players_in_box=9, individual=roles)
    issues = detect_conflicts({'positions': slots}, assigned, tactics, 'manager')
    assert {'two-overlaps', 'slow-high-line', 'stamina', 'box-commitment'} <= {issue['code'] for issue in issues}
    assert all(issue['cause'] and issue['remedy'] and issue['severity'] for issue in issues)
