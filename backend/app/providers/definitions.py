from datetime import date

GAMEPLAY_ID = 'vn-2026-11'
GAMEPLAY_DATE = date(2026, 11, 4)
GAMEPLAY_SOURCE = 'https://fconline.garena.vn/ban-tin-cap-nhat-04-11-2026/'
TACTIC_SOURCE = 'https://fconline.garena.vn/gameplay-moi-12th/'
ROLE_SOURCE = 'https://fconline.garena.vn/nam-ro-dieu-chinh-chien-thuat-trong-fc-online/'
MANAGER_SOURCE = 'https://fconline.garena.vn/big-update-gioi-thieu-che-do-gia-lap-manager-mode/'
DEMO_SOURCE = 'Dữ liệu giả lập do FC Tactics AI tạo để minh họa.'

FORMATION_ROWS = {
    '4-2-3-1': [['LB', 'CB', 'CB', 'RB'], ['CDM', 'CDM'], ['LM', 'CAM', 'RM'], ['ST']],
    '4-2-1-3': [['LB', 'CB', 'CB', 'RB'], ['CDM', 'CDM'], ['CAM'], ['LW', 'ST', 'RW']],
    '4-3-3': [['LB', 'CB', 'CB', 'RB'], ['CM', 'CM', 'CM'], ['LW', 'ST', 'RW']],
    '4-1-2-3': [['LB', 'CB', 'CB', 'RB'], ['CDM'], ['CM', 'CM'], ['LW', 'ST', 'RW']],
    '4-2-2-2': [['LB', 'CB', 'CB', 'RB'], ['CDM', 'CDM'], ['CAM', 'CAM'], ['ST', 'ST']],
    '4-4-2': [['LB', 'CB', 'CB', 'RB'], ['LM', 'CM', 'CM', 'RM'], ['ST', 'ST']],
    '4-1-2-1-2': [['LB', 'CB', 'CB', 'RB'], ['CDM'], ['CM', 'CM'], ['CAM'], ['ST', 'ST']],
    '4-2-1-1-2': [['LB', 'CB', 'CB', 'RB'], ['CDM', 'CDM'], ['CM'], ['CAM'], ['ST', 'ST']],
    '4-3-1-2': [['LB', 'CB', 'CB', 'RB'], ['CM', 'CM', 'CM'], ['CAM'], ['ST', 'ST']],
    '3-4-3': [['CB', 'CB', 'CB'], ['LM', 'CM', 'CM', 'RM'], ['LW', 'ST', 'RW']],
    '3-5-2': [['CB', 'CB', 'CB'], ['LWB', 'CDM', 'CAM', 'CM', 'RWB'], ['ST', 'ST']],
    '5-2-3': [['LWB', 'CB', 'CB', 'CB', 'RWB'], ['CM', 'CM'], ['LW', 'ST', 'RW']],
    '5-3-2': [['LWB', 'CB', 'CB', 'CB', 'RWB'], ['CM', 'CDM', 'CM'], ['ST', 'ST']],
    '5-4-1': [['LWB', 'CB', 'CB', 'CB', 'RWB'], ['LM', 'CM', 'CM', 'RM'], ['ST']],
}

FORMATION_LABELS = {
    '4-2-3-1': 'Hai trụ bảo vệ trung lộ, hộ công kết nối tiền đạo.',
    '4-2-1-3': 'Hai trụ yểm trợ bộ ba tấn công đứng rộng.',
    '4-3-3': 'Ba tiền vệ chia nhau triển khai bóng, hai biên kéo giãn.',
    '4-1-2-3': 'Một trụ sau hai tiền vệ trung tâm và ba mũi công.',
    '4-2-2-2': 'Hai tiền đạo, hai hộ công và hai trụ.',
    '4-4-2': 'Hai tuyến bốn người với hai tiền đạo phía trước.',
    '4-1-2-1-2': 'Hàng tiền vệ kim cương, chiều rộng đến từ hậu vệ.',
    '4-2-1-1-2': 'Các lớp tiền vệ so le, hỗ trợ hai tiền đạo.',
    '4-3-1-2': 'Ba tiền vệ trung tâm và một người làm bóng phía sau hai ST.',
    '3-4-3': 'Ba trung vệ và ba mũi công. Cần tiền vệ biên chịu di chuyển.',
    '3-5-2': 'Ba trung vệ, hai cầu thủ chạy biên và hai tiền đạo.',
    '5-2-3': 'Năm hậu vệ bảo vệ phía sau bộ ba tấn công.',
    '5-3-2': 'Ba tiền vệ che chắn hai tiền đạo và hàng thủ năm người.',
    '5-4-1': 'Hai tuyến phòng ngự dày, ưu tiên bảo vệ vòng cấm.',
}


