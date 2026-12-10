import { Effect, Schema } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { RepositoryGateway } from '@/github/repository-gateway.ts';
import { mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import { marked } from '@/setup/blocks.ts';

const contentEditsSchema = mutableStruct({
	data: mutableStruct({
		repository: mutableStruct({
			pullRequest: mutableStruct({
				userContentEdits: mutableStruct({
					nodes: mutableArray(
						mutableStruct({
							editor: Schema.NullOr(mutableStruct({ login: Schema.String })),
							diff: Schema.NullOr(Schema.String),
						}),
					),
				}),
			}),
		}),
	}),
});
export function previousRender(
	gateway: RepositoryGateway,
	name: string,
	number: number,
	current: string,
	token: string,
): Effect.Effect<string, DomainError> {
	return Effect.gen(function*() {
		if (marked(current) || !current.trim()) return current;
		const [owner = '', repository = ''] = name.split('/');
		const { data } = yield* gateway.read(
			contentEditsSchema,
			'/graphql',
			token,
			'POST',
			{
				query:
					'query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){userContentEdits(first:100){nodes{editor{login} diff}}}}}',
				variables: { owner, name: repository, number },
			},
		);
		const edits = data.repository.pullRequest.userContentEdits.nodes;
		const bot = (yield* gateway.botIdentity).login.replace(/\[bot\]$/, '');
		const render = edits.find(edit => edit.editor?.login === bot && typeof edit.diff === 'string');
		return typeof render?.diff === 'string' ? render.diff : current;
	});
}
