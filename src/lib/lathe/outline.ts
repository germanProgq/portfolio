import { STEP } from './profile.ts';

/** Half of a turned part as an SVG path, every other point dropped where the line is straight. */
export function outline(radii: ArrayLike<number>, length: number, side: 1 | -1 = 1): string {
	const last = Math.round(length / STEP);
	const spots: string[] = [];
	for (let i = 0; i <= last; i++) {
		const before = radii[Math.max(0, i - 1)]!;
		const after = radii[Math.min(last, i + 1)]!;
		const bend = Math.abs(before + after - 2 * radii[i]!);
		if (i > 0 && i < last && bend < 0.004) continue;
		spots.push(`${(i * STEP).toFixed(1)} ${(radii[i]! * -side).toFixed(2)}`);
	}
	return `M${spots.join('L')}`;
}

/** The whole silhouette, closed. */
export const silhouette = (radii: ArrayLike<number>, length: number): string => {
	const top = outline(radii, length);
	const bottom = outline(radii, length, -1).slice(1).split('L').reverse().join('L');
	return `${top}L${bottom}Z`;
};
