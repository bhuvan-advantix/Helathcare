import { checkAdminSession, getAdminStats, getInteroperabilitySetting } from '@/app/actions/admin';
import { getAllStaffAccounts } from '@/app/actions/staff';
import { getPharmacyApplicationsForAdmin } from '@/app/actions/pharmacy';
import { redirect } from 'next/navigation';
import AdminDashboard from '@/components/admin/AdminDashboard';

export const metadata = {
    title: 'Admin Dashboard | NiraivaHealth',
};

export default async function AdminDashboardPage() {
    const isAdmin = await checkAdminSession();
    if (!isAdmin) redirect('/admin');

    const [data, staff, interoperability, pharmacies] = await Promise.all([
        getAdminStats(),
        getAllStaffAccounts(),
        getInteroperabilitySetting(),
        getPharmacyApplicationsForAdmin(),
    ]);
    if (!data) redirect('/admin');

    return <AdminDashboard data={{ ...data, staff, pharmacies, interoperabilityStandard: interoperability.activeStandard, interoperabilityOptions: interoperability.availableStandards, stats: { ...data.stats, staffCount: staff.length } }} />;
}
