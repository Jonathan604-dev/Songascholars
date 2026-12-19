import { NextResponse, type NextRequest } from "next/server";

const ROLE_ROUTE_MAP: { prefix: string; role: string }[] = [
  { prefix: "/applicant", role: "applicant" },
  { prefix: "/participant", role: "participant" },
  { prefix: "/mentor", role: "mentor" },
  { prefix: "/coordinator", role: "coordinator" },
  { prefix: "/manager", role: "manager" },
  { prefix: "/content", role: "content_editor" },
  { prefix: "/finance", role: "finance" },
  { prefix: "/admin", role: "admin" },
  { prefix: "/super-admin", role: "super_admin" },
];

const ROLE_HOME_MAP: Record<string, string> = {
  applicant: "/applicant",
  participant: "/participant",
  mentor: "/mentor",
  coordinator: "/coordinator",
  manager: "/manager",
  content_editor: "/content",
  finance: "/finance",
  admin: "/admin",
  super_admin: "/super-admin",
};

const IS_LIVE = process.env.NEXT_PUBLIC_DEMO_MODE === "false";

// Live: participants use the student e-learning portal; the participant portal is demo-only.
function homeFor(role: string): string {
  if (IS_LIVE && role === "participant") return "/applicant";
  return ROLE_HOME_MAP[role];
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const roleCookie = request.cookies.get("songa_demo_role")?.value;

  // Logged-in user visiting /login -> redirect to their own dashboard
  if (pathname === "/login" && roleCookie && ROLE_HOME_MAP[roleCookie]) {
    return NextResponse.redirect(new URL(homeFor(roleCookie), request.url));
  }

  const matchedDashboard = ROLE_ROUTE_MAP.find(
    (entry) => pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)
  );

  if (matchedDashboard) {
    if (!roleCookie || !ROLE_HOME_MAP[roleCookie]) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    const studentAllowed =
      matchedDashboard.role === "applicant" && roleCookie === "participant";
    if (IS_LIVE && roleCookie === "participant" && matchedDashboard.role === "participant") {
      return NextResponse.redirect(new URL("/applicant", request.url));
    }
    if (roleCookie !== matchedDashboard.role && !studentAllowed) {
      return NextResponse.redirect(new URL("/access-denied", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/login",
    "/applicant/:path*",
    "/participant/:path*",
    "/mentor/:path*",
    "/coordinator/:path*",
    "/manager/:path*",
    "/content/:path*",
    "/finance/:path*",
    "/admin/:path*",
    "/super-admin/:path*",
  ],
};
