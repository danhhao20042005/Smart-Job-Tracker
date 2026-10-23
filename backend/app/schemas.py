import uuid
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, EmailStr, Field, ConfigDict
from app.models import JobStatus

# ==================== USER SCHEMAS ====================

class UserRegister(BaseModel):
    full_name: str
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=72)

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserOut(BaseModel):
    id: uuid.UUID
    email: EmailStr
    full_name: str
    avatar_url: Optional[str] = None
    
    model_config = ConfigDict(from_attributes=True)

class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserOut

# ==================== JOB SCHEMAS ====================

class JobBase(BaseModel):
    company_name: str
    position_title: str
    job_url: Optional[str] = None
    location: Optional[str] = None
    salary_range: Optional[str] = None
    status: Optional[JobStatus] = JobStatus.APPLIED
    notes: Optional[str] = None
    applied_date: Optional[datetime] = None
    interview_date: Optional[datetime] = None


class JobCreate(JobBase):
    pass


class JobUpdate(BaseModel):
    company_name: Optional[str] = None
    position_title: Optional[str] = None
    job_url: Optional[str] = None
    location: Optional[str] = None
    salary_range: Optional[str] = None
    status: Optional[JobStatus] = None
    notes: Optional[str] = None
    applied_date: Optional[datetime] = None
    interview_date: Optional[datetime] = None


class JobOut(JobBase):
    id: int
    user_id: uuid.UUID  # Đã sửa thành uuid.UUID khớp với Model
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)  # Đồng bộ sang Pydantic v2

class JobPaginatedResponse(BaseModel):
    items: List[JobOut]
    total: int
    page: int
    limit: int
    total_pages: int


# ==================== ANALYTICS SCHEMAS ====================

class AnalyticsOverviewResponse(BaseModel):
    total_applications: int
    status_counts: dict[str, int]
    interview_rate: float
    recent_applications: List[JobOut]


# ==================== ATTACHMENT SCHEMAS ====================

class AttachmentOut(BaseModel):
    id: uuid.UUID
    job_id: int
    filename: str
    file_url: str
    file_type: str
    file_size: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)