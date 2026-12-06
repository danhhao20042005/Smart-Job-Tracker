import uuid
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, EmailStr, Field, ConfigDict
from app.models import JobStatus, UserTier, UserRole

# ==================== USER SCHEMAS ====================


class UserRegister(BaseModel):
    full_name: str
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=72)
    role: UserRole = UserRole.CANDIDATE


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: uuid.UUID
    email: EmailStr
    full_name: str
    avatar_url: Optional[str] = None
    phone_number: Optional[str] = None
    tier: UserTier = UserTier.FREE
    ai_usage_count: int = 0
    role: UserRole = UserRole.CANDIDATE
    is_open_to_work: bool = False
    telegram_chat_id: Optional[str] = None
    telegram_notifications_enabled: bool = True
    recruiter_credits: int = 3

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
    user_id: uuid.UUID
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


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

# ==================== AI SCHEMAS ====================


class AIMatchScoreRequest(BaseModel):
    job_description: str = Field(..., min_length=10, description="Mô tả công việc để so sánh với CV")


class AIMatchScoreResponse(BaseModel):
    match_score: int = Field(..., ge=0, le=100, description="Điểm phù hợp 0-100")
    missing_keywords: List[str] = Field(default_factory=list, description="Từ khóa còn thiếu trong CV")
    strengths: List[str] = Field(default_factory=list, description="Điểm mạnh phù hợp với JD")
    improvements: List[str] = Field(default_factory=list, description="Đề xuất cải thiện CV")


class AICoverLetterRequest(BaseModel):
    company_name: Optional[str] = None
    position_title: Optional[str] = None


class AICoverLetterResponse(BaseModel):
    cover_letter: str = Field(..., description="Cover letter do AI tạo ra")

# ==================== PAYMENT & QUOTA SCHEMAS ====================


class MoMoCreatePaymentResponse(BaseModel):
    order_id: str
    pay_url: str
    qr_code_url: Optional[str] = None
    deeplink: Optional[str] = None
    message: str


class QuotaStatusResponse(BaseModel):
    tier: UserTier
    ai_usage_count: int
    ai_limit: int
    remaining: int
    is_unlimited: bool


class MoMoIPNPayload(BaseModel):
    partnerCode: Optional[str] = None
    orderId: str
    requestId: Optional[str] = None
    amount: int
    orderInfo: Optional[str] = None
    orderType: Optional[str] = None
    transId: Optional[int] = None
    resultCode: int
    message: Optional[str] = None
    payType: Optional[str] = None
    responseTime: Optional[int] = None
    extraData: Optional[str] = None
    signature: Optional[str] = None

    model_config = ConfigDict(extra="allow")


# ==================== MOCK INTERVIEW SCHEMAS ====================


class MockInterviewQuestion(BaseModel):
    id: int
    question: str
    category: str = "Technical"  # Technical, Behavioral, Situational, Fit
    hint: Optional[str] = None


class MockInterviewStartResponse(BaseModel):
    job_id: int
    company_name: str
    position_title: str
    questions: List[MockInterviewQuestion]


class MockInterviewAnswerItem(BaseModel):
    question_id: int
    question: str
    answer: str = Field(..., min_length=2)


class MockInterviewEvaluateRequest(BaseModel):
    answers: List[MockInterviewAnswerItem]


class MockInterviewQuestionFeedback(BaseModel):
    question_id: int
    question: str
    user_answer: str
    score: int = Field(..., ge=0, le=100)
    feedback: str
    sample_answer: str


class MockInterviewEvaluationResponse(BaseModel):
    overall_score: int = Field(..., ge=0, le=100)
    summary: str
    strengths: List[str] = Field(default_factory=list)
    improvements: List[str] = Field(default_factory=list)
    detailed_feedback: List[MockInterviewQuestionFeedback] = Field(default_factory=list)
    action_plan: List[str] = Field(default_factory=list)


class ResumeExperience(BaseModel):
    role: str = ""
    company: str = ""
    dates: str = ""
    bullets: List[str] = Field(default_factory=list)


class ResumeProject(BaseModel):
    name: str = ""
    description: str = ""
    technologies: List[str] = Field(default_factory=list)


