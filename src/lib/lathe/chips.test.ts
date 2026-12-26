import { Mesh, Vector3, type BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { chips, LIFE, ribbon, type Work } from './chips.ts';
import { parts } from './parts.ts';

const FRAME = 1 / 60;
const work: Work = { flow: 1, tip: new Vector3(90, 24, 0), down: new Vector3(0, -1, 0), side: 1, milling: false };
const lookOf = (id: string) => parts.find((part) => part.id === id)!.look;

/** Always the same dice. */
const dice = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Cuts for some seconds. Every chip is read back from what the graphics card gets. */
function shop() {
	const made = chips(200, dice());
	const [short, long] = made.group.children as [Mesh, Mesh];
	let now = 10;
	const read = (mesh: Mesh) => {
		const row = (name: string, i: number) => new Array(4).fill(0).map((_, k) => mesh.geometry.getAttribute(name).getComponent(i, k));
		return Array.from({ length: mesh.geometry.getAttribute('aStart').count }, (_, i) => ({ start: row('aStart', i), heat: row('aSpeed', i)[3]!, shape: row('aShape', i), pose: row('aPose', i), metal: row('aMetal', i) }));
	};
	return {
		short,
		long,
		cut(seconds: number, change: Partial<Work> = {}) {
			for (let left = seconds; left > 0; left -= FRAME) made.step((now += FRAME), FRAME, { ...work, ...change });
		},
		/** Chips that have been cut, without those that never were. */
		seen: (mesh: Mesh) => read(mesh).filter(({ start }) => start[3]! > 0)
	};
}

describe('a chip', () => {
	it('is closed all around, with every side looking out', () => {
		const { index, attributes } = ribbon(3);
		const [spot, face] = [attributes['position'] as BufferAttribute, attributes['normal'] as BufferAttribute];
		// Stretched out: along x, out of the curl along y, across along z.
		const corner = (i: number) => new Vector3(spot.getX(i) * 9, spot.getZ(i), spot.getY(i));
		for (let i = 0; i < index!.count; i += 3) {
			const [a, b, c] = [0, 1, 2].map((k) => index!.getX(i + k)) as [number, number, number];
			const looks = corner(b).sub(corner(a)).cross(corner(c).sub(corner(a))).normalize();
			expect(looks.distanceTo(new Vector3(0, face.getY(a), face.getX(a)))).toBeLessThan(1e-6);
		}
	});

	it('is mostly bare, straw or brown when it is steel, and seldom blue', () => {
		const { cut, seen, short } = shop();
		cut(4);
		const heats = seen(short).map(({ heat }) => heat);
		const share = (from: number, to: number) => heats.filter((heat) => heat >= from && heat < to).length / heats.length;
		expect(heats.length).toBeGreaterThan(150);
		expect(share(0, 0.5)).toBeGreaterThan(0.7);
		expect(share(0.6, 1)).toBeGreaterThan(0.02);
		expect(share(0.6, 1)).toBeLessThan(0.25);
	});

	it.each(['moex', 'auctions', 'residents', 'veltos'])('keeps the colour of its metal (%s)', (id) => {
		const { cut, seen, short, long } = shop();
		cut(2, { look: lookOf(id) });
		for (const { heat, metal } of [...seen(short), ...seen(long)]) {
			expect(heat).toBe(0);
			lookOf(id).color.forEach((share, i) => expect(metal[i]).toBeCloseTo(share));
		}
	});

	it('is steel under a coat of colour', () => {
		const { cut, seen, short } = shop();
		cut(1, { look: lookOf('promdesign') });
		for (const { metal } of seen(short)) expect(metal[0]).toBeGreaterThan(metal[2]!);
	});

	it('breaks off where it hung on the tool, and only turning steel leaves long ones', () => {
		const turned = shop();
		turned.cut(0.2);
		const hung = turned.seen(turned.long)[0]!;
		turned.cut(FRAME / 2, { flow: 0 });
		const [broken] = turned.seen(turned.long);
		expect(turned.seen(turned.long)).toHaveLength(1);
		expect(broken!.start.slice(0, 3)).toEqual(hung.start.slice(0, 3));
		expect(broken!.shape).toEqual(hung.shape);
		broken!.pose.forEach((part, i) => expect(part).toBeCloseTo(hung.pose[i]!, 1));
		for (const change of [{ milling: true }, { look: lookOf('moex') }]) {
			const { cut, seen, long } = shop();
			cut(3, change);
			expect(seen(long)).toHaveLength(0);
		}
	});

	it('costs nothing before the first cut and after the last one has landed', () => {
		const { cut, short, long } = shop();
		cut(1, { flow: 0 });
		expect([short.visible, long.visible]).toEqual([false, false]);
		cut(1);
		expect([short.visible, long.visible]).toEqual([true, true]);
		cut(LIFE + 0.1, { flow: 0 });
		expect([short.visible, long.visible]).toEqual([false, false]);
	});
});
