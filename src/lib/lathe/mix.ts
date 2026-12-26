import type { Heard } from './ahead.ts';
import { another, cues, cutting, humming, sliding, spinning, type Cue } from './cues.ts';
import { fader, follow, gate, glide } from './fader.ts';
import { song } from './song.ts';
import { space, type Space } from './space.ts';
import { takes, type Take } from './takes.ts';

/** How loud everything is next to everything else. */
const LOUD = {
	room: 0.2,
	spindle: 0.4,
	cut: 1,
	slide: 0.95,
	rush: 1.5,
	on: 1,
	off: 1,
	lamp: 0.3,
	open: 0.8,
	shut: 0.9,
	bite: 0.8,
	free: 0.7,
	chips: 0.3,
	ring: 1,
	paper: 0.5,
	print: 0.75,
	tear: 0.6
};
/** What is left of the machine once the drawing sheet covers it. */
const FAR = 0.3;
/** Seconds the motor needs to come up to speed, and then to change it, like the spindle on screen. */
const SPIN = 3;
const PICK = 0.25;
/** How far to the side a sound goes that sits at the edge of the screen. */
const WIDE = 0.7;

export interface Mix {
	/** Brings the music in. */
	music: (calm: AudioBuffer, lively: AudioBuffer) => void;
	/** Call on every frame. */
	hear: (moment: Heard, past: boolean) => void;
	/** A single sound that has nothing to do with the lathe. */
	play: (name: 'print' | 'tear' | 'lamp') => void;
	fade: (to: number) => void;
	/** Turns the machine off and lets it run down. */
	stop: () => void;
}

const clamp = (value: number, most: number) => Math.min(most, Math.max(-most, value));

/** The edge in the metal. Nothing on its way out takes any time, and the walls get little of it, so that it ends when it ends. */
function edge(context: BaseAudioContext, { side, loop }: Space) {
	const tool = side(0, 0.08);
	const level = fader(context, tool);
	const strike = gate(level.gain);
	const voices = (['fine', 'heavy', 'part', 'mill'] as const).map((name) => {
		const share = fader(context, level);
		return { name, share: share.gain, pace: loop(takes[name][0], share).playbackRate };
	});

	return {
		tool,
		hear(moment: Heard, near: number) {
			const now = context.currentTime;
			const { loud, tone, pace } = cutting(moment);
			tool.pan.setTargetAtTime(clamp(moment.x, 1) * WIDE, now, 0.03);
			const fresh = strike(now, loud, LOUD.cut * near, moment.hand === 1);
			// In the air the last of the sound keeps its own voice.
			if (!loud) return;
			// After a silence it is the right voice at once. From there on it changes only as fast as metal does.
			const slow = fresh ? 0.0005 : 0.05;
			for (const voice of voices) {
				glide(voice.share, now, tone[voice.name], slow);
				glide(voice.pace, now, pace, slow);
			}
		},
		stop: () => glide(level.gain, context.currentTime, 0, 0.02)
	};
}

