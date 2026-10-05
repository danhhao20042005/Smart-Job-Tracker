from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.database import engine, Base
from app.routers import auth, jobs

from app.core.security import oauth2_scheme

# Biến 'app' mà uvicorn tìm kiếm nằm ở đây
app = FastAPI(title="Smart Job Tracker API")

# Cấu hình CORS để Frontend kết nối được
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Tự động tạo bảng DB khi server khởi chạy
@app.on_event("startup")
async def startup():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

# app.include_router(auth.router)
app.include_router(auth.router)
app.include_router(jobs.router)

@app.get("/")
def read_root():
    return {"message": "API đang hoạt động"}