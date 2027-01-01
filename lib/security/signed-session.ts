import { createHmac, timingSafeEqual } from 'node:crypto';

type SessionKind = 'admin' | 'lab' | 'staff' | 'pharmacy';
type SessionPayload = { sub: string; kind: SessionKind; exp: number; nonce: string };

function secret(): Buffer {
    const value = process.env.NEXTAUTH_SECRET;
    if (!value || value.length < 32) throw new Error('NEXTAUTH_SECRET must be configured with at least 32 characters.');
    return Buffer.from(value, 'utf8');
}

function encode(value: unknown): string {
    return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function sign(value: string): string {
    return createHmac('sha256', secret()).update(value).digest('base64url');
}

export function createSignedSession(subject: string, kind: SessionKind, maxAgeSeconds: number): string {
    const payload: SessionPayload = {
        sub: subject,
        kind,
        exp: Math.floor(Date.now() / 1000) + maxAgeSeconds,
        nonce: crypto.randomUUID(),
    };
    const encoded = encode(payload);
    return `${encoded}.${sign(encoded)}`;
}

export function readSignedSession(value: string | undefined, expectedKind: SessionKind): string | null {
    if (!value) return null;
    const [encoded, providedSignature] = value.split('.');
    if (!encoded || !providedSignature) return null;
    const expectedSignature = sign(encoded);
    const left = Buffer.from(providedSignature);
    const right = Buffer.from(expectedSignature);
    if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
    try {
        const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
        if (payload.kind !== expectedKind || !payload.sub || payload.exp <= Math.floor(Date.now() / 1000)) return null;
        return payload.sub;
    } catch {
        return null;
    }
}
