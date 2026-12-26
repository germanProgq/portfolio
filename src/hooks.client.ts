import type { HandleClientError } from '@sveltejs/kit/hooks';

const { body, documentElement } = document;
/** As the server has sent it, before any script touches it. */
const page = body.innerHTML;

/** SvelteKit empties the finished page to show an error when a script of it does not arrive or breaks. So the page is put back, and as long as there is no answer here, it stays. */
export const handleError: HandleClientError = () => {
	documentElement.classList.remove('live');
	body.innerHTML = page;
	return new Promise<never>(() => {});
};
