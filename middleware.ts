import { NextRequest, NextResponse } from "next/server";
const allowedOrigins = new Set(["https://localhost", "capacitor://localhost"]);
export function middleware(request: NextRequest) {
  const origin = request.headers.get("origin") || "";
  const allowed = allowedOrigins.has(origin);
  if (request.method === "OPTIONS" && request.nextUrl.pathname.startsWith("/api/")) {
    const response = new NextResponse(null, { status: 204 });
    if (allowed) {
      response.headers.set("Access-Control-Allow-Origin", origin);
      response.headers.set("Vary", "Origin");
      response.headers.set("Access-Control-Allow-Credentials", "true");
      response.headers.set("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
      response.headers.set("Access-Control-Allow-Headers", "Content-Type,Authorization");
      response.headers.set("Access-Control-Max-Age", "86400");
    }
    return response;
  }
  const response = NextResponse.next();
  if (allowed && request.nextUrl.pathname.startsWith("/api/")) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Vary", "Origin");
    response.headers.set("Access-Control-Allow-Credentials", "true");
    response.headers.set("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
    response.headers.set("Access-Control-Allow-Headers", "Content-Type,Authorization");
  }
  return response;
}
export const config = { matcher: ["/api/:path*"] };
