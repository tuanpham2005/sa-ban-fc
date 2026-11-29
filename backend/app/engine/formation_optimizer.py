from collections import defaultdict

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp
from scipy.sparse import csc_matrix

from app.engine.player_scoring import score_player


def assign(formation, cards, mode, weights, salary_cap, budget=None, locks=(), color=None, preferred=()):
    slots = formation['positions']
    by_slot = {slot['id']: slot for slot in slots}
    if any(slot not in by_slot or by_slot[slot]['position'] != position for slot, _, position in locks):
        return None
    locked = {slot: card_id for slot, card_id, _ in locks}
    locked_cards = set(locked.values())
    if len({card['player_id'] for card in cards}) < 11:
        return None

    pairs = []
    choices = defaultdict(list)
    by_player = defaultdict(list)
    for slot in slots:
        for card in cards:
            if slot['id'] in locked and locked[slot['id']] != card['id']:
                continue
            if slot['id'] not in locked and card['id'] in locked_cards:
                continue
            if budget is not None and card['bp'] is None:
                continue
            result = score_player(card, slot['position'], weights[mode, slot['position']])
            if result['fit'] == 'incompatible' or result['score'] is None:
                continue
            choices[slot['id']].append(len(pairs))
            by_player[card['player_id']].append(len(pairs))
            pairs.append((slot['id'], card, result['score']))
    if any(not choices[slot['id']] for slot in slots):
        return None

    rows = []
    lower = []
    upper = []
    for indices in [*(choices[slot['id']] for slot in slots), *by_player.values()]:
        row = np.zeros(len(pairs))
        row[indices] = 1
        rows.append(row)
        lower.append(1 if len(rows) <= len(slots) else 0)
        upper.append(1)

    def constrain(values, minimum, maximum):
        rows.append(np.asarray(values, dtype=float))
        lower.append(minimum)
        upper.append(maximum)

    constrain([card['salary'] for _, card, _ in pairs], 0, salary_cap)
    if budget is not None:
        scale = max(1, budget / 100_000)
        constrain([card['bp'] / scale for _, card, _ in pairs], 0, budget / scale)
    if color:
        constrain([color['id'] in card['team_colors'] for _, card, _ in pairs], color['required'], 11)

    preferred = set(preferred)
    result = milp(
        c=np.array([-score - (0.04 if card['id'] in preferred else 0) for _, card, score in pairs]),
        integrality=np.ones(len(pairs)),
        bounds=Bounds(0, 1),
        constraints=LinearConstraint(csc_matrix(np.vstack(rows)), lower, upper),
        options={'time_limit': 0.65, 'mip_rel_gap': 0.002},
    )
    if result.x is None:
        return None
    selected = {slot: card for (slot, card, _), value in zip(pairs, result.x, strict=True) if value >= 0.99}
    roster = list(selected.values())
    if (
        len(selected) != 11
        or len({card['player_id'] for card in roster}) != 11
        or sum(card['salary'] for card in roster) > salary_cap
        or (budget is not None and sum(card['bp'] for card in roster) > budget)
        or (color and sum(color['id'] in card['team_colors'] for card in roster) < color['required'])
        or any(slot not in selected or selected[slot]['id'] != card_id for slot, card_id in locked.items())
    ):
        return None
    return selected
