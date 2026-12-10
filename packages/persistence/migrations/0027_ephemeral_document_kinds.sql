DELETE FROM sessions WHERE kind IS NULL;
CREATE TABLE sessions_by_kind (
 kind TEXT NOT NULL, id TEXT NOT NULL, document TEXT NOT NULL, expires_at INTEGER NOT NULL, PRIMARY KEY(kind, id)
);
INSERT INTO sessions_by_kind(kind, id, document, expires_at)
SELECT kind, CASE WHEN kind = 'cli-approval' AND id LIKE 'cli-approval:%' THEN substr(id, 14) ELSE id END, document, expires_at
FROM sessions;
DROP TABLE sessions;
ALTER TABLE sessions_by_kind RENAME TO sessions;
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
UPDATE audit SET action = 'credential.reveal' WHERE action = 'credential.access';
UPDATE audit SET action = 'grant.revoke' WHERE action = 'credential.revoke';
