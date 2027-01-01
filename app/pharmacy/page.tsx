import { redirect } from 'next/navigation';
import PharmacyAccess from '@/components/pharmacy/PharmacyAccess';
import { getPharmacySession } from '@/app/actions/pharmacy';

export const metadata = { title: 'Pharmacy Partner Portal | NiraivaHealth' };
export const dynamic = 'force-dynamic';

export default async function PharmacyPage() {
    const session = await getPharmacySession();
    if (session) redirect('/pharmacy/dashboard');
    return <PharmacyAccess />;
}
