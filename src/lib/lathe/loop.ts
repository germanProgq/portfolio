import { coming, cutter, foresee, FRAME, GLIDE, type Heard } from './ahead.ts';
import { cardOf, small } from './card.ts';
import { clock } from './clock.ts';
import { direct, drawing, goesOnTo, lands, stops, type Act } from './director.ts';
import type { Bench } from './hand.ts';
import { first, patiently } from './files.ts';
import { shapeOf } from './poses.ts';
import { BUDGET, COARSEST, quality } from './quality.ts';
import { journey, type Journey } from './ride.ts';
import type { Sound } from './sound.ts';
import type { Moment, Stage } from './stage.ts';
import { isPast, measure, placeAt, sameIn, scrollFor, wordsAt, type Track } from '../ui/scroll.ts';
import { wheel } from '../ui/wheel.ts';

export interface Cast {
	canvas: HTMLCanvasElement;
	sections: HTMLElement[];
	hand: Bench;
	/** The workshop as sound, while it is switched on. */
	sound: () => Sound | undefined;
	/** The visitor asked for less motion: finished states only, nothing spins. */
	still: () => boolean;
	/** What stands in the light, if not everything. A new list is a new choice. */
	lit: () => readonly string[] | undefined;
	/** Which stop the page is at, whether the picture is not ready for its words yet, whether the header is on paper yet, and whether the scene has scrolled away. */
	onplace: (place: { stop: number; riding: boolean; paper: boolean; past: boolean; floor: number }) => void;
	onframe: (stage: Stage, moment: Moment, now: number, delta: number) => void;
	/** Nothing can be drawn any more. The words only move with the picture, so somebody else has to show them now. */
	onfail: (error: unknown) => void;
}

/** Most pixels worth drawing, on a desk and in a hand. Beyond this the eye gains nothing and the fan starts. */
const PIXELS = { desk: 4.6e6, hand: 1.9e6 };
/** A weak card in a large window may go down to so many, but never below the share that still looks good. */
const FEWEST = 0.75e6;
/** The softest picture that still looks good, as a share of what the screen can show. */
const SOFT = 0.6;
/** After more seconds than this without a frame the visitor was in another window. */
const GONE = 0.5;
/** One picture may go wrong. After so many in a row the next one will, too. */
const WRONG = 60;
/** If a frame takes longer than this many milliseconds even at its coarsest, the plain page is the better page. */
const HOPELESS = 60;
/** The computer may only be busy with something else, so a slow card gets more chances: a few before the simpler scene, more before the plain page. Every pause is twice as long as the last one, and this is the first, in milliseconds. */
const CHANCES = { simpler: 2, plain: 5 };
const BREATH = 250;
/** More of a screen than this in a single frame, into another stop, is no scrolling: somebody pressed a link or a key. */
const JUMP = 0.3;
/** The picture may lag this many stops behind a quick hand before it takes the straight way instead. */
const BEHIND = 2.2;
/** A page that has not moved for this many seconds has come to rest. */
const RESTED = 0.1;
/** Seconds it takes to put a new bar in. */
const CHANGE = 2.2;
/** The words of a new place wait until the picture is this far on its way there, and the last ones for their paper. */
const WORDS = 0.55;

/** The part of the canvas that is the screen itself, and how many times as tall as that the whole canvas is. */
function screenOf({ clientWidth: width, clientHeight: tall, offsetTop }: HTMLCanvasElement) {
	const height = tall + 2 * offsetTop;
	return { width, height, spread: tall / height };
}

