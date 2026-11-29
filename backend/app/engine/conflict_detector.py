from statistics import mean

from app.engine.player_scoring import mean_stats


def detect_conflicts(formation: dict, assigned: dict, tactics, mode: str) -> list[dict]:
    positions = formation['positions']
    occupied = [slot for slot in positions if slot['id'] in assigned]
    by_role = {
        slot['id']: tactics.individual[slot['id']].role if slot['id'] in tactics.individual else 'balanced'
        for slot in positions
    }
    sides = {'LB', 'RB', 'LWB', 'RWB'}
    defenders = [assigned[slot['id']] for slot in occupied if slot['position'] == 'CB']
    midfield = [slot for slot in occupied if slot['position'] in {'CDM', 'CM', 'CAM'}]
    outfield = [assigned[slot['id']] for slot in occupied if slot['position'] != 'GK']
    warnings = []

    def add(code, severity, title, cause, remedy):
        warnings.append(dict(code=code, severity=severity, title=title, cause=cause, remedy=remedy))

    if len(occupied) < 11:
        add(
            'incomplete',
            'info',
            'Còn vị trí trống',
            f'Đội hiện có {len(occupied)}/11 cầu thủ xuất phát.',
            'Điền đủ các vị trí trước khi so sánh hai đội.',
        )
    if sum(slot['position'] in sides and by_role[slot['id']] == 'overlap' for slot in occupied) >= 2:
        add(
            'two-overlaps',
            'high',
            'Hai biên cùng dâng',
            'Hai hậu vệ biên cùng được giao chồng cánh.',
            'Giữ lại một hậu vệ hoặc đặt một tiền vệ trụ bọc lót.',
        )
    anchors = [
        slot
        for slot in midfield
        if by_role[slot['id']] in {'stay', 'cover'}
        or (slot['position'] == 'CDM' and by_role[slot['id']] == 'balanced')
    ]
    if len(midfield) >= 2 and not anchors:
        add(
            'no-anchor',
            'high',
            'Thiếu người giữ trục giữa',
            'Các tiền vệ đang di chuyển hoặc hỗ trợ mà chưa có người đứng sau bóng.',
            'Đặt một CM hoặc CDM giữ vị trí.',
        )
    if tactics.players_in_box >= 8 and tactics.depth >= 55:
        add(
            'box-commitment',
            'warning',
            'Quá nhiều cầu thủ dâng',
            'Cấu hình vừa dâng hàng thủ vừa đưa nhiều người vào vòng cấm.',
            'Giảm số người xâm nhập hoặc hạ độ sâu hàng thủ.',
        )
    speeds = [value for card in defenders if (value := mean_stats(card, 'speed', 'acceleration')) is not None]
    if tactics.depth >= 68 and speeds and min(speeds) < 98:
        add(
            'slow-high-line',
            'high',
            'Hàng thủ cao dễ bị chọc khe',
            'Một trung vệ có chỉ số tốc độ dưới ngưỡng mô hình khi hàng thủ dâng cao.',
            'Hạ độ sâu hoặc dùng trung vệ bứt tốc tốt hơn.',
        )
    stamina = [card['stats']['stamina'] for card in outfield if 'stamina' in card['stats']]
    if tactics.pressing >= 70 and len(stamina) >= 5 and mean(stamina) < (105 if mode == 'manager' else 101):
        add(
            'stamina',
            'warning',
            'Thể lực hạn chế khi pressing',
            'Thể lực trung bình không phù hợp với cường độ pressing đang đặt.',
            'Giảm pressing hoặc dùng các cầu thủ có thể lực cao hơn.',
        )
    defenders_y = [slot['y'] for slot in occupied if slot['position'] in sides | {'CB'}]
    if midfield and defenders_y and max(defenders_y) - max(slot['y'] for slot in midfield) >= 30 and not anchors:
        add(
            'line-gap',
            'warning',
            'Hở khoảng trống trước hàng thủ',
            'Sơ đồ thiếu người nối hai tuyến và các tiền vệ đứng cao.',
            'Thử sơ đồ có CDM hoặc giao một tiền vệ giữ vị trí.',
        )
    finishers = [slot for slot in occupied if slot['position'] in {'ST', 'CF', 'LF', 'RF'}]
    support = [
        slot
        for slot in occupied
        if slot['position'] in {'CAM', 'LW', 'RW', 'LM', 'RM'} or by_role[slot['id']] == 'support'
    ]
    if len(occupied) == 11 and len(finishers) == 1 and not support:
        add(
            'isolated-striker',
            'warning',
            'Tiền đạo dễ bị cô lập',
            'Chỉ có một ST và thiếu người nhận bóng sát hàng công.',
            'Đặt một CAM hoặc CM hỗ trợ và rút ngắn đường chuyền lên tuyến trên.',
        )
    natural_width = [
        slot for slot in occupied if slot['position'] in {'LW', 'RW', 'LM', 'RM'} and by_role[slot['id']] != 'tuck'
    ]
    if len(occupied) == 11 and len(natural_width) < 2 and tactics.attack_width < 48:
        add(
            'narrow',
            'warning',
            'Thiếu chiều rộng khi có bóng',
            'Cự ly tấn công hẹp và ít cầu thủ đứng biên.',
            'Mở cự ly hoặc chọn một hậu vệ biên chồng cánh có bọc lót.',
        )
    if sum(by_role[slot['id']] == 'target' for slot in finishers) >= 2:
        add(
            'duplicate-target',
            'warning',
            'Trùng vai trò làm tường',
            'Hai tiền đạo cùng có xu hướng nhận bóng chân.',
            'Đổi một tiền đạo sang chạy chỗ sau lưng hàng thủ.',
        )
    distributors = [
        value
        for slot in midfield
        if (value := mean_stats(assigned[slot['id']], 'short_pass', 'ball_control')) is not None
    ]
    if tactics.build_up == 'short' and distributors and mean(distributors) < 97:
        add(
            'short-build',
            'warning',
            'Khó thoát áp lực bằng chuyền ngắn',
            'Tiền vệ có chỉ số chuyền ngắn và xử lý bóng dưới ngưỡng mô hình.',
            'Thử triển khai cân bằng hoặc thay người có khả năng giữ bóng.',
        )
    return warnings
