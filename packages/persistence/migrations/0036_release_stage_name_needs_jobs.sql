WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.value, t.fullkey
 FROM repositories d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
bindings AS (
 SELECT b.row_key, b.id
 FROM nodes s
 JOIN nodes stream ON stream.row_key = s.row_key AND stream.parent = s.id
 JOIN nodes field ON field.row_key = s.row_key AND field.parent = stream.id
 JOIN nodes b ON b.row_key = s.row_key AND b.parent = field.id
 WHERE s.fullkey = '$.configuration.streams'
  AND (field.key = 'workflows' OR (field.key IN ('prepare', 'release') AND b.key = 'workflow'))
),
listed AS (
 SELECT n.row_key, n.parent AS binding, e.value AS operation
 FROM nodes n, json_each(n.value) e
 WHERE n.key = 'needs' AND n.type = 'array' AND e.type = 'text'
  AND EXISTS (SELECT 1 FROM bindings b WHERE b.row_key = n.row_key AND b.id = n.parent)
),
stale AS (
 SELECT DISTINCT j.row_key, j.id
 FROM nodes j
 JOIN nodes m ON m.row_key = j.row_key AND m.parent = j.id
 WHERE j.key = 'needsJobs' AND j.type = 'object' AND m.key IN ('promote', 'release')
  AND EXISTS (SELECT 1 FROM bindings b WHERE b.row_key = j.row_key AND b.id = j.parent)
  AND NOT EXISTS (SELECT 1 FROM listed l WHERE l.row_key = j.row_key AND l.binding = j.parent AND l.operation = m.key)
  AND EXISTS (
   SELECT 1 FROM listed l
   WHERE l.row_key = j.row_key AND l.binding = j.parent
    AND l.operation = CASE m.key WHEN 'promote' THEN 'release' ELSE 'observe-release' END
  )
),
edits AS (
 SELECT m.row_key, m.fullkey, j.fullkey AS parent_path,
  CASE m.key WHEN 'promote' THEN 'release' ELSE 'observe-release' END AS renamed_key,
  row_number() OVER (PARTITION BY m.row_key ORDER BY m.key = 'promote', m.id) AS step
 FROM stale s
 JOIN nodes j ON j.row_key = s.row_key AND j.id = s.id
 JOIN nodes m ON m.row_key = j.row_key AND m.parent = j.id
 WHERE m.key IN ('promote', 'release')
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM repositories d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_remove(
  json_set(f.document, e.parent_path || '."' || e.renamed_key || '"', json(json_extract(f.document, e.fullkey))),
  e.fullkey
 )
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE repositories SET document = (SELECT f.document FROM folded f WHERE f.row_key = repositories.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.value, t.fullkey
 FROM executions d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
bindings AS (
 SELECT b.row_key, b.id
 FROM nodes s
 JOIN nodes stream ON stream.row_key = s.row_key AND stream.parent = s.id
 JOIN nodes field ON field.row_key = s.row_key AND field.parent = stream.id
 JOIN nodes b ON b.row_key = s.row_key AND b.parent = field.id
 WHERE s.fullkey = '$.configuration.streams'
  AND (field.key = 'workflows' OR (field.key IN ('prepare', 'release') AND b.key = 'workflow'))
 UNION ALL SELECT row_key, id FROM nodes WHERE fullkey = '$.workflow'
),
listed AS (
 SELECT n.row_key, n.parent AS binding, e.value AS operation
 FROM nodes n, json_each(n.value) e
 WHERE n.key = 'needs' AND n.type = 'array' AND e.type = 'text'
  AND EXISTS (SELECT 1 FROM bindings b WHERE b.row_key = n.row_key AND b.id = n.parent)
),
stale AS (
 SELECT DISTINCT j.row_key, j.id
 FROM nodes j
 JOIN nodes m ON m.row_key = j.row_key AND m.parent = j.id
 WHERE j.key = 'needsJobs' AND j.type = 'object' AND m.key IN ('promote', 'release')
  AND EXISTS (SELECT 1 FROM bindings b WHERE b.row_key = j.row_key AND b.id = j.parent)
  AND NOT EXISTS (SELECT 1 FROM listed l WHERE l.row_key = j.row_key AND l.binding = j.parent AND l.operation = m.key)
  AND EXISTS (
   SELECT 1 FROM listed l
   WHERE l.row_key = j.row_key AND l.binding = j.parent
    AND l.operation = CASE m.key WHEN 'promote' THEN 'release' ELSE 'observe-release' END
  )
),
edits AS (
 SELECT m.row_key, m.fullkey, j.fullkey AS parent_path,
  CASE m.key WHEN 'promote' THEN 'release' ELSE 'observe-release' END AS renamed_key,
  row_number() OVER (PARTITION BY m.row_key ORDER BY m.key = 'promote', m.id) AS step
 FROM stale s
 JOIN nodes j ON j.row_key = s.row_key AND j.id = s.id
 JOIN nodes m ON m.row_key = j.row_key AND m.parent = j.id
 WHERE m.key IN ('promote', 'release')
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM executions d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_remove(
  json_set(f.document, e.parent_path || '."' || e.renamed_key || '"', json(json_extract(f.document, e.fullkey))),
  e.fullkey
 )
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE executions SET document = (SELECT f.document FROM folded f WHERE f.row_key = executions.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.repository_id AS row_key, t.id, t.parent, t.key, t.type, t.value, t.fullkey
 FROM setup_documents d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
bindings AS (
 SELECT b.row_key, b.id
 FROM nodes s
 JOIN nodes stream ON stream.row_key = s.row_key AND stream.parent = s.id
 JOIN nodes field ON field.row_key = s.row_key AND field.parent = stream.id
 JOIN nodes b ON b.row_key = s.row_key AND b.parent = field.id
 WHERE s.fullkey = '$.choices.streams' AND field.key IN ('observe', 'operations')
),
listed AS (
 SELECT n.row_key, n.parent AS binding, e.value AS operation
 FROM nodes n, json_each(n.value) e
 WHERE n.key = 'needs' AND n.type = 'array' AND e.type = 'text'
  AND EXISTS (SELECT 1 FROM bindings b WHERE b.row_key = n.row_key AND b.id = n.parent)
),
stale AS (
 SELECT DISTINCT j.row_key, j.id
 FROM nodes j
 JOIN nodes m ON m.row_key = j.row_key AND m.parent = j.id
 WHERE j.key = 'needsJobs' AND j.type = 'object' AND m.key IN ('promote', 'release')
  AND EXISTS (SELECT 1 FROM bindings b WHERE b.row_key = j.row_key AND b.id = j.parent)
  AND NOT EXISTS (SELECT 1 FROM listed l WHERE l.row_key = j.row_key AND l.binding = j.parent AND l.operation = m.key)
  AND EXISTS (
   SELECT 1 FROM listed l
   WHERE l.row_key = j.row_key AND l.binding = j.parent
    AND l.operation = CASE m.key WHEN 'promote' THEN 'release' ELSE 'observe-release' END
  )
),
edits AS (
 SELECT m.row_key, m.fullkey, j.fullkey AS parent_path,
  CASE m.key WHEN 'promote' THEN 'release' ELSE 'observe-release' END AS renamed_key,
  row_number() OVER (PARTITION BY m.row_key ORDER BY m.key = 'promote', m.id) AS step
 FROM stale s
 JOIN nodes j ON j.row_key = s.row_key AND j.id = s.id
 JOIN nodes m ON m.row_key = j.row_key AND m.parent = j.id
 WHERE m.key IN ('promote', 'release')
),
folded(row_key, step, document) AS (
 SELECT d.repository_id, 0, d.document FROM setup_documents d WHERE d.repository_id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_remove(
  json_set(f.document, e.parent_path || '."' || e.renamed_key || '"', json(json_extract(f.document, e.fullkey))),
  e.fullkey
 )
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE setup_documents SET document = (SELECT f.document FROM folded f WHERE f.row_key = setup_documents.repository_id ORDER BY f.step DESC LIMIT 1)
WHERE repository_id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.value, t.fullkey
 FROM subscription_deliveries d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
bindings AS (
 SELECT b.row_key, b.id
 FROM nodes s
 JOIN nodes stream ON stream.row_key = s.row_key AND stream.parent = s.id
 JOIN nodes field ON field.row_key = s.row_key AND field.parent = stream.id
 JOIN nodes b ON b.row_key = s.row_key AND b.parent = field.id
 WHERE s.fullkey = '$.execution.configuration.streams'
  AND (field.key = 'workflows' OR (field.key IN ('prepare', 'release') AND b.key = 'workflow'))
 UNION ALL SELECT row_key, id FROM nodes WHERE fullkey = '$.execution.workflow'
),
listed AS (
 SELECT n.row_key, n.parent AS binding, e.value AS operation
 FROM nodes n, json_each(n.value) e
 WHERE n.key = 'needs' AND n.type = 'array' AND e.type = 'text'
  AND EXISTS (SELECT 1 FROM bindings b WHERE b.row_key = n.row_key AND b.id = n.parent)
),
stale AS (
 SELECT DISTINCT j.row_key, j.id
 FROM nodes j
 JOIN nodes m ON m.row_key = j.row_key AND m.parent = j.id
 WHERE j.key = 'needsJobs' AND j.type = 'object' AND m.key IN ('promote', 'release')
  AND EXISTS (SELECT 1 FROM bindings b WHERE b.row_key = j.row_key AND b.id = j.parent)
  AND NOT EXISTS (SELECT 1 FROM listed l WHERE l.row_key = j.row_key AND l.binding = j.parent AND l.operation = m.key)
  AND EXISTS (
   SELECT 1 FROM listed l
   WHERE l.row_key = j.row_key AND l.binding = j.parent
    AND l.operation = CASE m.key WHEN 'promote' THEN 'release' ELSE 'observe-release' END
  )
),
edits AS (
 SELECT m.row_key, m.fullkey, j.fullkey AS parent_path,
  CASE m.key WHEN 'promote' THEN 'release' ELSE 'observe-release' END AS renamed_key,
  row_number() OVER (PARTITION BY m.row_key ORDER BY m.key = 'promote', m.id) AS step
 FROM stale s
 JOIN nodes j ON j.row_key = s.row_key AND j.id = s.id
 JOIN nodes m ON m.row_key = j.row_key AND m.parent = j.id
 WHERE m.key IN ('promote', 'release')
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM subscription_deliveries d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_remove(
  json_set(f.document, e.parent_path || '."' || e.renamed_key || '"', json(json_extract(f.document, e.fullkey))),
  e.fullkey
 )
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE subscription_deliveries SET document = (SELECT f.document FROM folded f WHERE f.row_key = subscription_deliveries.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);
