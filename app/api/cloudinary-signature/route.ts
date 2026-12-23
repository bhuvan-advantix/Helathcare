import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { getServerSession } from 'next-auth';
import { cookies } from 'next/headers';
import { authOptions } from '@/lib/auth';
import { readSignedSession } from '@/lib/security/signed-session';

export async function POST(req: Request) {
    try {
        const { folder } = await req.json();

        const session = await getServerSession(authOptions);
        const cookieStore = await cookies();
        const hasAdminSession = readSignedSession(cookieStore.get('admin_session')?.value, 'admin') !== null;
        const hasLabSession = readSignedSession(cookieStore.get('lab_session')?.value, 'lab') !== null;
        const hasStaffSession = readSignedSession(cookieStore.get('staff_session')?.value, 'staff') !== null;
        if (!session?.user && !hasAdminSession && !hasLabSession && !hasStaffSession) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
        const apiKey = process.env.CLOUDINARY_API_KEY;
        const apiSecret = process.env.CLOUDINARY_API_SECRET;

        if (!cloudName || !apiKey || !apiSecret) {
            return NextResponse.json(
                { error: 'Cloudinary environment variables not configured.' },
                { status: 500 }
            );
        }

        const timestamp = Math.round(Date.now() / 1000);
        const uploadFolder = typeof folder === 'string' ? folder.trim() : '';
        const allowedFolder = uploadFolder === 'prescriptions'
            || /^lab-reports\/[A-Za-z0-9-]+$/.test(uploadFolder);
        if (!allowedFolder) {
            return NextResponse.json({ error: 'Invalid upload folder' }, { status: 400 });
        }

        // Build the string to sign — must match exactly what the upload sends
        const str = `folder=${uploadFolder}&timestamp=${timestamp}${apiSecret}`;
        const signature = crypto.createHash('sha1').update(str).digest('hex');

        return NextResponse.json({
            signature,
            timestamp,
            cloudName,
            apiKey,
            folder: uploadFolder,
        });
    } catch (err: any) {
        console.error('Cloudinary signature error:', err);
        return NextResponse.json({ error: err.message || 'Failed to generate signature' }, { status: 500 });
    }
}
