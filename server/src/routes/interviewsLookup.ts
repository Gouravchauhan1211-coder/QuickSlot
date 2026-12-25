import crypto from "crypto";
import { Router } from "express";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { prisma } from "../lib/prisma";
import { ensureDefaultOwnerExists, verifyOwnerSession } from "../lib/auth";
import {
  getOwnerTimezone,
  isValidDateStr,
  isValidTimeStr,
} from "../lib/readApiHelpers";

export const interviewsLookupRouter = Router();

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function authorizeLookupRequest(authHeader?: string): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const configuredKey = process.env.INTERVIEW_LOOKUP_API_KEY;

  if (configuredKey && safeCompare(token, configuredKey)) {
    const owner = await ensureDefaultOwnerExists();
    return owner.id;
  }

  const ownerSession = await verifyOwnerSession(token);
  if (ownerSession) {
    return ownerSession.ownerId;
  }

  return null;
}

// GET /api/v1/interviews/lookup?date=YYYY-MM-DD&from=HH:mm&to=HH:mm
interviewsLookupRouter.get("/lookup", async (req, res) => {
  try {
    const ownerId = await authorizeLookupRequest(req.headers.authorization);
    if (!ownerId) {
      res.status(401).json({
        ok: false,
        error: "Unauthorized. Valid Bearer token required.",
      });
      return;
    }

    const date = typeof req.query.date === "string" ? req.query.date.trim() : "";
    const from = typeof req.query.from === "string" ? req.query.from.trim() : "";
    const to = typeof req.query.to === "string" ? req.query.to.trim() : "";

    if (!date || !from || !to) {
      res.status(400).json({
        ok: false,
        error: "Query parameters 'date', 'from', and 'to' are required.",
      });
      return;
    }

    if (!isValidDateStr(date)) {
      res.status(400).json({
        ok: false,
        error: "Invalid 'date' format. Expected valid YYYY-MM-DD.",
      });
      return;
    }

    if (!isValidTimeStr(from) || !isValidTimeStr(to)) {
      res.status(400).json({
        ok: false,
        error: "Invalid 'from' or 'to' format. Expected 24-hour HH:mm.",
      });
      return;
    }

    if (from >= to) {
      res.status(400).json({
        ok: false,
        error: "'from' time must be earlier than 'to' time.",
      });
      return;
    }

    const timezone = await getOwnerTimezone(ownerId);
    const requestedStartUtc = fromZonedTime(`${date}T${from}:00`, timezone);
    const requestedEndUtc = fromZonedTime(`${date}T${to}:00`, timezone);

    // Interval overlap: bookingStart < requestedEnd AND bookingEnd > requestedStart
    const bookings = await prisma.booking.findMany({
      where: {
        ownerId,
        status: { in: ["PENDING", "CONFIRMED"] },
        startTime: { lt: requestedEndUtc },
        endTime: { gt: requestedStartUtc },
      },
      orderBy: { startTime: "asc" },
      include: {
        candidate: {
          select: {
            fullName: true,
            companyName: true,
            rolePosition: true,
            round: true,
            resumeText: true,
            introduction: true,
            jobDescription: true,
            message: true,
          },
        },
      },
    });

    const interviews = bookings.map((b) => {
      const tz = b.timezone || timezone;
      const c = b.candidate;
      const aboutParts = [
        c.companyName ? `Company: ${c.companyName}` : null,
        c.round ? `Interview Round: ${c.round}` : null,
        c.message ? `Candidate Note: ${c.message}` : null,
      ].filter(Boolean);

      return {
        bookingId: b.bookingCode,
        scheduledDate: b.bookingDate,
        startTime: formatInTimeZone(b.startTime, tz, "HH:mm"),
        endTime: formatInTimeZone(b.endTime, tz, "HH:mm"),
        name: c.fullName,
        company: c.companyName || "",
        role: c.rolePosition || c.round || "",
        resumeText: c.resumeText || "",
        introductionText: c.introduction || "",
        jdText: c.jobDescription || "",
        aboutCompanyText: aboutParts.join(". "),
      };
    });

    res.json({
      ok: true,
      timezone,
      matchCount: interviews.length,
      autoSelect: interviews.length === 1,
      interviews,
    });
  } catch (err) {
    console.error("[GET /api/v1/interviews/lookup Error]:", err);
    res.status(500).json({
      ok: false,
      error: "Failed to lookup interviews",
    });
  }
});
