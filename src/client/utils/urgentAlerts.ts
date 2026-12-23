import {
  NOTIFICATION_CHIME_STORAGE_KEY,
  parseNotificationChimePrefs,
} from '../../shared/notificationChimes';
import { playExpiringLicenseChime, unlockNotificationAudio } from './soundChimes';

export type BrowserPushPermissionState = NotificationPermission | 'unsupported';

export function getBrowserPushPermission(): BrowserPushPermissionState {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserPushPermission(): Promise<BrowserPushPermissionState> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return getBrowserPushPermission();
  }
}

export function showBrowserUrgentNotification(input: {
  title: string;
  body: string;
  tag?: string;
}): boolean {
  if (getBrowserPushPermission() !== 'granted') return false;
  try {
    new Notification(input.title, {
      body: input.body,
      tag: input.tag ?? 'zapsaaspro-urgent-alert',
      silent: true, // Audio is handled explicitly by our Web Audio chime engine
    });
    return true;
  } catch {
    return false;
  }
}

export function playTenantUrgentAlertSound(options?: {
  critical?: boolean;
  forcePreview?: boolean;
}): boolean {
  if (options?.forcePreview) {
    unlockNotificationAudio();
  }
  let volume = 0.24;
  try {
    volume = parseNotificationChimePrefs(
      window.localStorage.getItem(NOTIFICATION_CHIME_STORAGE_KEY),
    ).volume;
  } catch {
    // fallback default volume
  }
  return playExpiringLicenseChime(true, {
    critical: Boolean(options?.critical),
    volume,
    forcePreview: Boolean(options?.forcePreview),
  });
}
