import { afterAll, beforeEach, expect, spyOn, test } from 'bun:test';
import type { HTMLButtonElement, HTMLFormElement, HTMLInputElement } from 'happy-dom';
import { Window } from 'happy-dom';

const window = new Window({ url: 'https://beepboop.test/credentials' });
const globals = [
	'document',
	'window',
	'navigator',
	'HTMLElement',
	'HTMLFormElement',
	'HTMLInputElement',
	'HTMLSelectElement',
	'HTMLButtonElement',
	'HTMLTableElement',
	'HTMLTableSectionElement',
	'HTMLDetailsElement',
	'FormData',
	'Event',
] as const;
const descriptors = new Map<string, PropertyDescriptor | undefined>();
for (const key of globals) {
	descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
	Object.defineProperty(globalThis, key, { configurable: true, value: window[key] });
}
const reloads: string[] = [];
descriptors.set('location', Object.getOwnPropertyDescriptor(globalThis, 'location'));
Object.defineProperty(globalThis, 'location', {
	configurable: true,
	value: {
		origin: window.location.origin,
		pathname: window.location.pathname,
		search: window.location.search,
		reload: () => reloads.push('reload'),
	},
});
const repositories = JSON.stringify([{
	id: 7,
	name: 'owner/widget',
	workflows: [{ stream: 'main', operation: 'release', file: 'release.yml', ref: 'refs/tags/v*', credentials: [] }],
}]);
window.document.body.innerHTML = `<form data-action="grant-save">
	<select name="repositoryId"><option value="7" selected>owner/widget</option></select>
	<select name="workflow"><option value="0" selected>main / release</option></select>
	<input name="alias" value="">
	<select name="delivery"><option value="runtime">Runtime</option><option value="repository" selected>Repository</option></select>
	<input name="secretName" value="NPM_TOKEN">
	<input name="environment" value="">
	<button value="save">Save</button>
</form>`;
const grantForm = window.document.querySelector('form');
if (!(grantForm instanceof window.HTMLFormElement)) throw new Error('Expected the grant form');
grantForm.dataset.repositories = repositories;
const form: HTMLFormElement = grantForm;
const requests: { path: string; body: unknown }[] = [];
spyOn(globalThis, 'fetch').mockImplementation(
	Object.assign(async (input: string | URL | Request, init?: RequestInit) => {
		requests.push({ path: String(input), body: JSON.parse(String(init?.body)) });
		return new Response(JSON.stringify({ granted: true }), { headers: { 'content-type': 'application/json' } });
	}, { preconnect: fetch.preconnect }),
);
// Bun evaluates a module once per process, and the query makes app.ts bind to this file's document.
await import(`${new URL('../../src/ui/browser/app.ts', import.meta.url).pathname}?grant-form`);

afterAll(async () => {
	await window.happyDOM.close();
	for (const [key, descriptor] of descriptors) {
		if (descriptor) Object.defineProperty(globalThis, key, descriptor);
		else Reflect.deleteProperty(globalThis, key);
	}
});
beforeEach(() => {
	requests.length = 0;
	reloads.length = 0;
});

function input(name: string): HTMLInputElement {
	const found = form.elements.namedItem(name);
	if (!(found instanceof window.HTMLInputElement)) throw new Error(`Expected input ${name}`);
	return found;
}
async function submitted(settled: () => boolean) {
	const button = form.querySelector('button');
	if (!(button instanceof window.HTMLButtonElement)) throw new Error('Expected the save button');
	const save: HTMLButtonElement = button;
	form.requestSubmit(save);
	for (let attempt = 0; attempt < 200 && !settled(); attempt++) await Bun.sleep(1);
}

test('the grant form refuses a selection without a credential alias before calling the server', async () => {
	input('alias').value = '';
	await submitted(() => form.querySelector('.form-feedback')?.textContent !== undefined);
	expect(form.querySelector('.form-feedback')?.textContent).toBe(
		'Choose a credential alias, a delivery and a workflow.',
	);
	expect(requests).toEqual([]);
});

test('the grant form sends the decoded selection of the chosen workflow', async () => {
	input('alias').value = 'npm-token';
	await submitted(() => reloads.length > 0);
	expect(requests).toEqual([{
		path: '/api/credentials/grant',
		body: {
			selection: {
				stream: 'main',
				operation: 'release',
				alias: 'npm-token',
				delivery: 'repository',
				secretName: 'NPM_TOKEN',
				repositoryId: 7,
			},
		},
	}]);
	expect(reloads).toEqual(['reload']);
});
