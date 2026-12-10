ALTER TABLE sessions RENAME TO ephemeral_documents;
DROP INDEX IF EXISTS sessions_expiry;
CREATE INDEX IF NOT EXISTS ephemeral_documents_expiry ON ephemeral_documents(expires_at);
