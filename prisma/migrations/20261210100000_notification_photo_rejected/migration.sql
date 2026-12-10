-- Fotoğraf onayı reddedildiğinde yükleyene giden site içi bildirim türü (aşama f).
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'PHOTO_REJECTED';
