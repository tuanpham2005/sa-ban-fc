from statistics import mean

from app.engine.compatibility import line_synergy, score_metrics, tactical_compatibility
from app.engine.conflict_detector import detect_conflicts
from app.engine.player_scoring import score_player

COMPONENT_WEIGHTS = dict(
    player_quality=0.30,
    tactical_compatibility=0.20,
    team_balance=0.20,
    player_synergy=0.15,
    meta_compatibility=0.10,
    team_color=0.05,
)


def aggregate(components):
    included = [
        (components[key], weight) for key, weight in COMPONENT_WEIGHTS.items() if components.get(key) is not None
    ]
    total = sum(weight for _, weight in included)
    return round(sum(value * weight for value, weight in included) / total, 1) if total else None


def evaluate_squad(formation, assigned, tactics, mode, weights, salary_cap, budget=None, color=None, meta=None):
    occupied = [slot for slot in formation['positions'] if slot['id'] in assigned]
    cards = [assigned[slot['id']] for slot in occupied]
    slot_scores = {
        slot['id']: score_player(assigned[slot['id']], slot['position'], weights[mode, slot['position']])
        for slot in occupied
    }
    numeric_scores = [score['score'] for score in slot_scores.values() if score['score'] is not None]
    warnings = detect_conflicts(formation, assigned, tactics, mode)
    if any(
        (assigned[slot].get('published_on') or assigned[slot].get('fifaaddict')) and score['coverage'] < 100
        for slot, score in slot_scores.items()
    ):
        warnings.append(
            dict(
                code='published-coverage',
                severity='info',
                title='Một số thẻ thiếu chỉ số thành phần',
                cause='Danh mục mới có một phần chỉ số từ nguồn của từng thẻ.',
                remedy='Xem độ phủ ở từng vị trí trước khi so sánh điểm chiến thuật.',
            )
        )
    salary = sum(card['salary'] for card in cards)
    missing_prices = sum(card['bp'] is None for card in cards)
    bp = sum(card['bp'] for card in cards if card['bp'] is not None)
    eligible = sum(color['id'] in card['team_colors'] for card in cards) if color else None
    if salary > salary_cap:
        warnings.append(
            dict(
                code='salary',
                severity='high',
                title='Vượt giới hạn lương',
                cause=f'{salary}/{salary_cap} lương.',
                remedy='Đổi một thẻ hoặc giảm lương ở vị trí ít tác động.',
            )
        )
    if budget is not None and (bp > budget or missing_prices):
        warnings.append(
            dict(
                code='budget',
                severity='high',
                title='Không xác nhận được ngân sách',
                cause='Giá đã biết vượt ngân sách hoặc còn thẻ thiếu giá.',
                remedy='Bổ sung giá hoặc chọn thẻ có mức BP thấp hơn.',
            )
        )
    if color and eligible < color['required']:
        warnings.append(
            dict(
                code='color',
                severity='info',
                title='Chưa đủ cầu thủ Team Color',
                cause=f'{eligible}/{color["required"]} cầu thủ đủ điều kiện theo dữ liệu nguồn.',
                remedy='Thay một vị trí bằng thẻ thuộc Team Color đã chọn.',
            )
        )
    if any(score['fit'] in {'mismatch', 'incompatible'} for score in slot_scores.values()):
        warnings.append(
            dict(
                code='positions',
                severity='high',
                title='Có cầu thủ sai vị trí',
                cause='Một số thẻ đang đá ngoài các nhóm vị trí phù hợp.',
                remedy='Kiểm tra điểm vị trí hoặc chạy đề xuất sơ đồ.',
            )
        )

    outfield = [card for card in cards if 'GK' not in card['positions']]
    attack = score_metrics(outfield, ('finishing', 'positioning', 'dribbling'))
    defense = score_metrics(outfield, ('marking', 'tackle', 'interceptions'))
    control = score_metrics(outfield, ('short_pass', 'vision', 'ball_control'))
    axes = [value for value in (attack, defense, control) if value is not None]
    balance = max(0, 100 - (max(axes) - min(axes)) * 1.8 - (11 - len(occupied)) * 6) if axes else None
    components = dict(
        player_quality=sum(numeric_scores) / 11 if numeric_scores else None,
        tactical_compatibility=tactical_compatibility(formation, assigned, tactics, warnings, mode),
        team_balance=balance,
        player_synergy=line_synergy(formation, assigned),
        meta_compatibility=meta,
        team_color=min(100, eligible * 100 / color['required']) if color else None,
    )
    return dict(
        mode=mode,
        score=aggregate(components),
        components={key: round(value, 1) if value is not None else None for key, value in components.items()},
        slot_scores=slot_scores,
        conflicts=warnings,
        starters=len(cards),
        salary=salary,
        salary_cap=salary_cap,
        bp=None if missing_prices or not cards else bp,
        known_bp=bp,
        missing_prices=missing_prices,
        avg_ovr=round(mean(card['ovr'] for card in cards), 1) if cards else None,
        axes={
            key: round(value, 1) if value is not None else None
            for key, value in dict(attack=attack, defense=defense, control=control, balance=balance).items()
        },
        team_color=dict(name=color['name'], eligible=eligible, required=color['required'], status=color['status'])
        if color
        else None,
        data_status='demo'
        if any(card['status'] == 'demo' for card in cards)
        else 'unverified'
        if any(card['status'] == 'unverified' for card in cards)
        else 'verified'
        if cards
        else 'empty',
    )
