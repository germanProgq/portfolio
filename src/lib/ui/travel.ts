import { page } from './page.svelte.ts';

/** Fades and slides are for people who like them. */
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** While the click goes to the router. */
let through = false;

/**
 * Inside the workshop a link makes the picture travel. The sheet of paper below it is another matter: it slides over the
 * workshop, or off it again. Browsers that cannot do that simply go there.
 */
export function turn(event: MouseEvent) {
	const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#"]') : null;
	if (through || !link || calm() || event.metaKey || event.ctrlKey || event.shiftKey) return;
	const html = document.documentElement;
	const goal = document.getElementById(link.hash.slice(1));
	if (!goal || !html.classList.contains('live')) return;
	const down = goal.closest('.sheet') !== null;
	if (down === page.past) return;
	if (down && page.paper) {
		// The visitor's bar already lies on this paper, so the page only has to scroll on. The browser does that by itself, some of them a frame later.
		html.style.scrollBehavior = 'smooth';
		addEventListener('scroll', () => (html.style.scrollBehavior = ''), { once: true });
		return;
	}
	if (!document.startViewTransition) return;
	event.preventDefault();
	event.stopPropagation();
	html.dataset['turn'] = down ? 'down' : 'up';
	const show = () => {
		// The same click once more, for the router: it remembers where the visitor was, and the back button needs that.
		through = true;
		link.click();
		through = false;
		// Asked for the place it is at already, a browser may not move.
		goal.scrollIntoView();
	};
	void document.startViewTransition(show).finished.finally(() => delete html.dataset['turn']);
}
