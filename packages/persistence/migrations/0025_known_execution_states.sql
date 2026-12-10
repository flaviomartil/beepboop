UPDATE executions SET state = 'uncertain'
WHERE state NOT IN (
 'pending', 'awaiting-approval', 'blocked', 'ready', 'dispatching', 'running',
 'verifying', 'succeeded', 'failed', 'cancelled', 'uncertain'
);
