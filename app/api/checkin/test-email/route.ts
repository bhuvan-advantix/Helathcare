import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { sendPreCheckinEmail, sendPostCheckinEmail } from "@/lib/email";
import { readSignedSession } from "@/lib/security/signed-session";

// Admin-only test route
export async function GET(req: NextRequest) {
    const cookieStore = await cookies();
    const adminId = readSignedSession(cookieStore.get("admin_session")?.value, "admin");
    if (!adminId) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type") || "pre";
    const email = (searchParams.get("email") || "").trim();
    const name = (searchParams.get("name") || "Test Patient").trim().slice(0, 100);

    if (type !== "pre" && type !== "post") {
        return NextResponse.json({ error: "Invalid type. Expected 'pre' or 'post'." }, { status: 400 });
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json({ error: "Pass a valid ?email=your@email.com in the URL" }, { status: 400 });
    }

    let result;
    if (type === "post") {
        result = await sendPostCheckinEmail({
            patientName:     name,
            patientEmail:    email,
            appointmentDate: new Date().toISOString(),
            doctorName:      "Dr. Test Doctor",
            token:           "test-token-preview-only",
        });
    } else {
        result = await sendPreCheckinEmail({
            patientName:     name,
            patientEmail:    email,
            appointmentDate: new Date().toISOString(),
            doctorName:      "Dr. Test Doctor",
            hospitalName:    "NiraivaHealth Clinic",
            token:           "test-token-preview-only",
        });
    }

    return NextResponse.json({
        type,
        sentTo: email,
        result,
    });
}
