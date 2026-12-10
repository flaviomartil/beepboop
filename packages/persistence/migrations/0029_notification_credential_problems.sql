UPDATE notification_deliveries SET problem = json_set(problem, '$.kind', 'credential-unavailable')
WHERE json_valid(problem) AND json_extract(problem, '$.kind') = 'secret-unavailable';
UPDATE notification_deliveries SET problem = json_set(problem, '$.kind', 'credential-not-https-url')
WHERE json_valid(problem) AND json_extract(problem, '$.kind') = 'secret-not-https-url';
UPDATE notification_deliveries SET problem = json_set(problem, '$.kind', 'credential-not-slack-webhook')
WHERE json_valid(problem) AND json_extract(problem, '$.kind') = 'secret-not-slack-webhook';
