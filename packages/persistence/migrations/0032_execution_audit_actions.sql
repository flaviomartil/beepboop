UPDATE audit
SET action = CASE action
 WHEN 'release.backfill' THEN 'execution.backfill'
 WHEN 'release.checks.rerun' THEN 'execution.checks.rerun'
 WHEN 'release.checks.skip' THEN 'execution.checks.skip'
 WHEN 'release.prepare' THEN 'execution.prepare'
 WHEN 'release.prepare-set' THEN 'execution.prepare-set'
 WHEN 'release.prepared' THEN 'execution.prepared'
 WHEN 'release.publish' THEN 'execution.publish'
 WHEN 'release.push' THEN 'execution.push'
 WHEN 'release.push.failed' THEN 'execution.push.failed'
 WHEN 'release.start' THEN 'execution.start'
 WHEN 'release.start-set' THEN 'execution.start-set'
 WHEN 'hooks.prepare' THEN 'hooks.update'
 WHEN 'winget.request' THEN 'winget.submit'
END
WHERE action IN (
 'release.backfill',
 'release.checks.rerun',
 'release.checks.skip',
 'release.prepare',
 'release.prepare-set',
 'release.prepared',
 'release.publish',
 'release.push',
 'release.push.failed',
 'release.start',
 'release.start-set',
 'hooks.prepare',
 'winget.request'
);