def formation_positions(code: str) -> list[dict]:
    rows = FORMATION_ROWS[code]
    positions = [dict(id='gk', position='GK', x=50, y=91, ordering=0)]
    for depth, row in enumerate(rows):
        y = round(75 - 61 * depth / (len(rows) - 1))
        spread = 72 if any(position in {'LB', 'LWB', 'LM', 'LW'} for position in row) else 56
        for offset, position in enumerate(row):
            x = 50 if len(row) == 1 else round(50 - spread / 2 + spread * offset / (len(row) - 1))
            if position in {'LWB', 'RWB'}:
                line_y = y - 10
            else:
                line_y = y
            positions.append(
                dict(id=f'{depth}-{offset}', position=position, x=x, y=line_y, ordering=len(positions))
            )
    return positions


ROLE_LABELS = {
    'balanced': 'Cân bằng',
    'stay': 'Giữ vị trí',
    'overlap': 'Chồng cánh',
    'press': 'Áp sát',
    'run': 'Chạy chỗ',
    'target': 'Làm tường',
    'wide': 'Bám biên',
    'tuck': 'Bó vào trong',
    'support': 'Hỗ trợ triển khai',
    'cover': 'Bọc lót',
    'free': 'Di chuyển tự do',
}

ROLE_OPTIONS = {
    'keeper': ['balanced', 'stay'],
    'central_defense': ['balanced', 'stay', 'cover', 'press'],
    'fullback': ['balanced', 'stay', 'overlap', 'wide', 'cover'],
    'anchor': ['balanced', 'stay', 'cover', 'support', 'press'],
    'midfield': ['balanced', 'stay', 'cover', 'support', 'press', 'run'],
    'creator': ['balanced', 'support', 'press', 'run', 'free'],
    'wide': ['balanced', 'stay', 'wide', 'tuck', 'support', 'press'],
    'wing': ['balanced', 'wide', 'tuck', 'run', 'press', 'free'],
    'striker': ['balanced', 'target', 'run', 'press', 'support'],
    'forward': ['balanced', 'target', 'run', 'press', 'support', 'free'],
}

PRESETS = [
    ('balanced', 'Cân bằng', 'Cự ly trung bình và nhiều hướng chuyền.', {}),
    (
        'tiki-taka',
        'Tiki-Taka',
        'Chuyền ngắn và kéo đồng đội lại gần.',
        {'style': 'possession', 'build_up': 'short', 'chance_creation': 'short', 'attack_width': 43},
    ),
    (
        'gegenpress',
        'Gegenpressing',
        'Áp sát ngay sau khi mất bóng.',
        {'style': 'high-press', 'defense': 'after-loss', 'pressing': 86, 'depth': 74, 'transition': 73},
    ),
    (
        'quick-counter',
        'Phản công nhanh',
        'Thoát pressing và chuyển bóng sớm lên tuyến trên.',
        {'style': 'counter', 'chance_creation': 'quick', 'transition': 85, 'depth': 43},
    ),
    (
        'low-block',
        'Khối thấp',
        'Hạ hàng thủ và giảm số người dâng.',
        {'style': 'defensive', 'defense': 'drop', 'depth': 28, 'pressing': 28, 'players_in_box': 3},
    ),
    (
        'possession',
        'Kiểm soát bóng',
        'Giữ bóng, luân chuyển qua các tuyến.',
        {'style': 'possession', 'build_up': 'short', 'transition': 39, 'attack_width': 57},
    ),
    (
        'wing',
        'Đánh biên',
        'Kéo giãn khối đối phương ở hai cánh.',
        {'style': 'wide', 'attack_width': 77, 'players_in_box': 6},
    ),
    (
        'direct',
        'Chuyền trực diện',
        'Đưa bóng sớm lên người làm tường hoặc chạy chỗ.',
        {'style': 'direct', 'build_up': 'long', 'chance_creation': 'long', 'transition': 72},
    ),
    (
        'defensive-counter',
        'Phòng ngự phản công',
        'Giữ người khi thủ và thoát lên bằng chuyền nhanh.',
        {'style': 'counter', 'defense': 'drop', 'depth': 33, 'chance_creation': 'quick', 'transition': 75},
    ),
    (
        'high-press',
        'Pressing tầm cao',
        'Dâng khối và chủ động áp sát.',
        {'style': 'high-press', 'defense': 'constant', 'depth': 82, 'pressing': 82},
    ),
    (
        'park-the-bus',
        'Bảo toàn tỉ số',
        'Giảm độ sâu và giữ quân số sau bóng.',
        {
            'style': 'defensive',
            'defense': 'drop',
            'depth': 19,
            'defense_width': 38,
            'pressing': 17,
            'players_in_box': 2,
        },
    ),
    ('custom', 'Tùy chỉnh', 'Mẫu trống để bạn điều chỉnh từng tham số.', {}),
]

