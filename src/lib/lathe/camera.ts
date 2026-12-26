import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import type { Pose } from './poses.ts';

const point = new Vector3();

/** Puts the camera where a pose wants it. `spread` is how many times as tall as the screen the drawing is. Returns how many millimetres fit on the screen from top to bottom. */
export function aim(camera: PerspectiveCamera, pose: Pose, aspect: number, spread: number): number {
	camera.aspect = aspect;
	camera.setFocalLength(pose.focal);
	const tall = Math.max(pose.tall, pose.wide / aspect);
	const distance = (tall * pose.focal) / camera.getFilmHeight();
	const yaw = MathUtils.degToRad(pose.yaw);
	const pitch = MathUtils.degToRad(pose.pitch);
	point.set(pose.out, pose.rise, 0);
	camera.position
		.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
		.multiplyScalar(distance)
		.add(point);
	const roll = (pose.roll * Math.PI) / 2;
	camera.up.set(Math.sin(roll), Math.cos(roll), 0);
	camera.lookAt(point);
	camera.updateMatrixWorld();
	// Shift the film, not the camera: the perspective stays true while the subject moves aside for the words.
	camera.projectionMatrix.elements[5]! /= spread;
	camera.projectionMatrix.elements[8] = -pose.x;
	camera.projectionMatrix.elements[9] = -pose.y / spread;
	camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
	return tall;
}
