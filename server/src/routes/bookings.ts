import { Router } from "express";
import { fromZonedTime } from "date-fns-tz";
import { prisma } from "../lib/prisma";
import { AuthenticatedRequest, requireOwner } from "../lib/auth";
import {
  formatBookingRecord,
  fullCandidateSelect,
  getOwnerTimezone,
  getRequestBaseUrl,
  isValidDateStr,
  isValidTimeStr,
  parsePagination,
  sendError,
} from "../lib/readApiHelpers";

export const bookingsRouter = Router();
bookingsRouter.use(requireOwner);

// API 3: GET /api/bookings
bookingsRouter.get("/", async (req: AuthenticatedRequest, res) => {
  try {
    const hasPagination =
      req.query.page !== undefined || req.query.limit !== undefined;
    let skip: number | undefined;
    let take: number | undefined;
    let page = 1;
    let limit: number | undefined;

    if (hasPagination) {
      const parsed = parsePagination(req.query.page, req.query.limit, 20);
      if ("error" in parsed) {
        sendError(res, 400, parsed.error);
        return;
      }
      page = parsed.page;
      limit = parsed.limit;
      skip = (page - 1) * limit;
      take = limit;
    }

    const ownerId = req.owner!.ownerId;
    const baseUrl = getRequestBaseUrl(req);
    const where = { ownerId };

    const [total, bookings] = await Promise.all([
      prisma.booking.count({ where }),
      prisma.booking.findMany({
        where,
        orderBy: { startTime: "desc" },
        ...(skip !== undefined ? { skip, take } : {}),
        include: { candidate: { select: fullCandidateSelect } },
      }),
    ]);

    res.json({
      success: true,
      message: "Bookings retrieved successfully",
      total,
      ...(hasPagination
        ? {
            page,
            limit,
            totalPages: Math.ceil(total / limit!) || 1,
          }
        : {}),
      data: bookings.map((b) => formatBookingRecord(b, baseUrl)),
    });
  } catch (err) {
    console.error("[GET /api/bookings Error]:", err);
    sendError(res, 500, "Failed to retrieve bookings");
  }
});

// API 4: GET /api/bookings/by-date?date=YYYY-MM-DD
bookingsRouter.get("/by-date", async (req: AuthenticatedRequest, res) => {
  try {
    const date = typeof req.query.date === "string" ? req.query.date.trim() : "";
    if (!date) {
      sendError(res, 400, "Query parameter 'date' (YYYY-MM-DD) is required");
      return;
    }
    if (!isValidDateStr(date)) {
      sendError(res, 400, "Invalid date format. Expected valid YYYY-MM-DD");
      return;
    }

    const ownerId = req.owner!.ownerId;
    const baseUrl = getRequestBaseUrl(req);
    const timezone = await getOwnerTimezone(ownerId);
    const dayStartUtc = fromZonedTime(`${date}T00:00:00`, timezone);
    const dayEndUtc = fromZonedTime(`${date}T23:59:59.999`, timezone);

    const bookings = await prisma.booking.findMany({
      where: {
        ownerId,
        startTime: { lte: dayEndUtc },
        endTime: { gte: dayStartUtc },
      },
      orderBy: { startTime: "asc" },
      include: { candidate: { select: fullCandidateSelect } },
    });

    res.json({
      success: true,
      message: "Bookings for date retrieved successfully",
      date,
      timezone,
      total: bookings.length,
      data: bookings.map((b) => formatBookingRecord(b, baseUrl)),
    });
  } catch (err) {
    console.error("[GET /api/bookings/by-date Error]:", err);
    sendError(res, 500, "Failed to retrieve bookings for the specified date");
  }
});

