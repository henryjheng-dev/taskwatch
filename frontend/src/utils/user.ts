const GUEST_EMAIL_SUFFIX = '@guest.taskwatch.local';

export function isGuestEmail(email: string): boolean {
  return email.toLowerCase().endsWith(GUEST_EMAIL_SUFFIX);
}

/**
 * 訪客 Email 格式為 guest-<uuid>@guest.taskwatch.local，
 * 顯示時取 UUID 前 8 碼，例如「訪客 #438ae4b2」。
 */
export function formatUserEmail(email: string): string {
  if (!isGuestEmail(email)) return email;

  const match = email.match(/^guest-([0-9a-f]{8})/i);
  return match ? `訪客 #${match[1]}` : '訪客';
}