/** Everything that turns and slides: the spindle that never rests, the bar in the jaws, and the room around them. */
function drive(context: BaseAudioContext, { out, side, spot, loop, once }: Space) {
	const born = context.currentTime;
	const body = spot(-0.6, -0.2, 0.25);
	// Whoever presses the switch hears it at once. A place like the one above may still be silent then.
	const knob = side(-0.45, 0.25);
	const effort = fader(context, body, 2.5);
	const [room, spindle, slide, rush] = [fader(context, out), fader(context, effort), fader(context, body), fader(context, body)];
	const turning = loop(takes.idle[0], spindle);
	const rest = humming(0, 0);
	const bar = [loop(takes.slide[0], slide), loop(takes.rush[0], rush)];
	// One recording of the room, heard at two moments at once, is as wide as two microphones.
	for (const pan of [-1, 1]) {
		const wall = new StereoPannerNode(context, { pan });
		wall.connect(room);
		loop(takes.room[0], wall);
	}

	once(takes.on[0], knob, LOUD.on);
	turning.playbackRate.setValueAtTime(0.12, born);
	turning.playbackRate.setTargetAtTime(rest.pace, born + 0.15, SPIN / 4);
	spindle.gain.setTargetAtTime(LOUD.spindle * rest.loud, born + 0.15, 0.5);
	effort.gain.setTargetAtTime(1, born + SPIN / 2, SPIN / 4);
	room.gain.setTargetAtTime(LOUD.room, born, 0.8);

	return {
		body,
		knob,
		hear(moment: Heard, near: number) {
			const now = context.currentTime;
			const pick = now - born < SPIN ? SPIN / 4 : PICK;
			const motor = humming(spinning(moment), moment.feed);
			const move = sliding(moment.run);
			follow(slide.gain, now, move.slide * LOUD.slide * near, 0.02);
			follow(rush.gain, now, move.rush * LOUD.rush * near, 0.03);
			bar.forEach(({ playbackRate }) => playbackRate.setTargetAtTime(move.pace, now, 0.04));
			follow(spindle.gain, now, LOUD.spindle * motor.loud * near, pick, LOUD.spindle * rest.loud * FAR);
			follow(room.gain, now, LOUD.room * near, 0.8, LOUD.room * FAR);
			turning.playbackRate.setTargetAtTime(motor.pace, now, pick);
		},
		stop() {
			const now = context.currentTime;
			once(takes.off[0], knob, LOUD.off);
			[slide, rush].forEach(({ gain }) => glide(gain, now, 0, 0.04));
			// Whoever switches the sound off wants silence: the motor runs down, but at once and quickly.
			glide(turning.playbackRate, now, 0.08, 0.4);
			[spindle, room].forEach(({ gain }) => glide(gain, now, 0, 0.25));
		}
	};
}

/** The whole workshop as sound. It runs on any audio context, so a visit can also be recorded faster than it plays. */
export function mix(context: BaseAudioContext, effects: AudioBuffer): Mix {
	const born = context.currentTime;
	const workshop = space(context, effects);
	const { out, send, spot, once } = workshop;
	const cut = edge(context, workshop);
	const lathe = drive(context, workshop);
	const music = song(context, out);
	const desk = send(new GainNode(context), 0.06);
	const watch = cues();
	const pick = another();
	const places = { bite: cut.tool, free: cut.tool, chips: cut.tool, open: lathe.body, shut: lathe.body, paper: desk, print: desk, tear: desk, lamp: lathe.knob };

	const start = (name: keyof typeof places, take?: number, loud = 1) => {
		// The lamps have a switch of the same make as the machine.
		const set: readonly Take[] = name === 'lamp' ? [...takes.on, ...takes.off] : takes[name];
		// Nothing is ever quite the same twice, except a machine that prints in time with its paper.
		const pace = name === 'print' ? 1 : 0.97 + Math.random() * 0.06;
		once(set[take ?? pick(name, set.length)]!, places[name], LOUD[name] * loud * (0.85 + Math.random() * 0.3), pace);
	};

	/** Except a finished piece: it rings in tune, and falls in with the music. */
	const ring = (piece: number, { pose: { x, y }, busy = 0 }: Heard) => {
		const take = takes.ring[piece];
		// The click has to meet the shackle, whatever the music does.
		if (take) once(take, spot(x, y, 0.5), LOUD.ring, 1, busy > 0 ? 0 : music.beat());
	};

	const act = ({ name, take, loud }: Cue, moment: Heard) => (name === 'ring' ? ring(take!, moment) : start(name, take, loud));

	return {
		music: music.play,
		hear(moment, past) {
			if (context.currentTime === born) return;
			const near = past ? FAR : 1;
			cut.hear(moment, near);
			lathe.hear(moment, near);
			music.hear(moment.feed > 0.04);
			watch(context.currentTime, moment).forEach((cue) => act(cue, moment));
		},
		play: (name) => start(name),
		fade: (to) => glide(out.gain, context.currentTime, to, 0.06),
		stop() {
			cut.stop();
			lathe.stop();
			music.stop();
		}
	};
}
