import React, { useRef, useState } from "react";
import {
  Upload,
  FileText,
  Trash2,
  RefreshCw,
  ClipboardPaste,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
} from "lucide-react";
import { uploadFormWithProgress } from "../lib/api";

export const INTERVIEW_ROUNDS = [
  "Aptitude Test",
  "Technical Round 1",
  "Technical Round 2",
  "Coding Round",
  "HR Round",
  "Managerial Round",
  "Final Round",
  "Other",
] as const;

export interface CandidateSubmissionState {
  companyName: string;
  rolePosition: string;
  roundOption: string;
  customRound: string;
  jobDescription: string;
  introduction: string;
  resumeMode: "UPLOAD" | "PASTE";
  resumeFile: File | null;
  resumeFileName: string;
  resumeFileSize: number;
  resumeText: string;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function resolveRoundValue(roundOption: string, customRound: string): string {
  if (roundOption === "Other") {
    return customRound.trim();
  }
  return roundOption.trim();
}

export function splitRoundValue(round: string): {
  roundOption: string;
  customRound: string;
} {
  const trimmed = (round || "").trim();
  if (!trimmed) return { roundOption: "", customRound: "" };
  if ((INTERVIEW_ROUNDS as readonly string[]).includes(trimmed) && trimmed !== "Other") {
    return { roundOption: trimmed, customRound: "" };
  }
  return { roundOption: "Other", customRound: trimmed };
}

interface Props {
  value: CandidateSubmissionState;
  onChange: (next: CandidateSubmissionState) => void;
  requireCompanyAndRound?: boolean;
}

export function CandidateSubmissionFields({
  value,
  onChange,
  requireCompanyAndRound = true,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const introWordCount = countWords(value.introduction);

  async function processResumeFile(file: File) {
    setUploadError(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
      setUploadError("Only PDF or DOCX files are supported.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError("Resume file size must be 5 MB or less.");
      return;
    }

    setUploading(true);
    setUploadProgress(10);
    try {
      const fd = new FormData();
      fd.append("resume", file);
      const parsed = await uploadFormWithProgress<{
        fileName: string;
        fileSize: number;
        extractedText: string;
      }>("/api/public/parse-resume", fd, (pct) => setUploadProgress(pct));

      onChange({
        ...value,
        resumeMode: "UPLOAD",
        resumeFile: file,
        resumeFileName: parsed.fileName,
        resumeFileSize: parsed.fileSize,
        resumeText: parsed.extractedText,
      });
      setShowPreview(true);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Failed to parse resume file"
      );
    } finally {
      setUploading(false);
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processResumeFile(file);
  }

  function handleRemoveResume() {
    if (fileInputRef.current) fileInputRef.current.value = "";
    onChange({
      ...value,
      resumeFile: null,
      resumeFileName: "",
      resumeFileSize: 0,
      resumeText: "",
    });
    setUploadProgress(0);
    setUploadError(null);
    setShowPreview(false);
  }

  return (
    <div className="space-y-4">
      {/* Company Name, Role / Position & Interview Round */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Company Name {requireCompanyAndRound ? "*" : ""}
          </label>
          <input
            type="text"
            required={requireCompanyAndRound}
            placeholder="e.g. TCS, Infosys, Google"
            value={value.companyName}
            onChange={(e) =>
              onChange({ ...value, companyName: e.target.value })
            }
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Role / Position {requireCompanyAndRound ? "*" : ""}
          </label>
          <input
            type="text"
            required={requireCompanyAndRound}
            placeholder="e.g. Software Engineer, Java Developer"
            value={value.rolePosition}
            onChange={(e) =>
              onChange({ ...value, rolePosition: e.target.value })
            }
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Interview Round {requireCompanyAndRound ? "*" : ""}
        </label>
        <select
          required={requireCompanyAndRound}
          value={value.roundOption}
          onChange={(e) =>
            onChange({ ...value, roundOption: e.target.value })
          }
          className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <option value="">Select interview round...</option>
          {INTERVIEW_ROUNDS.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      {value.roundOption === "Other" && (
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Custom Round Name {requireCompanyAndRound ? "*" : ""}
          </label>
          <input
            type="text"
            required={requireCompanyAndRound}
            placeholder="Enter the interview round name"
            value={value.customRound}
            onChange={(e) =>
              onChange({ ...value, customRound: e.target.value })
            }
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>
      )}

      {/* Resume Submission */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Resume Submission (PDF/DOCX or Copy/Paste)
          </label>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => onChange({ ...value, resumeMode: "UPLOAD" })}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                value.resumeMode === "UPLOAD"
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              <Upload className="h-3 w-3" />
              Upload File
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...value, resumeMode: "PASTE" })}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                value.resumeMode === "PASTE"
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              <ClipboardPaste className="h-3 w-3" />
              Copy / Paste
            </button>
          </div>
        </div>

        {uploadError && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{uploadError}</span>
          </div>
        )}

        {value.resumeMode === "UPLOAD" ? (
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) processResumeFile(file);
              }}
            />

            {!value.resumeFileName ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
                  dragActive
                    ? "border-blue-500 bg-blue-50/70 dark:bg-blue-950/30"
                    : "border-slate-300 bg-white hover:border-blue-400 dark:border-slate-700 dark:bg-slate-900/60"
                }`}
              >
                <Upload className="h-6 w-6 text-blue-600 dark:text-blue-400" />
                <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Drag &amp; drop your resume here, or{" "}
                  <span className="text-blue-600 dark:text-blue-400 underline">
                    browse
                  </span>
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  Supports PDF or DOCX (max 5 MB)
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-white p-3 dark:border-emerald-800/60 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {value.resumeFileName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {value.resumeFileSize
                          ? `${(value.resumeFileSize / 1024).toFixed(1)} KB`
                          : "Uploaded"}{" "}
                        • Ready
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowPreview((p) => !p)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {showPreview ? (
                        <>
                          <EyeOff className="h-3 w-3" />
                          Hide
                        </>
                      ) : (
                        <>
                          <Eye className="h-3 w-3" />
                          Preview
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveResume}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  </div>
                </div>

                {showPreview && (
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-700 whitespace-pre-wrap dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                    {value.resumeText || "No text could be extracted from this file."}
                  </div>
                )}
              </div>
            )}

            {uploading && (
              <div className="mt-2.5">
                <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Uploading &amp; reading resume...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div
                    className="h-full bg-blue-600 transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            <textarea
              rows={5}
              placeholder="Paste your complete resume text here (education, skills, projects, experience)..."
              value={value.resumeText}
              onChange={(e) =>
                onChange({
                  ...value,
                  resumeMode: "PASTE",
                  resumeFile: null,
                  resumeFileName: "",
                  resumeFileSize: 0,
                  resumeText: e.target.value,
                })
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{countWords(value.resumeText)} words</span>
              {value.resumeText && (
                <button
                  type="button"
                  onClick={handleRemoveResume}
                  className="text-red-600 hover:underline dark:text-red-400 cursor-pointer"
                >
                  Clear resume text
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Company Job Description */}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Company Job Description
          </label>
          <span className="text-[11px] text-slate-400">
            {countWords(value.jobDescription)} words
          </span>
        </div>
        <textarea
          rows={4}
          placeholder="Paste the complete job description (responsibilities, required skills, qualifications)..."
          value={value.jobDescription}
          onChange={(e) =>
            onChange({ ...value, jobDescription: e.target.value })
          }
          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </div>

      {/* Candidate Introduction */}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Candidate Introduction
          </label>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <CheckCircle2 className="h-3 w-3 text-emerald-500" />
            {introWordCount} {introWordCount === 1 ? "word" : "words"}
          </span>
        </div>
        <textarea
          rows={3}
          placeholder="Write a short introduction you would like to speak during the interview..."
          value={value.introduction}
          onChange={(e) =>
            onChange({ ...value, introduction: e.target.value })
          }
          className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </div>
    </div>
  );
}
