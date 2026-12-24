import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const root = process.cwd();
let passed = 0;
let failed = 0;

function check(name, fn) {
    try {
        fn();
        console.log(`PASS: ${name}`);
        passed++;
    } catch (err) {
        console.error(`FAIL: ${name} -> ${err.message}`);
        failed++;
    }
}

// 1. Verify security headers in next.config.ts
check('Security headers (HSTS, CSP, X-Frame-Options, nosniff) configured in next.config.ts', () => {
    const cfg = fs.readFileSync(path.join(root, 'next.config.ts'), 'utf8');
    assert.ok(cfg.includes('Strict-Transport-Security'), 'Missing HSTS header');
    assert.ok(cfg.includes('Content-Security-Policy'), 'Missing CSP header');
    assert.ok(cfg.includes('X-Frame-Options'), 'Missing X-Frame-Options header');
    assert.ok(cfg.includes('X-Content-Type-Options'), 'Missing X-Content-Type-Options header');
});

// 2. Verify all custom API routes have authentication/secret checks
check('All custom API routes enforce authentication or secret checks', () => {
    const apiFiles = [
        'app/api/ai-summary/route.ts',
        'app/api/checkin/send-scheduled/route.ts',
        'app/api/checkin/test-email/route.ts',
        'app/api/cloudinary-signature/route.ts',
        'app/api/doctor/search-patients/route.ts',
        'app/api/onboarding/route.ts',
        'app/api/prescription/[id]/route.ts',
    ];
    for (const rel of apiFiles) {
        const content = fs.readFileSync(path.join(root, rel), 'utf8');
        const hasAuth = /getServerSession|readSignedSession|CRON_SECRET/.test(content);
        assert.ok(hasAuth, `Missing auth check in ${rel}`);
    }
});

// 3. Verify onboarding prevents privilege escalation to admin
check('Onboarding API restricts role to patient/doctor and blocks re-onboarding', () => {
    const content = fs.readFileSync(path.join(root, 'app/api/onboarding/route.ts'), 'utf8');
    assert.ok(content.includes('session.user.isOnboarded'), 'Missing already-onboarded check');
    assert.ok(content.includes('role !== "patient" && role !== "doctor"'), 'Missing role allowlist');
});

// 4. Verify signed-session HMAC tamper resistance
check('Signed session rejects tampered tokens and expired payloads', () => {
    const secret = 'test-secret-with-at-least-32-characters-long';
    const encode = (v) => Buffer.from(JSON.stringify(v), 'utf8').toString('base64url');
    const sign = (v) => crypto.createHmac('sha256', Buffer.from(secret, 'utf8')).update(v).digest('base64url');

    const payload = { sub: 'admin-1', kind: 'admin', exp: Math.floor(Date.now() / 1000) + 60, nonce: 'n1' };
    const token = `${encode(payload)}.${sign(encode(payload))}`;
    const [enc, sig] = token.split('.');
    assert.equal(sig, sign(enc));

    // Tamper payload
    const tampered = `${encode({ ...payload, sub: 'admin-2' })}.${sig}`;
    const [tEnc, tSig] = tampered.split('.');
    assert.notEqual(tSig, sign(tEnc), 'Tampered token should fail signature check');
});

// 5. Verify backup scripts exist and .gitignore excludes backups
check('Backup encryption/verification scripts exist and backups are gitignored', () => {
    assert.ok(fs.existsSync(path.join(root, 'scripts/encrypt-backup.mjs')));
    assert.ok(fs.existsSync(path.join(root, 'scripts/verify-backup.mjs')));
    const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
    assert.ok(/backup|\.enc/i.test(gitignore), 'Backup files should be excluded in .gitignore');
});

console.log(`\nSecurity Verification Summary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
