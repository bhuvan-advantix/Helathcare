import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

export default withAuth(
    async function proxy(req) {
        const token = req.nextauth.token;
        const url = req.nextUrl.clone();
        const path = url.pathname;
        const userId = (token?.id || token?.sub) as string | undefined;
        let role = typeof token?.role === 'string' ? token.role : undefined;
        let isOnboarded = Boolean(token?.isOnboarded);

        // Keep the account-state check live so a banned or deleted user cannot
        // continue with a stale JWT.
        if (userId) {
            try {
                const [user] = await db.select({
                    role: users.role,
                    isOnboarded: users.isOnboarded,
                    isBanned: users.isBanned,
                })
                    .from(users)
                    .where(eq(users.id, userId))
                    .limit(1);

                if (!user) {
                    const signOutUrl = new URL('/api/auth/signout', req.url);
                    signOutUrl.searchParams.set('callbackUrl', '/login');
                    return NextResponse.redirect(signOutUrl);
                }

                if (user.isBanned) {
                    const signOutUrl = new URL('/api/auth/signout', req.url);
                    signOutUrl.searchParams.set('callbackUrl', '/login?banned=true');
                    return NextResponse.redirect(signOutUrl);
                }

                role = user.role || role;
                isOnboarded = user.isOnboarded ?? isOnboarded;
            } catch {
                return NextResponse.redirect(new URL('/login?error=SecurityCheck', req.url));
            }
        }

        if (role === 'doctor') {
            if (path.startsWith('/dashboard')) {
                return NextResponse.redirect(new URL('/doctor/dashboard', req.url));
            }
            if (!isOnboarded && !path.startsWith('/doctor/onboarding')) {
                return NextResponse.redirect(new URL('/doctor/onboarding', req.url));
            }
            if (isOnboarded && path.startsWith('/doctor/onboarding')) {
                return NextResponse.redirect(new URL('/doctor/dashboard', req.url));
            }
        } else if (role === 'patient') {
            if (path.startsWith('/doctor')) {
                return NextResponse.redirect(new URL('/dashboard', req.url));
            }
            if (!isOnboarded && !path.startsWith('/onboarding')) {
                return NextResponse.redirect(new URL('/onboarding', req.url));
            }
            if (isOnboarded && path.startsWith('/onboarding')) {
                return NextResponse.redirect(new URL('/dashboard', req.url));
            }
        }

        return NextResponse.next();
    },
    {
        callbacks: {
            authorized: ({ token, req }) => {
                const path = req.nextUrl.pathname;
                if (path.startsWith('/admin/dashboard')) {
                    return !!req.cookies.get('admin_session')?.value;
                }
                if (path.startsWith('/staff/dashboard') || path.startsWith('/staff/campaign')) {
                    return !!req.cookies.get('staff_session')?.value;
                }
                if (path.startsWith('/lab/dashboard')) {
                    return !!req.cookies.get('lab_session')?.value;
                }
                return !!token;
            },
        },
    }
);

export const config = {
    matcher: [
        "/dashboard/:path*",
        "/doctor/:path*",
        "/onboarding/:path*",
        "/admin/dashboard/:path*",
        "/staff/dashboard/:path*",
        "/staff/campaign/:path*",
        "/lab/dashboard/:path*",
    ],
};
