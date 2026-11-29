from statistics import mean

from app.engine.player_scoring import mean_stats

STYLE_METRICS = {
    'possession': ('short_pass', 'vision', 'ball_control'),
    'counter': ('speed', 'acceleration', 'vision'),
    'wide': ('crossing', 'speed', 'heading'),
    'direct': ('long_pass', 'strength', 'positioning'),
    'defensive': ('interceptions', 'marking', 'reactions'),
    'high-press': ('stamina', 'acceleration', 'reactions'),
    'balanced': ('short_pass', 'positioning', 'stamina'),
}
ROLE_METRICS = {
    'stay': ('positioning', 'reactions'),
    'overlap': ('stamina', 'crossing'),
    'press': ('stamina', 'acceleration'),
    'run': ('positioning', 'acceleration'),
    'target': ('strength', 'ball_control'),
    'wide': ('crossing', 'speed'),
    'tuck': ('dribbling', 'finishing'),
    'support': ('short_pass', 'vision'),
    'cover': ('interceptions', 'marking'),
    'free': ('vision', 'dribbling'),
}


def score_metrics(cards: list, keys: tuple) -> float | None:
    values = [value for card in cards if (value := mean_stats(card, *keys)) is not None]
    return min(100.0, mean(values) / 1.4) if values else None


def tactical_compatibility(formation, assigned, tactics, warnings, mode):
    field_players = [card for card in assigned.values() if 'GK' not in card['positions']]
    base = score_metrics(field_players, STYLE_METRICS[tactics.style])
    if base is None:
        return None
    role_scores = []
    for slot in formation['positions']:
        instruction = tactics.individual.get(slot['id'])
        card = assigned.get(slot['id'])
        if card and instruction and instruction.role in ROLE_METRICS:
            value = score_metrics([card], ROLE_METRICS[instruction.role])
            if value is not None:
                role_scores.append(value)
    combined = 0.75 * base + 0.25 * mean(role_scores) if role_scores else base
    penalty = sum(
        7 if warning['severity'] == 'high' else 3 if warning['severity'] == 'warning' else 0
        for warning in warnings
    )
    if mode == 'manager' and tactics.transition > 85 and tactics.defense == 'constant':
        penalty += 3
    return max(0, combined - penalty)


def line_synergy(formation, assigned):
    neighbors = []
    occupied = [slot for slot in formation['positions'] if slot['id'] in assigned and slot['position'] != 'GK']
    for idx, first in enumerate(occupied):
        for second in occupied[idx + 1 :]:
            distance = abs(first['x'] - second['x']) + abs(first['y'] - second['y'])
            if distance > 53:
                continue
            score = score_metrics(
                [assigned[first['id']], assigned[second['id']]], ('short_pass', 'reactions', 'ball_control')
            )
            if score is not None:
                neighbors.append(score)
    return mean(neighbors) if neighbors else None
