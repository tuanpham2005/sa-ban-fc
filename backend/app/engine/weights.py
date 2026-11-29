MODES = ('manager', 'manual')

STATS = {
    'speed': 'Tốc độ',
    'acceleration': 'Tăng tốc',
    'finishing': 'Dứt điểm',
    'shot_power': 'Lực sút',
    'long_shots': 'Sút xa',
    'positioning': 'Chọn vị trí',
    'short_pass': 'Chuyền ngắn',
    'long_pass': 'Chuyền dài',
    'vision': 'Tầm nhìn',
    'crossing': 'Tạt bóng',
    'dribbling': 'Rê bóng',
    'ball_control': 'Giữ bóng',
    'balance': 'Thăng bằng',
    'reactions': 'Phản ứng',
    'interceptions': 'Cắt bóng',
    'marking': 'Kèm người',
    'tackle': 'Tranh bóng',
    'strength': 'Sức mạnh',
    'stamina': 'Thể lực',
    'heading': 'Đánh đầu',
    'gk_diving': 'Đổ người',
    'gk_reflexes': 'Phản xạ thủ môn',
    'gk_handling': 'Bắt bóng',
    'gk_positioning': 'Chọn vị trí thủ môn',
    'gk_kicking': 'Phát bóng',
}
FEATURES = {*STATS, 'pace', 'physical', 'passing', 'weak_foot', 'skill', 'traits'}

# Application hypotheses. Every row is explicitly normalized and can be overridden in the database.
POSITION_GROUPS = {
    'GK': 'keeper',
    'CB': 'central_defense',
    'LB': 'fullback',
    'RB': 'fullback',
    'LWB': 'fullback',
    'RWB': 'fullback',
    'CDM': 'anchor',
    'CM': 'midfield',
    'CAM': 'creator',
    'LM': 'wide',
    'RM': 'wide',
    'LW': 'wing',
    'RW': 'wing',
    'CF': 'forward',
    'LF': 'forward',
    'RF': 'forward',
    'ST': 'striker',
}

PROFILES = {
    'manager': {
        'keeper': dict(gk_positioning=30, gk_reflexes=25, gk_handling=20, gk_diving=15, reactions=10),
        'central_defense': dict(
            marking=25, interceptions=20, tackle=15, reactions=15, strength=10, pace=10, heading=5
        ),
        'fullback': dict(
            interceptions=20, marking=15, stamina=20, pace=15, reactions=10, crossing=10, short_pass=10
        ),
        'anchor': dict(
            interceptions=25, reactions=15, stamina=15, marking=15, short_pass=15, strength=10, tackle=5
        ),
        'midfield': dict(
            short_pass=20, reactions=15, positioning=15, stamina=15, vision=15, interceptions=10, ball_control=10
        ),
        'creator': dict(positioning=20, short_pass=20, vision=20, reactions=15, ball_control=15, finishing=10),
        'wide': dict(stamina=20, pace=20, crossing=15, positioning=15, reactions=10, short_pass=10, dribbling=10),
        'wing': dict(
            positioning=20, pace=20, finishing=15, reactions=15, crossing=10, ball_control=10, stamina=10
        ),
        'forward': dict(
            positioning=25, finishing=20, short_pass=15, reactions=15, pace=10, ball_control=10, weak_foot=5
        ),
        'striker': dict(
            finishing=25, positioning=25, reactions=15, pace=10, physical=10, passing=5, weak_foot=5, traits=5
        ),
    },
    'manual': {
        'keeper': dict(gk_reflexes=30, gk_diving=25, gk_handling=20, gk_positioning=15, gk_kicking=10),
        'central_defense': dict(pace=25, tackle=20, strength=15, interceptions=15, marking=15, heading=10),
        'fullback': dict(
            pace=25, tackle=15, stamina=15, crossing=15, interceptions=10, dribbling=10, short_pass=10
        ),
        'anchor': dict(tackle=20, interceptions=20, long_pass=15, strength=15, pace=10, short_pass=10, stamina=10),
        'midfield': dict(
            short_pass=20, long_pass=10, dribbling=15, vision=15, stamina=15, long_shots=10, interceptions=15
        ),
        'creator': dict(
            vision=20, short_pass=20, dribbling=20, long_shots=15, ball_control=10, weak_foot=10, skill=5
        ),
        'wide': dict(pace=25, dribbling=20, crossing=15, stamina=15, short_pass=10, skill=10, weak_foot=5),
        'wing': dict(pace=25, dribbling=25, finishing=15, crossing=10, weak_foot=10, skill=10, long_shots=5),
        'forward': dict(finishing=20, dribbling=20, pace=15, short_pass=15, long_shots=10, weak_foot=10, skill=10),
        'striker': dict(
            finishing=25, pace=20, dribbling=15, long_shots=10, positioning=10, physical=5, weak_foot=10, skill=5
        ),
    },
}


def default_weights() -> dict:
    return {
        (mode, position): {key: weight / 100 for key, weight in PROFILES[mode][group].items()}
        for mode in MODES
        for position, group in POSITION_GROUPS.items()
    }
