import React, { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  CheckCircle2,
  Calendar,
  Clock,
  User,
  Loader2,
  AlertCircle,
  GraduationCap,
  FileEdit,
  Save,
  Lock,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { ThemeToggle } from "../components/ThemeToggle";
import {
  CandidateSubmissionFields,
  CandidateSubmissionState,
  resolveRoundValue,
  splitRoundValue,
} from "../components/CandidateSubmissionFields";

interface ConfirmationData {
  bookingCode: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  timezone: string;
  status: string;
  candidateName: string;
}

interface SubmissionPayload {
  companyName: string;
  rolePosition: string;
  round: string;
  jobDescription: string;
  introduction: string;
  resumeSource: "UPLOAD" | "PASTE" | null;
  resumeFileName: string | null;
  resumeFileSize: number | null;
  resumeText: string;
  submissionUpdatedAt: string | null;
}

export function ConfirmationPage() {
  const { bookingCode } = useParams<{ bookingCode: string }>();
  const location = useLocation();
  const stateToken = (location.state as { editToken?: string } | null)?.editToken;

  const [booking, setBooking] = useState<ConfirmationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Post-booking update state
  const [editToken, setEditToken] = useState<string>(() => {
    if (stateToken) return stateToken;
    if (bookingCode) {
      return sessionStorage.getItem(`quickslot_edit_${bookingCode}`) || "";
    }
    return "";
  });
  const [verifyEmail, setVerifyEmail] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [submission, setSubmission] = useState<CandidateSubmissionState>({
    companyName: "",
    rolePosition: "",
    roundOption: "",
    customRound: "",
    jobDescription: "",
    introduction: "",
    resumeMode: "UPLOAD",
    resumeFile: null,
    resumeFileName: "",
    resumeFileSize: 0,
    resumeText: "",
  });
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [updateErr, setUpdateErr] = useState<string | null>(null);

  useEffect(() => {
    if (!bookingCode) return;
    apiFetch<{ booking: ConfirmationData }>(
      `/api/public/bookings/${encodeURIComponent(bookingCode)}`
    )
      .then((d) => setBooking(d.booking))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [bookingCode]);

  function applyLoadedSubmission(sub: SubmissionPayload) {
    const { roundOption, customRound } = splitRoundValue(sub.round);
    setSubmission({
      companyName: sub.companyName || "",
      rolePosition: sub.rolePosition || "",
      roundOption,
      customRound,
      jobDescription: sub.jobDescription || "",
      introduction: sub.introduction || "",
      resumeMode: sub.resumeSource === "PASTE" ? "PASTE" : "UPLOAD",
      resumeFile: null,
      resumeFileName: sub.resumeFileName || "",
      resumeFileSize: sub.resumeFileSize || 0,
      resumeText: sub.resumeText || "",
    });
    setUnlocked(true);
  }

  useEffect(() => {
    if (!bookingCode || !editToken || unlocked) return;
    apiFetch<{ editToken: string; submission: SubmissionPayload }>(
      `/api/public/bookings/${encodeURIComponent(bookingCode)}/submission`,
      {
        method: "POST",
        body: JSON.stringify({ editToken }),
      }
    )
      .then((res) => {
        setEditToken(res.editToken);
        applyLoadedSubmission(res.submission);
      })
      .catch(() => {
        setEditToken("");
      });
  }, [bookingCode, editToken, unlocked]);

  async function handleVerifyEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!bookingCode || !verifyEmail.trim()) return;
    setVerifying(true);
    setUpdateErr(null);
    try {
      const res = await apiFetch<{
        editToken: string;
        submission: SubmissionPayload;
      }>(
        `/api/public/bookings/${encodeURIComponent(bookingCode)}/submission`,
        {
          method: "POST",
          body: JSON.stringify({ email: verifyEmail.trim() }),
        }
      );
      setEditToken(res.editToken);
      sessionStorage.setItem(`quickslot_edit_${bookingCode}`, res.editToken);
      applyLoadedSubmission(res.submission);
    } catch (err) {
      setUpdateErr(
        err instanceof Error ? err.message : "Email verification failed"
      );
    } finally {
      setVerifying(false);
    }
  }

  async function handleSaveUpdates(e: React.FormEvent) {
    e.preventDefault();
    if (!bookingCode || savingUpdate) return;
    setSavingUpdate(true);
    setUpdateMsg(null);
    setUpdateErr(null);

    try {
      const fd = new FormData();
      if (editToken) fd.append("editToken", editToken);
      if (verifyEmail.trim()) fd.append("email", verifyEmail.trim());
      fd.append("companyName", submission.companyName);
      fd.append("rolePosition", submission.rolePosition);
      fd.append(
        "round",
        resolveRoundValue(submission.roundOption, submission.customRound)
      );
      fd.append("jobDescription", submission.jobDescription);
      fd.append("introduction", submission.introduction);
      fd.append("resumeText", submission.resumeText);
      fd.append(
        "resumeSource",
        submission.resumeFile
          ? "UPLOAD"
          : submission.resumeFileName
            ? "UPLOAD"
            : submission.resumeText.trim()
              ? "PASTE"
              : "NONE"
      );
      if (submission.resumeFile) {
        fd.append("resume", submission.resumeFile);
      }

      const res = await apiFetch<{ submission: SubmissionPayload }>(
        `/api/public/bookings/${encodeURIComponent(bookingCode)}/submission`,
        {
          method: "PUT",
          body: fd,
        }
      );
      applyLoadedSubmission(res.submission);
      setUpdateMsg("Your resume, job description, and introduction have been updated!");
    } catch (err) {
      setUpdateErr(
        err instanceof Error ? err.message : "Failed to save updates"
      );
    } finally {
      setSavingUpdate(false);
    }
  }

  async function handleCancelAppointment() {
    if (
      !bookingCode ||
      !window.confirm("Are you sure you want to cancel this interview appointment?")
    ) {
      return;
    }
    setCancelling(true);
    setUpdateErr(null);
    try {
      await apiFetch(
        `/api/public/bookings/${encodeURIComponent(bookingCode)}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({
            editToken: editToken || undefined,
            email: verifyEmail.trim() || undefined,
          }),
        }
      );
      setBooking((prev) => (prev ? { ...prev, status: "CANCELLED" } : prev));
      setUpdateMsg("Your interview appointment has been cancelled.");
    } catch (err) {
      setUpdateErr(
        err instanceof Error ? err.message : "Failed to cancel appointment"
      );
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
            Booking Not Found
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{error}</p>
          <Link
            to="/student"
            className="mt-6 inline-flex rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Back to Booking Page
          </Link>
        </div>
      </div>
    );
  }

  const start = new Date(booking.startTime);
  const end = new Date(booking.endTime);
  const timeRange = `${start.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: booking.timezone,
  })} - ${end.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: booking.timezone,
  })} (${booking.timezone})`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4 sm:px-6 transition-colors">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <GraduationCap className="h-4 w-4" />
            </div>
            <span className="font-bold text-slate-900 dark:text-white">
              Quick<span className="text-blue-600 dark:text-blue-400">Slot</span>
            </span>
          </div>
          <ThemeToggle />
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="bg-emerald-600 px-6 py-8 text-center text-white">
            <CheckCircle2 className="mx-auto h-12 w-12" />
            <h1 className="mt-3 text-2xl font-bold">Booking Confirmed!</h1>
            <p className="mt-1 text-sm text-emerald-100">
              Your interview slot has been reserved and added to the interviewer&apos;s Google Calendar.
            </p>
          </div>

          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 p-4 border border-slate-200 dark:border-slate-800 dark:bg-slate-800/60">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Booking ID</p>
                <p className="font-mono text-base font-bold text-slate-900 dark:text-white">
                  {booking.bookingCode}
                </p>
              </div>
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                {booking.status}
              </span>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 p-4 text-sm text-slate-700 dark:border-slate-800 dark:text-slate-300">
              <div className="flex items-center gap-3">
                <User className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>
                  Candidate: <strong className="text-slate-900 dark:text-white">{booking.candidateName}</strong>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>
                  Date: <strong className="text-slate-900 dark:text-white">{booking.bookingDate}</strong>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>
                  Time: <strong className="text-slate-900 dark:text-white">{timeRange}</strong>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                to="/student/dashboard"
                className="flex h-10 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Return to Dashboard
              </Link>
              {unlocked && booking.status !== "CANCELLED" && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={handleCancelAppointment}
                  className="flex h-10 items-center justify-center rounded-xl bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  {cancelling ? "Cancelling..." : "Cancel Appointment"}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Post-Booking Update Section */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5 mb-2">
            <FileEdit className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Update Resume, Job Description &amp; Introduction
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Need to replace your resume, update the job description, or refine your introduction? You can update your submission anytime before the interview.
          </p>

          {updateErr && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {updateErr}
            </div>
          )}

          {updateMsg && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {updateMsg}
            </div>
          )}

          {!unlocked ? (
            <form onSubmit={handleVerifyEmail} className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  placeholder="Verify with your booking email address..."
                  value={verifyEmail}
                  onChange={(e) => setVerifyEmail(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={verifying}
                className="inline-flex h-10 items-center justify-center rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                {verifying ? "Verifying..." : "Unlock & Edit"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSaveUpdates} className="space-y-4">
              <CandidateSubmissionFields
                value={submission}
                onChange={setSubmission}
                requireCompanyAndRound={false}
              />
              <button
                type="submit"
                disabled={savingUpdate}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                {savingUpdate ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving Updates...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Submission Updates
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
