// Written by model/milky/face/build.mjs from face.svg, do not edit.
export const SIZE = [512, 696] as const;
/** Drawing units from the edge of a shape to full black or white, atlas pixels per drawing unit, steps between an open and a closed lash. */
export const RANGE = 10;
export const SCALE = 0.5;
export const LIDS = 6;
/** Left and top in the drawing, left and top in the atlas, width and height in the atlas. */
export const PARTS = {
	eye: [114, 436, 0, 0, 140, 126],
	shade: [98, 428, 225, 347, 151, 82],
	iris: [166, 444, 140, 0, 111, 121],
	'iris-in': [178, 452, 251, 0, 99, 116],
	light: [180, 546, 0, 515, 101, 72],
	glow: [224, 589, 180, 587, 61, 56],
	pupil: [242, 520, 105, 647, 41, 46],
	'pupil-in': [246, 520, 146, 647, 37, 43],
	'lash-0': [48, 402, 0, 126, 173, 116],
	'lash-1': [49, 428, 0, 242, 174, 105],
	'lash-2': [49, 457, 174, 242, 175, 93],
	'lash-3': [48, 488, 178, 435, 176, 79],
	'lash-4': [46, 519, 201, 515, 177, 64],
	'lash-5': [43, 543, 299, 587, 179, 54],
	'lash-6': [39, 536, 0, 587, 180, 60],
	'lash-joy': [44, 503, 0, 435, 178, 80],
	crease: [234, 372, 303, 647, 73, 30],
	brow: [120, 238, 0, 647, 105, 48],
	shine: [184, 447, 241, 587, 58, 56],
	glint: [280, 487, 101, 515, 43, 71],
	nose: [496, 630, 422, 647, 16, 18],
	strokes: [167, 703, 183, 647, 67, 37],
	'mouth-open-line': [397, 702, 0, 347, 118, 88],
	'mouth-open-in': [407, 708, 118, 347, 107, 84],
	'mouth-open-tongue': [400, 731, 354, 435, 116, 79],
	'mouth-joy-line': [378, 672, 173, 126, 134, 112],
	'mouth-joy-in': [390, 678, 307, 126, 122, 107],
	'mouth-joy-tongue': [384, 723, 349, 242, 129, 93],
	'mouth-wow-line': [456, 712, 144, 515, 57, 68],
	'mouth-wow-in': [466, 720, 378, 515, 47, 62],
	'mouth-wow-tongue': [460, 782, 250, 647, 53, 37],
	'mouth-sleep-line': [467, 739, 376, 647, 46, 21]
} satisfies Record<string, number[]>;
/** Colour above y0, colour below y1, y0, y1. */
export const INKS = {
	eye: ['#eee0e0', '#eee0e0', 0, 1],
	shade: ['#ccb7be', '#ccb7be', 0, 1],
	iris: ['#331f35', '#4c2f52', 458, 668],
	'iris-in': ['#613a73', '#6b4080', 462, 588],
	light: ['#a062ae', '#c48cc9', 556, 670],
	glow: ['#e2b1dc', '#e2b1dc', 0, 1],
	pupil: ['#613a73', '#4b2b5a', 532, 582],
	'pupil-in': ['#5f3872', '#6b4080', 530, 595],
	'lash-0': ['#402835', '#3b1f2e', 408, 628],
	'lash-1': ['#402835', '#3b1f2e', 408, 628],
	'lash-2': ['#402835', '#3b1f2e', 408, 628],
	'lash-3': ['#402835', '#3b1f2e', 408, 628],
	'lash-4': ['#402835', '#3b1f2e', 408, 628],
	'lash-5': ['#402835', '#3b1f2e', 408, 628],
	'lash-6': ['#402835', '#3b1f2e', 408, 628],
	'lash-joy': ['#402835', '#3b1f2e', 408, 628],
	crease: ['#9b5552', '#9b5552', 0, 1],
	brow: ['#63394f', '#63394f', 0, 1],
	shine: ['#fffafd', '#fffafd', 0, 1],
	glint: ['#f6e4fa', '#f6e4fa', 0, 1],
	nose: ['#f0a698', '#f0a698', 0, 1],
	strokes: ['#fb9296', '#fb9296', 0, 1],
	'mouth-open-line': ['#73303a', '#73303a', 0, 1],
	'mouth-open-in': ['#b84e59', '#b84e59', 0, 1],
	'mouth-open-tongue': ['#ea8490', '#f59ba3', 741, 858],
	'mouth-joy-line': ['#73303a', '#73303a', 0, 1],
	'mouth-joy-in': ['#b84e59', '#b84e59', 0, 1],
	'mouth-joy-tongue': ['#ea8490', '#f59ba3', 741, 858],
	'mouth-wow-line': ['#73303a', '#73303a', 0, 1],
	'mouth-wow-in': ['#b84e59', '#b84e59', 0, 1],
	'mouth-wow-tongue': ['#ea8490', '#f59ba3', 741, 858],
	'mouth-sleep-line': ['#73303a', '#73303a', 0, 1]
} satisfies Record<string, (string | number)[]>;
/** Lids: y = polynomial in x, x from -1 to 1 over the width of an eye. */
export const LINES = {
	'lid-open': [443.4, -61.65, 109.48, -16.88, -41.45, 54.08],
	'lid-half': [527.63, -26.88, 61.6, -32.05, -22.15, 36.75],
	'lid-closed': [625.46, 14.57, -60.69, 6.65, 13.66, -25.75],
	'lid-low': [673.28, 32.16, -44.61, 74.11, -44.83, -91.95],
	'lid-joy': [541.55, -34.63, 84.05, -12.16, -27.36, 38.98]
};
/** Mouths: middle and half width, upper and lower edge as such polynomials. */
export const JAWS = {
	open: { mid: 514, half: 106, top: [712.4, 0.74, 2.87, -0.47, 16.71, 0.41], low: [865.91, -1.14, -41.85, -7.34, -55.1, 8.96] },
	joy: { mid: 512, half: 123, top: [682.72, 0.56, -1.33, -0.32, 26.29, -0.08], low: [882.03, 1.25, -44.65, -0.53, -89.64, -0.05] },
	wow: { mid: 512, half: 45, top: [722.38, 0, 14.82, 0, 25.25, 0], low: [835.73, 0, -15.47, 0, -26.3, 0] },
	sleep: { mid: 512, half: 34, top: [760.72, 0, -15.76, 0, 4.14, 0], low: [768.5, 0, -7.44, 0, -5.94, 0] }
};
