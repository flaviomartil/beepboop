-- Compute all edits from the legacy documents before any operation names change.
CREATE TABLE release_stage_name_documents (
 kind TEXT NOT NULL, row_key TEXT NOT NULL, document TEXT NOT NULL,
 PRIMARY KEY (kind, row_key)
);

WITH RECURSIVE
documents(kind, row_key, document) AS (
 SELECT 'repository', CAST(id AS TEXT), document FROM repositories WHERE json_valid(document)
 UNION ALL SELECT 'execution', id, document FROM executions WHERE json_valid(document)
 UNION ALL SELECT 'setup', CAST(repository_id AS TEXT), document FROM onboarding WHERE json_valid(document)
 UNION ALL SELECT 'delivery', id, document FROM subscription_deliveries WHERE json_valid(document)
),
nodes AS MATERIALIZED (
 SELECT d.kind, d.row_key, t.id, t.parent, t.key, t.type, t.value, t.atom, t.fullkey, t.path
 FROM documents d, json_tree(d.document) t
),
-- Follow only Beepboop-owned fields. A NULL key enumerates the immediate members of a known collection.
shape(role, key, type, child) AS (VALUES
 ('repository', 'configuration', 'object', 'configuration'),
 ('delivery', 'execution', 'object', 'execution'),
 ('execution', 'configuration', 'object', 'configuration'),
 ('execution', 'operation', 'text', 'operationName'),
 ('execution', 'workflow', 'object', 'binding'),
 ('execution', 'resolvedInputs', 'array', 'operationInputs'),
 ('execution', 'publications', 'array', 'publicationObjects'),
 ('execution', 'discoveredPublicationIds', 'array', 'publicationList'),
 ('execution', 'release', 'object', 'releaseReference'),
 ('execution', 'releaseSet', 'object', 'releaseSet'),
 ('execution', 'preparation', 'object', 'preparation'),
 ('execution', 'managed', 'object', 'preparation'),
 ('execution', 'plan', 'object', 'plan'),
 ('releaseReference', 'publications', 'array', 'publicationObjects'),
 ('releaseSet', 'required', 'array', 'publicationList'),
 ('releaseSet', 'mustPublish', 'array', 'publicationList'),
 ('preparation', 'plan', 'object', 'plan'),
 ('plan', 'operations', 'array', 'planOperations'),
 ('planOperations', NULL, 'object', 'planOperation'),
 ('planOperation', 'id', 'text', 'operationName'),
 ('planOperation', 'needs', 'array', 'operationList'),
 ('planOperation', 'inputs', 'array', 'operationInputs'),
 ('configuration', 'streams', 'object', 'configuredStreams'),
 ('configuration', 'subscriptions', 'array', 'subscriptions'),
 ('subscriptions', NULL, 'object', 'subscription'),
 ('subscription', 'operation', 'text', 'operationName'),
 ('configuredStreams', NULL, 'object', 'configuredStream'),
 ('configuredStream', 'prepare', 'object', 'stage'),
 ('configuredStream', 'promote', 'object', 'stage'),
 ('configuredStream', 'release', 'object', 'stage'),
 ('configuredStream', 'workflows', 'object', 'workflows'),
 ('configuredStream', 'required', 'array', 'publicationList'),
 ('configuredStream', 'mustPublish', 'array', 'publicationList'),
 ('configuredStream', 'needs', 'object', 'publicationNeeds'),
 ('configuredStream', 'publicationNeeds', 'object', 'publicationNeeds'),
 ('stage', 'workflow', 'object', 'binding'),
 ('workflows', NULL, 'object', 'workflow'),
 ('workflow', 'needs', 'array', 'operationList'),
 ('workflow', 'needsJobs', 'object', 'jobDependencies'),
 ('workflow', 'publications', 'array', 'publicationList'),
 ('workflow', 'artifactInputs', 'array', 'operationInputs'),
 ('binding', 'needs', 'array', 'operationList'),
 ('binding', 'needsJobs', 'object', 'jobDependencies'),
 ('binding', 'publications', 'array', 'publicationList'),
 ('binding', 'artifactInputs', 'array', 'operationInputs'),
 ('operationList', NULL, 'text', 'operationName'),
 ('jobDependencies', NULL, 'array', 'operationJobs'),
 ('operationInputs', NULL, 'object', 'operationInput'),
 ('operationInput', 'operation', 'text', 'operationName'),
 ('publicationObjects', NULL, 'object', 'publication'),
 ('publication', 'id', 'text', 'publicationName'),
 ('publicationList', NULL, 'text', 'publicationName'),
 ('publicationNeeds', NULL, 'array', 'publicationDependency'),
 ('publicationDependency', NULL, 'text', 'publicationName'),
 ('setup', 'choices', 'object', 'choices'),
 ('setup', 'options', 'array', 'options'),
 ('options', NULL, 'object', 'option'),
 ('option', 'operation', 'text', 'stageName'),
 ('choices', 'streams', 'array', 'setupStreams'),
 ('setupStreams', NULL, 'object', 'setupStream'),
 ('setupStream', 'promote', 'object', 'stage'),
 ('setupStream', 'observe', 'array', 'setupBindings'),
 ('setupStream', 'operations', 'array', 'setupBindings'),
 ('setupStream', 'required', 'array', 'publicationList'),
 ('setupStream', 'mustPublish', 'array', 'publicationList'),
 ('setupStream', 'needs', 'object', 'publicationNeeds'),
 ('setupStream', 'publicationNeeds', 'object', 'publicationNeeds'),
 ('setupBindings', NULL, 'object', 'setupBinding'),
 ('setupBinding', 'name', 'text', 'setupWorkflowName'),
 ('setupBinding', 'needs', 'array', 'operationList'),
 ('setupBinding', 'needsJobs', 'object', 'jobDependencies'),
 ('setupBinding', 'publications', 'array', 'publicationList'),
 ('setupBinding', 'artifactInputs', 'array', 'operationInputs')
),
walk(kind, row_key, id, stream_id, subject_id, role, depth) AS (
 SELECT kind, row_key, id, NULL, CASE WHEN kind = 'execution' THEN id END, kind, 0
 FROM nodes WHERE parent IS NULL
 UNION ALL
 SELECT n.kind, n.row_key, n.id,
  CASE WHEN s.child IN ('configuredStream', 'setupStream') THEN n.id ELSE w.stream_id END,
  CASE WHEN s.child IN ('execution', 'subscription') THEN n.id ELSE w.subject_id END,
  s.child, w.depth + 1
 FROM walk w
 JOIN nodes n ON n.kind = w.kind AND n.row_key = w.row_key AND n.parent = w.id
 JOIN shape s ON s.role = w.role AND (s.key IS NULL OR s.key = n.key) AND s.type = n.type
),
taken AS MATERIALIZED (
 SELECT DISTINCT w.kind, w.row_key, w.stream_id, CASE w.role WHEN 'workflow' THEN n.key ELSE n.atom END AS name
 FROM walk w JOIN nodes n USING (kind, row_key, id)
 WHERE w.role IN ('workflow', 'setupWorkflowName')
),
candidate(kind, row_key, stream_id, name, suffix) AS (
 SELECT kind, row_key, stream_id, 'observe-release', 1 FROM taken WHERE name = 'release'
 UNION ALL
 SELECT c.kind, c.row_key, c.stream_id, 'observe-release-' || (c.suffix + 1), c.suffix + 1
 FROM candidate c JOIN taken t
 ON t.kind = c.kind AND t.row_key = c.row_key AND t.stream_id = c.stream_id AND t.name = c.name
),
names(kind, row_key, stream_id, old, new) AS MATERIALIZED (
 SELECT w.kind, w.row_key, w.stream_id, 'promote', 'release'
 FROM walk w
 WHERE w.role IN ('configuredStream', 'setupStream') AND NOT EXISTS (
  SELECT 1 FROM taken t WHERE t.kind = w.kind AND t.row_key = w.row_key AND t.stream_id = w.stream_id AND t.name = 'promote'
 )
 UNION ALL
 SELECT c.kind, c.row_key, c.stream_id, 'release', c.name
 FROM candidate c WHERE NOT EXISTS (
  SELECT 1 FROM taken t WHERE t.kind = c.kind AND t.row_key = c.row_key AND t.stream_id = c.stream_id AND t.name = c.name
 )
),
subjects AS MATERIALIZED (
 SELECT w.kind, w.row_key, w.id, stream.id AS stream_id
 FROM walk w JOIN nodes n USING (kind, row_key, id)
 JOIN walk s ON s.kind = w.kind AND s.row_key = w.row_key AND s.role = 'configuredStream'
 JOIN nodes stream ON stream.kind = s.kind AND stream.row_key = s.row_key AND stream.id = s.id
 WHERE w.role IN ('execution', 'subscription') AND stream.key = json_extract(n.value, '$.stream')
),
changes AS (
 SELECT w.kind, w.row_key, n.id, n.fullkey, n.path, n.key AS old_key, w.depth,
  CASE WHEN w.role = 'stage' AND n.key = 'promote' THEN 'release'
   WHEN w.role = 'publicationDependency' THEN 'refs:' || names.new
   WHEN w.role IN ('workflow', 'operationJobs') THEN names.new END AS new_key,
  CASE WHEN w.role = 'stageName' AND n.atom = 'promote' THEN 'release'
   WHEN w.role = 'publicationName' THEN 'refs:' || names.new
   WHEN w.role IN ('operationName', 'setupWorkflowName') THEN names.new END AS new_atom,
  CASE WHEN w.role = 'configuredStream' THEN names.new END AS legacy_workflow
 FROM walk w
 JOIN nodes n USING (kind, row_key, id)
 LEFT JOIN subjects s ON s.kind = w.kind AND s.row_key = w.row_key AND s.id = w.subject_id
 LEFT JOIN names ON names.kind = w.kind AND names.row_key = w.row_key AND names.stream_id = coalesce(w.stream_id, s.stream_id)
  AND (
   (w.role = 'configuredStream' AND names.old = 'release')
   OR (w.role = 'workflow' AND n.key = 'release' AND names.old = n.key)
   OR (w.role = 'operationJobs' AND names.old = n.key)
   OR (w.role = 'publicationDependency' AND 'refs:' || names.old = n.key)
   OR (w.role IN ('operationName', 'setupWorkflowName') AND names.old = n.atom)
   OR (w.role = 'publicationName' AND 'refs:' || names.old = n.atom)
  )
),
edits AS (
 SELECT *, row_number() OVER (PARTITION BY kind, row_key ORDER BY depth DESC, new_key = 'release' OR new_key = 'refs:release', id) AS step
 FROM changes WHERE new_key IS NOT NULL OR new_atom IS NOT NULL OR legacy_workflow IS NOT NULL
),
folded(kind, row_key, step, document) AS (
 SELECT d.kind, d.row_key, 0, d.document FROM documents d
 WHERE EXISTS (SELECT 1 FROM edits e WHERE e.kind = d.kind AND e.row_key = d.row_key)
 UNION ALL
 SELECT f.kind, f.row_key, f.step + 1,
  CASE WHEN e.legacy_workflow IS NOT NULL THEN json_set(f.document, e.fullkey || '.legacyReleaseWorkflow', e.legacy_workflow)
   WHEN e.new_key IS NULL THEN json_replace(f.document, e.fullkey, e.new_atom)
   -- Plan identities depend on the order of workflow and dependency keys.
   ELSE json_replace(f.document, e.path, json((
    SELECT json_group_object(
     CASE WHEN field.key = e.old_key THEN e.new_key ELSE field.key END,
     json(f.document -> field.fullkey)
    )
    FROM (SELECT key, fullkey FROM json_each(f.document, e.path) ORDER BY id) field
    WHERE field.key <> e.new_key OR field.key = e.old_key
   ))) END
 FROM folded f JOIN edits e ON e.kind = f.kind AND e.row_key = f.row_key AND e.step = f.step + 1
)
INSERT INTO release_stage_name_documents
SELECT f.kind, f.row_key, f.document FROM folded f
WHERE NOT EXISTS (SELECT 1 FROM edits e WHERE e.kind = f.kind AND e.row_key = f.row_key AND e.step = f.step + 1);

