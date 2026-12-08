import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

const PUBLIC_PATHS = ["/f/"];

// Routes that should redirect to home if already logged in
const AUTH_PATHS = ["/login", "/signup"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.some((path) => pathname.startsWith(path)) || AUTH_PATHS.includes(pathname)) {
    return NextResponse.next();
  }


  // AUTH_SECRET is required for JWT verification at Edge Runtime
  const authSecret = process.env.AUTH_SECRET;
  if (!authSecret) {
    console.error("Missing AUTH_SECRET environment variable");
    return NextResponse.json(
      { error: "Server configuration error" },
      { status: 500 }
    );
  }

  const secureCookie = (process.env.AUTH_URL ?? request.url).startsWith("https://");
  const token = await getToken({
    req: request,
    secret: authSecret,
    secureCookie,
  });

  // Protect all other routes — require token
  if (!token) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("callbackUrl", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|uploads|api/).*)"],
};