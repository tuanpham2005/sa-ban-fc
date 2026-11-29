# FC Tactics AI

Trợ lý chiến thuật FC Online cho Giả lập xếp hạng và Xếp hạng 1vs1. Frontend React gọi REST API FastAPI. SQLAlchemy lưu dữ liệu trên SQLite khi phát triển và SQL Server khi triển khai. Engine chạy được khi chưa cấu hình OpenAI.

Bản [Sa Bàn FC công khai](https://sa-ban-fc.rustychar16.chatgpt.site) có mã nguồn trong `dist/` ở thư mục gốc. Bản FC Tactics AI được build riêng vào `frontend/dist/`.

## Chạy trên máy

Cần Python 3.11 trở lên, Node.js 22.12 trở lên và npm. Chạy các lệnh PowerShell sau từ thư mục gốc repo.

**Terminal backend**

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
Set-Location backend
..\.venv\Scripts\python.exe -m alembic upgrade head
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Với SQLite, API cũng tự chạy migration và thêm seed lúc khởi động. Tệp mặc định là `backend/fc_tactics.sqlite3` khi chạy từ `backend/`.

**Terminal frontend**

```powershell
Set-Location frontend
npm ci
npm run dev
```

Mở [ứng dụng](http://127.0.0.1:5173) và [tài liệu REST API](http://127.0.0.1:8000/api/docs). Vite chuyển tiếp `/api` đến cổng 8000. Nếu đổi cổng, cập nhật `FC_API_PROXY` cho Vite và `ALLOWED_ORIGINS` trên backend. Trên Linux/macOS, dùng `.venv/bin/python` thay cho `.venv\Scripts\python.exe`.

Nếu đang dùng workspace này và PowerShell chưa có lệnh `npm`, có thể chạy `node ../.tools/npm/bin/npm-cli.js run dev` từ `frontend/`. Thư mục `.tools/` là công cụ cục bộ, được Git bỏ qua.

## Sử dụng

1. Mở **Tổng quan**, chuyển giữa **GLXH** và **1vs1** để xem điểm của cùng đội hình.
2. Tại **Xếp đội hình**, kéo thẻ lên sân hoặc chọn vị trí rồi thêm thẻ. Có thể khóa vị trí, bố trí dự bị, chọn Team Color và đặt ngân sách.
3. Chọn **Tìm sơ đồ phù hợp** để xem tối đa năm phương án. Mỗi phương án có vị trí, vai trò, HLV, lương và đánh đổi.
4. Tạo tài khoản để lưu đội và giữ cấu hình riêng cho mỗi chế độ trong **Chiến thuật**. Đội đã lưu có thể mở lại, sao chép và xuất JSON theo phiên bản.
5. Hỏi **AI Coach** bằng tiếng Việt hoặc so sánh hai cấu hình trong **Tactics Lab**. Khi nhập trận để so sánh A/B, dùng cùng tên bài thử, chế độ, gameplay và rank.

## Cơ sở dữ liệu và cấu hình

| Biến | Mặc định khi phát triển | Công dụng |
| --- | --- | --- |
| `DATABASE_URL` | SQLite cục bộ | Chuỗi SQLAlchemy. Dùng `mssql+pyodbc` và trình điều khiển ODBC khi triển khai. |
| `APP_ENV` | `development` | `production` yêu cầu SQL Server, JWT secret và nguồn HTTPS. |
| `JWT_SECRET` | Ngẫu nhiên theo tiến trình | Đặt giá trị cố định để phiên đăng nhập tồn tại qua lần khởi động lại. Production cần ít nhất 32 ký tự. |
| `JWT_MINUTES` | `180` | Tuổi thọ cookie JWT `HttpOnly`. |
| `ALLOWED_ORIGINS` | Vite trên loopback ở cổng `5173` | Danh sách URL frontend cách nhau bằng dấu phẩy. |
| `SEED_DEMO` | `true` | Thêm cầu thủ, mùa thẻ, Team Color và HLV minh họa. |
| `OPENAI_API_KEY` | Để trống | Bật nhận diện ảnh và chọn trọng tâm báo cáo khi người dùng chủ động gửi dữ liệu. |
| `OPENAI_MODEL` | `gpt-4.1-mini` | Dùng model hỗ trợ đầu vào ảnh và Structured Outputs. |

Tạo một cơ sở dữ liệu SQL Server riêng và cấp quyền cần thiết cho tài khoản ứng dụng. Lưu URL vào `.env` hoặc hệ thống quản lý secret. Mã hóa ký tự đặc biệt trong mật khẩu nếu đặt trong URI.

```dotenv
APP_ENV=production
DATABASE_URL=mssql+pyodbc://app_user:REPLACE_ME@sql.example.com:1433/fc_tactics?driver=ODBC+Driver+18+for+SQL+Server&Encrypt=yes&TrustServerCertificate=no
JWT_SECRET=REPLACE_WITH_A_RANDOM_SECRET_AT_LEAST_32_CHARACTERS
ALLOWED_ORIGINS=https://fc-tactics.example.com
SEED_DEMO=false
```

Trong `backend/`, cài `requirements-mssql.txt`, chạy `python -m alembic upgrade head` và `python -m app.seed` trước khi chạy API. Cùng migration được dùng cho SQLite và SQL Server. [Tài liệu SQLAlchemy cho SQL Server](https://docs.sqlalchemy.org/en/20/dialects/mssql.html)

Tạo quản trị viên bằng `python -m app.seed --admin-email admin@example.com`. Lệnh hỏi mật khẩu riêng. Quản trị viên có thể sửa trọng số từ **Cài đặt** và nhập CSV/JSON quan sát meta từ **Meta Center**.

`docker compose up --build` thiết lập frontend tại [localhost:8080](http://localhost:8080), proxy cùng origin và volume SQLite. Khi thử container SQL Server, khởi động service `sqlserver` bằng profile `sqlserver` với `MSSQL_SA_PASSWORD`, tạo cơ sở `fc_tactics`, rồi đặt `DATABASE_URL` trỏ đến service này. Image Developer dành cho phát triển. Để triển khai production, dùng SQL Server được cấp phép và đặt frontend sau reverse proxy TLS.

### OpenAI và dữ liệu

Chỉ thêm `OPENAI_API_KEY` vào môi trường backend rồi khởi động lại API. Trong Builder, gửi ảnh PNG, JPEG hoặc WebP, rồi xác nhận từng thẻ khớp trong danh mục. Trong AI Coach, LLM chọn trọng tâm dựa trên kết quả đã tính từ engine. [Tài liệu OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create)

API nạp 44 thẻ đã đối chiếu từ ảnh công bố của Garena Việt Nam ở mức +1, cấp 1. Mỗi thẻ có ngày và liên kết kiểm chứng. Đội xuất phát 3-4-3 dùng 11 thẻ từ bộ này với tổng lương 303/310. Sau khi đăng nhập, ứng dụng ưu tiên mở đội đã lưu. [26UP](https://fconline.garena.vn/mua-the-26up/) · [ICON The Moment](https://fconline.garena.vn/icon-the-moment-t11-2026/) · [26TOTS](https://fconline.garena.vn/26-team-of-the-season/) · [26 Vietnam Best](https://fconline.garena.vn/mua-the-moi-26-vietnam-best/) · [Infinite Prime](https://fconline.garena.vn/mua-the-dac-biet-infinite-prime-t8-2026/)

Dùng bộ lọc **Đã xác minh** ở mục **Cơ sở cầu thủ** và **Xếp đội hình**. Seed lưu ở `database/seeds/garena_vn_cards.json`. Với cơ sở SQL Server đã triển khai, chạy `alembic upgrade head` rồi `python -m app.seed`. Lệnh nạp lặp lại giữ ID của các thẻ đã có. 35 thẻ và HLV demo được gắn nhãn riêng. Các thanh trượt thể hiện tham số Lab. [Trần lương 04/11/2026](https://fconline.garena.vn/ban-tin-cap-nhat-04-11-2026/) · [Chiến thuật 1vs1](https://fconline.garena.vn/gameplay-moi-12th/) · [Chế độ Giả lập](https://fconline.garena.vn/big-update-gioi-thieu-che-do-gia-lap-manager-mode/)

Chọn bộ lọc **FIFAAddict VN** để xem 8 thẻ Việt Nam đã nhập thủ công từ trang chi tiết, gồm các mùa 25VB, 26VB và 26 Legends Match VN. Các thẻ có liên kết đối chiếu và trạng thái chưa xác minh với Garena. Danh mục chỉ đưa vào các chỉ số đã đọc rõ, giữ trống giá BP và những trường còn thiếu. Seed lưu ở `database/seeds/fifaaddict_vn_cards.json`. [Danh mục FIFAAddict Việt Nam](https://vn.fifaaddict.com/fo4db?country=vietnam)

Danh mục thẻ là ảnh chụp tại thời điểm Garena công bố. Những trường chưa có, gồm giá BP, xu hướng công/thủ và nhiều chỉ số thành phần, hiển thị dấu gạch ngang. Điểm phù hợp vị trí lấy các chỉ số có đủ dữ liệu và hiện độ phủ trọng số. Bộ thẻ hiện chưa kết nối dữ liệu TTCN hoặc meta theo thời gian thực. [Garena Data Center](https://dc.fconline.garena.vn/)

## Kiến trúc và kiểm thử

- `frontend/src/features/` chứa các màn hình nghiệp vụ. `services/` quản lý API và `stores/` quản lý đội đang chỉnh cùng tùy chọn giao diện.
- `backend/app/api/` chứa REST routes. `models/`, `migrations/` và `database/seeds/` phụ trách lưu trữ và dữ liệu ban đầu.
- `backend/app/engine/` chấm điểm bằng NumPy, phát hiện xung đột và xếp cầu thủ bằng MILP. Khi thiếu meta, engine chuẩn hóa lại phần trọng số còn dữ liệu. Thống kê trận thực dùng Pandas. [Cách tính và ràng buộc](docs/engine.md)
- Tích hợp OpenAI và trình nhập CSV/JSON nằm trong `backend/app/providers/`. Cần thử trong game để đánh giá hiệu quả trước khi áp dụng lâu dài.

```powershell
# Từ backend/
..\.venv\Scripts\python.exe -m pytest -q
..\.venv\Scripts\python.exe -m ruff check app migrations tests

# Từ frontend/
npm run lint
npm run build
```

| Giai đoạn | Trạng thái |
| --- | --- |
| Nền tảng | Layout React, API, migration, 14 sơ đồ, đội mẫu Garena VN và seed demo. |
| Tính năng chính | Dashboard, kéo thả, dự bị, lưu đội, danh mục có bộ lọc và chiến thuật cho hai chế độ. |
| Engine | Điểm vị trí, điểm đội hình, tối ưu có ràng buộc và phát hiện xung đột. |
| AI và Lab | Coach rule-based và Lab A/B. Luồng nhận diện yêu cầu key để thử với dịch vụ thật. |
| Phân tích | Nhật ký, nhập CSV/JSON, A/B theo nhóm và meta sơ đồ nhập thủ công. |
| Hoàn thiện | JWT/Argon2, phân quyền, lưu phiên bản, cộng đồng, tài liệu chạy và cấu hình container. |

Điểm hiện dùng chỉ số gốc của mùa thẻ. Mức cộng và cấp độ được lưu để đối chiếu. Cần nguồn hợp lệ để bổ sung công thức nâng cấp, mở rộng danh mục thẻ, thêm HLV thật và tích hợp meta cầu thủ hoặc chiến thuật. Chưa huấn luyện mô hình dự đoán tỷ lệ thắng. Bản full-stack cần host chạy Python và SQL Server để đưa lên Internet.

Kiểm thử trong workspace đã chạy qua SQLite và một cơ sở SQL Server riêng cho QA. Đã kiểm tra kéo thả, lưu sau khi tải lại, Coach rule-based và giao diện desktop/mobile trên trình duyệt. Tệp Compose đã được kiểm tra cú pháp. Máy kiểm thử hiện chưa có Docker để chạy các image.
