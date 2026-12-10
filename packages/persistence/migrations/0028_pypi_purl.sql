-- Use the same PURL rename for JSON keys and values in each stored document.
CREATE TABLE pypi_purl_renames (
 legacy TEXT PRIMARY KEY NOT NULL,
 current TEXT NOT NULL
);

-- Group document sources to stay within D1's compound SELECT limit.
WITH
repository_documents(value) AS (
 SELECT document FROM repositories
 UNION ALL SELECT document FROM onboarding
 UNION ALL SELECT document FROM preparations
),
execution_documents(value) AS (
 SELECT document FROM executions
 UNION ALL SELECT view FROM executions
 UNION ALL SELECT document FROM release_sets
),
release_documents(value) AS (
 SELECT document FROM releases
 UNION ALL SELECT document FROM release_events
 UNION ALL SELECT document FROM subscription_deliveries
),
documents(value) AS (
 SELECT value FROM repository_documents
 UNION ALL SELECT value FROM execution_documents
 UNION ALL SELECT value FROM release_documents
),
legacy_fields AS MATERIALIZED (
 SELECT t.atom, t.key
 FROM documents d, json_tree(d.value) t
 WHERE json_valid(d.value) AND (t.atom GLOB 'pkg:generic/pypi/*' OR t.key GLOB 'pkg:generic/pypi/*')
),
legacy_purls(legacy) AS (
 SELECT atom FROM legacy_fields WHERE atom GLOB 'pkg:generic/pypi/*'
 UNION SELECT key FROM legacy_fields WHERE key GLOB 'pkg:generic/pypi/*'
),
bodies AS (
 SELECT legacy, substr(legacy, length('pkg:generic/pypi/') + 1) AS body
 FROM legacy_purls
),
-- Appending each delimiter puts a missing separator after the body.
suffixes AS (
 SELECT legacy, body, min(instr(body || '?', '?'), instr(body || '#', '#')) AS suffix_start
 FROM bodies
),
names_and_versions AS (
 SELECT legacy, substr(body, 1, suffix_start - 1) AS name_version, substr(body, suffix_start) AS suffix
 FROM suffixes
),
components AS (
 SELECT legacy, name_version, instr(name_version || '@', '@') AS version_start, suffix
 FROM names_and_versions
)
INSERT INTO pypi_purl_renames(legacy, current)
SELECT legacy, 'pkg:pypi/' || lower(replace(substr(name_version, 1, version_start - 1), '_', '-'))
 || lower(substr(name_version, version_start)) || suffix
FROM components;

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM repositories d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n JOIN pypi_purl_renames r ON r.legacy = n.atom
 WHERE n.type = 'text'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM repositories d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(f.document, e.path, e.value)
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE repositories SET document = (SELECT f.document FROM folded f WHERE f.row_key = repositories.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM repositories d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, NULL AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n
 JOIN nodes kind ON kind.row_key = n.row_key AND kind.parent = n.id AND kind.key = 'type' AND kind.atom = 'generic'
 JOIN nodes scope ON scope.row_key = n.row_key AND scope.parent = n.id AND scope.key = 'namespace' AND scope.atom = 'pypi'
 JOIN nodes label ON label.row_key = n.row_key AND label.parent = n.id AND label.key = 'name' AND label.type = 'text'
 WHERE n.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM repositories d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path || '.namespace'), e.path || '.type', 'pypi', e.path || '.name', lower(replace(json_extract(f.document, e.path || '.name'), '_', '-')))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE repositories SET document = (SELECT f.document FROM folded f WHERE f.row_key = repositories.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM repositories d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, p.fullkey AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id DESC) AS step
 FROM nodes n
 JOIN nodes p ON p.row_key = n.row_key AND p.id = n.parent
 JOIN pypi_purl_renames r ON r.legacy = n.key
 WHERE p.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM repositories d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path), e.parent_path || '."' || e.value || '"', json(f.document -> e.path))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE repositories SET document = (SELECT f.document FROM folded f WHERE f.row_key = repositories.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.repository_id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM onboarding d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n JOIN pypi_purl_renames r ON r.legacy = n.atom
 WHERE n.type = 'text'
),
folded(row_key, step, document) AS (
 SELECT d.repository_id, 0, d.document FROM onboarding d WHERE d.repository_id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(f.document, e.path, e.value)
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE onboarding SET document = (SELECT f.document FROM folded f WHERE f.row_key = onboarding.repository_id ORDER BY f.step DESC LIMIT 1)
WHERE repository_id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.repository_id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM onboarding d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, NULL AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n
 JOIN nodes kind ON kind.row_key = n.row_key AND kind.parent = n.id AND kind.key = 'type' AND kind.atom = 'generic'
 JOIN nodes scope ON scope.row_key = n.row_key AND scope.parent = n.id AND scope.key = 'namespace' AND scope.atom = 'pypi'
 JOIN nodes label ON label.row_key = n.row_key AND label.parent = n.id AND label.key = 'name' AND label.type = 'text'
 WHERE n.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.repository_id, 0, d.document FROM onboarding d WHERE d.repository_id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path || '.namespace'), e.path || '.type', 'pypi', e.path || '.name', lower(replace(json_extract(f.document, e.path || '.name'), '_', '-')))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE onboarding SET document = (SELECT f.document FROM folded f WHERE f.row_key = onboarding.repository_id ORDER BY f.step DESC LIMIT 1)
