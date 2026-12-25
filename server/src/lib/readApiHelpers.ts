import crypto from "crypto";
import { Request, Response } from "express";
import { formatInTimeZone } from "date-fns-tz";
import { prisma } from "./prisma";

export function sendError(res: Response, status: number, message: string) {
  res.status(status).json({
    success: false,
    message,
    data: null,
  });
}

export function isValidDateStr(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidTimeStr(timeStr: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(timeStr);
}

export function parsePagination(
  rawPage: unknown,
  rawLimit: unknown,
  defaultLimit = 20
): { page: number; limit: number } | { error: string } {
  let page = 1;
  let limit = defaultLimit;

  if (rawPage !== undefined && rawPage !== "") {
    const n = Number(rawPage);
    if (!Number.isInteger(n) || n < 1) {
      return {
        error: "Invalid pagination parameter: page must be a positive integer",
      };
    }
    page = n;
  }

  if (rawLimit !== undefined && rawLimit !== "") {
    const n = Number(rawLimit);
    if (!Number.isInteger(n) || n < 1 || n > 100) {
      return {
        error:
          "Invalid pagination parameter: limit must be an integer between 1 and 100",
      };
    }
    limit = n;
  }

  return { page, limit };
}

export async function getOwnerTimezone(ownerId: string): Promise<string> {
  const settings = await prisma.availabilitySettings.findUnique({
    where: { ownerId },
    select: { timezone: true },
  });
  return settings?.timezone || "Asia/Kolkata";
}

export function getRequestBaseUrl(req: Request): string {
  const host = req.get("host") || "localhost:5000";
  return `${req.protocol}://${host}`;
}

function getResumeTokenSecret(): string {
  return process.env.JWT_SECRET || "trainify-dev-secret-change-in-production";
}

export function signResumeToken(candidateId: string, ttlMs = 60 * 60 * 1000): string {
  const exp = Date.now() + ttlMs;
  const sig = crypto
    .createHmac("sha256", getResumeTokenSecret())
    .update(`resume:${candidateId}:${exp}`)
    .digest("hex");
  return `${exp}.${sig}`;
}

export function verifyResumeToken(candidateId: string, token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [expStr, sig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;

  const expected = crypto
    .createHmac("sha256", getResumeTokenSecret())
    .update(`resume:${candidateId}:${exp}`)
    .digest("hex");

  if (sig.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

export const fullCandidateSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  companyName: true,
  rolePosition: true,
  round: true,
  jobDescription: true,
  introduction: true,
  message: true,
  resumeSource: true,
  resumeFileName: true,
  resumeMimeType: true,
  resumeFileSize: true,
  resumeText: true,
  resumeUpdatedAt: true,
  jdUpdatedAt: true,
  introUpdatedAt: true,
  submissionUpdatedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export interface CandidateRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  companyName: string | null;
  rolePosition: string | null;
  round: string | null;
  jobDescription: string | null;
  introduction: string | null;
  message: string | null;
  resumeSource: string | null;
  resumeFileName: string | null;
  resumeMimeType: string | null;
  resumeFileSize: number | null;
  resumeText: string | null;
  resumeUpdatedAt: Date | null;
  jdUpdatedAt: Date | null;
  introUpdatedAt: Date | null;
  submissionUpdatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export function formatCandidateRecord(c: CandidateRecord, baseUrl: string) {
  const hasResume = Boolean(c.resumeFileName || c.resumeText);
  return {
    id: c.id,
    fullName: c.fullName,
    email: c.email,
    phone: c.phone,
    companyName: c.companyName,
    rolePosition: c.rolePosition,
    round: c.round,
    jobDescription: c.jobDescription,
    introduction: c.introduction,
    message: c.message,
    resume: {
      source: c.resumeSource,
      fileName: c.resumeFileName,
      mimeType: c.resumeMimeType,
      fileSize: c.resumeFileSize,
      text: c.resumeText,
      openUrl: hasResume
        ? `${baseUrl}/api/candidates/${c.id}/resume?token=${signResumeToken(c.id)}`
        : null,
    },
    resumeUpdatedAt: c.resumeUpdatedAt ? c.resumeUpdatedAt.toISOString() : null,
    jdUpdatedAt: c.jdUpdatedAt ? c.jdUpdatedAt.toISOString() : null,
    introUpdatedAt: c.introUpdatedAt ? c.introUpdatedAt.toISOString() : null,
    submissionUpdatedAt: c.submissionUpdatedAt
      ? c.submissionUpdatedAt.toISOString()
      : null,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

export interface BookingWithCandidate {
  id: string;
  bookingCode: string;
  candidateId: string;
  bookingDate: string;
  startTime: Date;
  endTime: Date;
  durationMinutes: number;
  timezone: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  candidate: CandidateRecord;
}

export function formatBookingRecord(b: BookingWithCandidate, baseUrl: string) {
  const tz = b.timezone || "Asia/Kolkata";
  return {
    id: b.id,
    bookingCode: b.bookingCode,
    candidateId: b.candidateId,
    candidate: formatCandidateRecord(b.candidate, baseUrl),
    interview: {
      date: b.bookingDate,
      startTime: formatInTimeZone(b.startTime, tz, "HH:mm"),
      endTime: formatInTimeZone(b.endTime, tz, "HH:mm"),
      startTimeIso: b.startTime.toISOString(),
      endTimeIso: b.endTime.toISOString(),
      durationMinutes: b.durationMinutes,
      timezone: tz,
      status: b.status,
    },
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  };
}
