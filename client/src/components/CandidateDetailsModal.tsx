import { useEffect, useState } from "react";
import {
  X,
  Copy,
  Check,
  Download,
  Volume2,
  Square,
  FileText,
  Briefcase,
  MessageSquareQuote,
  Clock,
} from "lucide-react";
import { apiUrl } from "../lib/api";

export interface AdminBookingDetail {
  id: string;
  bookingCode: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  timezone: string;
  status: string;
  candidate: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    companyName: string | null;
    round: string | null;
    message: string | null;
    jobDescription: string | null;
    introduction: string | null;
    resumeText: string | null;
    resumeSource: string | null;
    resumeFileName: string | null;
    resumeFileSize: number | null;
    resumeUpdatedAt: string | null;
    jdUpdatedAt: string | null;
    introUpdatedAt: string | null;
    submissionUpdatedAt: string | null;
  };
}

interface Props {
  booking: AdminBookingDetail;
  onClose: () => void;
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function CandidateDetailsModal({ booking, onClose }: Props) {
  const c = booking.candidate;
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function handleCopy(key: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  function handleReadAloud(key: string, text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      alert("Read Aloud is not supported in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    if (speakingKey === key) {
      setSpeakingKey(null);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    utterance.onend = () => setSpeakingKey(null);
    utterance.onerror = () => setSpeakingKey(null);
    setSpeakingKey(key);
    window.speechSynthesis.speak(utterance);
  }

  function handleStopSpeech() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingKey(null);
  }

  const introWords = c.introduction?.trim()
    ? c.introduction.trim().split(/\s+/).length
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {c.fullName}
              </h2>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {booking.bookingCode}
              </span>
              {c.submissionUpdatedAt && (
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                  <Clock className="h-3 w-3" />
                  Updated {new Date(c.submissionUpdatedAt).toLocaleString()}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {c.email} • {c.phone} • {c.companyName || "Company not specified"} •{" "}
              {c.round || "Round not specified"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {speakingKey && (
              <button
                type="button"
                onClick={handleStopSpeech}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100 dark:bg-red-950/50 dark:text-red-400 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" />
                Stop Audio
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Booking & Personal Summary */}
          <div className="grid gap-4 sm:grid-cols-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40">
            <div>
              <p className="text-slate-500 dark:text-slate-400">Interview Slot</p>
              <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                {booking.bookingDate} ({booking.durationMinutes} min)
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                {new Date(booking.startTime).toLocaleTimeString("en-US", {
                  timeStyle: "short",
                  timeZone: booking.timezone,
                })}{" "}
                –{" "}
                {new Date(booking.endTime).toLocaleTimeString("en-US", {
                  timeStyle: "short",
                  timeZone: booking.timezone,
                })}{" "}
                ({booking.timezone})
              </p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-slate-400">
                Company &amp; Round
              </p>
              <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                {c.companyName || "Not specified"}
              </p>
              <p className="text-blue-600 dark:text-blue-400 font-medium">
                {c.round || "Round not specified"}
              </p>
            </div>
            <div>
              <p className="text-slate-500 dark:text-slate-400">Candidate Note</p>
              <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                {c.message || "No additional note provided."}
              </p>
            </div>
          </div>

          {/* Submitted Materials: Resume, JD, Introduction */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Resume */}
            <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Candidate Resume
                  </h3>
                  {c.resumeSource && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {c.resumeSource === "UPLOAD"
                        ? c.resumeFileName || "Uploaded File"
                        : "Pasted Text"}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {c.resumeText && (
                    <button
                      type="button"
                      onClick={() => handleCopy("resume", c.resumeText!)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      {copiedKey === "resume" ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Copy
                    </button>
                  )}
                  {(c.resumeFileName || c.resumeText) && (
                    <a
                      href={apiUrl(`/api/admin/bookings/${booking.id}/resume`)}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-300"
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </a>
                  )}
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 whitespace-pre-wrap dark:bg-slate-950 dark:text-slate-300">
                {c.resumeText || "No resume submitted."}
              </div>
            </section>

            {/* Job Description & Candidate Introduction */}
            <div className="space-y-4">
              <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Company Job Description
                    </h3>
                  </div>
                  {c.jobDescription && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy("jd", c.jobDescription!)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        {copiedKey === "jd" ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            `JD-${booking.bookingCode}.txt`,
                            c.jobDescription!
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        Save
                      </button>
                    </div>
                  )}
                </div>
                <div className="max-h-36 overflow-y-auto rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 whitespace-pre-wrap dark:bg-slate-950 dark:text-slate-300">
                  {c.jobDescription || "No job description provided."}
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MessageSquareQuote className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Candidate Introduction
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      ({introWords} words)
                    </span>
                  </div>
                  {c.introduction && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleReadAloud("intro", c.introduction!)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <Volume2 className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />
                        {speakingKey === "intro" ? "Stop" : "Read"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy("intro", c.introduction!)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        {copiedKey === "intro" ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        Copy
                      </button>
                    </div>
                  )}
                </div>
                <div className="max-h-32 overflow-y-auto rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 whitespace-pre-wrap dark:bg-slate-950 dark:text-slate-300">
                  {c.introduction || "No introduction provided."}
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
