ALTER TABLE executions DROP COLUMN phase;
CREATE TABLE changes_checked (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, repository_id INTEGER NOT NULL,
 entity TEXT NOT NULL CHECK (entity IN ('execution', 'release-set', 'release')), id TEXT NOT NULL,
 revision INTEGER NOT NULL, created_at INTEGER NOT NULL
);
INSERT INTO changes_checked(seq, repository_id, entity, id, revision, created_at)
SELECT seq, repository_id, entity, id, revision, created_at FROM changes
WHERE entity IN ('execution', 'release-set', 'release');
DROP TABLE changes;
ALTER TABLE changes_checked RENAME TO changes;
CREATE INDEX IF NOT EXISTS changes_repository ON changes(repository_id, seq);
CREATE INDEX IF NOT EXISTS changes_created ON changes(created_at);
