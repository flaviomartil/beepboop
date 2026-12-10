CREATE TABLE notification_deliveries_queued (
 id TEXT PRIMARY KEY,
 event_id TEXT NOT NULL,
 destination_id TEXT NOT NULL,
 document TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'delivered', 'failed')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
 problem TEXT CHECK (problem IS NULL OR json_valid(problem)),
 updated_at INTEGER NOT NULL,
 CHECK (state != 'delivered' OR problem IS NULL),
 CHECK (state != 'failed' OR problem IS NOT NULL)
);
INSERT INTO notification_deliveries_queued(id,event_id,destination_id,document,state,attempts,problem,updated_at)
 SELECT id,event_id,destination_id,document,
  CASE WHEN state = 'delivered' THEN 'delivered' ELSE 'failed' END,
  attempts,
  CASE
   WHEN state = 'delivered' THEN NULL
   WHEN state IN ('pending', 'sending') THEN '{"kind":"staged-before-queued-delivery"}'
   WHEN error = 'Invalid notification payload' THEN '{"kind":"invalid-payload"}'
   WHEN error = 'Destination unavailable' THEN '{"kind":"destination-unavailable"}'
   WHEN error = 'Destination removed' THEN '{"kind":"destination-removed"}'
   WHEN error = 'Webhook secret unavailable' THEN '{"kind":"secret-unavailable"}'
   WHEN error = 'Secret is not an HTTPS URL' THEN '{"kind":"secret-not-https-url"}'
   WHEN error = 'Secret is not a Slack webhook URL' THEN '{"kind":"secret-not-slack-webhook"}'
   WHEN error = 'Delivery attempts exhausted' THEN '{"kind":"attempts-exhausted"}'
   WHEN error GLOB 'HTTP [1-5][0-9][0-9]' THEN json_object('kind', 'http-status', 'status', CAST(substr(error, 6) AS INTEGER))
   ELSE '{"kind":"request-failed"}'
  END,
  updated_at FROM notification_deliveries;
DROP TABLE notification_deliveries;
ALTER TABLE notification_deliveries_queued RENAME TO notification_deliveries;
CREATE INDEX notification_deliveries_pending ON notification_deliveries(state, updated_at);
