/**
 * Input sanitization & client-side rate-limit helpers for Noel Lumina.
 */

const COOLDOWN_MS = 15_000; // 15 seconds between public submissions
const COOLDOWN_STORAGE_PREFIX = 'noel_lumina_cooldown_';

/**
 * Strips HTML tags, control characters, and collapses excessive whitespace.
 */
export function sanitizeText(raw: string, maxLength: number): string {
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Checks remaining cooldown seconds for a given action key ('ornament' | 'prayer').
 * Returns 0 if the user can submit immediately.
 */
export function getRemainingCooldownSeconds(actionKey: 'ornament' | 'prayer'): number {
  try {
    const raw = window.localStorage.getItem(`${COOLDOWN_STORAGE_PREFIX}${actionKey}`);
    if (!raw) return 0;
    const lastTs = Number(raw);
    if (!Number.isFinite(lastTs)) return 0;
    const elapsed = Date.now() - lastTs;
    if (elapsed >= COOLDOWN_MS) return 0;
    return Math.ceil((COOLDOWN_MS - elapsed) / 1000);
  } catch {
    return 0;
  }
}

/**
 * Records a successful submission timestamp for rate limiting.
 */
export function recordSubmissionTimestamp(actionKey: 'ornament' | 'prayer'): void {
  try {
    window.localStorage.setItem(`${COOLDOWN_STORAGE_PREFIX}${actionKey}`, String(Date.now()));
  } catch {
    // Ignore storage quota errors in private browsing modes
  }
}

/**
 * Formats an ISO timestamp into a warm, human-friendly Vietnamese relative/date string.
 */
export function formatVietnameseTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Vừa xong';

  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'Vừa xong';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} phút trước`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} giờ trước`;

  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