-- A grant has no stream field. Keep a configured release grant active only when
-- it has one replacement name and no other binding within its workflow/ref scope uses that name.
WITH
legacy_workflows AS MATERIALIZED (
 SELECT d.id AS repository_id, s.key AS stream, w.key AS operation, json_extract(w.value, '$.file') AS file,
  coalesce(json_extract(w.value, '$.ref'), json_extract(d.document, '$.defaultBranch')) AS ref
 FROM repositories d, json_each(CASE WHEN json_valid(d.document) THEN d.document END, '$.configuration.streams') s,
  json_each(CASE WHEN s.type = 'object' THEN s.value END, '$.workflows') w
 WHERE w.type = 'object'
),
valid_grants AS MATERIALIZED (
 SELECT id, repository_id, document FROM grants WHERE json_valid(document)
),
scopes AS MATERIALIZED (
 SELECT g.id, w.repository_id, w.stream, w.operation, json_extract(g.document, '$.ref') AS grant_ref, w.ref
 FROM valid_grants g JOIN legacy_workflows w ON w.repository_id = g.repository_id
  AND json_extract(g.document, '$.workflow') = w.file
 WHERE json_extract(g.document, '$.operation') = 'release'
),
workflow_refs AS (
 SELECT *, CASE WHEN substr(ref, 1, 5) = 'refs/' THEN ref ELSE 'refs/heads/' || ref END AS workflow_ref
 FROM scopes
 UNION ALL
 SELECT *, 'refs/tags/' || ref FROM scopes WHERE substr(ref, 1, 5) <> 'refs/'
),
matching AS MATERIALIZED (
 SELECT * FROM workflow_refs
 WHERE grant_ref = workflow_ref
  OR (substr(grant_ref, -1) = '*' AND substr(workflow_ref, 1, length(grant_ref) - 1) = substr(grant_ref, 1, length(grant_ref) - 1))
  OR (substr(workflow_ref, -1) = '*' AND substr(grant_ref, 1, length(workflow_ref) - 1) = substr(workflow_ref, 1, length(workflow_ref) - 1))
),
targets AS (
 SELECT g.id, min(w.key) AS operation
 FROM matching g
 JOIN release_stage_name_documents d ON d.kind = 'repository' AND d.row_key = CAST(g.repository_id AS TEXT)
 JOIN json_each(d.document, '$.configuration.streams') s ON s.key = g.stream
 JOIN json_each(CASE WHEN s.type = 'object' THEN s.value END, '$.workflows') w
 WHERE g.operation = 'release' AND NOT EXISTS (
  SELECT 1 FROM legacy_workflows l WHERE l.repository_id = g.repository_id AND l.stream = g.stream AND l.operation = w.key
 )
 GROUP BY g.id HAVING count(DISTINCT w.key) = 1
)
UPDATE grants SET document = json_replace(document, '$.operation',
 CASE json_extract(document, '$.operation')
  WHEN 'promote' THEN 'release'
  ELSE coalesce((SELECT t.operation FROM targets t WHERE t.id = grants.id AND NOT EXISTS (
   SELECT 1 FROM scopes s
   WHERE s.id = t.id AND s.operation = t.operation
    AND (s.ref IS NULL OR EXISTS (SELECT 1 FROM matching m WHERE m.id = s.id AND m.stream = s.stream AND m.operation = s.operation))
  )), 'legacy:release')
 END
)
WHERE json_valid(document) AND json_extract(document, '$.operation') IN ('promote', 'release');

UPDATE repositories AS d SET document = m.document
FROM release_stage_name_documents m WHERE m.kind = 'repository' AND m.row_key = CAST(d.id AS TEXT);
UPDATE executions AS d SET document = m.document
FROM release_stage_name_documents m WHERE m.kind = 'execution' AND m.row_key = d.id;
UPDATE onboarding AS d SET document = m.document
FROM release_stage_name_documents m WHERE m.kind = 'setup' AND m.row_key = CAST(d.repository_id AS TEXT);
UPDATE subscription_deliveries AS d SET document = m.document
FROM release_stage_name_documents m WHERE m.kind = 'delivery' AND m.row_key = d.id;
DROP TABLE release_stage_name_documents;

UPDATE audit SET action = 'release.publish' WHERE action = 'promotion.approve';
UPDATE audit SET action = 'release.' || substr(action, length('promotion.') + 1) WHERE action LIKE 'promotion.%';
