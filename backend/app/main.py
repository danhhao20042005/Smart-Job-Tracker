from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine, Base
from app.routers import auth, jobs, analytics

from app.core.security import oauth2_scheme

# Biến 'app' mà uvicorn tìm kiếm 
app = FastAPI(title="Smart Job Tracker API")

# Cấu hình CORS để Frontend kết nối được
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
    ],
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Tự động tạo bảng DB khi server khởi chạy
@app.on_event("startup")
async def startup():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

app.include_router(auth.router)
app.include_router(jobs.router)
app.include_router(analytics.router)

@app.get("/")
def read_root():
    return {"message": "API đang hoạt động"}