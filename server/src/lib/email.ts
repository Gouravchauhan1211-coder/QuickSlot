import nodemailer from "nodemailer";
import { formatInTimeZone } from "date-fns-tz";

function isSmtpConfigured(): boolean {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  return Boolean(
    user &&
      pass &&
      !user.includes("your-email") &&
      !pass.includes("your-app-password")
  );
}

function getTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

export async function sendBookingEmail(
  type: "CONFIRMATION" | "CANCELLATION" | "RESCHEDULE",
  payload: {
    bookingCode: string;
    candidateName: string;
    candidateEmail: string;
    companyName?: string | null;
    round?: string | null;
    startTime: Date;
    endTime: Date;
    timezone: string;
    interviewerName: string;
  }
) {
  if (!isSmtpConfigured()) {
    return { sent: false, reason: "SMTP not configured" };
  }

  const dateStr = formatInTimeZone(
    payload.startTime,
    payload.timezone,
    "EEEE, MMMM d, yyyy"
  );
  const timeStr = `${formatInTimeZone(
    payload.startTime,
    payload.timezone,
    "h:mm a"
  )} - ${formatInTimeZone(payload.endTime, payload.timezone, "h:mm a")} (${payload.timezone})`;

  let subject = `QuickSlot Interview Confirmed (${payload.bookingCode})`;
  let heading = "Your Interview is Confirmed";
  let bodyText = `Hi ${payload.candidateName}, your interview with ${payload.interviewerName} is confirmed.`;

  if (type === "CANCELLATION") {
    subject = `QuickSlot Interview Cancelled (${payload.bookingCode})`;
    heading = "Your Interview Has Been Cancelled";
    bodyText = `Hi ${payload.candidateName}, your interview scheduled for ${dateStr} has been cancelled.`;
  } else if (type === "RESCHEDULE") {
    subject = `QuickSlot Interview Rescheduled (${payload.bookingCode})`;
    heading = "Your Interview Has Been Rescheduled";
    bodyText = `Hi ${payload.candidateName}, your interview with ${payload.interviewerName} has been moved to a new time.`;
  }

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #f8fafc;">
      <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 28px;">
        <div style="display:inline-block; background:#eff6ff; color:#1d4ed8; font-weight:600; font-size:12px; padding:4px 10px; border-radius:999px; margin-bottom:14px;">
          Booking ID: ${payload.bookingCode}
        </div>
        <h2 style="margin:0 0 10px; color:#0f172a; font-size:20px;">${heading}</h2>
        <p style="margin:0 0 20px; color:#475569; font-size:14px; line-height:1.5;">${bodyText}</p>
        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:16px; font-size:14px; color:#334155;">
          <p style="margin:0 0 6px;"><strong>Date:</strong> ${dateStr}</p>
          <p style="margin:0 0 6px;"><strong>Time:</strong> ${timeStr}</p>
          ${payload.companyName ? `<p style="margin:0 0 6px;"><strong>Company:</strong> ${payload.companyName}</p>` : ""}
          ${payload.round ? `<p style="margin:0;"><strong>Round:</strong> ${payload.round}</p>` : ""}
        </div>
        <p style="margin:20px 0 0; font-size:12px; color:#94a3b8;">Sent by QuickSlot Interview Scheduler</p>
      </div>
    </div>
  `;

  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.SMTP_USER,
      to: payload.candidateEmail,
      subject,
      html,
    });
    return { sent: true };
  } catch (err) {
    console.error("[Email Send Error]:", err);
    return { sent: false, reason: err instanceof Error ? err.message : "Email error" };
  }
}
