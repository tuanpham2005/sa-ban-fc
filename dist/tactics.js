const pitchRoles = {
  ST: 'Tiền đạo cắm', LS: 'Tiền đạo trái', RS: 'Tiền đạo phải',
  LW: 'Tiền đạo cánh trái', RW: 'Tiền đạo cánh phải',
  LM: 'Tiền vệ trái', RM: 'Tiền vệ phải', CAM: 'Tiền vệ công',
  LAM: 'Tiền vệ công trái', RAM: 'Tiền vệ công phải',
  LCM: 'Tiền vệ trung tâm trái', RCM: 'Tiền vệ trung tâm phải',
  LDM: 'Tiền vệ trụ trái', RDM: 'Tiền vệ trụ phải', CDM: 'Tiền vệ trụ',
  LB: 'Hậu vệ trái', RB: 'Hậu vệ phải', LCB: 'Trung vệ trái', RCB: 'Trung vệ phải', GK: 'Thủ môn',
};

const instructions = {
  target: ['Làm tường', 'Ưu tiên làm điểm tựa ở trung lộ để nhả bóng cho tuyến hai.', 'Sức mạnh, giữ bóng, chuyền ngắn'],
  run: ['Chạy sau lưng hàng thủ', 'Ưu tiên xâm nhập khoảng trống, đặc biệt khi đồng đội có thể chuyền ngay.', 'Tăng tốc, chọn vị trí, dứt điểm'],
  connect: ['Nhận bóng giữa hai tuyến', 'Di chuyển vào khoảng trống trước hàng thủ để xoay người và phối hợp.', 'Thăng bằng, chuyền ngắn, tầm nhìn'],
  wide: ['Giữ biên', 'Bám biên để kéo giãn hàng thủ và tạo lựa chọn chuyền ra ngoài.', 'Tăng tốc, rê bóng, tạt bóng'],
  tuck: ['Bó vào trung lộ', 'Bó vào nửa không gian để tạo góc chuyền cho tiền đạo.', 'Rê bóng, chuyền ngắn, chân không thuận'],
  anchor: ['Giữ vị trí khi tấn công', 'Ở lại phía sau bóng và ưu tiên che đường chuyền qua trung lộ.', 'Cắt bóng, thể lực, sức mạnh'],
  shuttle: ['Hỗ trợ hai tuyến', 'Tiến lên làm điểm nhận bóng khi có trụ bọc lót, rồi lùi về khi mất bóng.', 'Thể lực, chuyền ngắn, phản ứng'],
  stay: ['Hạn chế dâng cao', 'Giữ vị trí khi đội tấn công để sẵn sàng chặn pha phản công dọc biên.', 'Tốc độ, tranh bóng, thể lực'],
  overlap: ['Chồng biên', 'Dâng lên ngoài cầu thủ chạy cánh khi đội triển khai bóng ở biên này.', 'Thể lực, tăng tốc, tạt bóng'],
  defend: ['Giữ hàng phòng ngự', 'Duy trì vị trí để che khoảng trống phía sau tiền vệ trụ.', 'Kèm người, sức mạnh, cắt bóng'],
  keeper: ['Giữ thiết lập mặc định', 'Ưu tiên vị trí bắt bóng ổn định khi bắt đầu thử sơ đồ.', 'Phản xạ, đổ người, bắt bóng'],
};

const defense = [
  ['LB', 15, 75, 'stay'], ['LCB', 38, 78, 'defend'],
  ['RCB', 62, 78, 'defend'], ['RB', 85, 75, 'stay'], ['GK', 50, 91, 'keeper'],
];

