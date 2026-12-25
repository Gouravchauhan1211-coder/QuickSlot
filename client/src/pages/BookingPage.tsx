import React, { useEffect, useState, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Calendar,
  Clock,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  UserCheck,
  Shield,
  GraduationCap,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { ThemeToggle } from "../components/ThemeToggle";
import {
  CandidateSubmissionFields,
  CandidateSubmissionState,
  resolveRoundValue,
} from "../components/CandidateSubmissionFields";

interface PortalInfo {
  name: string;
  title: string;
  durationMinutes: number;
  timezone: string;
  bookingWindowDays: number;
  googleConnected: boolean;
}

type DateStatus = "available" | "fully_booked" | "unavailable";

interface CalendarDate {
  date: string;
  status: DateStatus;
}

interface SlotItem {
  startTime: string;
  endTime: string;
  label: string;
  status: "available" | "booked" | "unavailable";
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function BookingPage() {
  const navigate = useNavigate();

  const [studentSession, setStudentSession] = useState<{
    studentId: string;
    fullName: string;
    email: string;
    profileStatus: string;
    mobileNumber?: string;
    rejectionReason?: string | null;
    adminComments?: string | null;
  } | null>(null);
  const [checkingStudent, setCheckingStudent] = useState(true);

  const [info, setInfo] = useState<PortalInfo | null>(null);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [calendarDates, setCalendarDates] = useState<CalendarDate[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [duration, setDuration] = useState<number>(30);
  const [customMode, setCustomMode] = useState<boolean>(false);
  const [customDurationInput, setCustomDurationInput] = useState<string>("45");
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<SlotItem | null>(null);

  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Candidate Form State
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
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
  const [message, setMessage] = useState("");

  useEffect(() => {
    apiFetch<{
      student: {
        studentId: string;
        fullName: string;
        email: string;
        profileStatus: string;
        profile?: { mobileNumber?: string | null } | null;
        approvals?: Array<{
          rejectionReason?: string | null;
          adminComments?: string | null;
        }>;
      };
    }>("/api/student/me")
      .then((res) => {
        const s = res.student;
        if (
          s.profileStatus === "ACCOUNT_CREATED" ||
          s.profileStatus === "PROFILE_INCOMPLETE"
        ) {
          navigate("/student/profile");
          return;
        }
        setStudentSession({
          studentId: s.studentId,
          fullName: s.fullName,
          email: s.email,
          profileStatus: s.profileStatus,
          mobileNumber: s.profile?.mobileNumber || "",
          rejectionReason: s.approvals?.[0]?.rejectionReason || null,
          adminComments: s.approvals?.[0]?.adminComments || null,
        });
        setFullName((prev) => prev || s.fullName || "");
        setEmail((prev) => prev || s.email || "");
        setPhone((prev) => prev || s.profile?.mobileNumber || "");
      })
      .catch(() => {
        navigate("/student/login");
      })
      .finally(() => setCheckingStudent(false));
  }, [navigate]);

  useEffect(() => {
    apiFetch<{ interviewer: PortalInfo }>("/api/public/info")
      .then((d) => {
        setInfo(d.interviewer);
        if (d.interviewer.durationMinutes) {
          setDuration(d.interviewer.durationMinutes);
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoadingInit(false));
  }, []);

  const loadMonth = useCallback(async (year: number, month: number, dur: number) => {
    try {
      const data = await apiFetch<{ dates: CalendarDate[] }>(
        `/api/public/calendar?year=${year}&month=${month}&duration=${dur}`
      );
      setCalendarDates(data.dates);
      setSelectedDate((prev) => {
        if (prev && data.dates.some((d) => d.date === prev && d.status === "available")) {
          return prev;
        }
        const firstOpen = data.dates.find((d) => d.status === "available");
        return firstOpen ? firstOpen.date : prev;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load calendar");
    }
  }, []);

  useEffect(() => {
    loadMonth(currentMonth.year, currentMonth.month, duration);
  }, [currentMonth, duration, loadMonth]);

  const loadSlots = useCallback(async (date: string, dur: number) => {
    if (!date) return;
    setLoadingSlots(true);
    setError(null);
    try {
      const data = await apiFetch<{ slots: SlotItem[] }>(
        `/api/public/slots?date=${encodeURIComponent(date)}&duration=${dur}`
      );
      setSlots(data.slots);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load slots");
      setSlots([]);
    } finally {
      setLoadingSlots(false);
    }
  }, []);

  useEffect(() => {
    if (selectedDate) {
      setSelectedSlot(null);
      loadSlots(selectedDate, duration);
    }
  }, [selectedDate, duration, loadSlots]);

  function changeMonth(delta: number) {
    setCurrentMonth((prev) => {
      let m = prev.month + delta;
      let y = prev.year;
      if (m > 12) {
        m = 1;
        y += 1;
      } else if (m < 1) {
        m = 12;
        y -= 1;
      }
      return { year: y, month: m };
    });
  }

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSlot || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const resolvedRound = resolveRoundValue(
        submission.roundOption,
        submission.customRound
      );
      if (
        !fullName.trim() ||
        !email.trim() ||
        !phone.trim() ||
        !submission.companyName.trim() ||
        !submission.rolePosition.trim() ||
        !resolvedRound
      ) {
        setError(
          "Please fill all mandatory fields: Full Name, Email, Phone, Company Name, Role / Position, and Interview Round."
        );
        setSubmitting(false);
        return;
      }
      const fd = new FormData();
      fd.append("fullName", fullName);
      fd.append("email", email);
      fd.append("phone", phone);
      fd.append("companyName", submission.companyName);
      fd.append("rolePosition", submission.rolePosition);
      fd.append("round", resolvedRound);
      fd.append("message", message);
      fd.append("jobDescription", submission.jobDescription);
      fd.append("introduction", submission.introduction);
      fd.append("resumeText", submission.resumeText);
      fd.append(
        "resumeSource",
        submission.resumeFile
          ? "UPLOAD"
          : submission.resumeText.trim()
            ? "PASTE"
            : "NONE"
      );
      fd.append("startTime", selectedSlot.startTime);
      fd.append("durationMinutes", String(duration));
      if (submission.resumeFile) {
        fd.append("resume", submission.resumeFile);
      }

      const res = await apiFetch<{
        booking: { bookingCode: string };
        editToken?: string;
      }>("/api/public/bookings", {
        method: "POST",
        body: fd,
      });
      if (res.editToken) {
        sessionStorage.setItem(
          `quickslot_edit_${res.booking.bookingCode}`,
          res.editToken
        );
      }
      navigate(`/confirmation/${res.booking.bookingCode}`, {
        state: { editToken: res.editToken },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking failed");
      setSelectedSlot(null);
      await loadSlots(selectedDate, duration);
      await loadMonth(currentMonth.year, currentMonth.month, duration);
    } finally {
      setSubmitting(false);
    }
  }

  const firstWeekday = new Date(
    currentMonth.year,
    currentMonth.month - 1,
    1
  ).getDay();
  const monthLabel = new Date(
    currentMonth.year,
    currentMonth.month - 1,
    1
  ).toLocaleString("en-US", { month: "long", year: "numeric" });

  const localTimezone =
    typeof window !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "";

  if (loadingInit || checkingStudent) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="h-9 w-9 animate-spin text-blue-600" />
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
          Loading QuickSlot...
        </p>
      </div>
    );
  }

  if (studentSession && studentSession.profileStatus !== "APPROVED") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
        <div className="max-w-lg w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Interview Booking Restricted
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {studentSession.profileStatus === "PROFILE_SUBMITTED" ||
            studentSession.profileStatus === "UNDER_ADMIN_REVIEW"
              ? "Your profile is awaiting admin approval."
              : studentSession.profileStatus === "REJECTED"
                ? `Your profile was rejected: ${studentSession.rejectionReason || "Please update and resubmit."}`
                : studentSession.profileStatus === "CHANGES_REQUESTED"
                  ? `Admin requested changes: ${studentSession.adminComments || "Please update and resubmit."}`
                  : "Please complete and submit your profile for admin approval."}
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to="/student/dashboard"
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              Go to Dashboard
            </Link>
            {(studentSession.profileStatus === "REJECTED" ||
              studentSession.profileStatus === "CHANGES_REQUESTED") && (
              <Link
                to="/student/profile"
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Edit &amp; Resubmit Profile
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col transition-colors">
      {/* QuickSlot Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Quick<span className="text-blue-600 dark:text-blue-400">Slot</span>
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 -mt-1">
                Interview Scheduler
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <span
                className={`h-2 w-2 rounded-full ${info?.googleConnected ? "bg-emerald-500" : "bg-amber-400"
                  }`}
              />
              {info?.googleConnected
                ? "Google Calendar Synced"
                : "Standard Schedule"}
            </div>
            <ThemeToggle />
            <Link
              to="/student/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Dashboard
            </Link>
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Shield className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              Owner Controls
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Schedule Your Placement Interview
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Choose your preferred duration, select an available date (green), pick an open {duration}-minute slot, and enter your details. No login or account required.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Interviewer: <strong className="text-slate-900 dark:text-slate-200">{info?.name}</strong> ({info?.title})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Timezone: <strong className="text-slate-900 dark:text-slate-200">{info?.timezone}</strong>
              {localTimezone && localTimezone !== info?.timezone && (
                <span className="text-slate-400">
                  (Your local: {localTimezone})
                </span>
              )}
            </span>
          </div>
        </div>

        {error && (
          <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Calendar + Slots Panel */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
            {/* Duration Selector */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <span>Interview Duration:</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[15, 30, 60].map((mins) => {
                  const active = !customMode && duration === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        setCustomMode(false);
                        setDuration(mins);
                      }}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? "bg-blue-600 text-white shadow-sm"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      }`}
                    >
                      {mins} min
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setCustomMode(true);
                    const parsed = Number(customDurationInput);
                    if (parsed >= 10 && parsed <= 180) setDuration(parsed);
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    customMode
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  Custom
                </button>
                {customMode && (
                  <div className="flex items-center gap-1.5 ml-1">
                    <input
                      type="number"
                      min={10}
                      max={180}
                      value={customDurationInput}
                      onChange={(e) => {
                        setCustomDurationInput(e.target.value);
                        const val = Number(e.target.value);
                        if (val >= 10 && val <= 180) {
                          setDuration(val);
                        }
                      }}
                      className="h-8 w-20 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      min (10–180)
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="grid gap-8 md:grid-cols-2">
              {/* Calendar */}
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    {monthLabel}
                  </h2>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => changeMonth(-1)}
                      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label="Previous month"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => changeMonth(1)}
                      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label="Next month"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-400 dark:text-slate-500 mb-2">
                  {WEEKDAYS.map((w) => (
                    <div key={w} className="py-1">
                      {w}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1.5">
                  {Array.from({ length: firstWeekday }).map((_, i) => (
                    <div key={`empty-${i}`} />
                  ))}
                  {calendarDates.map((d) => {
                    const dayNum = Number(d.date.split("-")[2]);
                    const isSelected = selectedDate === d.date;
                    const isClickable = d.status === "available";

                    let style =
                      "bg-slate-100 text-slate-400 dark:bg-slate-800/60 dark:text-slate-600 cursor-not-allowed"; // unavailable (Grey)
                    if (isSelected) {
                      style =
                        "bg-blue-600 text-white shadow-sm ring-2 ring-blue-600/30 cursor-pointer"; // Selected (Blue)
                    } else if (d.status === "available") {
                      style =
                        "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800 dark:hover:bg-emerald-900/60 cursor-pointer"; // Available (Green)
                    } else if (d.status === "fully_booked") {
                      style =
                        "bg-red-50 text-red-500 border border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900/60 cursor-not-allowed"; // Fully booked (Red)
                    }

                    return (
                      <button
                        key={d.date}
                        type="button"
                        disabled={!isClickable}
                        onClick={() => setSelectedDate(d.date)}
                        className={`h-10 rounded-xl text-sm font-medium transition-colors ${style}`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>

                {/* Color Legend */}
                <div className="mt-5 flex flex-wrap gap-3 border-t border-slate-100 dark:border-slate-800 pt-4 text-xs text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded bg-emerald-100 border border-emerald-300 dark:bg-emerald-950 dark:border-emerald-700" />
                    Available
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded bg-blue-600" />
                    Selected
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded bg-red-100 border border-red-300 dark:bg-red-950 dark:border-red-800" />
                    Fully Booked
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded bg-slate-200 dark:bg-slate-800" />
                    Unavailable
                  </span>
                </div>
              </div>

              {/* Time Slots */}
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    {selectedDate
                      ? `Slots for ${selectedDate}`
                      : "Select a Date"}
                  </h2>
                  {loadingSlots && (
                    <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                  )}
                </div>

                {!loadingSlots && slots.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center dark:border-slate-800 dark:bg-slate-800/40">
                    <Calendar className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                      No slots configured for this date.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                    {slots.map((slot) => {
                      const isSelected =
                        selectedSlot?.startTime === slot.startTime;
                      const isAvailable = slot.status === "available";

                      let slotStyle =
                        "border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-600 cursor-not-allowed line-through";
                      if (isSelected) {
                        slotStyle =
                          "border-blue-600 bg-blue-600 text-white shadow-sm cursor-pointer";
                      } else if (isAvailable) {
                        slotStyle =
                          "border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50 cursor-pointer";
                      }

                      return (
                        <button
                          key={slot.startTime}
                          type="button"
                          disabled={!isAvailable}
                          onClick={() => setSelectedSlot(slot)}
                          className={`flex w-full items-center justify-between rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${slotStyle}`}
                        >
                          <span>{slot.label}</span>
                          {isSelected ? (
                            <CheckCircle2 className="h-4 w-4" />
                          ) : !isAvailable ? (
                            <span className="text-[11px] font-semibold uppercase no-underline">
                              {slot.status === "booked" ? "Booked" : "Closed"}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Candidate Information Form */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Candidate Information
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {selectedSlot
                ? `Booking for ${selectedDate} • ${selectedSlot.label} (Fields marked * are mandatory)`
                : "Please select an available green time slot first. Fields marked * are mandatory."}
            </p>

            <form onSubmit={handleConfirmBooking} className="mt-5 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Enter your full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              <CandidateSubmissionFields
                value={submission}
                onChange={setSubmission}
                requireCompanyAndRound
              />

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Additional Message (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Any additional note for the interviewer..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>

              <button
                type="submit"
                disabled={!selectedSlot || submitting}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300 dark:disabled:bg-slate-800 dark:disabled:text-slate-600 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Confirming Booking...
                  </>
                ) : (
                  "Confirm Booking"
                )}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
