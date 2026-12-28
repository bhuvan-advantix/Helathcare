import NextAuth, { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { db } from "../db";
import { accounts, sessions, users, verificationTokens } from "../db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";

export const authOptions: NextAuthOptions = {
    adapter: DrizzleAdapter(db, {
        usersTable: users,
        accountsTable: accounts as any,
        sessionsTable: sessions,
        verificationTokensTable: verificationTokens,
    }) as any,
    providers: [
        GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            authorization: {
                params: {
                    prompt: "consent",
                    access_type: "offline",
                    response_type: "code"
                }
            }
        }),
        CredentialsProvider({
            name: "credentials",
            credentials: {
                email: { label: "Email", type: "email" },
                password: { label: "Password", type: "password" },
                role: { label: "Role", type: "text" }
            },
            async authorize(credentials) {
                if (!credentials?.email || !credentials?.password) {
                    throw new Error("Please enter your email and password");
                }

                // Normalize email to avoid case/whitespace mismatches
                const normalizedEmail = credentials.email.trim().toLowerCase();

                // Fetch all rows for this email (the users table has no created/ordering column,
                // and duplicated rows can exist from different seed scripts). Prefer an account
                // that actually holds a valid bcrypt password hash so a Google-only or stale
                // duplicate never shadows the real account.
                const matches = await db.select()
                    .from(users)
                    .where(eq(users.email, normalizedEmail));

                const user = matches.find(u => u.password && u.password.length === 60) ?? matches[0];

                if (!user) {
                    throw new Error("No account found for the selected role. Please check your credentials, switch roles, or sign up.");
                }

                if (!user.password) {
                    throw new Error("This account uses Google sign-in. Please use 'Continue with Google'.");
                }

                // Verify password
                const isPasswordValid = await bcrypt.compare(credentials.password, user.password);

                if (!isPasswordValid) {
                    throw new Error("Incorrect password. Please try again.");
                }

                // Check if user is banned
                if (user.isBanned) {
                    throw new Error("Your account has been suspended. Please contact support.");
                }

                // Enforce selected login role when provided
                if (credentials.role && user.role !== credentials.role) {
                    throw new Error("No account found for the selected role. Please check your credentials, switch roles, or sign up.");
                }

                return {
                    id: user.id,
                    email: user.email!,
                    name: user.name,
                    image: user.image,
                    role: user.role,
                    isOnboarded: user.isOnboarded ?? false,
                    customId: user.customId ?? undefined,
                };
            }
        }),
    ],
    session: {
        strategy: "jwt",
        maxAge: 30 * 24 * 60 * 60, // 30 days
    },
    pages: {
        signIn: "/login",
    },
    secret: process.env.NEXTAUTH_SECRET,
    callbacks: {
        async signIn({ user, account }) {
            if (account?.provider === "google" && user?.email) {
                const cookieStore = await cookies();
                const selectedRole = cookieStore.get("niraiva_login_role")?.value;
                if (selectedRole === "patient" || selectedRole === "doctor") {
                    const normalizedEmail = user.email.trim().toLowerCase();
                    const [dbUser] = await db
                        .select({ role: users.role })
                        .from(users)
                        .where(eq(users.email, normalizedEmail))
                        .limit(1);

                    if (dbUser && dbUser.role !== "pending" && dbUser.role !== selectedRole) {
                        return `/login?role=${selectedRole}&error=RoleMismatch`;
                    }
                }
            }
            return true;
        },
        async jwt({ token, user, trigger, session, account }) {
            if (user) {
                token.id = user.id;
                token.role = user.role;
                token.isOnboarded = user.isOnboarded;
                token.customId = user.customId;
            }
            // Never trust privilege fields supplied by the client during a
            // session update. Re-read role and account state from the DB.
            if (trigger === "update" && token.id) {
                const [currentUser] = await db.select({
                    name: users.name,
                    role: users.role,
                    isOnboarded: users.isOnboarded,
                    customId: users.customId,
                    isBanned: users.isBanned,
                }).from(users).where(eq(users.id, token.id as string)).limit(1);
                if (currentUser && !currentUser.isBanned) {
                    token.name = currentUser.name;
                    token.role = currentUser.role;
                    token.isOnboarded = currentUser.isOnboarded;
                    token.customId = currentUser.customId;
                }
            }
            return token;
        },
        async session({ session, token }) {
            if (token) {
                session.user.id = token.id as string;
                session.user.role = token.role as string;
                session.user.isOnboarded = token.isOnboarded as boolean;
                session.user.customId = token.customId as string;
            }
            return session;
        },
    },
};
