/**
 * Keeps the display on while a transfer runs: a phone that blanks its screen suspends the page,
 * and the transfer fails. The browser drops the lock whenever the page is hidden, so it is taken
 * again as soon as the page is visible. The API only exists in secure contexts (https/localhost),
 * not on the bridge's plain http page.
 */
export const screenWakeLockSupported = (): boolean => 'wakeLock' in navigator;

/** Returns the function that releases the lock again. Never throws. */
export function holdScreenWakeLock(): () => void {
    if (!screenWakeLockSupported()) return () => {};
    let released = false;
    let sentinel: WakeLockSentinel | null = null;

    const acquire = async () => {
        if (released || document.visibilityState !== 'visible') return;
        if (sentinel && !sentinel.released) return;
        try {
            const next = await navigator.wakeLock.request('screen');
            if (released) await next.release(); else sentinel = next;
        } catch {
            // Refused (e.g. battery saver): the transfer runs on, the on-screen hint still applies.
        }
    };
    const onVisible = () => void acquire();

    document.addEventListener('visibilitychange', onVisible);
    void acquire();

    return () => {
        released = true;
        document.removeEventListener('visibilitychange', onVisible);
        void sentinel?.release().catch(() => {});
        sentinel = null;
    };
}
