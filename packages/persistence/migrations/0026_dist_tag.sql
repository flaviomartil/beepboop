WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.fullkey
 FROM executions d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey, p.fullkey AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id) AS step
 FROM nodes n
 JOIN nodes p ON p.row_key = n.row_key AND p.id = n.parent
 JOIN executions d ON d.id = n.row_key
 WHERE n.key = 'channel' AND n.type = 'text' AND p.type = 'object'
  AND json_type(d.document, p.fullkey || '.manager') = 'text'
  AND json_type(d.document, p.fullkey || '.name') = 'text'
  AND json_type(d.document, p.fullkey || '.version') = 'text'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM executions d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_remove(
  CASE WHEN json_type(f.document, e.parent_path || '.distTag') IS NULL
   THEN json_set(f.document, e.parent_path || '.distTag', json_extract(f.document, e.fullkey))
   ELSE f.document END,
  e.fullkey
 )
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE executions SET document = (SELECT f.document FROM folded f WHERE f.row_key = executions.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.fullkey
 FROM release_events d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey, p.fullkey AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id) AS step
 FROM nodes n
 JOIN nodes p ON p.row_key = n.row_key AND p.id = n.parent
 JOIN release_events d ON d.id = n.row_key
 WHERE n.key = 'channel' AND n.type = 'text' AND p.type = 'object'
  AND json_type(d.document, p.fullkey || '.manager') = 'text'
  AND json_type(d.document, p.fullkey || '.name') = 'text'
  AND json_type(d.document, p.fullkey || '.version') = 'text'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM release_events d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_remove(
  CASE WHEN json_type(f.document, e.parent_path || '.distTag') IS NULL
   THEN json_set(f.document, e.parent_path || '.distTag', json_extract(f.document, e.fullkey))
   ELSE f.document END,
  e.fullkey
 )
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE release_events SET document = (SELECT f.document FROM folded f WHERE f.row_key = release_events.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.fullkey
 FROM subscription_deliveries d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey, p.fullkey AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id) AS step
 FROM nodes n
 JOIN nodes p ON p.row_key = n.row_key AND p.id = n.parent
 JOIN subscription_deliveries d ON d.id = n.row_key
 WHERE n.key = 'channel' AND n.type = 'text' AND p.type = 'object'
  AND json_type(d.document, p.fullkey || '.manager') = 'text'
  AND json_type(d.document, p.fullkey || '.name') = 'text'
  AND json_type(d.document, p.fullkey || '.version') = 'text'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM subscription_deliveries d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_remove(
  CASE WHEN json_type(f.document, e.parent_path || '.distTag') IS NULL
   THEN json_set(f.document, e.parent_path || '.distTag', json_extract(f.document, e.fullkey))
   ELSE f.document END,
  e.fullkey
 )
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE subscription_deliveries SET document = (SELECT f.document FROM folded f WHERE f.row_key = subscription_deliveries.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);
