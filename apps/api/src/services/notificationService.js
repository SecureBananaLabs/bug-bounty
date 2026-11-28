const notifications = [];

export async function listNotifications() {
  return notifications;
}

export async function createNotification(payload) {
  // `read` and `id` are server-controlled: a new notification is always
  // unread, and its id always follows the `ntf_<timestamp>` convention.
  // Spreading the caller payload last used to let a client force
  // `read: true` (so the notification never appears as unread) or inject an
  // arbitrary id that could shadow an existing notification. Strip both
  // before spreading instead.
  const { id: _ignoredId, read: _ignoredRead, ...safe } = payload ?? {};
  const notification = { id: `ntf_${Date.now()}`, read: false, ...safe };
  notifications.push(notification);
  return notification;
}
