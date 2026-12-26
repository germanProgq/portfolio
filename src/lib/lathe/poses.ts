import { fedFor, STUB } from './bar.ts';
import { REACH } from './hand.ts';
import { parts } from './parts.ts';
import { career } from './profile.ts';

export interface Pose {
	/** What the camera looks at: mm along the bar from the face of the chuck, and mm above its axis. */
	out: number;
	rise: number;
	/** Degrees. Positive yaw moves the camera towards the free end, positive pitch lifts it. */
	yaw: number;
	pitch: number;
	/** Millimetres that must fit on screen, up and across. */
	tall: number;
	wide: number;
	/** Where that point lands on screen: -1 to 1, right and up. */
	x: number;
	y: number;
	focal: number;
	stop: number;
	/** Sharpest point along the bar, from the chuck. */
	focus: number;
	/** 0 is lying flat, 1 is standing up with the free end on top. */
	roll: number;
	light: number;
	/** Brightness of the workshop behind. */
	plate: number;
	/** 0 is the workshop, 1 is drawing paper. */
	paper: number;
}

const base: Pose = { out: 0, rise: 0, yaw: 0, pitch: 12, tall: 165, wide: 90, x: 0.06, y: 0.3, focal: 62, stop: 9, focus: 0, roll: 0, light: 1, plate: 1, paper: 0 };

const pose = (own: Partial<Pose>): Pose => ({ ...base, focus: own.out ?? 0, ...own });

/** On the shaft, places are counted from its free end, like the jobs themselves. */
const shaft = ({ s, sharp = s, ...own }: Partial<Pose> & { s: number; sharp?: number }) => pose({ out: fedFor(0) - s, focus: fedFor(0) - sharp, ...own });

const own: Record<string, Partial<Pose>> = {
	// Sharpest at her eyes. They lie in front of the bar, and seen from above, only a place much further up on it is as near.
	milky: { focus: STUB + 100 },
	// The hoods of the traffic light hide its lamps from above, so it is looked up at, the way drivers do.
	traffic: { yaw: 6, pitch: -13, stop: 14 }
};

const overview = 1 + career.length;
const last = overview + parts.length + 1;

const wide: Pose[] = [
	shaft({ s: 196, yaw: 29, pitch: 12, tall: 262, wide: 480, x: -0.03, y: 0.2, focal: 46, stop: 7, sharp: 120 }),
	shaft({ s: 36, yaw: 33, pitch: 15, tall: 168, x: 0.08 }),
	shaft({ s: 68, yaw: 12, pitch: 14, tall: 158 }),
	shaft({ s: 121, yaw: -27, pitch: 17, tall: 152, stop: 14, sharp: 151 }),
	shaft({ s: 175, yaw: 17, pitch: 9, tall: 146 }),
	shaft({ s: 232, yaw: -33, pitch: 18, tall: 148, stop: 14, sharp: 262 }),
	shaft({ s: 287, yaw: 5, pitch: 12, tall: 156, stop: 13 }),
	shaft({ s: 322, yaw: 31, pitch: 15, tall: 178, stop: 8 }),
	shaft({ s: 196, yaw: 0, pitch: 6, tall: 250, wide: 470, x: 0, y: 0.12, focal: 118, stop: 26, plate: 0.45 }),
	...parts.map((part, i) =>
		pose({ out: STUB - 6 + part.length / 2, yaw: 15, pitch: i % 2 ? 7 : -6, tall: 172, x: 0.42, y: 0.02, focal: 70, stop: 9, roll: 1, plate: 0.8, ...own[part.id] })
	),
	// So tall that the chuck stays above the title, so wide that more of it shows than its jaws, and so far left that the receipt comes up beside the free end.
	pose({ out: STUB + REACH - 84, yaw: 0, pitch: 2, tall: 216, wide: 360, x: -0.17, y: 0.26, focal: 128, stop: 30, paper: 1 })
];

/** So much is told about these that on phones the words reach up to the piece. It stands further back there. */
const wordy = new Set(['milky', 'messenger']);

/** Phones hold the same scenes, framed tighter and higher so the words fit underneath. */
const narrow: Pose[] = wide.map((view, i) => {
	if (i === 0) return { ...view, out: fedFor(0) - 52, focus: fedFor(0) - 20, yaw: 47, pitch: 14, tall: 320, wide: 90, x: 0.1, y: 0.3, stop: 6 };
	if (i < overview) return { ...view, tall: 264, wide: 104, x: 0, y: 0.48, yaw: view.yaw * 0.8 };
	if (i === overview) return { ...view, roll: 1, tall: 640, wide: 190, x: -0.05, y: 0.16, focal: 110 };
	if (i < last) return { ...view, wide: 112, x: 0.08, ...(wordy.has(parts[i - overview - 1]!.id) ? { tall: 380, y: 0.61 } : { tall: 330, y: 0.5 }) };
	return { ...view, out: view.out + 10, focus: view.focus + 10, tall: 300, wide: 176, x: -0.06, y: 0.28 };
});

/** On a small screen the tip of the mark, the lifted lid and the antenna would touch the words of the header. */
const lower: Record<string, number> = { veltos: 0.55, auctions: 0.55, residents: 0.58 };

/** Small phones: less room, so everything moves up and back a little. */
const small: Pose[] = narrow.map((view, i) => {
	if (i === 0) return { ...view, y: 0.46 };
	if (i === overview) return { ...view, tall: 690, y: 0.2 };
	if (i === last) return view;
	return { ...view, tall: view.tall * 1.16, y: lower[parts[i - overview - 1]?.id ?? ''] ?? 0.6 };
});

/** Phones held sideways: a wide strip, with the words over its lower half. */
const short: Pose[] = wide.map((view, i) => {
	if (i === 0) return { ...view, y: 0.3, tall: 280 };
	if (i < overview) return { ...view, y: 0.5, tall: 176 };
	if (i === overview) return { ...view, y: 0.1 };
	if (i < last) return { ...view, x: 0.56, tall: 190 };
	return { ...view, out: view.out + 14, focus: view.focus + 14, tall: 236, wide: 0, x: 0, y: 0.2 };
});

/** Wider still: the last scene moves to the left, or a thin strip of the machine's foot would show. */
const strip: Pose[] = short.map((view, i) => (i === last ? { ...view, x: -0.2 } : view));

/** One view for every stop, for every shape of screen. */
export const poses = { wide, narrow, small, short, strip };
export type Shape = keyof typeof poses;

export const shapeOf = (width: number, height: number): Shape =>
	width < height ? (height < 700 ? 'small' : 'narrow') : height < 545 ? (width > height * 2.7 ? 'strip' : 'short') : 'wide';

export function blend(a: Pose, b: Pose, t: number): Pose {
	return Object.fromEntries(Object.entries(a).map(([key, value]) => [key, value + (b[key as keyof Pose] - value) * t])) as unknown as Pose;
}
