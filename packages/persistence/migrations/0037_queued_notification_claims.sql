ALTER TABLE notification_deliveries ADD COLUMN lease TEXT
 CHECK (lease IS NULL OR (state = 'pending' AND length(lease) > 0));
ALTER TABLE notification_deliveries ADD COLUMN lease_until INTEGER
 CHECK ((lease IS NULL) = (lease_until IS NULL));
