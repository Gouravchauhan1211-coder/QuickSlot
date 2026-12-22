import { Router } from "express";
import { z } from "zod";
import crypto from "crypto";
import { Prisma } from "@prisma/client";
import { addMinutes } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import rateLimit from "express-rate-limit";
import { prisma } from "../lib/prisma";
import { ensureDefaultOwnerExists } from "../lib/auth";
import { getMonthCalendarSummary, getSlotsForDate } from "../lib/slots";
import {
  createGoogleCalendarEvent,
  isSlotFreeOnGoogleCalendar,
} from "../lib/googleCalendar";
import { sendBookingEmail } from "../lib/email";

export const publicRouter = Router();

const bookingLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  message: { error: "Too many booking requests. Please wait a minute." },
});

const createBookingSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Valid email address is required"),
  phone: z.string().trim().min(7, "Valid phone number is required").max(25),
  companyName: z.string().trim().max(160).optional().or(z.literal("")),
  round: z.string().trim().max(120).optional().or(z.literal("")),
  message: z.string().trim().max(500).optional().or(z.literal("")),
  startTime: z.string().datetime("Invalid time slot"),
  durationMinutes: z.number().int().min(10).max(180).optional(),
});

publicRouter.get("/info", async (_req, res) => {
  try {
    const owner = await ensureDefaultOwnerExists();
    const full = await prisma.owner.findUnique({
      where: { id: owner.id },
      select: {
        name: true,
        title: true,
        settings: {
          select: {
            interviewDuration: true,
            timezone: true,
            bookingWindowDays: true,
          },
        },
        googleConnection: {
          select: { isConnected: true },
        },
      },
    });

    res.json({
      interviewer: {
        name: full?.name || "QuickSlot Team",
        title: full?.title || "Placement Interviewer",
        durationMinutes: full?.settings?.interviewDuration || 30,
        timezone: "Asia/Kolkata",
        bookingWindowDays: full?.settings?.bookingWindowDays || 30,
        googleConnected: Boolean(full?.googleConnection?.isConnected),
      },
    });
  } catch (err) {
    console.error("[Public Info Error]:", err);
    res.status(500).json({ error: "Failed to load portal info" });
  }
});

publicRouter.get("/calendar", async (req, res) => {
  try {
    const owner = await ensureDefaultOwnerExists();
    const now = new Date();
    const year = Number(req.query.year) || now.getFullYear();
    const month = Number(req.query.month) || now.getMonth() + 1;
    const duration = req.query.duration ? Number(req.query.duration) : undefined;

    if (month < 1 || month > 12) {
      res.status(400).json({ error: "Invalid month" });
      return;
    }

    const summary = await getMonthCalendarSummary(owner.id, year, month, duration);
    res.json(summary);
  } catch (err) {
    console.error("[Public Calendar Error]:", err);
    res.status(500).json({ error: "Failed to load calendar availability" });
  }
});

publicRouter.get("/slots", async (req, res) => {
  try {
    const date = String(req.query.date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: "Valid date (YYYY-MM-DD) is required" });
      return;
    }

    const owner = await ensureDefaultOwnerExists();
    const duration = req.query.duration ? Number(req.query.duration) : undefined;
    const result = await getSlotsForDate(owner.id, date, duration);
    res.json(result);
  } catch (err) {
    console.error("[Public Slots Error]:", err);
    res.status(500).json({ error: "Failed to load available time slots" });
  }
});