GAME_CONFIG = {
    'gameplay': [
        {
            'field': 'build_up',
            'label': 'Xây dựng lối chơi',
            'status': 'verified',
            'mode': 'manual',
            'url': TACTIC_SOURCE,
        },
        {
            'field': 'chance_creation',
            'label': 'Tạo cơ hội',
            'status': 'verified',
            'mode': 'manual',
            'url': TACTIC_SOURCE,
        },
        {
            'field': 'defense',
            'label': 'Cách phòng thủ',
            'status': 'verified',
            'mode': 'manual',
            'url': ROLE_SOURCE,
        },
    ],
    'manager': {'label': 'Lối chơi · Công · Thủ', 'status': 'verified', 'url': MANAGER_SOURCE},
    'selectors': {
        'style': {
            'balanced': 'Cân bằng',
            'possession': 'Kiểm soát bóng',
            'counter': 'Phản công',
            'wide': 'Đánh biên',
            'direct': 'Chuyền trực diện',
            'defensive': 'Khối phòng ngự',
            'high-press': 'Pressing tầm cao',
        },
        'defense': {
            'balanced': 'Cân bằng',
            'drop': 'Lui về',
            'after-error': 'Áp lực khi xử lý bóng lỗi',
            'after-loss': 'Áp lực khi mất bóng',
            'constant': 'Cùng nhau gây áp lực',
        },
        'build_up': {
            'balanced': 'Cân bằng',
            'short': 'Chuyền ngắn',
            'long': 'Chuyền dài',
            'quick': 'Chuyển trạng thái nhanh',
        },
        'chance_creation': {
            'balanced': 'Cân bằng',
            'short': 'Chuyền ngắn',
            'long': 'Chuyền dài',
            'quick': 'Chuyển trạng thái nhanh',
        },
    },
    'controls': {
        'defense_width': [0, 100],
        'depth': [0, 100],
        'attack_width': [0, 100],
        'pressing': [0, 100],
        'transition': [0, 100],
        'players_in_box': [1, 10],
        'corners': [1, 5],
        'free_kicks': [1, 5],
    },
    'verified_role_hints': [
        {'position': 'RB', 'role': 'overlap', 'code': 'SR2', 'label': 'Phối hợp chồng cánh', 'url': ROLE_SOURCE},
        {'position': 'LB', 'role': 'overlap', 'code': 'SR2', 'label': 'Phối hợp chồng cánh', 'url': ROLE_SOURCE},
        {'position': 'CDM', 'role': 'cover', 'code': 'DP1', 'label': 'Tập trung ở trung lộ', 'url': ROLE_SOURCE},
        {'position': 'CM', 'role': 'cover', 'code': 'DP1', 'label': 'Tập trung ở trung lộ', 'url': ROLE_SOURCE},
    ],
    'limits_status': 'demo',
    'skill_suggestions_per_player': 3,
}

COACHES = [
    (
        'shape',
        'HLV tổ chức khối',
        ['manager', 'manual'],
        ['balanced', 'defensive'],
        'Ưu tiên giữ cự ly và che khoảng trống trước trung vệ.',
    ),
    (
        'link',
        'HLV kiểm soát',
        ['manager', 'manual'],
        ['possession', 'wide'],
        'Tập trung vào các phương án chuyền gần và đổi cánh.',
    ),
    (
        'pace',
        'HLV chuyển trạng thái',
        ['manager', 'manual'],
        ['counter', 'direct', 'high-press'],
        'Tập trung đưa bóng ra khỏi khu vực vừa đoạt bóng.',
    ),
]
SKILLS = [
    ('safe-hands', 'Bắt bóng chắc', ['keeper'], ['gk_handling', 'gk_reflexes'], 'Ưu tiên xử lý cú sút đầu tiên.'),
    (
        'cover',
        'Bọc lót trung lộ',
        ['central_defense', 'anchor', 'fullback'],
        ['interceptions', 'marking'],
        'Hỗ trợ thu hẹp đường chuyền qua tuyến.',
    ),
    (
        'duel',
        'Tranh chấp',
        ['central_defense', 'anchor', 'fullback'],
        ['tackle', 'strength'],
        'Giúp xử lý tình huống đối phương áp sát.',
    ),
    (
        'engine',
        'Duy trì cường độ',
        ['anchor', 'midfield', 'fullback', 'wide', 'wing'],
        ['stamina'],
        'Hỗ trợ vai trò lặp lại các pha di chuyển.',
    ),
    (
        'short-link',
        'Phối hợp nhanh',
        ['anchor', 'midfield', 'creator', 'forward', 'wide'],
        ['short_pass', 'vision'],
        'Tạo thêm góc chuyền trong không gian hẹp.',
    ),
    (
        'first-touch',
        'Thoát áp lực',
        ['midfield', 'creator', 'wide', 'wing', 'forward', 'striker'],
        ['ball_control', 'dribbling'],
        'Giữ bóng khi nhận chuyền quay lưng.',
    ),
    (
        'burst',
        'Bứt tốc',
        ['fullback', 'wide', 'wing', 'forward', 'striker'],
        ['acceleration', 'speed'],
        'Khai thác khoảng trống khi chuyển trạng thái.',
    ),
    (
        'finish',
        'Dứt điểm',
        ['wing', 'forward', 'striker', 'creator'],
        ['finishing', 'positioning'],
        'Di chuyển trước khi nhận bóng và kết thúc pha tấn công.',
    ),
    (
        'cross',
        'Đưa bóng từ biên',
        ['wide', 'wing', 'fullback'],
        ['crossing', 'long_pass'],
        'Phù hợp vị trí cần tạt hoặc đổi cánh.',
    ),
]
