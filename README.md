# Smart Job Tracker – AI Career Copilot & B2B Talent Platform

Nền tảng SaaS quản lý hành trình ứng tuyển thông minh dành cho **Ứng viên (B2C)** và **Nhà tuyển dụng (B2B)**, tích hợp Gemini AI, thanh toán MoMo API v2, Chrome Extension 1-Click, Telegram Bot, Google Calendar và Real-time WebSocket Chat.

---

## 1. Tổng quan kiến trúc hệ thống

```text
                        ┌──────────────────────────────┐
                        │      Nginx Reverse Proxy     │
                        │  Port 80 / 443 (SSL + Gzip)  │
                        │   Security Headers (HSTS)    │
                        └───────┬──────────────┬───────┘
                                │              │
               /                ▼              ▼   /api/, /docs, /uploads/
                ┌───────────────────┐      ┌──────────────────────────┐
                │  Next.js Frontend │      │     FastAPI Backend      │
                │  App Router (SSR) │      │  Async + WebSockets      │
                │  Port 3000        │      │  Port 8000               │
                └───────────────────┘      └───────┬──────────┬───────┘
                                                   │          │
                                    ┌──────────────┘          └──────────────┐
                                    ▼                                        ▼
                        ┌──────────────────────┐                 ┌──────────────────────┐
                        │   PostgreSQL 16      │                 │       Redis 7        │
                        │  Users, Jobs, CVs,   │                 │  Rate Limit, Cache,  │
                        │  Chats, Payments     │                 │  Pub/Sub, OTP Links  │
                        └──────────────────────┘                 └──────────────────────┘
```

---

## 2. Danh sách tính năng chính

### B2C (Ứng viên)
- **Quản lý đơn ứng tuyển & CV**: Theo dõi trạng thái (`SAVED`, `APPLIED`, `INTERVIEWING`, `OFFERED`, `REJECTED`, `INVITED`), kéo-thả upload CV (`.pdf`, `.doc`, `.docx` tối đa 5MB).
- **AI Match Score & Cover Letter**: Phân tích độ tương thích giữa CV và JD bằng **Google Gemini**, liệt kê kỹ năng thiếu và tạo Cover Letter cá nhân hóa.
- **ATS Resume Builder & Export PDF**: Tạo CV chuẩn ATS theo mô tả công việc, chỉnh sửa trực tiếp và xuất PDF.
- **AI Mock Interview**: Phỏng vấn giả lập 1-1 cùng AI và chấm điểm theo phương pháp STAR.
- **Nhắc lịch đa kênh**: Gửi Email nhắc hẹn, đồng bộ **Google Calendar OAuth2** và nhắc lịch tự động qua **Telegram Bot + APScheduler**.
- **Chrome Extension (Manifest V3)**: Lưu tin tuyển dụng từ LinkedIn, TopCV, ITviec chỉ với 1 click.

### B2B (Nhà tuyển dụng) & Quản trị
- **Talent Pool ẩn danh**: Tìm kiếm ứng viên đang bật **Open to Work** theo kỹ năng và độ phù hợp.
- **Mở khóa liên hệ bằng Credits**: Mua gói 10 Credits qua **MoMo API v2**, mở khóa email/SĐT ứng viên an toàn với row-level lock.
- **Mời phỏng vấn & Real-time Chat**: Gửi lời mời trực tiếp vào bảng việc làm của ứng viên và trao đổi qua WebSocket Chat.
- **Admin Dashboard & Observability**: Theo dõi chỉ số hệ thống, **Sentry** error tracking, **Prometheus** (`/metrics`) và deep health check (`/api/v1/health`).

---

## 3. Tech Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, TanStack Query v5, Recharts, Zod, Playwright (E2E), Jest.
- **Backend**: FastAPI (Async), SQLAlchemy 2.0, Pydantic v2, PostgreSQL 16, Redis 7, Alembic, Slowapi, Pytest + pytest-cov.
- **Integrations**: Google Gemini API, MoMo Payment Gateway v2, Telegram Bot API, Google Calendar API.
- **DevOps**: Docker & Docker Compose, Nginx (HSTS, Gzip, SSL/Certbot ready), GitHub Actions CI/CD.

---

## 4. Hướng dẫn cài đặt & Chạy Local

### 4.1. Khởi động Database & Redis
```bash
docker compose up -d
```

### 4.2. Chạy Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
cp ../.env.example .env   # Cập nhật các biến môi trường cần thiết
python -m alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
- Swagger UI: `http://localhost:8000/docs`
- Deep Health Check: `http://localhost:8000/api/v1/health`

### 4.3. Chạy Frontend (Next.js)
```bash
cd frontend
npm install --legacy-peer-deps
npm run dev
```
- Web App: `http://localhost:3000`

---

## 5. Triển khai Production (Docker & Nginx)

1. Sao chép và điền đầy đủ cấu hình vào `.env`:
   ```bash
   cp .env.example .env
   ```
2. Khởi chạy toàn bộ 5 services (`postgres`, `redis`, `backend`, `frontend`, `nginx`):
   ```bash
   docker compose -f docker-compose.prod.yml up --build -d
   ```
3. Truy cập ứng dụng qua Nginx tại cổng `80`: `http://localhost` (hoặc cấu hình SSL/HTTPS trong `nginx/nginx.conf` với Certbot khi gắn tên miền thực tế).

---

## 6. Kiểm thử tự động (Testing)

### Backend Unit & Integration Tests (`pytest`)
```bash
cd backend
TESTING=1 pytest tests/ --cov=app/routers --cov-report=term-missing -v
```

### Frontend E2E Tests (`Playwright`)
```bash
cd frontend
npx playwright install chromium
npm run test:e2e
```

---

## 7. Sao lưu PostgreSQL tự động (Automated Backup & Crontab)

Script `scripts/backup_db.sh` thực hiện `pg_dump` từ container PostgreSQL, nén thành `backup_YYYYMMDD_HHMMSS.sql.gz` và tự động xóa các bản sao lưu cũ hơn 7 ngày.

Cấp quyền thực thi và cấu hình `crontab` chạy vào **02:00 sáng hằng ngày**:
```bash
chmod +x scripts/backup_db.sh
crontab -e
```
Thêm dòng sau vào crontab:
```cron
0 2 * * * /path/to/Smart-Job-Tracker/scripts/backup_db.sh >> /var/log/sjt_backup.log 2>&1
```
