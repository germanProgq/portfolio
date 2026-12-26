/** Where the one fact of every job touches the metal, oldest job first, in the order of `career`. */
export interface Mark {
	s: number;
	r: number;
	/** How far its label stands off while that job is on show, in pixels: along the bar, and below it. Less than 0 is above. */
	reach: [along: number, down: number];
}

export const marks: Mark[] = [
	{ s: 24, r: 24, reach: [52, 70] },
	{ s: 64, r: 16, reach: [52, 104] },
	{ s: 104, r: 26, reach: [70, -64] },
	{ s: 174, r: 20, reach: [46, 88] },
	{ s: 231, r: 22, reach: [46, 70] },
	{ s: 266.5, r: 25, reach: [-46, 70] },
	{ s: 327, r: 24, reach: [46, 78] }
];