const formations = {
  '4-2-3-1': {
    label: 'Một tiền đạo, hai trụ',
    players: [
      ['ST', 50, 14, 'target'], ['LM', 20, 34, 'wide'], ['CAM', 50, 34, 'connect'],
      ['RM', 80, 34, 'wide'], ['LDM', 35, 56, 'anchor'], ['RDM', 65, 56, 'shuttle'], ...defense,
    ],
    sim: {
      title: 'Giữ cự ly',
      style: 'balanced',
      summary: 'Hai tiền vệ trụ che trung lộ, CAM hỗ trợ tiền đạo cắm.',
      fit: 'Một tiền vệ trụ giỏi cắt bóng và một ST đủ khỏe để nhận bóng quay lưng.',
      settings: [['Lối chơi', 'Nhịp vừa, ưu tiên chuyền gần'], ['Công', 'Kéo giãn hai biên'], ['Thủ', 'Giữ cự ly, áp sát vừa']],
      watch: 'Quan sát CAM có nhận được bóng trước vòng cấm và ST có người hỗ trợ khi làm tường hay không.',
      adjust: 'Nếu ST thường xuyên bị cô lập, thử cho một tiền vệ cánh bó vào trong.',
    },
    manual: {
      title: 'Phản công qua CAM',
      style: 'counter',
      summary: 'Qua tuyến giữa bằng CAM rồi chuyền sớm cho tiền đạo hoặc hai cánh.',
      fit: 'CAM chuyền nhanh, ST tăng tốc và hai cánh có thể nhận bóng trong khoảng trống.',
      settings: [['Cách phòng thủ', 'Cân bằng'], ['Xây dựng lối chơi', 'Cân bằng'], ['Tạo cơ hội', 'Chuyển trạng thái nhanh']],
      changes: { ST: 'run', RM: 'tuck' },
      watch: 'Sau khi đoạt bóng, nhìn xem CAM có góc nhận bóng và xoay mặt lên phía khung thành không.',
      adjust: 'Nếu CAM bị khóa, đưa bóng sang tiền vệ cánh trước rồi tìm ST.',
    },
  },
  '4-2-2-2': {
    label: 'Hai tiền đạo, hai hộ công',
    players: [
      ['LS', 36, 16, 'target'], ['RS', 64, 16, 'run'], ['LAM', 23, 36, 'connect'],
      ['RAM', 77, 36, 'connect'], ['LDM', 35, 56, 'anchor'], ['RDM', 65, 56, 'anchor'], ...defense,
    ],
    sim: {
      title: 'Một làm tường, một chạy chỗ',
      style: 'central',
      summary: 'Hai tiền đạo chia vai để vừa giữ bóng vừa đe dọa sau lưng hàng thủ.',
      fit: 'Hai ST có thế mạnh khác nhau và hai hộ công có khả năng phối hợp ngắn.',
      settings: [['Lối chơi', 'Nhịp vừa, chuyền trung bình'], ['Công', 'Ưu tiên phối hợp trung lộ'], ['Thủ', 'Hai tiền vệ trụ giữ vị trí']],
      watch: 'Xem hai ST có đứng sát nhau quá thường xuyên và đối thủ có dễ đưa bóng ra biên không.',
      adjust: 'Nếu thiếu người nhận bóng ở biên, thử cho một hộ công đứng rộng hơn.',
    },
    manual: {
      title: 'Bật nhả hai tiền đạo',
      style: 'central',
      summary: 'Dùng một ST nhận chân và cầu thủ còn lại chạy chéo sau trung vệ.',
      fit: 'Cặp ST chuyền một chạm tốt và ít nhất một hộ công có thể xoay trở hẹp.',
      settings: [['Cách phòng thủ', 'Cân bằng'], ['Xây dựng lối chơi', 'Chuyền ngắn'], ['Tạo cơ hội', 'Cân bằng']],
      changes: { RDM: 'shuttle', RAM: 'tuck' },
      watch: 'Tìm pha trung vệ đối thủ bước theo ST làm tường để chuyền vào khoảng trống vừa mở.',
      adjust: 'Nếu cả hai ST bị kèm, dùng hộ công ở hướng ngược lại để đổi hướng tấn công.',
    },
  },
  '4-1-2-3': {
    label: 'Một trụ, hai tiền đạo cánh',
    players: [
      ['LW', 19, 20, 'wide'], ['ST', 50, 13, 'target'], ['RW', 81, 20, 'wide'],
      ['LCM', 33, 44, 'shuttle'], ['RCM', 67, 44, 'shuttle'], ['CDM', 50, 63, 'anchor'], ...defense,
    ],
    sim: {
      title: 'Kéo giãn bằng hai biên',
      style: 'wide',
      summary: 'Giữ chiều rộng ở hàng công để tạo đường chuyền cho hai cánh.',
      fit: 'Hai cánh có tốc độ và một CDM đủ thể lực để che khoảng trống ở giữa sân.',
      settings: [['Lối chơi', 'Nhịp vừa, chuyền trung bình'], ['Công', 'Mở rộng cự ly'], ['Thủ', 'Giữ trụ trước hai trung vệ']],
      watch: 'Xem CDM có thường xuyên phải che cả hai nửa sân khi đối phương phản công không.',
      adjust: 'Nếu CDM phải bọc lót quá nhiều, thử giảm mức dâng cao của một CM.',
    },
    manual: {
      title: 'Đánh biên lệch phải',
      style: 'wide',
      summary: 'Cho RW bó vào trong và RB dâng ngoài để tạo hai hướng xuống biên.',
      fit: 'RB có thể chồng biên, RW xử lý được khi bó vào trong và CDM giỏi bọc lót.',
      settings: [['Cách phòng thủ', 'Cân bằng'], ['Xây dựng lối chơi', 'Chuyền ngắn'], ['Tạo cơ hội', 'Chuyển trạng thái nhanh']],
      changes: { ST: 'run', RW: 'tuck', RB: 'overlap' },
      watch: 'Khi RB dâng, theo dõi khoảng trống bên phải sau khi mất bóng.',
      adjust: 'Nếu đối phương thường phản công vào đó, thử đổi RB về chỉ dẫn hạn chế dâng cao.',
    },
  },
};

const modes = { sim: 'Giả lập xếp hạng', manual: 'Đá tay' };
const playStyles = { balanced: 'Giữ cự ly', counter: 'Phản công', central: 'Phối hợp trung lộ', wide: 'Đánh biên' };

const rosterSlots = {
  '4-2-3-1': ['ST', 'LM', 'CAM', 'RM', 'LDM', 'RDM'],
  '4-2-2-2': ['LS', 'LAM', 'RS', 'RAM', 'LDM', 'RDM'],
  '4-1-2-3': ['ST', 'LW', 'LCM', 'RW', 'CDM', 'RCM'],
};

const gameCodes = {
  anchor: 'DP1 · Tập trung ở trung lộ (nhóm CM/CDM)',
  overlap: 'SR2 · Phối hợp chồng cánh (nhóm LB/RB)',
};
