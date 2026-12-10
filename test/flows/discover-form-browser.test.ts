import { afterAll, expect, spyOn, test } from 'bun:test';
import type { HTMLElement, HTMLFormElement } from 'happy-dom';
import { Window } from 'happy-dom';

const window = new Window({ url: 'https://beepboop.test/repositories' });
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
descriptors.set('location', Object.getOwnPropertyDescriptor(globalThis, 'location'));
Object.defineProperty(globalThis, 'location', {
	configurable: true,
	value: {
		origin: window.location.origin,
		pathname: window.location.pathname,
		search: window.location.search,
		reload: () => {},
		assign: () => {},
	},
});
window.document.body.innerHTML = `<article>
	<details><summary><h2>owner/widget</h2><span class="badge" data-tone="ok">Ready</span></summary></details>
	<form data-action="discover">
		<input type="hidden" name="repository" value="owner/widget">
		<button value="discover">Inspect</button>
	</form>
</article>
<article id="enroll">
	<form data-action="discover">
		<input name="repository" value="owner/gadget">
		<button value="discover">Inspect</button>
	</form>
</article>`;
const form = window.document.querySelector('form');
const enroll = window.document.querySelector('#enroll form');
const article = window.document.querySelector('article');
const span = window.document.querySelector('summary .badge');
if (!(form instanceof window.HTMLFormElement) || !(enroll instanceof window.HTMLFormElement)) {
	throw new Error('Expected the discover forms');
}
if (!(article instanceof window.HTMLElement) || !(span instanceof window.HTMLElement)) {
	throw new Error('Expected the repository card and its badge');
}
const discover: HTMLFormElement = form;
const enrolling: HTMLFormElement = enroll;
const card: HTMLElement = article;
const badge: HTMLElement = span;
let answer: (response: Response) => void = () => {};
const requests: string[] = [];
spyOn(globalThis, 'fetch').mockImplementation(
	Object.assign((input: string | URL | Request) => {
		requests.push(String(input));
		return new Promise<Response>(resolve => {
			answer = resolve;
		});
	}, { preconnect: fetch.preconnect }),
);
// Bun evaluates a module once per process, and the query makes app.ts bind to this file's document.
await import(`${new URL('../../src/ui/browser/app.ts', import.meta.url).pathname}?discover-form`);

afterAll(async () => {
	await window.happyDOM.close();
	for (const [key, descriptor] of descriptors) {
		if (descriptor) Object.defineProperty(globalThis, key, descriptor);
		else Reflect.deleteProperty(globalThis, key);
	}
});

async function until(settled: () => boolean) {
	for (let attempt = 0; attempt < 200 && !settled(); attempt++) await Bun.sleep(1);
}

test('inspecting a repository marks its card busy and restores the badge when the request fails', async () => {
	discover.requestSubmit();
	await until(() => requests.length > 0);
	expect(requests).toEqual(['/api/repositories/discover']);
	expect([card.classList.contains('busy'), badge.textContent, badge.dataset.tone]).toEqual([
		true,
		'Inspecting…',
		'active',
	]);
	answer(new Response(JSON.stringify({ error: { code: 'upstream', message: 'GitHub is down' } }), { status: 502 }));
	await until(() => !card.classList.contains('busy'));
	expect([card.classList.contains('busy'), badge.textContent, badge.dataset.tone]).toEqual([false, 'Ready', 'ok']);
});

test('inspecting a new repository shows a busy placeholder card until the request fails', async () => {
	requests.length = 0;
	enrolling.requestSubmit();
	await until(() => requests.length > 0);
	const placeholder = window.document.querySelector('#enroll + article.busy');
	expect(placeholder?.querySelector('h2')?.textContent).toBe('owner/gadget');
	expect(placeholder?.querySelector('.badge')?.getAttribute('data-tone')).toBe('active');
	answer(new Response(JSON.stringify({ error: { code: 'upstream', message: 'GitHub is down' } }), { status: 502 }));
	await until(() => window.document.querySelector('#enroll + article.busy') === null);
	expect(window.document.querySelector('#enroll + article.busy')).toBeNull();
});
