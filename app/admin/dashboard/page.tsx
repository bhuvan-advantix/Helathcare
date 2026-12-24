import { checkAdminSession, getAdminStats, getInteroperabilitySetting } from '@/app/actions/admin';
import { getAllStaffAccounts } from '@/app/actions/staff';
import { redirect } from 'next/navigation';
import AdminDashboard from '@/components/admin/AdminDashboard';

export const metadata = {
    title: 'Admin Dashboard | NiraivaHealth',
};

export default async function AdminDashboardPage() {
    const isAdmin = await checkAdminSession();
    if (!isAdmin) redirect('/admin');

    const [data, staff, interoperability] = await Promise.all([
        getAdminStats(),
        getAllStaffAccounts(),
        getInteroperabilitySetting(),
    ]);
    if (!data) redirect('/admin');

    return <AdminDashboard data={{ ...data, staff, interoperabilityStandard: interoperability.activeStandard, interoperabilityOptions: interoperability.availableStandards, stats: { ...data.stats, staffCount: staff.length } }} />;
}