/** Loads the workshop, then draws it for as long as the page is open. Returns how to stop. */
export async function perform(cast: Cast): Promise<() => void> {
	const { canvas, sections, hand } = cast;
	const inHand = small();
	const look = cardOf();
	// Beside the code that draws them, not after it. In a hand it is clear at once which pictures fit, elsewhere as soon as the card is known.
	void (inHand ? Promise.resolve('light') : look).then((card) => first(card === 'high'));
	const [{ createStage, ...grades }, card] = await Promise.all([patiently(() => import('./stage.ts')), look]);
	let tier = inHand && card === 'high' ? 'light' : card;
	let stage: Stage = await createStage(canvas, grades[tier]);
	const picture = quality();

	let track: Track = { tops: [], end: 0 };
	let floors: number[] = [];
	let changed = true;
	let lit: ReturnType<Cast['lit']>;
	/** The canvas has to be sized again. Done right before drawing, or it would show empty for a frame. */
	let stale = true;
	let screen = devicePixelRatio;
	/** What the page was measured with. */
	let shape = '';

	const fit = () => {
		const { clientWidth: width, clientHeight: height } = canvas;
		if (!width || !height) return;
		screen = devicePixelRatio;
		shape = `${width} ${height}`;
		const wanted = Math.min(2, Math.max(screen, tier === 'high' ? 1.5 : 1));
		const fits = (most: number) => Math.sqrt(most / (width * height));
		picture.limit(Math.min(wanted, fits(PIXELS[inHand ? 'hand' : 'desk'])), wanted * SOFT, Math.min(COARSEST, Math.max(SOFT, fits(FEWEST))));
		track = measure(sections, innerHeight);
		floors = wordsAt(sections);
		changed = stale = true;
	};
	const resize = () => {
		const { width, height, spread } = screenOf(canvas);
		stage.size(width, height, spread, picture.ratio(), Math.min(2, screen));
		stale = false;
	};
	const watch = new ResizeObserver(() => reshape());
	fit();

	/** Where the page stood in the last picture. */
	let y = scrollY;
	const reshape = () => {
		const before = track;
		fit();
		if (track.tops.some((top, i) => Math.abs(top - before.tops[i]!) > 1)) scrollTo({ top: sameIn(y, before, track), behavior: 'instant' });
		y = scrollY;
	};

	let u = placeAt(scrollY, track);
	let aim = u;
	/** How fast the page scrolls, in stops a second. */
	let speed = 0;
	let stop = -1;
	let last = 0;
	/** The workshop has its own clock, or everything in it would leap when the visitor comes back from another window. */
	let ran = 0;
	let frame = 0;
	/** The visitor's bars that are used up. Between two whole numbers one is being changed. */
	let bars = hand.used;
	/** The page waits until the card has nothing left to draw, then the next picture is timed alone. */
	let busy = false;
	let timing = false;
	let trip: Journey | undefined;
	/** The latest picture, and whether the screen has shown one. */
	let made: Act | undefined;
	let shown = false;
	/**
	 * The latest pictures, the one on screen first. With wireless headphones it waits for its sound, because how a hand sets out nobody
	 * can foresee. On any other device there is only one.
	 */
	const waiting: { at: number; act: Act }[] = [];
	/** What the sound that starts now will be heard with, the frame after that, and in how many seconds that will be. */
	let heard: [Act, Act, number] | undefined;
	/** What the sound was told last. */
	let told: Heard | undefined;
	let floor: number | undefined;
	/** Where the page was when a finger took it, until it has come to rest again. */
	let took: number | undefined;
	let held = false;
	let rested = 0;
	const own = cutter(hand);

	/** Space and the page keys go on to the next finished piece, or back to the last one, unless the screen is so low that some words have to scroll. */
	const key = (event: KeyboardEvent) => {
		const by = event.key === 'PageDown' || (event.key === ' ' && !event.shiftKey) ? 1 : event.key === 'PageUp' || event.key === ' ' ? -1 : 0;
		const busy = (event.target as Element | null)?.closest?.(event.key === ' ' ? 'a, button, input, select, textarea' : 'input, select, textarea');
		if (!by || busy || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || cast.still() || !matchMedia('(min-height: 38rem)').matches) return;
		const ends = stops.map((_, i) => i + lands(i));
		const goal = by > 0 ? ends.find((end) => end > aim + 0.02) : ends.findLast((end) => end < aim - 0.02);
		if (goal === undefined || scrollY > track.end) return;
		event.preventDefault();
		// One piece after the other: a key that is held down waits until the picture has arrived.
		if (trip && trip.done(ran) < 0.6) return;
		scrollTo({ top: scrollFor(goal, track) + 1, behavior: 'instant' });
	};

	const plan = (place: number, used = bars) => {
		const { width, height } = screenOf(canvas);
		return direct(place, shapeOf(width, height), used);
	};

	/** The picture `h` seconds from now, if the page goes on as it does. */
	const later = (now: number, h: number): Act => {
		const act = plan(coming(u, aim, speed, h), Math.min(hand.used, bars + h / CHANGE));
		return trip ? trip.at(now + h, act) : act;
	};

	/** Follows the page. A jump on the page becomes a journey of the picture. */
	const follow = (now: number, delta: number): Act => {
		const before = aim;
		aim = placeAt(scrollY, track);
		bars = Math.min(hand.used, bars + delta / CHANGE);
		const leapt = Math.floor(aim) !== Math.floor(before) && Math.abs(scrollFor(aim, track) - scrollFor(before, track)) > JUMP * innerHeight;
		if (made && (leapt || Math.abs(aim - u) > BEHIND)) {
			u = aim;
			speed = 0;
			trip = journey(made, plan(u), now, trip);
		} else if (delta > 0) speed += ((aim - before) / delta - speed) * (1 - Math.exp(-delta * 20));
		u += (aim - u) * (1 - Math.exp(-delta * GLIDE));
		if (Math.abs(aim - u) < 0.0004) u = aim;
		const lead = cast.sound()?.lead();
		const latest = { at: now, act: plan(u) };
		const age = now - (waiting[1]?.at ?? now);
		// It waits the same number of frames as long as that is about right: one that comes twice or not at all would be seen.
		waiting.splice(0, age > (lead ?? 0) + FRAME ? 2 : age < (lead ?? 0) - FRAME ? 0 : 1);
		waiting.push(latest);
		const ahead = (lead ?? 0) - (now - waiting[0]!.at);
		// Asked before the picture is, because a journey remembers the last place it was asked for.
		heard = lead === undefined ? undefined : [later(now, ahead), later(now, ahead + FRAME), ahead];
		if (trip) latest.act = trip.at(now, latest.act);
		if (trip && trip.done(now) >= 1) trip = undefined;
		made = latest.act;
		return waiting[0]!.act;
	};

	const hold = (event: TouchEvent) => {
		held = event.touches.length > 0;
		if (held) took ??= aim;
	};

	/** On a phone the page goes on to the finished piece by itself, unless the screen is so low that some words have to scroll. */
	const settle = (delta: number) => {
		rested = held || scrollY !== y ? 0 : rested + delta;
		if (took === undefined || rested < RESTED) return;
		const goal = goesOnTo(aim, took);
		took = undefined;
		if (goal !== undefined && matchMedia('(min-height: 38rem)').matches) scrollTo({ top: scrollFor(goal, track) + 1, behavior: 'smooth' });
	};

	const past = () => isPast(scrollY, track, innerHeight);

	const announce = (now: number, act: Act) => {
		const place = Math.floor(aim);
		changed ||= place !== stop;
		stop = place;
		const riding = trip ? trip.done(now) < WORDS : stop === drawing && act.sheet < WORDS;
		// The dark behind the words comes with them, not on the way there.
		if (!riding || floor === undefined) floor = floors[stop] ?? 0;
		cast.onplace({
			stop,
			riding,
			paper: act.sheet > 0.9,
			past: past(),
			floor
		});
	};

	/** Times this visitor's graphics card on the real scene, so the first picture they see already runs smoothly. */
	const tune = async () => {
		const once = () => {
			stage.frame(plan(u), 0, 0, hand);
			return stage.idle();
		};
		const cost = async (most: number, chances: number) => {
			resize();
			await stage.ready();
			let spent = await clock(once, BUDGET);
			for (let i = 0; i < chances && picture.beyond(spent, most); i++) {
				await new Promise((done) => setTimeout(done, BREATH * 2 ** i));
				spent = Math.min(spent, await clock(once, BUDGET));
			}
			return spent;
		};
		let spent = tier === 'low' ? Infinity : await cost(BUDGET * 2, CHANCES.simpler);
		if (picture.beyond(spent, BUDGET * 2)) {
			if (tier !== 'low') {
				stage.dispose();
				tier = 'low';
				stage = await createStage(canvas, grades.low);
			}
			spent = await cost(HOPELESS, CHANCES.plain);
			if (picture.beyond(spent, HOPELESS)) {
				stage.dispose();
				throw new Error('This graphics card is too slow for the 3D workshop.');
			}
		}
		stale = picture.first(spent);
	};

	const measureNext = async () => {
		busy = true;
		await stage.idle();
		busy = false;
		timing = true;
	};
	const measured = async (from: number) => {
		timing = false;
		if (picture.timed((await stage.idle()) - from)) stale = true;
	};

	const draw = (time: number) => {
		// Some browsers call twice for the same picture.
		if (busy || time / 1000 <= last) return;
		const since = last ? time / 1000 - last : 0.016;
		const gap = Math.min(0.05, since);
		last = time / 1000;
		const now = (ran += gap);
		if (since > GONE || !document.hasFocus()) picture.rest();
		// A browser may tell of a new shape only after it has drawn it.
		if (shape !== `${canvas.clientWidth} ${canvas.clientHeight}`) reshape();
		const still = cast.still();
		if (!still) settle(gap);
		pull.step(gap);
		y = scrollY;
		if (still) [aim, bars, trip] = [placeAt(scrollY, track), hand.used, undefined];
		const act = still ? plan(Math.floor(aim) + lands(Math.floor(aim))) : follow(now, gap);
		if (still) [made, heard, waiting.length] = [act, [act, act, 0], 0];
		announce(now, act);
		const chosen = cast.lit();
		changed ||= chosen !== lit;
		lit = chosen;
		// The window was moved to another screen, or zoomed.
		if (screen !== devicePixelRatio) fit();
		// The first picture is drawn even where nobody can see it, or it would only fade in when they scroll up to it.
		if (shown && canvas.getBoundingClientRect().bottom <= 0) return;
		// With nothing spinning there is nothing to redraw, except while the visitor is cutting. Only the sound goes on.
		if (still && !changed && !stale && stop !== drawing) {
			if (told) cast.sound()?.hear(told, past());
			return;
		}
		changed = false;
		if (stale) resize();
		const doubt = picture.shown(since * 1000);
		const from = performance.now();
		const moment = stage.frame(act, still ? 0 : now, still ? 0 : gap, hand, lit);
		shown = true;
		if (timing) void measured(from);
		// Timing costs a picture, and so does a sharper one. Where all is well both wait until the page rests.
		else if (doubt && (picture.late() || rested > RESTED)) void measureNext();
		hand.changing = bars !== hand.used;
		cast.onframe(stage, moment, now, gap);
		const sound = cast.sound();
		// By now the visitor's tool has moved on to where the next frame will show it.
		const edge = own(gap, (sound?.lead() ?? 0) - gap);
		if (!heard) return;
		const [then, next, ahead] = heard;
		told = foresee(moment, then, next, edge, ahead);
		sound?.hear(told, past());
	};
	let wrong = 0;
	const next = (time: number) => {
		frame = requestAnimationFrame(next);
		try {
			draw(time);
			wrong = 0;
		} catch (error) {
			if ((wrong += 1) < WRONG) throw error;
			cast.onfail(error);
		}
	};

	await tune();
	// Not a moment sooner: until the picture runs nothing would move the page, and where it never runs the wheel has to stay the browser's.
	const pull = wheel(() => !cast.still());
	// The models follow once the page can be seen. A piece whose model is late simply stays raw a little longer.
	void stage.fill(() => (changed = true));
	watch.observe(canvas);
	watch.observe(document.body);
	for (const section of sections) watch.observe(section.querySelector('.words') ?? section);
	const fingers = ['touchstart', 'touchend', 'touchcancel'] as const;
	for (const name of fingers) addEventListener(name, hold, { passive: true });
	addEventListener('resize', reshape);
	addEventListener('keydown', key);
	frame = requestAnimationFrame(next);
	return () => {
		cancelAnimationFrame(frame);
		removeEventListener('resize', reshape);
		removeEventListener('keydown', key);
		pull.stop();
		for (const name of fingers) removeEventListener(name, hold);
		watch.disconnect();
		stage.dispose();
	};
}
