CREATE TABLE IF NOT EXISTS focus_notifications (
  owner TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  timer TEXT NOT NULL,
  due INTEGER NOT NULL,
  subscription TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS focus_notifications_due ON focus_notifications(due);
