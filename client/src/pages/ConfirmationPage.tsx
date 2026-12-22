import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  CheckCircle2,
  Calendar,
  Clock,
  User,
  Loader2,
  AlertCircle,
  GraduationCap,
} from "lucide-react";
import { apiFetch } from "../lib/api";
import { ThemeToggle } from "../components/ThemeToggle";

interface ConfirmationData {
  bookingCode: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  timezone: string;
  status: string;
  candidateName: string;
}

export function ConfirmationPage() {
  const { bookingCode } = useParams<{ bookingCode: string }>();
  const [booking, setBooking] = useState<ConfirmationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bookingCode) return;
    apiFetch<{ booking: ConfirmationData }>(
      `/api/public/bookings/${encodeURIComponent(bookingCode)}`
    )
      .then((d) => setBooking(d.booking))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [bookingCode]);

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
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-12 px-4 sm:px-6 transition-colors">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex items-center justify-between">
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

            <Link
              to="/student"
              className="flex h-10 w-full items-center justify-center rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Return to Booking Portal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
