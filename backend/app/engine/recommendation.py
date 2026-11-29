from app.providers.catalog import search_key


def interpret(question: str) -> dict:
    search = search_key(question)
    phrases = {
        'possession': ('kiem soat', 'tiki', 'barcelona', 'ban bat'),
        'counter': ('phan cong nhanh', 'chuyen trang thai'),
        'wide': ('tat canh', 'danh bien'),
        'defensive': ('bi phan cong', 'thung luoi', 'phong ngu'),
        'high-press': ('pressing', 'ap sat'),
    }
    styles = {style for style, options in phrases.items() if any(phrase in search for phrase in options)}
    preserve = any(
        phrase in search for phrase in ('giu nguyen 11', 'giu nguyen doi', 'khong mua', 'khong them cau thu')
    )
    return dict(
        styles=styles,
        preserve_starters=preserve,
        focus='conflicts' if any(word in search for word in ('thua', 'phan cong', 'thung')) else 'overview',
    )


def rule_report(request, analysis, options, focus):
    best = options['options'][0] if options['options'] else None
    defined = [(name, value) for name, value in analysis['axes'].items() if value is not None]
    label = {
        'attack': 'tấn công',
        'defense': 'phòng ngự',
        'control': 'kiểm soát bóng',
        'balance': 'cân bằng đội hình',
    }
    strength = max(defined, key=lambda pair: pair[1])[0] if defined else None
    weakness = min(defined, key=lambda pair: pair[1])[0] if defined else None
    return dict(
        source='rules',
        focus=focus,
        mode=request.mode,
        initial=analysis,
        optimization=options,
        overview=f'Đội hình {request.squad.formation_id} có {analysis["starters"]}/11 vị trí xuất phát.',
        strengths=[f'Điểm tương đối cao nhất của mô hình là {label[strength]}.'] if strength else [],
        weaknesses=[f'Điểm tương đối thấp nhất của mô hình là {label[weakness]}.']
        if weakness
        else ['Thêm cầu thủ để có đủ dữ liệu phân tích.'],
        reason=(
            f'Trong các phương án đã thử, {best["formation_id"]} có điểm cao nhất theo trọng số hiện tại.'
            if best
            else 'Chưa tìm thấy cách xếp đáp ứng toàn bộ ràng buộc trong tập cầu thủ đã chọn.'
        ),
        limitations=[
            'Điểm là thang đánh giá nội bộ. Hiệu quả trong game cần được kiểm chứng bằng trận thực tế.',
            'Chỉ dẫn HLV minh họa cần đối chiếu tên, điều kiện và giới hạn trong game.',
        ],
        validation=[
            'Chọn cùng chế độ, phiên bản gameplay và bậc xếp hạng.',
            'Thử lần lượt cấu hình hiện tại và một cấu hình mới. Ghi lại tỉ số và lỗi phòng ngự.',
            'Dùng bảng A/B sau khi có đủ trận ở cả hai nhóm.',
        ],
    )
