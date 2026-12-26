import { Finish, type Second } from './finish.ts';
import { program, type Program } from './profile.ts';
import { hollowing } from './second.ts';

export interface Look {
	color: [number, number, number];
	roughness: number;
	/** Colours for the painted zones: red, green, blue, glow. */
	paint?: [number, number, number, number][];
	/** Not steel: its chips keep this colour however hot they get, and come off long or in crumbs. */
	chips?: 'long' | 'short';
}

export interface Part {
	id: string;
	/** Length in mm, measured from the free end. The chuck holds what is left. */
	length: number;
	look: Look;
	program: () => Program;
	/** Millimetres from the top that cannot be turned: they are milled, and drawn as a model of their own. */
	milled: number;
}

type Point = [s: number, r: number];

/** A rounded run from one point to the next. `bulge` above 0 swells outwards, below 0 pinches in. */
function curve([s0, r0]: Point, [s1, r1]: Point, bulge: number, steps = 18): Point[] {
	return Array.from({ length: steps + 1 }, (_, i) => {
		const t = i / steps;
		return [s0 + (s1 - s0) * t, r0 + (r1 - r0) * t + bulge * 4 * t * (1 - t)];
	});
}

/** A pin head: a ball from its very top down to where it is this thick. */
function ball(radius: number, neck: number, steps = 48): Point[] {
	const turn = Math.PI - Math.asin(neck / radius);
	return Array.from({ length: steps + 1 }, (_, i) => [radius * (1 - Math.cos((turn * i) / steps)), radius * Math.sin((turn * i) / steps)]);
}

function outline(points: Point[]): (s: number) => number {
	return (s) => {
		const next = points.findIndex(([at]) => at > s);
		if (next === -1) return points.at(-1)![1];
		if (next === 0) return points[0]![1];
		const [s0, r0] = points[next - 1]!;
		const [s1, r1] = points[next]!;
		return r0 + ((r1 - r0) * (s - s0)) / (s1 - s0);
	};
}

function part(id: string, look: Look, points: Point[], finish: (s: number) => Finish = () => Finish.Turned, second?: Second): Part {
	const length = points.at(-1)![0];
	// Where the outline has no radius yet, there is nothing to turn.
	const bare = points.findIndex(([, r]) => r > 0);
	const milled = bare > 0 ? points[bare - 1]![0] : 0;
	let made: Program | undefined;
	return {
		id,
		length,
		look,
		milled,
		program: () => (made ??= program([{ id, from: 0, to: length, passes: milled ? 1 : 2, radius: outline(points), finish, second }]))
	};
}

const between = (s: number, from: number, to: number) => s >= from && s <= to;

const bronze: Look = { color: [0.83, 0.52, 0.29], roughness: 0.18, chips: 'short' };
const brass: Look = { color: [0.9, 0.71, 0.36], roughness: 0.15, chips: 'short' };
const copper: Look = { color: [0.93, 0.56, 0.42], roughness: 0.17, chips: 'long' };
const aluminium: Look = { color: [0.86, 0.87, 0.875], roughness: 0.2, chips: 'long' };
const steel: Look = { color: [0.63, 0.62, 0.595], roughness: 0.15 };
const blued: Look = { color: [0.2, 0.25, 0.36], roughness: 0.2 };

/** A trumpet's bell: leaves the first point along the bar and arrives at the second one square to it. */
function flare([s0, r0]: Point, [s1, r1]: Point, steps = 24): Point[] {
	return Array.from({ length: steps + 1 }, (_, i) => {
		const turn = (i / steps) * (Math.PI / 2);
		return [s0 + (s1 - s0) * Math.sin(turn) ** 1.15, r1 - (r1 - r0) * Math.cos(turn) ** 0.85];
	});
}

/** The free space above a turned foot, where only the milled figure is. */
const foot = (length: number, tall: number): Point[] => [
	[0, 0],
	[length - tall - 0.1, 0]
];