// API 5: GET /api/bookings/by-date-time?date=YYYY-MM-DD&startTime=HH:mm&endTime=HH:mm
bookingsRouter.get("/by-date-time", async (req: AuthenticatedRequest, res) => {
  try {
    const date = typeof req.query.date === "string" ? req.query.date.trim() : "";
    const startTime =
      typeof req.query.startTime === "string" ? req.query.startTime.trim() : "";
    const endTime =
      typeof req.query.endTime === "string" ? req.query.endTime.trim() : "";

    if (!date || !startTime || !endTime) {
      sendError(
        res,
        400,
        "Query parameters 'date', 'startTime', and 'endTime' are required"
      );
      return;
    }
    if (!isValidDateStr(date)) {
      sendError(res, 400, "Invalid date format. Expected valid YYYY-MM-DD");
      return;
    }
    if (!isValidTimeStr(startTime) || !isValidTimeStr(endTime)) {
      sendError(
        res,
        400,
        "Invalid time format. Expected 24-hour HH:mm (e.g. 09:30, 14:00)"
      );
      return;
    }
    if (startTime >= endTime) {
      sendError(res, 400, "startTime must be earlier than endTime");
      return;
    }

    const ownerId = req.owner!.ownerId;
    const baseUrl = getRequestBaseUrl(req);
    const timezone = await getOwnerTimezone(ownerId);
    const requestedStartUtc = fromZonedTime(`${date}T${startTime}:00`, timezone);
    const requestedEndUtc = fromZonedTime(`${date}T${endTime}:00`, timezone);

    // Interval overlap: bookingStart < requestedEnd AND bookingEnd > requestedStart
    const bookings = await prisma.booking.findMany({
      where: {
        ownerId,
        startTime: { lt: requestedEndUtc },
        endTime: { gt: requestedStartUtc },
      },
      orderBy: { startTime: "asc" },
      include: { candidate: { select: fullCandidateSelect } },
    });

    res.json({
      success: true,
      message: "Bookings for date and time range retrieved successfully",
      date,
      startTime,
      endTime,
      timezone,
      total: bookings.length,
      data: bookings.map((b) => formatBookingRecord(b, baseUrl)),
    });
  } catch (err) {
    console.error("[GET /api/bookings/by-date-time Error]:", err);
    sendError(res, 500, "Failed to retrieve bookings for the specified time range");
  }
});

// API 6: GET /api/bookings/date-range?from=YYYY-MM-DD&to=YYYY-MM-DD
bookingsRouter.get("/date-range", async (req: AuthenticatedRequest, res) => {
  try {
    const from = typeof req.query.from === "string" ? req.query.from.trim() : "";
    const to = typeof req.query.to === "string" ? req.query.to.trim() : "";

    if (!from || !to) {
      sendError(
        res,
        400,
        "Query parameters 'from' and 'to' (YYYY-MM-DD) are required"
      );
      return;
    }
    if (!isValidDateStr(from) || !isValidDateStr(to)) {
      sendError(res, 400, "Invalid date format. Expected valid YYYY-MM-DD");
      return;
    }
    if (from > to) {
      sendError(res, 400, "'from' date must be on or before 'to' date");
      return;
    }

    const ownerId = req.owner!.ownerId;
    const baseUrl = getRequestBaseUrl(req);
    const timezone = await getOwnerTimezone(ownerId);
    const rangeStartUtc = fromZonedTime(`${from}T00:00:00`, timezone);
    const rangeEndUtc = fromZonedTime(`${to}T23:59:59.999`, timezone);

    const bookings = await prisma.booking.findMany({
      where: {
        ownerId,
        startTime: { lte: rangeEndUtc },
        endTime: { gte: rangeStartUtc },
      },
      orderBy: { startTime: "asc" },
      include: { candidate: { select: fullCandidateSelect } },
    });

    res.json({
      success: true,
      message: "Bookings for date range retrieved successfully",
      from,
      to,
      timezone,
      total: bookings.length,
      data: bookings.map((b) => formatBookingRecord(b, baseUrl)),
    });
  } catch (err) {
    console.error("[GET /api/bookings/date-range Error]:", err);
    sendError(res, 500, "Failed to retrieve bookings for the specified date range");
  }
});
