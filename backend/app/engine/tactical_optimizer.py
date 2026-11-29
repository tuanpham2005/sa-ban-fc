from app.engine.compatibility import ROLE_METRICS
from app.engine.player_scoring import mean_stats
from app.engine.squad_scoring import evaluate_squad
from app.engine.weights import POSITION_GROUPS
from app.providers.definitions import ROLE_OPTIONS
from app.schemas import Individual, Tactics


def suggested_staff(coaches, skills, mode, tactics, slot, card):
    matching = [coach for coach in coaches if mode in coach['modes'] and tactics.style in coach['styles']]
    staff = [skill for skill in skills if mode in skill['modes'] and slot['position'] in skill['positions']]
    role = tactics.individual.get(slot['id'], Individual()).role
    role_stats = set(ROLE_METRICS.get(role, ()))

    def relevance(skill):
        base = mean_stats(card, *skill['stats'])
        return len(role_stats.intersection(skill['stats'])) * 25 + (140 - base if base is not None else 0)

    return (matching[0] if matching else None), sorted(staff, key=relevance, reverse=True)[:3]


def build_instructions(formation, aligned, tactic, mode):
    slots = formation['positions']
    anchors = [slot['id'] for slot in slots if slot['position'] in {'CDM', 'CM'}]
    finishers = [slot['id'] for slot in slots if slot['position'] in {'ST', 'CF', 'RF', 'LF'}]
    result = {}
    for slot in slots:
        position = slot['position']
        group = POSITION_GROUPS[position]
        card = aligned[slot['id']]
        pace = mean_stats(card, 'speed', 'acceleration') or 0
        role = 'balanced'
        if group in {'keeper', 'central_defense'}:
            role = 'stay'
        elif group == 'fullback':
            role = 'overlap' if tactic.style == 'wide' and position in {'RB', 'RWB'} else 'stay'
        elif anchors and slot['id'] == anchors[0]:
            role = 'cover'
        elif group in {'anchor', 'midfield', 'creator'}:
            role = 'support'
        elif group in {'wide', 'wing'}:
            role = 'wide' if tactic.style == 'wide' or mode == 'manager' else 'tuck'
        elif group in {'striker', 'forward'}:
            role = (
                'target'
                if finishers and slot['id'] == finishers[0] and pace < 102 and tactic.style != 'counter'
                else 'run'
            )
        result[slot['id']] = Individual(role=role if role in ROLE_OPTIONS[group] else 'balanced')
    return result


def choose_tactics(
    formation, aligned, request, weights, presets, coaches, skills, color=None, meta=None, styles=None
):
    candidates = [('current', request.tactics.model_copy(update={'individual': {}, 'coach_id': None}))]
    candidates.extend(
        (preset['id'], Tactics(**preset['settings'])) for preset in presets if preset['id'] != 'custom'
    )
    if styles:
        candidates = [(key, tactic) for key, tactic in candidates if tactic.style in styles]
    alternatives = []
    for key, tactic in candidates:
        tactic = tactic.model_copy(
            update={'individual': build_instructions(formation, aligned, tactic, request.mode)}
        )
        score = evaluate_squad(
            formation,
            aligned,
            tactic,
            request.mode,
            weights,
            request.squad.salary_cap,
            request.squad.budget,
            color,
            meta,
        )
        alternatives.append((score['score'] or 0, key, tactic, score))
    _, key, tactic, score = max(alternatives, key=lambda item: item[0])
    per_slot = {}
    coach = None
    for slot in formation['positions']:
        card = aligned[slot['id']]
        coach, chosen = suggested_staff(coaches, skills, request.mode, tactic, slot, card)
        per_slot[slot['id']] = chosen
    tactic = tactic.model_copy(
        update={
            'coach_id': coach['id'] if coach else None,
            'individual': {
                slot: instruction.model_copy(update={'skills': [skill['id'] for skill in per_slot[slot]]})
                for slot, instruction in tactic.individual.items()
            },
        }
    )
    return dict(preset=key, tactics=tactic.model_dump(), analysis=score, coach=coach, skills=per_slot)
