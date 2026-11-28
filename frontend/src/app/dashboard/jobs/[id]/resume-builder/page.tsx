"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Download, Loader2, Plus, Save, FileText, Trash2 } from "lucide-react";
import apiClient from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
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
  const [job, setJob] = useState<JobOut | null>(null);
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
      setError(err.response?.data?.detail || "Không tải được thông tin công việc.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [jobId, user?.email, user?.full_name]);

  const updatePersonal = (key: string, value: string) => setContent((current) => ({
    ...current,
    personal_info: { ...current.personal_info, [key]: value },
  }));

  const generate = async () => {
    setGenerating(true); setError(""); setNotice("");
    try {
      const result = await apiClient.post<GeneratedResume>(`/api/v1/ai/jobs/${jobId}/tailor-resume`);
      setResume(result.data);
      setContent(normalizeContent(result.data.tailored_content_json));
      setNotice("Đã tạo CV theo mô tả công việc. Bạn có thể chỉnh sửa trước khi xuất PDF.");
    } catch (err: unknown) {
      const apiError = err as { response?: { status?: number; data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || "Không thể tạo CV lúc này.");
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
      setNotice("Đã lưu chỉnh sửa CV.");
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || "Không lưu được CV.");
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
  if (!job) return <div className="card">{error || "Không tìm thấy công việc."}</div>;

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
          <Link href="/dashboard/jobs" className="text-xs text-indigo-700 hover:text-indigo-700">← Đơn ứng tuyển</Link>
          <h1 className="mt-2 text-2xl font-bold">Resume Builder</h1>
          <p className="text-sm text-[var(--color-text-secondary)]">{job.position_title} · {job.company_name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={generate} disabled={generating} className="btn btn-primary">
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            {generating ? "Đang tối ưu..." : "Tạo CV theo JD"}
          </button>
          <button onClick={save} disabled={!resume || saving} className="btn btn-ghost">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Lưu
          </button>
          <button onClick={() => window.print()} disabled={!resume} className="btn btn-ghost">
            <Download className="h-4 w-4" /> Xuất PDF
          </button>
        </div>
      </div>
      {error && <div className="no-print rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-700">{error}</div>}
      {notice && <div className="no-print rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700">{notice}</div>}
      {!resume && <div className="no-print rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-4 text-sm text-[var(--color-text-secondary)]">Tải CV vào phần tệp đính kèm của đơn này và thêm nội dung JD vào ghi chú, sau đó chọn “Tạo CV theo JD”.</div>}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(320px,0.9fr)_minmax(520px,1.1fr)]">
        <section className="no-print card space-y-5">
          <h2 className="text-lg font-semibold">Nội dung chỉnh sửa</h2>
          <div className="grid grid-cols-2 gap-3">
            {(["name", "email", "phone", "location"] as const).map((field) => (
              <label key={field} className="text-xs text-[var(--color-text-secondary)]">
                {field === "name" ? "Họ tên" : field === "email" ? "Email" : field === "phone" ? "Điện thoại" : "Địa điểm"}
                <input className="input mt-1 w-full" value={content.personal_info[field] || ""} onChange={(event) => updatePersonal(field, event.target.value)} />
              </label>
            ))}
          </div>
          <label className="block text-xs text-[var(--color-text-secondary)]">Tóm tắt chuyên môn<textarea className="input mt-1 min-h-28 w-full" value={content.summary} onChange={(event) => setContent({ ...content, summary: event.target.value })} /></label>
          <div className="space-y-3">
            <div className="flex items-center justify-between"><h3 className="font-semibold">Kinh nghiệm</h3><button className="btn btn-ghost px-2 py-1" onClick={() => setContent({ ...content, experience: [...content.experience, { role: "", company: "", dates: "", bullets: [] }] })}><Plus className="h-4 w-4" />Thêm</button></div>
            {content.experience.map((item, index) => <div key={index} className="space-y-2 rounded-lg border border-[var(--color-border)] p-3">
              <div className="grid grid-cols-2 gap-2"><input className="input" placeholder="Chức danh" value={item.role} onChange={(e) => updateExperience(index, { role: e.target.value })} /><input className="input" placeholder="Công ty" value={item.company} onChange={(e) => updateExperience(index, { company: e.target.value })} /></div>
              <input className="input w-full" placeholder="Thời gian" value={item.dates} onChange={(e) => updateExperience(index, { dates: e.target.value })} />
              <textarea className="input min-h-24 w-full" placeholder="Mỗi thành tựu một dòng" value={item.bullets.join("\n")} onChange={(e) => updateExperience(index, { bullets: e.target.value.split("\n") })} />
              <button className="text-xs text-rose-700" onClick={() => setContent({ ...content, experience: content.experience.filter((_, i) => i !== index) })}><Trash2 className="mr-1 inline h-3 w-3" />Xóa mục</button>
            </div>)}
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between"><h3 className="font-semibold">Dự án</h3><button className="btn btn-ghost px-2 py-1" onClick={() => setContent({ ...content, projects: [...content.projects, { name: "", description: "", technologies: [] }] })}><Plus className="h-4 w-4" />Thêm</button></div>
            {content.projects.map((item, index) => <div key={index} className="space-y-2 rounded-lg border border-[var(--color-border)] p-3">
              <input className="input w-full" placeholder="Tên dự án" value={item.name} onChange={(e) => updateProject(index, { name: e.target.value })} />
              <textarea className="input min-h-20 w-full" placeholder="Mô tả" value={item.description} onChange={(e) => updateProject(index, { description: e.target.value })} />
              <input className="input w-full" placeholder="Công nghệ, phân cách bằng dấu phẩy" value={item.technologies.join(", ")} onChange={(e) => updateProject(index, { technologies: e.target.value.split(",").map((value) => value.trim()).filter(Boolean) })} />
              <button className="text-xs text-rose-700" onClick={() => setContent({ ...content, projects: content.projects.filter((_, i) => i !== index) })}><Trash2 className="mr-1 inline h-3 w-3" />Xóa mục</button>
            </div>)}
          </div>
          <label className="block text-xs text-[var(--color-text-secondary)]">Kỹ năng<textarea className="input mt-1 min-h-20 w-full" value={skillText} onChange={(event) => setContent({ ...content, skills: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) })} /></label>
        </section>

        <article id="resume-print" className="resume-paper min-h-[800px] rounded-xl bg-white p-10 text-slate-800 shadow-xl">
          <header className="border-b-2 border-slate-200 pb-5">
            <h1 className="text-3xl font-bold tracking-tight">{content.personal_info.name || "Họ và tên"}</h1>
            <p className="mt-2 text-sm text-slate-600">{[content.personal_info.email, content.personal_info.phone, content.personal_info.location].filter(Boolean).join(" · ")}</p>
            <p className="mt-2 text-xs uppercase tracking-widest text-slate-500">{job.position_title} · {job.company_name}</p>
          </header>
          <section className="resume-section py-5"><h2 className="mb-2 border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider">Tóm tắt</h2><p className="whitespace-pre-line text-sm leading-6">{content.summary || "Bản tóm tắt chuyên môn sẽ xuất hiện tại đây."}</p></section>
          {content.experience.length > 0 && <section className="resume-section py-3"><h2 className="mb-3 border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider">Kinh nghiệm</h2>{content.experience.map((item, index) => <div key={index} className="mb-4"><div className="flex justify-between gap-3 text-sm"><strong>{item.role}</strong><span className="text-slate-500">{item.dates}</span></div><p className="text-sm italic text-slate-600">{item.company}</p><ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-5">{item.bullets.filter(Boolean).map((bullet, i) => <li key={i}>{bullet}</li>)}</ul></div>)}</section>}
          {content.projects.length > 0 && <section className="resume-section py-3"><h2 className="mb-3 border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider">Dự án</h2>{content.projects.map((project, index) => <div key={index} className="mb-3"><strong className="text-sm">{project.name}</strong><p className="text-sm leading-5">{project.description}</p><p className="text-xs text-slate-500">{project.technologies.join(" · ")}</p></div>)}</section>}
          {content.skills.length > 0 && <section className="resume-section py-3"><h2 className="mb-2 border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wider">Kỹ năng</h2><p className="text-sm leading-6">{content.skills.join(" · ")}</p></section>}
          {content.match_score != null && <p className="no-print mt-8 text-xs text-slate-600">Mức độ phù hợp với công việc: {content.match_score}/100</p>}
        </article>
      </div>
    </div>
  );
}
