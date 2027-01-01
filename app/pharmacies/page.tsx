import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getServerSession } from 'next-auth';
import { ArrowLeft } from 'lucide-react';
import { authOptions } from '@/lib/auth';
import PharmacyAvailability from '@/components/pharmacy/PharmacyAvailability';

export const metadata = { title: 'Find Medicine Availability | NiraivaHealth' };
export const dynamic = 'force-dynamic';

export default async function PharmaciesPage({ searchParams }: { searchParams: Promise<{ medicine?: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user || session.user.role !== 'patient') redirect('/login?callbackUrl=%2Fpharmacies');
    const params = await searchParams;
    return <div className="min-h-screen bg-slate-50"><header className="border-b border-slate-200 bg-white"><div className="mx-auto max-w-5xl px-4 py-4 sm:px-6"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-teal-700"><ArrowLeft className="h-4 w-4" />Back to health dashboard</Link></div></header><PharmacyAvailability initialMedicine={params.medicine || ''} /></div>;
}
