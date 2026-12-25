import { fromNodeHeaders } from "better-auth/node";
import type { NextFunction, Request, Response } from "express";
import type { Pool } from "pg";
import type { UserProfileDto, UserRole, UserStatus } from "@mistribhai/shared";
import { apiTextBn } from "../i18n/bn.js";
import type { AppAuth } from "../lib/auth.js";

declare global {
  namespace Express {
    interface Request {
      user?: UserProfileDto | null;
    }
  }
}

export async function getUserProfileById(
  pool: Pool,
  userId: string
): Promise<UserProfileDto | null> {
  const res = await pool.query<{
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    phone: string;
    phoneDemoVerified: boolean;
    role: UserRole;
    status: UserStatus;
  }>(
    `SELECT "id", "name", "email", "emailVerified", "phone", "phoneDemoVerified", "role", "status"
     FROM "user"
     WHERE "id" = $1
     LIMIT 1`,
    [userId]
  );

  const row = res.rows[0];
  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    emailVerified: row.emailVerified,
    phone: row.phone,
    phoneDemoVerified: row.phoneDemoVerified,
    role: row.role,
    status: row.status,
  };
}

export function attachSession(auth: AppAuth, pool: Pool) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });
      if (!session?.user?.id) {
        req.user = null;
        return next();
      }
      req.user = await getUserProfileById(pool, session.user.id);
      return next();
    } catch {
      req.user = null;
      return next();
    }
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: apiTextBn.common.unauthorized });
    return;
  }
  if (req.user.status === "suspended") {
    res.status(403).json({ error: apiTextBn.common.accountSuspended });
    return;
  }
  next();
}

export function requireVerifiedUser(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (!req.user) {
    res.status(401).json({ error: apiTextBn.common.unauthorized });
    return;
  }
  if (req.user.status === "suspended") {
    res.status(403).json({ error: apiTextBn.common.accountSuspended });
    return;
  }
  if (!req.user.emailVerified) {
    res.status(403).json({
      error: apiTextBn.common.emailNotVerified,
      code: "EMAIL_NOT_VERIFIED",
    });
    return;
  }
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: apiTextBn.common.unauthorized });
      return;
    }
    if (req.user.status === "suspended") {
      res.status(403).json({ error: apiTextBn.common.accountSuspended });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: apiTextBn.common.forbidden });
      return;
    }
    next();
  };
}