publicRouter.post("/bookings", bookingLimiter, async (req, res) => {
  try {
    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid candidate details",
      });
      return;
    }

    const data = parsed.data;
    const startTime = new Date(data.startTime);
    if (Number.isNaN(startTime.getTime())) {
      res.status(400).json({ error: "Invalid slot start time" });
      return;
    }

    const owner = await ensureDefaultOwnerExists();
    const fullOwner = await prisma.owner.findUnique({
      where: { id: owner.id },
      include: { settings: true, googleConnection: true },
    });

    if (!fullOwner || !fullOwner.settings) {
      res.status(404).json({ error: "Interviewer settings not configured" });
      return;
    }

    const settings = fullOwner.settings;
    const timezone = "Asia/Kolkata";
    const effectiveDuration = data.durationMinutes || settings.interviewDuration;
    const endTime = addMinutes(startTime, effectiveDuration);
    const bookingDate = formatInTimeZone(startTime, timezone, "yyyy-MM-dd");

    // 1. Validate slot is genuinely available
    const slotResult = await getSlotsForDate(
      fullOwner.id,
      bookingDate,
      effectiveDuration
    );
    const matching = slotResult.slots.find(
      (s) =>
        new Date(s.startTime).getTime() === startTime.getTime() &&
        s.status === "available"
    );

    if (!matching) {
      res.status(409).json({
        error:
          "This slot is no longer available. Please choose another available slot.",
      });
      return;
    }

    // 2. Immediate Google Calendar FreeBusy recheck before locking
    if (fullOwner.googleConnection?.isConnected) {
      try {
        const fb = await isSlotFreeOnGoogleCalendar(
          fullOwner.id,
          startTime,
          endTime
        );
        if (fb.connected && !fb.isFree) {
          res.status(409).json({
            error:
              "This time slot was just reserved on the interviewer's Google Calendar.",
          });
          return;
        }
      } catch (err) {
        console.error("[Booking FreeBusy Recheck Error]:", err);
        res.status(503).json({
          error:
            "Unable to verify Google Calendar availability right now. Please try again.",
        });
        return;
      }
    }

    const bookingCode = `QS-${new Date().getFullYear()}-${crypto
      .randomBytes(3)
      .toString("hex")
      .toUpperCase()}`;
    const activeSlotKey = `${fullOwner.id}_${startTime.toISOString()}`;
    const bufferMs = settings.bufferMinutes * 60 * 1000;

    let reservedBooking;
    let candidate;

    // 3. Atomic PostgreSQL Serializable Transaction + activeSlotKey unique lock
    try {
      const tx = await prisma.$transaction(
        async (prismaTx) => {
          const overlap = await prismaTx.booking.findFirst({
            where: {
              ownerId: fullOwner.id,
              status: { in: ["PENDING", "CONFIRMED"] },
              startTime: { lt: new Date(endTime.getTime() + bufferMs) },
              endTime: { gt: new Date(startTime.getTime() - bufferMs) },
            },
          });

          if (overlap) {
            throw new Error("SLOT_TAKEN");
          }

          const cand = await prismaTx.candidate.create({
            data: {
              fullName: data.fullName,
              email: data.email.toLowerCase(),
              phone: data.phone,
              companyName: data.companyName || null,
              round: data.round || null,
              message: data.message || null,
            },
          });

          const booking = await prismaTx.booking.create({
            data: {
              bookingCode,
              ownerId: fullOwner.id,
              candidateId: cand.id,
              bookingDate,
              startTime,
              endTime,
              durationMinutes: effectiveDuration,
              timezone,
              status: fullOwner.googleConnection?.isConnected
                ? "PENDING"
                : "CONFIRMED",
              activeSlotKey,
            },
          });

          return { booking, cand };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      );

      reservedBooking = tx.booking;
      candidate = tx.cand;
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        (err.code === "P2002" || err.code === "P2034")
      ) {
        res.status(409).json({
          error:
            "This slot was just booked by another candidate. Please select another time.",
        });
        return;
      }
      if (err instanceof Error) {
        if (err.message === "MAX_REACHED") {
          res.status(409).json({
            error: "Maximum interviews for this date have been reached.",
          });
          return;
        }
        if (err.message === "SLOT_TAKEN") {
          res.status(409).json({
            error: "This slot is already booked. Please select another time.",
          });
          return;
        }
      }
      throw err;
    }

    // 4. Create Google Calendar event if connected; never show false confirmation on failure
    let finalBooking = reservedBooking;
    if (fullOwner.googleConnection?.isConnected) {
      try {
        const googleEventId = await createGoogleCalendarEvent({
          ownerId: fullOwner.id,
          bookingCode: reservedBooking.bookingCode,
          startTime,
          endTime,
          timezone,
          candidateName: candidate.fullName,
          candidateEmail: candidate.email,
          candidatePhone: candidate.phone,
          companyName: candidate.companyName,
          round: candidate.round,
          message: candidate.message,
        });

        finalBooking = await prisma.booking.update({
          where: { id: reservedBooking.id },
          data: {
            status: "CONFIRMED",
            googleEventId,
          },
        });
      } catch (err) {
        console.error("[Google Calendar Event Create Failed]:", err);
        await prisma.booking.update({
          where: { id: reservedBooking.id },
          data: {
            status: "SYNC_FAILED",
            activeSlotKey: null,
          },
        });
        res.status(502).json({
          error:
            "Failed to sync booking with the interviewer's Google Calendar. No booking was confirmed—please try again.",
        });
        return;
      }
    }

    // 5. Send confirmation email (non-blocking if SMTP unconfigured)
    await sendBookingEmail("CONFIRMATION", {
      bookingCode: finalBooking.bookingCode,
      candidateName: candidate.fullName,
      candidateEmail: candidate.email,
      companyName: candidate.companyName,
      round: candidate.round,
      startTime: finalBooking.startTime,
      endTime: finalBooking.endTime,
      timezone: finalBooking.timezone,
      interviewerName: fullOwner.name,
    });

    res.status(201).json({
      booking: {
        bookingCode: finalBooking.bookingCode,
        bookingDate: finalBooking.bookingDate,
        startTime: finalBooking.startTime,
        endTime: finalBooking.endTime,
        timezone: finalBooking.timezone,
        status: finalBooking.status,
        candidateName: candidate.fullName,
      },
    });
  } catch (err) {
    console.error("[Public Booking Error]:", err);
    res.status(500).json({ error: "Failed to complete booking" });
  }
});

publicRouter.get("/bookings/:bookingCode", async (req, res) => {
  try {
    const booking = await prisma.booking.findUnique({
      where: { bookingCode: req.params.bookingCode },
      select: {
        bookingCode: true,
        bookingDate: true,
        startTime: true,
        endTime: true,
        timezone: true,
        status: true,
        candidate: {
          select: { fullName: true },
        },
      },
    });

    if (!booking) {
      res.status(404).json({ error: "Booking not found" });
      return;
    }

    res.json({
      booking: {
        bookingCode: booking.bookingCode,
        bookingDate: booking.bookingDate,
        startTime: booking.startTime,
        endTime: booking.endTime,
        timezone: booking.timezone,
        status: booking.status,
        candidateName: booking.candidate.fullName,
      },
    });
  } catch (err) {
    console.error("[Get Confirmation Error]:", err);
    res.status(500).json({ error: "Failed to fetch confirmation" });
  }
});
