import { Vector3, type BufferGeometry } from 'three';
import { THREAD } from './finish.ts';

/** Half the width of the round insert in machine.glb, `y` mm above its tip. */
const round = (y: number) => (y < THREAD.root ? Math.sqrt(Math.max(0, THREAD.root ** 2 - (THREAD.root - y) ** 2)) : THREAD.root - (y - THREAD.root) * 0.02);
/** The same tip with flanks at 60 degrees. Above the thread it narrows again, down to the seat of the holder. */
const FLANKS = THREAD.root / 2;
const pointedAt = (y: number) => (y < FLANKS ? round(y) : Math.min(THREAD.root * 0.866 + (y - FLANKS) * 0.577, 2.3, 2.3 - (y - 4.3) * 0.46));
const wider = (y: number) => pointedAt(y) / Math.max(0.05, round(y));

/** The insert for the thread, made from the one for grooves: as much wider everywhere as its flanks lean. */
export function pointed(insert: BufferGeometry): BufferGeometry {
	const made = insert.clone();
	const [spots, normals] = [made.getAttribute('position')!, made.getAttribute('normal')!];
	const face = new Vector3();
	for (let i = 0; i < spots.count; i++) {
		const [x, y] = [spots.getX(i), spots.getY(i)];
		if (y < FLANKS || y > 6.9) continue;
		const share = wider(y);
		const grows = (wider(y + 0.01) - wider(y - 0.01)) / 0.02;
		face.fromBufferAttribute(normals, i);
		face.set(face.x / share, face.y - (x * grows * face.x) / share, face.z).normalize();
		spots.setX(i, x * share);
		normals.setXYZ(i, face.x, face.y, face.z);
	}
	return made;
}