/** Nine projects from the same bar. This is their order on the page: the most important first. The free end is the top. */
export const parts: Part[] = [
	part('veltos', aluminium, [
		// The mark is flat underneath, 10.4 mm wide. The round nose of the insert leaves its own shape right below.
		[0, 0],
		[58.99, 0],
		[59, 5.1],
		...curve([59, 5.1], [60.2, 4.2], -0.25, 6),
		...flare([60.4, 4.2], [85.6, 20.6]),
		[86, 21.5],
		[92, 21.5]
	]),
	part(
		'milky',
		steel,
		[
			[0, 0],
			[77.9, 0],
			[78, 14.7],
			[78.3, 15],
			...curve([78.5, 15], [80.6, 18.6], -0.8, 12),
			[80.8, 18.6],
			[80.9, 17.8],
			[81.1, 17.8],
			[81.2, 19.2],
			[81.7, 19.8],
			[86, 19.8],
			[86.5, 19.2],
			[86.6, 17.8],
			[88, 17.8]
		],
		(s) => (between(s, 81.7, 85.9) ? Finish.Knurl : Finish.Turned)
	),
	part('moex', bronze, [
		[0, 25.5],
		...curve([0.6, 26.5], [34, 9], 5.5),
		...curve([34, 9], [40, 4.2], -1),
		[44, 3.6],
		[45, 7.4],
		[48, 7.4],
		[49, 3.6],
		...curve([49, 3.6], [66, 11], -2.4),
		[66, 17],
		[70, 18.5],
		[70.5, 22],
		[82, 23]
	], undefined, hollowing),
	part('traffic', steel, [
		[0, 0],
		[77.6, 0],
		[77.8, 3.9],
		[86.4, 3.9],
		[86.6, 5],
		[87.2, 5.3],
		...curve([87.2, 5.3], [89.4, 10.9], -1.1, 11),
		[89.9, 11.6],
		// The flat face under the nuts belongs to the model: only there can they throw shadows on it.
		[90.6, 11.8],
		[90.8, 18.4],
		[91, 19],
		[92.2, 22],
		[92.6, 22.4],
		[93.2, 22.4],
		[93.4, 21.9],
		[94, 21.9],
		[94.2, 22.4],
		[95, 22.4],
		[95.2, 21],
		[96, 21]
	]),
	part('messenger', steel, [
		[0, 0],
		[74, 0],
		[74.01, 4.8],
		...flare([77, 4.8], [90.4, 18.6]),
		[91, 19.6],
		[95.6, 19.6],
		[96, 19.2]
	]),
	part(
		'delivery',
		{ ...steel, paint: [[0.62, 0.035, 0.025, 0]] },
		[...ball(18, 6.95), ...curve([35.4, 3.4], [96, 1.3], 0.3)],
		(s) => (s < 34.8 ? Finish.PaintA : Finish.Turned)
	),
	part('auctions', { ...copper, color: [0.93, 0.44, 0.3] }, [
		...foot(91, 7.2),
		[83.8, 25],
		...curve([84, 24.2], [86.7, 24.2], -2, 12),
		[86.9, 25.2],
		[87.2, 25.6],
		[87.5, 25.2],
		[87.6, 26.9],
		...curve([88, 27.7], [91, 28], 0.2, 6)
	]),
	part('residents', brass, [
		...foot(90, 10),
		[80, 27.7],
		[80.7, 28.5],
		[82.6, 28.5],
		[83, 27.9],
		...curve([83.2, 25.2], [85.6, 25.2], -1.4, 10),
		[85.8, 26.6],
		[86.2, 27],
		[86.6, 26.6],
		[86.8, 27.9],
		[87.3, 28.6],
		[90, 28.6]
	]),
	part('promdesign', { color: [0.17, 0.25, 0.47], roughness: 0.2 }, [
		...foot(90, 10),
		[80, 27.6],
		[80.6, 28.2],
		[81.8, 28.2],
		[82.3, 27.6],
		...curve([82.5, 24.4], [84.8, 22.6], -0.8, 10),
		...curve([84.8, 22.6], [86.6, 26.4], -0.8, 10),
		[87.1, 27.6],
		[87.6, 28.2],
		[90, 28.2]
	])
];
