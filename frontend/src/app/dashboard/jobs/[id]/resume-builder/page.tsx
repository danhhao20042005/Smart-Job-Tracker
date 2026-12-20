"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Download, Loader2, Plus, Save, FileText, Trash2 } from "lucide-react";
import apiClient from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { useLanguage } from "@/context/language-context";
import type { GeneratedResume, JobOut, ResumeExperience, ResumeProject, TailoredResumeContent } from "@/lib/types";

const emptyContent: TailoredResumeContent = {
  personal_info: { name: "", email: "", phone: "", location: "" },
  summary: "",
  experience: [],
  projects: [],
  skills: [],
};

function normalizeContent(value: TailoredResumeContent): TailoredResumeContent {
  return {
    ...emptyContent,
    ...value,
    personal_info: { ...emptyContent.personal_info, ...(value.personal_info || {}) },
    experience: value.experience || [],
    projects: value.projects || [],
    skills: value.skills || [],
  };
}

export default function ResumeBuilderPage() {
  const params = useParams<{ id: string }>();
  const jobId = Number(params.id);
  const { user } = useAuth();
  const { pick } = useLanguage();
  const [job, setJob] = useState<JobOut | null>(null);
  const [jdText, setJdText] = useState("");
  const [resume, setResume] = useState<GeneratedResume | null>(null);
  const [content, setContent] = useState<TailoredResumeContent>(emptyContent);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!Number.isFinite(jobId)) return;
    let active = true;
    Promise.all([
      apiClient.get<JobOut>(`/api/v1/jobs/${jobId}`),
      apiClient.get<GeneratedResume>(`/api/v1/ai/jobs/${jobId}/resume`).catch(() => null),
    ]).then(([jobResult, resumeResult]) => {
      if (!active) return;
      setJob(jobResult.data);
      setJdText(jobResult.data.notes || "");
      if (resumeResult?.data) {
        setResume(resumeResult.data);
        setContent(normalizeContent(resumeResult.data.tailored_content_json));
      } else {
        setContent({
          ...emptyContent,
          personal_info: { name: user?.full_name || "", email: user?.email || "", phone: "", location: "" },
        });
      }
    }).catch((err: { response?: { data?: { detail?: string } } }) => {
      setError(err.response?.data?.detail || pick("Không tải được thông tin công việc.", "Could not load job details."));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [jobId, user?.email, user?.full_name, pick]);

  const updatePersonal = (key: string, value: string) => setContent((current) => ({
    ...current,
    personal_info: { ...current.personal_info, [key]: value },
  }));

  const generate = async () => {
    setGenerating(true); setError(""); setNotice("");
    try {
      const payload = jdText.trim() ? { job_description: jdText.trim() } : {};
      const result = await apiClient.post<GeneratedResume>(`/api/v1/ai/jobs/${jobId}/tailor-resume`, payload);
      setResume(result.data);
      setContent(normalizeContent(result.data.tailored_content_json));
      setNotice(
        pick(
          "Đã tạo CV tối ưu theo JD. Bạn có thể chỉnh sửa trực tiếp rồi bấm Lưu hoặc Xuất PDF.",
          "Tailored resume generated from the JD. You can edit it directly, then Save or Export PDF."
        )
      );
    } catch (err: unknown) {
      const apiError = err as { response?: { status?: number; data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || pick("Không thể tạo CV lúc này.", "Could not generate resume right now."));
    } finally { setGenerating(false); }
  };

  const save = async () => {
    if (!resume) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const result = await apiClient.put<GeneratedResume>(`/api/v1/ai/resumes/${resume.id}`, {
        tailored_content_json: content,
        template_name: resume.template_name || "modern-ats",
      });
      setResume(result.data);
      setNotice(pick("Đã lưu chỉnh sửa CV.", "Resume changes saved."));
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || pick("Không lưu được CV.", "Could not save resume."));
    } finally { setSaving(false); }
  };

  const updateExperience = (index: number, data: Partial<ResumeExperience>) => setContent((current) => ({
    ...current,
    experience: current.experience.map((item, itemIndex) => itemIndex === index ? { ...item, ...data } : item),
  }));
  const updateProject = (index: number, data: Partial<ResumeProject>) => setContent((current) => ({
    ...current,
    projects: current.projects.map((item, itemIndex) => itemIndex === index ? { ...item, ...data } : item),
  }));
  const skillText = useMemo(() => content.skills.join(", "), [content.skills]);

  if (loading) return <div className="flex h-72 items-center justify-center"><Loader2 className="animate-spin" /></div>;
  if (!job) return <div className="card">{error || pick("Không tìm thấy công việc.", "Job not found.")}</div>;

  return (
    <div className="space-y-5">
      <style jsx global>{`
        @media print {
          @page { size: A4; margin: 16mm; }
          html, body { background: #fff !important; color: #111827 !important; color-scheme: light !important; }
          body * { visibility: hidden !important; }
          #resume-print, #resume-print * { visibility: visible !important; }
          #resume-print { position: absolute; inset: 0; width: 100%; padding: 0 !important; margin: 0 !important; box-shadow: none !important; border: 0 !important; }
          .no-print { display: none !important; }
          .resume-section { break-inside: avoid; }
        }
      `}</style>
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/dashboard/jobs" className="text-xs text-indigo-700 hover:text-indigo-700">
            ← {pick("Đơn ứng tuyển", "Applications")}
          </Link>
          <h1 className="mt-2 text-2xl font-bold">{pick("Trình tạo CV chuẩn ATS", "ATS Resume Builder")}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <p className="text-sm text-[var(--color-text-secondary)]">{job.position_title} · {job.company_name}</p>
            {typeof content.match_score === "number" && (
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-500/30">
                {pick("Độ phù hợp ATS:", "ATS Match:")} {content.match_score}/100
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={generate} disabled={generating} className="btn btn-primary">
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            {generating ? pick("Đang tối ưu...", "Tailoring...") : pick("Tạo CV theo JD", "Tailor CV to JD")}
          </button>
          <button onClick={save} disabled={!resume || saving} className="btn btn-ghost">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {pick("Lưu", "Save")}
          </button>
          <button onClick={() => window.print()} disabled={!resume && !content.summary} className="btn btn-ghost">
            <Download className="h-4 w-4" /> {pick("Xuất PDF", "Export PDF")}
          </button>
        </div>
      </div>
      {error && <div className="no-print rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-700">{error}</div>}
      {notice && <div className="no-print rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700">{notice}</div>}
      <div className="no-print card space-y-2">
        <label className="block text-xs font-semibold text-[var(--color-text-secondary)]">
          {pick("Mô tả công việc (JD) dùng để tối ưu CV", "Job Description (JD) used to tailor your CV")}
        </label>
        <textarea
          className="input min-h-24 w-full text-sm"
          value={jdText}
          onChange={(e) => setJdText(e.target.value)}
          placeholder={pick(
            "Dán mô tả công việc (JD) vào đây để AI ưu tiên đúng kỹ năng và kinh nghiệm phù hợp nhất...",
            "Paste the Job Description (JD) here so AI prioritizes the most relevant skills and experience..."
          )}
        />
        <p className="text-xs text-[var(--color-text-muted)]">
          {pick(
            "Hệ thống sẽ dùng CV đính kèm của đơn này (hoặc tự động lấy CV mới nhất bạn đã tải lên) kết hợp với JD ở trên.",
            "Uses the CV attached to this job (or automatically falls back to your most recently uploaded CV) together with the JD above."
          )}
        </p>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(320px,0.9fr)_minmax(520px,1.1fr)]">
        <section className="no-print card space-y-5">
          <h2 className="text-lg font-semibold">{pick("Nội dung chỉnh sửa", "Edit content")}</h2>
          <div className="grid grid-cols-2 gap-3">
            {(["name", "email", "phone", "location"] as const).map((field) => (
              <label key={field} className="text-xs text-[var(--color-text-secondary)]">
                {field === "name"
                  ? pick("Họ tên", "Full name")
                  : field === "email"
                  ? "Email"
                  : field === "phone"
                  ? pick("Điện thoại", "Phone")
                  : pick("Địa điểm", "Location")}
                <input className="input mt-1 w-full" value={content.personal_info[field] || ""} onChange={(event) => updatePersonal(field, event.target.value)} />
              </label>
            ))}
          </div>
          <label className="block text-xs text-[var(--color-text-secondary)]">
            {pick("Tóm tắt chuyên môn", "Professional summary")}
            <textarea className="input mt-1 min-h-28 w-full" value={content.summary} onChange={(event) => setContent({ ...content, summary: event.target.value })} />
          </label>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">{pick("Kinh nghiệm", "Experience")}</h3>
              <button className="btn btn-ghost px-2 py-1" onClick={() => setContent({ ...content, experience: [...content.experience, { role: "", company: "", dates: "", bullets: [] }] })}>
                <Plus className="h-4 w-4" />{pick("Thêm", "Add")}
              </button>
            </div>
            {content.experience.map((item, index) => (
              <div key={index} className="space-y-2 rounded-lg border border-[var(--color-border)] p-3">
                <div className="grid grid-cols-2 gap-2">
                  <input className="input" placeholder={pick("Chức danh", "Role")} value={item.role} onChange={(e) => updateExperience(index, { role: e.target.value })} />
                  <input className="input" placeholder={pick("Công ty", "Company")} value={item.company} onChange={(e) => updateExperience(index, { company: e.target.value })} />
                </div>
                <input className="input w-full" placeholder={pick("Thời gian", "Dates")} value={item.dates} onChange={(e) => updateExperience(index, { dates: e.target.value })} />
                <textarea className="input min-h-24 w-full" placeholder={pick("Mỗi thành tựu một dòng", "One achievement per line")} value={item.bullets.join("\n")} onChange={(e) => updateExperience(index, { bullets: e.target.value.split("\n") })} />
                <button className="text-xs text-rose-700" onClick={() => setContent({ ...content, experience: content.experience.filter((_, i) => i !== index) })}>
                  <Trash2 className="mr-1 inline h-3 w-3" />{pick("Xóa mục", "Remove")}
                </button>
              </div>
            ))}
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">{pick("Dự án", "Projects")}</h3>
              <button className="btn btn-ghost px-2 py-1" onClick={() => setContent({ ...content, projects: [...content.projects, { name: "", description: "", technologies: [] }] })}>
                <Plus className="h-4 w-4" />{pick("Thêm", "Add")}
              </button>
            </div>
            {content.projects.map((item, index) => (
              <div key={index} className="space-y-2 rounded-lg border border-[var(--color-border)] p-3">
                <input className="input w-full" placeholder={pick("Tên dự án", "Project name")} value={item.name} onChange={(e) => updateProject(index, { name: e.target.value })} />
                <textarea className="input min-h-20 w-full" placeholder={pick("Mô tả", "Description")} value={item.description} onChange={(e) => updateProject(index, { description: e.target.value })} />
                <input className="input w-full" placeholder={pick("Công nghệ, phân cách bằng dấu phẩy", "Technologies, comma separated")} value={item.technologies.join(", ")} onChange={(e) => updateProject(index, { technologies: e.target.value.split(",").map((value) => value.trim()).filter(Boolean) })} />
                <button className="text-xs text-rose-700" onClick={() => setContent({ ...content, projects: content.projects.filter((_, i) => i !== index) })}>
                  <Trash2 className="mr-1 inline h-3 w-3" />{pick("Xóa mục", "Remove")}
                </button>
              </div>
            ))}
          </div>
          <label className="block text-xs text-[var(--color-text-secondary)]">
            {pick("Kỹ năng", "Skills")}
            <textarea className="input mt-1 min-h-20 w-full" value={skillText} onChange={(event) => setContent({ ...content, skills: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) })} />
          </label>
        </section>

        <article id="resume-print" className="resume-paper min-h-[800px] rounded-xl bg-white p-10 text-slate-800 shadow-xl">
          <header className="border-b-2 border-slate-200 pb-5">
            <h1 className="text-3xl font-bold tracking-tight">{content.personal_info.name || pick("Họ và tên", "Full Name")}</h1>
            <p className="mt-2 text-sm text-slate-600">{[content.personal_info.email, content.personal_info.phone, content.personal_info.location].filter(Boolean).join(" · ")}</p>
            <p className="mt-2 text-xs uppercase tracking-widest text-slate-500">{job.position_title} · {job.company_name}</p>
          </header>
          <section className="resume-section py-5">
            <h2 className="mb-2 border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider">{pick("Tóm tắt", "Summary")}</h2>
            <p className="whitespace-pre-line text-sm leading-6">
              {content.summary || pick("Bản tóm tắt chuyên môn sẽ xuất hiện tại đây.", "Your professional summary will appear here.")}
            </p>
          </section>
          {content.experience.length > 0 && (
            <section className="resume-section py-3">
              <h2 className="mb-3 border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider">{pick("Kinh nghiệm", "Experience")}</h2>
              {content.experience.map((item, index) => (
                <div key={index} className="mb-4">
                  <div className="flex justify-between gap-3 text-sm"><strong>{item.role}</strong><span className="text-slate-500">{item.dates}</span></div>
                  <p className="text-sm italic text-slate-600">{item.company}</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-5">{item.bullets.filter(Boolean).map((bullet, i) => <li key={i}>{bullet}</li>)}</ul>
                </div>
              ))}
            </section>
          )}
          {content.projects.length > 0 && (
            <section className="resume-section py-3">
              <h2 className="mb-3 border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider">{pick("Dự án", "Projects")}</h2>
              {content.projects.map((project, index) => (
                <div key={index} className="mb-3">
                  <strong className="text-sm">{project.name}</strong>
                  <p className="text-sm leading-5">{project.description}</p>
                  <p className="text-xs text-slate-500">{project.technologies.join(" · ")}</p>
                </div>
              ))}
            </section>
          )}
          {content.skills.length > 0 && (
            <section className="resume-section py-3">
              <h2 className="mb-2 border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider">{pick("Kỹ năng", "Skills")}</h2>
              <p className="text-sm leading-6">{content.skills.join(" · ")}</p>
            </section>
          )}
          {content.match_score != null && (
            <p className="no-print mt-8 text-xs text-slate-600">
              {pick(`Mức độ phù hợp với công việc: ${content.match_score}/100`, `Job match score: ${content.match_score}/100`)}
            </p>
          )}
        </article>
      </div>
    </div>
  );
}
