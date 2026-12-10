import { Effect } from 'effect';
import type { AutomationService, WebhookOutcome } from '@/automation/service.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { requestBody } from '@/server/request-body.ts';

const outcomeResponses = {
	'invalid-signature': () => new Response('Invalid signature', { status: 401 }),
	'missing-delivery': () => new Response('Missing delivery', { status: 400 }),
	ignored: () => new Response(null, { status: 204 }),
	accepted: () => new Response(null, { status: 202 }),
} as const satisfies Record<WebhookOutcome, () => Response>;

export function githubWebhook(request: Request, service: AutomationService): Effect.Effect<Response, DomainError> {
	return requestBody(request).pipe(
		Effect.flatMap(body =>
			service.webhook({
				body,
				signature: request.headers.get('x-hub-signature-256'),
				event: request.headers.get('x-github-event'),
				delivery: request.headers.get('x-github-delivery'),
			})
		),
		Effect.map(outcome => outcomeResponses[outcome]()),
	);
}
