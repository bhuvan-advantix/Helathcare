import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import DashboardNavbar from '@/components/DashboardNavbar';
import ConsentManagement from '@/components/ConsentManagement';

export default async function ConsentPage() {
    const session = await getServerSession(authOptions);
    if (!session?.user) redirect('/login');
    if (session.user.role !== 'patient') redirect('/dashboard');

    return (
        <div className="min-h-screen bg-[#F7F9FA]">
            <DashboardNavbar user={session.user} />
            <main className="mx-auto max-w-6xl px-4 pb-16 pt-32 sm:px-6 lg:px-8">
                <ConsentManagement />
            </main>
        </div>
    );
}
