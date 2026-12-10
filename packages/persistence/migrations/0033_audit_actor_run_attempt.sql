UPDATE audit
SET actor_json = json_set(json_remove(actor_json, '$.attempt'), '$.runAttempt', json_extract(actor_json, '$.attempt'))
WHERE actor_json IS NOT NULL
 AND json_extract(actor_json, '$.kind') = 'run'
 AND json_type(actor_json, '$.attempt') IS NOT NULL;
