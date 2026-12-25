import { Router } from "express";
import { formatInTimeZone } from "date-fns-tz";
import { prisma } from "../lib/prisma";
import {
  AuthenticatedRequest,
  OWNER_COOKIE_NAME,
  requireOwner,
  verifyOwnerSession,
} from "../lib/auth";
import {
  formatCandidateRecord,
  fullCandidateSelect,
  getRequestBaseUrl,
  parsePagination,
  sendError,
  verifyResumeToken,
} from "../lib/readApiHelpers";

export const candidatesRouter = Router();

// API 1: GET /api/candidates (paginated)
candidatesRouter.get("/", requireOwner, async (req: AuthenticatedRequest, res) => {
  try {
    const pagination = parsePagination(req.query.page, req.query.limit, 20);
    if ("error" in pagination) {
      sendError(res, 400, pagination.error);
      return;
    }

    const { page, limit } = pagination;
    const ownerId = req.owner!.ownerId;
    const baseUrl = getRequestBaseUrl(req);
    const where = {
      bookings: {
        some: { ownerId },
      },
    };

    const [total, candidates] = await Promise.all([
      prisma.candidate.count({ where }),
      prisma.candidate.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: fullCandidateSelect,
      }),
    ]);

    res.json({
      success: true,
      message: "Candidates retrieved successfully",
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      data: candidates.map((c) => formatCandidateRecord(c, baseUrl)),
    });
  } catch (err) {
    console.error("[GET /api/candidates Error]:", err);
    sendError(res, 500, "Failed to retrieve candidates");
  }
});

// API 2: GET /api/candidates/:id
candidatesRouter.get("/:id", requireOwner, async (req: AuthenticatedRequest, res) => {
  try {
    const candidateId = String(req.params.id).trim();
    if (!candidateId) {
      sendError(res, 400, "Candidate ID is required");
      return;
    }

    const ownerId = req.owner!.ownerId;
    const baseUrl = getRequestBaseUrl(req);
    const candidate = await prisma.candidate.findFirst({
      where: {
        id: candidateId,
        bookings: { some: { ownerId } },
      },
      select: {
        ...fullCandidateSelect,
        bookings: {
          where: { ownerId },
          orderBy: { startTime: "desc" },
          select: {
            id: true,
            bookingCode: true,
            bookingDate: true,
            startTime: true,
            endTime: true,
            durationMinutes: true,
            timezone: true,
            status: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!candidate) {
      sendError(res, 404, "Candidate not found");
      return;
    }

    res.json({
      success: true,
      message: "Candidate details retrieved successfully",
      data: {
        ...formatCandidateRecord(candidate, baseUrl),
        bookings: candidate.bookings.map((b) => {
          const tz = b.timezone || "Asia/Kolkata";
          return {
            id: b.id,
            bookingCode: b.bookingCode,
            date: b.bookingDate,
            startTime: formatInTimeZone(b.startTime, tz, "HH:mm"),
            endTime: formatInTimeZone(b.endTime, tz, "HH:mm"),
            startTimeIso: b.startTime.toISOString(),
            endTimeIso: b.endTime.toISOString(),
            durationMinutes: b.durationMinutes,
            timezone: tz,
            status: b.status,
            createdAt: b.createdAt.toISOString(),
          };
        }),
      },
    });
  } catch (err) {
    console.error("[GET /api/candidates/:id Error]:", err);
    sendError(res, 500, "Failed to retrieve candidate details");
  }
});

// GET /api/candidates/:id/resume — open/download uploaded PDF/DOCX or text resume
// Authorized via owner session (cookie/Bearer) OR signed short-lived ?token= for opening in a new browser tab
candidatesRouter.get("/:id/resume", async (req: AuthenticatedRequest, res) => {
  try {
    const candidateId = String(req.params.id).trim();
    const queryToken =
      typeof req.query.token === "string" ? req.query.token.trim() : "";

    let authorizedOwnerId: string | null = null;
    const tokenValid = queryToken
      ? verifyResumeToken(candidateId, queryToken)
      : false;

    if (!tokenValid) {
      const authHeader = req.headers.authorization;
      const bearerToken =
        authHeader && authHeader.startsWith("Bearer ")
          ? authHeader.slice(7).trim()
          : undefined;
      const sessionToken = req.cookies?.[OWNER_COOKIE_NAME] || bearerToken;
      const session = sessionToken ? await verifyOwnerSession(sessionToken) : null;
      if (!session) {
        sendError(res, 401, "Owner authentication required");
        return;
      }
      authorizedOwnerId = session.ownerId;
    }

    const candidate = await prisma.candidate.findFirst({
      where: {
        id: candidateId,
        ...(authorizedOwnerId
          ? { bookings: { some: { ownerId: authorizedOwnerId } } }
          : {}),
      },
      include: { resumeFile: true },
    });

    if (!candidate) {
      sendError(res, 404, "Candidate not found");
      return;
    }

    if (candidate.resumeFile) {
      res.setHeader("Content-Type", candidate.resumeFile.mimeType);
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${encodeURIComponent(candidate.resumeFile.fileName)}"`
      );
      res.send(Buffer.from(candidate.resumeFile.fileData));
      return;
    }

    if (candidate.resumeText) {
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `inline; filename="resume-${candidate.id}.txt"`
      );
      res.send(candidate.resumeText);
      return;
    }

    sendError(res, 404, "No resume available for this candidate");
  } catch (err) {
    console.error("[GET /api/candidates/:id/resume Error]:", err);
    sendError(res, 500, "Failed to open candidate resume");
  }
});

// API 7: GET /api/candidates/:id/bookings
candidatesRouter.get("/:id/bookings", requireOwner, async (req: AuthenticatedRequest, res) => {
  try {
    const candidateId = String(req.params.id).trim();
    if (!candidateId) {
      sendError(res, 400, "Candidate ID is required");
      return;
    }

    const ownerId = req.owner!.ownerId;
    const baseUrl = getRequestBaseUrl(req);
    const candidate = await prisma.candidate.findFirst({
      where: {
        id: candidateId,
        bookings: { some: { ownerId } },
      },
      select: {
        ...fullCandidateSelect,
        bookings: {
          where: { ownerId },
          orderBy: { startTime: "desc" },
          select: {
            id: true,
            bookingCode: true,
            bookingDate: true,
            startTime: true,
            endTime: true,
            durationMinutes: true,
            timezone: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });

    if (!candidate) {
      sendError(res, 404, "Candidate not found");
      return;
    }

    const bookings = candidate.bookings.map((b) => {
      const tz = b.timezone || "Asia/Kolkata";
      return {
        bookingId: b.id,
        bookingCode: b.bookingCode,
        date: b.bookingDate,
        startTime: formatInTimeZone(b.startTime, tz, "HH:mm"),
        endTime: formatInTimeZone(b.endTime, tz, "HH:mm"),
        startTimeIso: b.startTime.toISOString(),
        endTimeIso: b.endTime.toISOString(),
        durationMinutes: b.durationMinutes,
        timezone: tz,
        status: b.status,
        createdAt: b.createdAt.toISOString(),
      };
    });

    res.json({
      success: true,
      message: "Candidate interview bookings retrieved successfully",
      total: bookings.length,
      data: {
        candidate: formatCandidateRecord(candidate, baseUrl),
        bookings,
      },
    });
  } catch (err) {
    console.error("[GET /api/candidates/:id/bookings Error]:", err);
    sendError(res, 500, "Failed to retrieve candidate bookings");
  }
});
