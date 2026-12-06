// ==================== ENUMS ====================
export enum JobStatus {
  SAVED = "SAVED",
  APPLIED = "APPLIED",
  INTERVIEWING = "INTERVIEWING",
  OFFERED = "OFFERED",
  REJECTED = "REJECTED",
  INVITED = "INVITED",
}

export enum UserTier {
  FREE = "FREE",
  PRO = "PRO",
}

export enum UserRole {
  CANDIDATE = "CANDIDATE",
  RECRUITER = "RECRUITER",
  ADMIN = "ADMIN",
}

// ==================== USER TYPES ====================
export interface User {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  tier: UserTier;
  ai_usage_count: number;
  role: UserRole;
  is_open_to_work: boolean;
  telegram_chat_id: string | null;
  telegram_notifications_enabled: boolean;
  phone_number?: string | null;
  recruiter_credits: number;
}

export interface UserRegister {
  full_name: string;
  email: string;
  password: string;
  role?: UserRole;
}

export interface UserLogin {
  username: string; // OAuth2 form expects "username"
  password: string;
}

export interface Token {
  access_token: string;
  token_type: string;
  user: User;
}

// ==================== JOB TYPES ====================
export interface JobOut {
  id: number;
  user_id: string;
  company_name: string;
  position_title: string;
  job_url: string | null;
  location: string | null;
  salary_range: string | null;
  status: JobStatus;
  notes: string | null;
  applied_date: string | null;
  interview_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface JobCreate {
  company_name: string;
  position_title: string;
  job_url?: string | null;
  location?: string | null;
  salary_range?: string | null;
  status?: JobStatus;
  notes?: string | null;
  applied_date?: string | null;
  interview_date?: string | null;
}

export interface JobUpdate {
  company_name?: string | null;
  position_title?: string | null;
  job_url?: string | null;
  location?: string | null;
  salary_range?: string | null;
  status?: JobStatus | null;
  notes?: string | null;
  applied_date?: string | null;
  interview_date?: string | null;
}

export interface JobPaginatedResponse {
  items: JobOut[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

// ==================== ANALYTICS TYPES ====================
export interface AnalyticsOverviewResponse {
  total_applications: number;
  status_counts: Record<string, number>;
  interview_rate: number;
  recent_applications: JobOut[];
}

// ==================== ATTACHMENT TYPES ====================
export interface AttachmentOut {
  id: string;
  job_id: number;
  filename: string;
  file_url: string;
  file_type: string;
  file_size: number; // bytes
  created_at: string;
}

// ==================== AI TYPES ====================

export interface AIMatchScoreRequest {
  job_description: string;
}

export interface AIMatchScoreResponse {
  match_score: number;         // 0-100
  missing_keywords: string[];
  strengths: string[];
  improvements: string[];
}

export interface AICoverLetterRequest {
  company_name?: string | null;
  position_title?: string | null;
}

export interface AICoverLetterResponse {
  cover_letter: string;
}

// ==================== PAYMENT & QUOTA TYPES ====================

export interface MoMoCreatePaymentResponse {
  order_id: string;
  pay_url: string;
  qr_code_url?: string | null;
  deeplink?: string | null;
  message: string;
}

export interface QuotaStatusResponse {
  tier: UserTier;
  ai_usage_count: number;
  ai_limit: number;
  remaining: number;
  is_unlimited: boolean;
}

// ==================== MOCK INTERVIEW TYPES ====================

export interface MockInterviewQuestion {
  id: number;
  question: string;
  category: string;
  hint?: string | null;
}

export interface MockInterviewStartResponse {
  job_id: number;
  company_name: string;
  position_title: string;
  questions: MockInterviewQuestion[];
}

export interface MockInterviewAnswerItem {
  question_id: number;
  question: string;
  answer: string;
}

export interface MockInterviewQuestionFeedback {
  question_id: number;
  question: string;
  user_answer: string;
  score: number;
  feedback: string;
  sample_answer: string;
}

export interface MockInterviewEvaluationResponse {
  overall_score: number;
  summary: string;
  strengths: string[];
  improvements: string[];
  detailed_feedback: MockInterviewQuestionFeedback[];
  action_plan: string[];
}

export interface ResumeExperience {
  role: string;
  company: string;
  dates: string;
  bullets: string[];
}

export interface ResumeProject {
  name: string;
  description: string;
  technologies: string[];
}

export interface TailoredResumeContent {
  personal_info: Record<string, string>;
  summary: string;
  experience: ResumeExperience[];
  projects: ResumeProject[];
  skills: string[];
  match_score?: number | null;
}

export interface GeneratedResume {
  id: string;
  user_id: string;
  job_id: number;
  tailored_content_json: TailoredResumeContent;
  template_name: string;
  created_at: string;
}

export interface CandidateProfile {
  candidate_id: string;
  display_name: string;
  headline?: string | null;
  skills: string[];
  match_score?: number | null;
  experience: ResumeExperience[];
  projects: ResumeProject[];
}

export interface ConversationSummary {
  id: string;
  recruiter_id: string;
  candidate_id: string;
  job_id: number;
  participant_name: string;
  company_name: string;
  position_title: string;
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
}

export interface ContactUnlock {
  candidate_id: string;
  email: string;
  phone_number: string | null;
  credits_remaining: number;
}

export interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  tier: UserTier;
  is_active: boolean;
  recruiter_credits: number;
  ai_usage_count: number;
  created_at: string;
}

export interface AdminOverview {
  total_users: number;
  candidates: number;
  recruiters: number;
  pro_users: number;
  pro_conversion_rate: number;
  monthly_revenue_vnd: number;
  gemini_ai_calls: number;
  revenue_trend: { month: string; value: number }[];
  user_growth: { month: string; value: number }[];
}

export interface AdminPayment {
  id: string;
  user_id: string;
  user_email: string;
  momo_order_id: string;
  momo_trans_id: string | null;
  amount: number;
  status: string;
  plan: string;
  created_at: string;
}

