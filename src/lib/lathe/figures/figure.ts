import type { Group } from 'three';

/** A piece that no lathe can turn: a model of its own, with a life of its own. */
export interface Figure {
	group: Group;
	/** How far it sways to either side when it is finished, in radians, if not as far as the others. */
	sway?: number;
	/** Called on every frame it can be seen. `done`: 0 to 1, how much of it has been cut free. `still`: the visitor asked for less motion.
	 * `resting`: it is finished, the spindle hardly moves and no tool is at it. Loose parts may only move then.
	 * `off`: 0 to 1, how deep it is being parted off, and 1 for good once it leaves. */
	play?: (now: number, done: number, still: boolean, resting: boolean, off: number) => void;
	/** Seconds until its last move is over, for a piece that still moves by itself once it is cut free. Only then does it ring. */
	busy?: () => number;
}

/** Fetches `src/lib/files/things/<id>.glb`. */
export type Load = (id: string) => Promise<Group>;
export type Make = (load: Load) => Promise<Figure>;
