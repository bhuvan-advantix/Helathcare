type Window = { count: number; resetAt: number };
const windows = new Map<string, Window>();

/** Process-local throttling. Use a shared store before running multiple instances. */
export function allowSecurityAttempt(key: string, limit = 8, windowMs = 15 * 60 * 1000): boolean {
    const now = Date.now();
    const current = windows.get(key);
    if (!current || current.resetAt <= now) {
        windows.set(key, { count: 1, resetAt: now + windowMs });
        return true;
    }
    if (current.count >= limit) return false;
    current.count += 1;
    return true;
}
