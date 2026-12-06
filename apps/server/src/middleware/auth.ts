import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../db/index.js";

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  avatarUrl?: string;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

const PUBLIC_PATHS = [
  "/health",
  "/api/forms/public",
  "/api/forms/:id/responses",
  "/webhooks/stripe",
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => {
    if (path.includes(":")) {
      const pattern = path.replace(/:\\w+/g, "[^/]+");
      return new RegExp(`^${pattern}$`).test(pathname);
    }
    return pathname.includes(path);
  });
}

// Validate user and attach to request
export async function validateUser(userId: string | undefined, req: AuthRequest): Promise<boolean> {
  if (!userId) return false;

  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
      },
    });

    if (dbUser) {
      req.user = {
        id: dbUser.id,
        email: dbUser.email,
        name: dbUser.name ?? undefined,
        avatarUrl: dbUser.avatarUrl ?? undefined,
      };
      return true;
    }
  } catch (error) {
    console.error("Auth DB error:", error);
  }
  return false;
}

export async function authMiddleware(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  // Use baseUrl + path to get the full pathname since Express strips mount point prefix from req.path
  const pathname = req.baseUrl + req.path;

  // Debug: log auth details
  console.log("[Auth] pathname:", pathname);
  console.log("[Auth] baseUrl:", req.baseUrl);
  console.log("[Auth] path:", req.path);
  console.log("[Auth] X-User-Id header:", req.headers["x-user-id"]);
  console.log("[Auth] Authorization header:", req.headers.authorization?.substring(0, 20));

  // Skip auth for public paths
  if (isPublicPath(pathname)) {
    console.log("[Auth] Skipping - public path");
    next();
    return;
  }

  // A user id header or query param is not a credential. Only a signed token is.

  // Bearer token validation
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized: No token provided" });
    return;
  }

  const token = authHeader.slice(7);
  const authSecret = process.env.AUTH_SECRET;

  if (!authSecret) {
    console.error("AUTH_SECRET is not configured");
    res.status(500).json({ error: "Server configuration error" });
    return;
  }

  try {
    const decoded = jwt.verify(token, authSecret) as AuthUser & { accessToken?: string };

    if (!decoded.id || !decoded.email) {
      res.status(401).json({ error: "Unauthorized: Invalid token" });
      return;
    }

    // For Bearer tokens, use the decoded data directly - no need to re-query DB
    req.user = {
      id: decoded.id,
      email: decoded.email,
      name: decoded.name,
      avatarUrl: decoded.avatarUrl,
    };

    console.log("[Auth] Validated via Bearer token, user:", req.user?.id);
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({ error: "Unauthorized: Token expired" });
      return;
    }
    if (error instanceof jwt.JsonWebTokenError) {
      res.status(401).json({ error: "Unauthorized: Invalid token" });
      return;
    }
    console.error("Auth error:", error);
    res.status(401).json({ error: "Unauthorized" });
  }
}