class TailoredResumeContent(BaseModel):
    personal_info: dict = Field(default_factory=dict)
    summary: str
    experience: List[ResumeExperience] = Field(default_factory=list)
    projects: List[ResumeProject] = Field(default_factory=list)
    skills: List[str] = Field(default_factory=list)
    match_score: Optional[int] = Field(default=None, ge=0, le=100)


class GeneratedResumeOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    job_id: int
    tailored_content_json: TailoredResumeContent
    template_name: str
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class ResumeUpdate(BaseModel):
    tailored_content_json: TailoredResumeContent
    template_name: str = "modern-ats"


class CandidateSettingsUpdate(BaseModel):
    is_open_to_work: Optional[bool] = None
    telegram_notifications_enabled: Optional[bool] = None
    phone_number: Optional[str] = Field(default=None, max_length=40)


class TelegramLinkCodeOut(BaseModel):
    code: str
    expires_in_seconds: int = 300
    bot_username: Optional[str] = None


class CandidateOut(BaseModel):
    candidate_id: uuid.UUID
    display_name: str
    headline: Optional[str] = None
    skills: List[str] = Field(default_factory=list)
    match_score: Optional[int] = None
    experience: List[ResumeExperience] = Field(default_factory=list)
    projects: List[ResumeProject] = Field(default_factory=list)


class CandidateListOut(BaseModel):
    items: List[CandidateOut]
    total: int


class RecruiterInviteRequest(BaseModel):
    position_title: str = Field(..., min_length=2, max_length=255)
    company_name: str = Field(..., min_length=2, max_length=255)
    message: Optional[str] = None


class RecruiterInviteOut(BaseModel):
    job_id: int
    candidate_id: uuid.UUID
    status: JobStatus


class MessageCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=5000)


class MessageOut(BaseModel):
    id: uuid.UUID
    conversation_id: uuid.UUID
    sender_id: uuid.UUID
    content: str
    is_read: bool
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class ConversationOut(BaseModel):
    id: uuid.UUID
    recruiter_id: uuid.UUID
    candidate_id: uuid.UUID
    job_id: int
    participant_name: str
    company_name: str
    position_title: str
    last_message: Optional[str] = None
    last_message_at: Optional[datetime] = None
    unread_count: int = 0


class ConversationListOut(BaseModel):
    items: List[ConversationOut]
    total: int


class MessagePageOut(BaseModel):
    items: List[MessageOut]
    total: int
    page: int
    limit: int
    total_pages: int


class NotificationOut(BaseModel):
    id: uuid.UUID
    title: str
    message: str
    type: str
    is_read: bool
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class NotificationListOut(BaseModel):
    items: List[NotificationOut]
    unread_count: int


class ContactUnlockOut(BaseModel):
    candidate_id: uuid.UUID
    email: EmailStr
    phone_number: Optional[str] = None
    credits_remaining: int


class GoogleCalendarStatusOut(BaseModel):
    connected: bool
    sync_enabled: bool


class AdminUserUpdate(BaseModel):
    role: Optional[UserRole] = None
    is_active: Optional[bool] = None


class AdminUserOut(BaseModel):
    id: uuid.UUID
    email: EmailStr
    full_name: str
    role: UserRole
    tier: UserTier
    is_active: bool
    recruiter_credits: int
    ai_usage_count: int
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class AdminUsersOut(BaseModel):
    items: List[AdminUserOut]
    total: int
    page: int
    limit: int


class AdminMonthMetric(BaseModel):
    month: str
    value: int


class AdminOverviewOut(BaseModel):
    total_users: int
    candidates: int
    recruiters: int
    pro_users: int
    pro_conversion_rate: float
    monthly_revenue_vnd: int
    gemini_ai_calls: int
    revenue_trend: List[AdminMonthMetric]
    user_growth: List[AdminMonthMetric]


class AdminPaymentOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    user_email: EmailStr
    momo_order_id: str
    momo_trans_id: Optional[str]
    amount: int
    status: str
    plan: str
    created_at: datetime


class AdminPaymentsOut(BaseModel):
    items: List[AdminPaymentOut]
    total: int
    page: int
    limit: int
