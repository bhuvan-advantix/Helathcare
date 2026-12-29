import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect, notFound } from "next/navigation";
import { db } from "@/db";
import { patients, users, doctors } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getHealthHistory } from "@/app/actions/labReports";
import DoctorNavbar from "@/components/doctor/DoctorNavbar";
import Footer from "@/components/Footer";
import HealthParameters from "@/components/HealthParameters";
import { recordClinicalAuditEvent } from '@/lib/abdm/audit';

export default async function PatientHistoryPage({ params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);

    if (!session || session.user.role !== 'doctor') {
        redirect('/login');
    }

    const { id: patientId } = await params;

    // Fetch Patient & User Details
    const patientData = await db.select({
        patient: patients,
        user: users,
    })
        .from(patients)
        .innerJoin(users, eq(patients.userId, users.id))
        .where(eq(patients.id, patientId))
        .limit(1);

    if (patientData.length === 0) {
        return notFound();
    }

    const { patient, user } = patientData[0];

    const [doctor] = await db.select({ id: doctors.id })
        .from(doctors)
        .where(eq(doctors.userId, session.user.id))
        .limit(1);
    if (!doctor) redirect('/doctor/onboarding');

    await recordClinicalAuditEvent({
        actorUserId: session.user.id,
        actorType: 'doctor',
        patientId: patient.id,
        action: 'read',
        resourceType: 'PatientHealthHistory',
        resourceId: patient.id,
    });

    // Use the same complete history as the patient view, including values
    // extracted from uploaded lab reports as well as saved health parameters.
    const healthHistory = await getHealthHistory(user.id);
    const history = healthHistory.success ? healthHistory.history : [];
    const analyses = healthHistory.success ? healthHistory.analyses : {};

    return (
        <div className="min-h-screen bg-[#F7F9FA] flex flex-col pt-20">
            {/* Doctor Navbar */}
            <DoctorNavbar user={session.user} />

            {/* Main Content */}
            <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 mt-12">
                <div className="mb-6 px-4">
                    <h1 className="text-3xl font-black text-teal-600">
                        Patient Health History
                    </h1>
                    <p className="text-base text-slate-500 mt-2 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2">
                        Viewing historical health parameters for <span className="text-2xl font-black text-teal-600 mt-1 sm:mt-0">{user.name || user.customId}</span>
                    </p>
                </div>
                {/* Health Parameters Component Box */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden pt-4 -mx-4 sm:mx-0">
                    <HealthParameters history={history || []} analyses={analyses || {}} />
                </div>
            </main>

            {/* Footer */}
            <Footer />
        </div>
    );
}
