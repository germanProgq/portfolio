/** What a tool leaves on the metal, and what is known of the work that other tools do besides the turning. In millimetres, with `s` from the free end of the bar towards the chuck. */

/** The shader knows these numbers. */
export const Finish = { Raw: 0, Turned: 1, Knurl: 2, Thread: 3, Slots: 4, PaintA: 5, PaintB: 6, PaintC: 7 } as const;
export type Finish = (typeof Finish)[keyof typeof Finish];

/** The grooving tool that turns everything, the one for the thread, the wheel for the knurls, and the mill. */
export const TOOLS = ['tool', 'thread', 'knurl', 'mill'] as const;
export type Which = (typeof TOOLS)[number];

/** The spindle has to stand at this angle for the tool. It is on its way there while `hold` rises to 1, and then exactly in step. */
export interface Tie {
	angle: number;
	hold: number;
}

/** How far such work is. The names are those of the shader. */
export interface Marks {
	/** The thread is cut from here to its end at the chuck. */
	uThread: number;
	/** From here on the knurl is pressed in only this deep, 0 to 1. */
	uKnurl: [from: number, deep: number];
	/** So many slots are cut, and the next one up to here. */
	uSlots: [count: number, at: number];
	/** The bowl in the free end: how deep, and the radius of the ball it is a part of. */
	uBowl: [deep: number, radius: number];
}

/** One moment of such work. */
export interface Doing {
	by: Which;
	/** The place of its tip, and how far that is from the axis. */
	s: number;
	r: number;
	/** It comes from the free end, not from the side. */
	along?: boolean;
	bites: boolean;
	tie?: Tie;
	/** What has its finish, from where to where. */
	worked: [from: number, to: number];
	marks: Partial<Marks>;
}

export interface Second {
	/** Share of the whole job that it takes, and whether it comes before the turning. */
	share: number;
	first?: boolean;
	finish: Finish;
	on: (s: number) => boolean;
	/** `t` runs from 0 to 1. */
	at: (t: number) => Doing;
}

/** Fifteen flutes. The ball of the mill cuts them, so they are round. */
export const SLOTS = { count: 15, from: 262, to: 271, radius: 25, depth: 1.8 };
export const REELS = [94, 112, 130].map((from) => ({ from, to: from + 15.5, radius: 26 }));
/** Millimetres from one ridge of the knurl to the next, and the wheel that presses it in: its radius and half its width. */
export const KNURL = 2.4;
export const WHEEL = { radius: 10, half: 4 };
/** M48. The root is as round as the tip that cuts it. */
export const THREAD = { radius: 24, pitch: 5, depth: 2.6, root: 1.2, from: 305, to: 340 };
/** Radius of the ball-nose cutter in machine.glb. It lies on the steel it leaves behind, so its axis runs this far above it. */
export const BALL = 4;
/** Radius of the bowl in the trophy: half a ball. */
export const BOWL = 23.3;

/** What the shader is told once all that is done. */
export const DONE: Marks = { uThread: 0, uKnurl: [0, 1], uSlots: [SLOTS.count, 0], uBowl: [0, 0] };

/** The hole for the live centre, as radii: its mouth, the cone of 60 degrees where it would reach the face, and the bore behind. The point sits in it this deep. */
export const HOLE = { mouth: 5.2, cone: 4.2, bore: 1.7 };
export const SEATED = HOLE.cone * Math.sqrt(3);
