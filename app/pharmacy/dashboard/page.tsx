import { redirect } from 'next/navigation';
import { getMyPharmacyStock, getMyPharmacyStockAudit, getPharmacySession } from '@/app/actions/pharmacy';
import PharmacyDashboard from '@/components/pharmacy/PharmacyDashboard';

export const metadata = { title: 'Pharmacy Stock | NiraivaHealth' };
export const dynamic = 'force-dynamic';

export default async function PharmacyDashboardPage() {
    const session = await getPharmacySession();
    if (!session) redirect('/pharmacy');
    const [stock, audit] = await Promise.all([getMyPharmacyStock(), getMyPharmacyStockAudit()]);
    return <PharmacyDashboard session={session} initialStock={stock.map(row => ({ ...row, updatedAt: row.updatedAt?.toISOString() ?? null }))} initialAudit={audit} />;
}
