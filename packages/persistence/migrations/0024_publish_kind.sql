UPDATE executions
SET document = json_remove(
 CASE WHEN json_type(document, '$.publishKind') IS NULL
  THEN json_set(document, '$.publishKind', json_extract(document, '$.reservation'))
  ELSE document END,
 '$.reservation'
)
WHERE json_valid(document) AND json_type(document, '$.reservation') IS NOT NULL;
UPDATE subscription_deliveries
SET document = json_remove(
 CASE WHEN json_type(document, '$.execution.publishKind') IS NULL
  THEN json_set(document, '$.execution.publishKind', json_extract(document, '$.execution.reservation'))
  ELSE document END,
 '$.execution.reservation'
)
WHERE json_valid(document) AND json_type(document, '$.execution.reservation') IS NOT NULL;