WHERE repository_id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.repository_id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM onboarding d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, p.fullkey AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id DESC) AS step
 FROM nodes n
 JOIN nodes p ON p.row_key = n.row_key AND p.id = n.parent
 JOIN pypi_purl_renames r ON r.legacy = n.key
 WHERE p.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.repository_id, 0, d.document FROM onboarding d WHERE d.repository_id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path), e.parent_path || '."' || e.value || '"', json(f.document -> e.path))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE onboarding SET document = (SELECT f.document FROM folded f WHERE f.row_key = onboarding.repository_id ORDER BY f.step DESC LIMIT 1)
WHERE repository_id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM preparations d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n JOIN pypi_purl_renames r ON r.legacy = n.atom
 WHERE n.type = 'text'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM preparations d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(f.document, e.path, e.value)
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE preparations SET document = (SELECT f.document FROM folded f WHERE f.row_key = preparations.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM preparations d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, NULL AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n
 JOIN nodes kind ON kind.row_key = n.row_key AND kind.parent = n.id AND kind.key = 'type' AND kind.atom = 'generic'
 JOIN nodes scope ON scope.row_key = n.row_key AND scope.parent = n.id AND scope.key = 'namespace' AND scope.atom = 'pypi'
 JOIN nodes label ON label.row_key = n.row_key AND label.parent = n.id AND label.key = 'name' AND label.type = 'text'
 WHERE n.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM preparations d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path || '.namespace'), e.path || '.type', 'pypi', e.path || '.name', lower(replace(json_extract(f.document, e.path || '.name'), '_', '-')))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE preparations SET document = (SELECT f.document FROM folded f WHERE f.row_key = preparations.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM preparations d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, p.fullkey AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id DESC) AS step
 FROM nodes n
 JOIN nodes p ON p.row_key = n.row_key AND p.id = n.parent
 JOIN pypi_purl_renames r ON r.legacy = n.key
 WHERE p.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM preparations d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path), e.parent_path || '."' || e.value || '"', json(f.document -> e.path))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE preparations SET document = (SELECT f.document FROM folded f WHERE f.row_key = preparations.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM executions d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n JOIN pypi_purl_renames r ON r.legacy = n.atom
 WHERE n.type = 'text'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM executions d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(f.document, e.path, e.value)
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE executions SET document = (SELECT f.document FROM folded f WHERE f.row_key = executions.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM executions d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, NULL AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n
 JOIN nodes kind ON kind.row_key = n.row_key AND kind.parent = n.id AND kind.key = 'type' AND kind.atom = 'generic'
 JOIN nodes scope ON scope.row_key = n.row_key AND scope.parent = n.id AND scope.key = 'namespace' AND scope.atom = 'pypi'
 JOIN nodes label ON label.row_key = n.row_key AND label.parent = n.id AND label.key = 'name' AND label.type = 'text'
 WHERE n.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM executions d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path || '.namespace'), e.path || '.type', 'pypi', e.path || '.name', lower(replace(json_extract(f.document, e.path || '.name'), '_', '-')))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE executions SET document = (SELECT f.document FROM folded f WHERE f.row_key = executions.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM executions d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, p.fullkey AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id DESC) AS step
 FROM nodes n
 JOIN nodes p ON p.row_key = n.row_key AND p.id = n.parent
 JOIN pypi_purl_renames r ON r.legacy = n.key
 WHERE p.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM executions d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path), e.parent_path || '."' || e.value || '"', json(f.document -> e.path))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE executions SET document = (SELECT f.document FROM folded f WHERE f.row_key = executions.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM executions d, json_tree(d.view) t
 WHERE json_valid(d.view)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n JOIN pypi_purl_renames r ON r.legacy = n.atom
 WHERE n.type = 'text'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.view FROM executions d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(f.document, e.path, e.value)
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE executions SET view = (SELECT f.document FROM folded f WHERE f.row_key = executions.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM executions d, json_tree(d.view) t
 WHERE json_valid(d.view)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, NULL AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n
 JOIN nodes kind ON kind.row_key = n.row_key AND kind.parent = n.id AND kind.key = 'type' AND kind.atom = 'generic'
 JOIN nodes scope ON scope.row_key = n.row_key AND scope.parent = n.id AND scope.key = 'namespace' AND scope.atom = 'pypi'
 JOIN nodes label ON label.row_key = n.row_key AND label.parent = n.id AND label.key = 'name' AND label.type = 'text'
 WHERE n.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.view FROM executions d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path || '.namespace'), e.path || '.type', 'pypi', e.path || '.name', lower(replace(json_extract(f.document, e.path || '.name'), '_', '-')))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE executions SET view = (SELECT f.document FROM folded f WHERE f.row_key = executions.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM executions d, json_tree(d.view) t
 WHERE json_valid(d.view)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, p.fullkey AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id DESC) AS step
 FROM nodes n
 JOIN nodes p ON p.row_key = n.row_key AND p.id = n.parent
 JOIN pypi_purl_renames r ON r.legacy = n.key
 WHERE p.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.view FROM executions d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path), e.parent_path || '."' || e.value || '"', json(f.document -> e.path))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE executions SET view = (SELECT f.document FROM folded f WHERE f.row_key = executions.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM release_sets d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n JOIN pypi_purl_renames r ON r.legacy = n.atom
 WHERE n.type = 'text'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM release_sets d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(f.document, e.path, e.value)
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE release_sets SET document = (SELECT f.document FROM folded f WHERE f.row_key = release_sets.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM release_sets d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, NULL AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n
 JOIN nodes kind ON kind.row_key = n.row_key AND kind.parent = n.id AND kind.key = 'type' AND kind.atom = 'generic'
 JOIN nodes scope ON scope.row_key = n.row_key AND scope.parent = n.id AND scope.key = 'namespace' AND scope.atom = 'pypi'
 JOIN nodes label ON label.row_key = n.row_key AND label.parent = n.id AND label.key = 'name' AND label.type = 'text'
 WHERE n.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM release_sets d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path || '.namespace'), e.path || '.type', 'pypi', e.path || '.name', lower(replace(json_extract(f.document, e.path || '.name'), '_', '-')))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE release_sets SET document = (SELECT f.document FROM folded f WHERE f.row_key = release_sets.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM release_sets d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, p.fullkey AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id DESC) AS step
 FROM nodes n
 JOIN nodes p ON p.row_key = n.row_key AND p.id = n.parent
 JOIN pypi_purl_renames r ON r.legacy = n.key
 WHERE p.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM release_sets d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path), e.parent_path || '."' || e.value || '"', json(f.document -> e.path))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE release_sets SET document = (SELECT f.document FROM folded f WHERE f.row_key = release_sets.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM releases d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n JOIN pypi_purl_renames r ON r.legacy = n.atom
 WHERE n.type = 'text'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM releases d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(f.document, e.path, e.value)
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE releases SET document = (SELECT f.document FROM folded f WHERE f.row_key = releases.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM releases d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, NULL AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n
 JOIN nodes kind ON kind.row_key = n.row_key AND kind.parent = n.id AND kind.key = 'type' AND kind.atom = 'generic'
 JOIN nodes scope ON scope.row_key = n.row_key AND scope.parent = n.id AND scope.key = 'namespace' AND scope.atom = 'pypi'
 JOIN nodes label ON label.row_key = n.row_key AND label.parent = n.id AND label.key = 'name' AND label.type = 'text'
 WHERE n.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM releases d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path || '.namespace'), e.path || '.type', 'pypi', e.path || '.name', lower(replace(json_extract(f.document, e.path || '.name'), '_', '-')))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE releases SET document = (SELECT f.document FROM folded f WHERE f.row_key = releases.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM releases d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, p.fullkey AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id DESC) AS step
 FROM nodes n
 JOIN nodes p ON p.row_key = n.row_key AND p.id = n.parent
 JOIN pypi_purl_renames r ON r.legacy = n.key
 WHERE p.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM releases d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path), e.parent_path || '."' || e.value || '"', json(f.document -> e.path))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE releases SET document = (SELECT f.document FROM folded f WHERE f.row_key = releases.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM release_events d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n JOIN pypi_purl_renames r ON r.legacy = n.atom
 WHERE n.type = 'text'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM release_events d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(f.document, e.path, e.value)
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE release_events SET document = (SELECT f.document FROM folded f WHERE f.row_key = release_events.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM release_events d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, NULL AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n
 JOIN nodes kind ON kind.row_key = n.row_key AND kind.parent = n.id AND kind.key = 'type' AND kind.atom = 'generic'
 JOIN nodes scope ON scope.row_key = n.row_key AND scope.parent = n.id AND scope.key = 'namespace' AND scope.atom = 'pypi'
 JOIN nodes label ON label.row_key = n.row_key AND label.parent = n.id AND label.key = 'name' AND label.type = 'text'
 WHERE n.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM release_events d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path || '.namespace'), e.path || '.type', 'pypi', e.path || '.name', lower(replace(json_extract(f.document, e.path || '.name'), '_', '-')))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE release_events SET document = (SELECT f.document FROM folded f WHERE f.row_key = release_events.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM release_events d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, p.fullkey AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id DESC) AS step
 FROM nodes n
 JOIN nodes p ON p.row_key = n.row_key AND p.id = n.parent
 JOIN pypi_purl_renames r ON r.legacy = n.key
 WHERE p.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM release_events d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path), e.parent_path || '."' || e.value || '"', json(f.document -> e.path))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE release_events SET document = (SELECT f.document FROM folded f WHERE f.row_key = release_events.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM subscription_deliveries d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n JOIN pypi_purl_renames r ON r.legacy = n.atom
 WHERE n.type = 'text'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM subscription_deliveries d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(f.document, e.path, e.value)
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE subscription_deliveries SET document = (SELECT f.document FROM folded f WHERE f.row_key = subscription_deliveries.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM subscription_deliveries d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, NULL AS value, NULL AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id ASC) AS step
 FROM nodes n
 JOIN nodes kind ON kind.row_key = n.row_key AND kind.parent = n.id AND kind.key = 'type' AND kind.atom = 'generic'
 JOIN nodes scope ON scope.row_key = n.row_key AND scope.parent = n.id AND scope.key = 'namespace' AND scope.atom = 'pypi'
 JOIN nodes label ON label.row_key = n.row_key AND label.parent = n.id AND label.key = 'name' AND label.type = 'text'
 WHERE n.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM subscription_deliveries d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path || '.namespace'), e.path || '.type', 'pypi', e.path || '.name', lower(replace(json_extract(f.document, e.path || '.name'), '_', '-')))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE subscription_deliveries SET document = (SELECT f.document FROM folded f WHERE f.row_key = subscription_deliveries.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

WITH RECURSIVE
nodes AS (
 SELECT d.id AS row_key, t.id, t.parent, t.key, t.type, t.atom, t.fullkey
 FROM subscription_deliveries d, json_tree(d.document) t
 WHERE json_valid(d.document)
),
edits AS (
 SELECT n.row_key, n.fullkey AS path, r.current AS value, p.fullkey AS parent_path,
  row_number() OVER (PARTITION BY n.row_key ORDER BY n.id DESC) AS step
 FROM nodes n
 JOIN nodes p ON p.row_key = n.row_key AND p.id = n.parent
 JOIN pypi_purl_renames r ON r.legacy = n.key
 WHERE p.type = 'object'
),
folded(row_key, step, document) AS (
 SELECT d.id, 0, d.document FROM subscription_deliveries d WHERE d.id IN (SELECT row_key FROM edits)
 UNION ALL
 SELECT f.row_key, f.step + 1, json_set(json_remove(f.document, e.path), e.parent_path || '."' || e.value || '"', json(f.document -> e.path))
 FROM folded f JOIN edits e ON e.row_key = f.row_key AND e.step = f.step + 1
)
UPDATE subscription_deliveries SET document = (SELECT f.document FROM folded f WHERE f.row_key = subscription_deliveries.id ORDER BY f.step DESC LIMIT 1)
WHERE id IN (SELECT row_key FROM edits);

DROP TABLE pypi_purl_renames;
