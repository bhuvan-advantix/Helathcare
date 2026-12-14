'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { Clock, LogOut } from 'lucide-react';

interface SessionTimeoutGuardProps {
    onLogout: () => void | Promise<void>;
    storageKey?: string;
    idleMinutes?: number;
    warningSeconds?: number;
}

export const SESSION_ACTIVE_KEY = 'niraiva_tab_session_active';

export default function SessionTimeoutGuard({
    onLogout,
    storageKey = 'niraiva_last_activity',
    idleMinutes = 300,
    warningSeconds = 60,
}: SessionTimeoutGuardProps) {
    const [showWarning, setShowWarning] = useState(false);
    const [countdown, setCountdown] = useState(warningSeconds);
    const lastActivityRef = useRef<number>(Date.now());
    const loggingOutRef = useRef(false);

    const idleMs = idleMinutes * 60 * 1000;

    const triggerLogout = useCallback(async () => {
        if (loggingOutRef.current) return;
        loggingOutRef.current = true;
        try {
            sessionStorage.removeItem(SESSION_ACTIVE_KEY);
            localStorage.removeItem(storageKey);
        } catch {
            // ignore storage errors
        }
        await onLogout();
    }, [onLogout, storageKey]);

    const recordActivity = useCallback(() => {
        if (showWarning || loggingOutRef.current) return;
        const now = Date.now();
        lastActivityRef.current = now;
        try {
            localStorage.setItem(storageKey, String(now));
        } catch {
            // ignore storage errors
        }
    }, [showWarning, storageKey]);

    const handleStayLoggedIn = () => {
        setShowWarning(false);
        setCountdown(warningSeconds);
        const now = Date.now();
        lastActivityRef.current = now;
        try {
            localStorage.setItem(storageKey, String(now));
        } catch {
            // ignore
        }
    };

    // 1. On mount: check sessionStorage; if missing (new tab or browser reopened),
    // ping other open tabs via BroadcastChannel. If another tab is active, stay logged in.
    useEffect(() => {
        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        let channel: BroadcastChannel | undefined;

        const markActive = () => {
            try {
                sessionStorage.setItem(SESSION_ACTIVE_KEY, '1');
                const now = Date.now();
                lastActivityRef.current = now;
                localStorage.setItem(storageKey, String(now));
            } catch {
                // ignore
            }
        };

        try {
            if (typeof BroadcastChannel !== 'undefined') {
                channel = new BroadcastChannel('niraiva_session_channel');
                channel.onmessage = (event) => {
                    if (event.data === 'PING_ACTIVE_SESSION') {
                        if (sessionStorage.getItem(SESSION_ACTIVE_KEY)) {
                            channel?.postMessage('PONG_ACTIVE_SESSION');
                        }
                    } else if (event.data === 'PONG_ACTIVE_SESSION') {
                        if (timeoutId) clearTimeout(timeoutId);
                        markActive();
                    }
                };
            }

            const tabActive = sessionStorage.getItem(SESSION_ACTIVE_KEY);
            if (tabActive) {
                markActive();
            } else if (channel) {
                channel.postMessage('PING_ACTIVE_SESSION');
                timeoutId = setTimeout(() => {
                    triggerLogout();
                }, 250);
            } else {
                triggerLogout();
            }
        } catch {
            // ignore
        }

        return () => {
            if (timeoutId) clearTimeout(timeoutId);
            channel?.close();
        };
    }, [storageKey, triggerLogout]);

    // 2. Track user activity
    useEffect(() => {
        const events: (keyof WindowEventMap)[] = [
            'mousemove',
            'mousedown',
            'keydown',
            'scroll',
            'touchstart',
            'click',
        ];
        events.forEach(ev => window.addEventListener(ev, recordActivity, { passive: true }));
        return () => {
            events.forEach(ev => window.removeEventListener(ev, recordActivity));
        };
    }, [recordActivity]);

    // 3. Check idle / hibernation on interval AND when tab becomes visible again
    useEffect(() => {
        const checkIdle = () => {
            if (loggingOutRef.current || showWarning) return;
            const elapsed = Date.now() - lastActivityRef.current;
            if (elapsed >= idleMs + warningSeconds * 1000) {
                // System was hibernated/slept past the entire idle + warning window
                triggerLogout();
            } else if (elapsed >= idleMs) {
                setCountdown(warningSeconds);
                setShowWarning(true);
            }
        };

        const interval = setInterval(checkIdle, 10_000);
        const onVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                checkIdle();
            }
        };
        document.addEventListener('visibilitychange', onVisibilityChange);

        return () => {
            clearInterval(interval);
            document.removeEventListener('visibilitychange', onVisibilityChange);
        };
    }, [idleMs, warningSeconds, showWarning, triggerLogout]);

    // 4. Countdown when warning modal is visible
    useEffect(() => {
        if (!showWarning) return;
        const timer = setInterval(() => {
            setCountdown(prev => {
                if (prev <= 1) {
                    clearInterval(timer);
                    triggerLogout();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
        return () => clearInterval(timer);
    }, [showWarning, triggerLogout]);

    if (!showWarning) return null;

    return (
        <div className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-sm w-full p-6 text-center">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto mb-4">
                    <Clock className="w-6 h-6 text-amber-600" />
                </div>
                <h3 className="text-lg font-black text-slate-900 mb-1">Session Expiring Soon</h3>
                <p className="text-sm text-slate-500 mb-5">
                    You&apos;ve been inactive for a while. For your security, you&apos;ll be logged out in{' '}
                    <span className="font-black text-slate-800">{countdown}s</span>.
                </p>
                <div className="flex gap-3">
                    <button
                        type="button"
                        onClick={triggerLogout}
                        className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold text-sm hover:bg-slate-50 flex items-center justify-center gap-1.5"
                    >
                        <LogOut className="w-4 h-4" />
                        Log Out
                    </button>
                    <button
                        type="button"
                        onClick={handleStayLoggedIn}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm shadow-sm"
                    >
                        Stay Logged In
                    </button>
                </div>
            </div>
        </div>
    );
}
