import { SignJWT, jwtVerify } from "jose";
import { Request, Response, NextFunction } from "express";
import { ProfileStatus } from "@prisma/client";
import { prisma } from "./prisma";

export const STUDENT_COOKIE_NAME = "trainify_student_session";
const SESSION_SECONDS = 60 * 60 * 24 * 7;

function getStudentJwtSecret(): Uint8Array {
  const secret =
    process.env.JWT_SECRET || "trainify-dev-secret-change-in-production";
  return new TextEncoder().encode(`student:${secret}`);
}

export interface StudentSessionPayload {
  studentAccountId: string;
  studentId: string;
  email: string;
  fullName: string;
}

export interface AuthenticatedStudent {
  id: string;
  ownerId: string;
  studentId: string;
  email: string;
  fullName: string;
  isActive: boolean;
  mustChangePassword: boolean;
  hasLoggedIn: boolean;
  profileStatus: ProfileStatus;
}

export interface StudentAuthenticatedRequest extends Request {
  student?: AuthenticatedStudent;
}

export async function signStudentSession(
  payload: StudentSessionPayload
): Promise<string> {
  return new SignJWT({ ...payload, role: "student" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(getStudentJwtSecret());
}

export async function verifyStudentSession(
  token: string
): Promise<StudentSessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getStudentJwtSecret());
    if (
      payload.role === "student" &&
      typeof payload.studentAccountId === "string" &&
      typeof payload.studentId === "string" &&
      typeof payload.email === "string" &&
      typeof payload.fullName === "string"
    ) {
      return {
        studentAccountId: payload.studentAccountId,
        studentId: payload.studentId,
        email: payload.email,
        fullName: payload.fullName,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function requireStudent(
  req: StudentAuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : undefined;
  const token = req.cookies?.[STUDENT_COOKIE_NAME] || bearerToken;

  if (!token) {
    res.status(401).json({ error: "Student authentication required" });
    return;
  }

  const session = await verifyStudentSession(token);
  if (!session) {
    res.status(401).json({ error: "Session expired. Please sign in again." });
    return;
  }

  const account = await prisma.studentAccount.findUnique({
    where: { id: session.studentAccountId },
    select: {
      id: true,
      ownerId: true,
      studentId: true,
      email: true,
      fullName: true,
      isActive: true,
      mustChangePassword: true,
      hasLoggedIn: true,
      profileStatus: true,
    },
  });

  if (!account) {
    res.status(401).json({ error: "Student account not found" });
    return;
  }

  if (!account.isActive) {
    res.status(403).json({
      error: "Your student account has been deactivated. Contact the administrator.",
    });
    return;
  }

  req.student = account;
  next();
}
