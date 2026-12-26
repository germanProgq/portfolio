/**
 * A level that will be moved. Where it starts is put on its timeline, because Firefox forgets what a level was made with once
 * something is cancelled, and starts it at 1. For the same reason nothing may move it in the very instant it was made.
 */
export const fader = (context: BaseAudioContext, to: AudioNode, level = 0) => {
	const gain = new GainNode(context, { gain: level });
	gain.gain.setValueAtTime(level, context.currentTime);
	gain.connect(to);
	return gain;
};

/** Moves a level towards `to`, from wherever it is: 95 % of the way takes three times `slow` seconds. */
export const glide = (param: AudioParam, now: number, to: number, slow: number) => {
	param.cancelScheduledValues(now);
	param.setTargetAtTime(to, now, slow);
};

/** The page draws no more frames once the machine is out of sight. If the next one does not come, the level goes to `rest`. */
export const follow = (param: AudioParam, now: number, to: number, slow: number, rest = 0) => {
	glide(param, now, to, slow);
	param.setTargetAtTime(rest, now + 0.25, Math.max(slow, 0.3));
};

/** Seconds: how fast a sound comes in out of silence, and how fast it swells and sinks while it lasts. */
const IN = 0.0015;
const UP = 0.025;
const DOWN = 0.07;
/** The first frame with metal often shows only a sliver of the bite, so the next one may still jump. */
const YOUNG = 0.03;
/** How fast it goes: torn off in the middle of a cut, or when it was quieter than `FAINT` and dying away already. */
const OFF = 0.007;
const AWAY = 0.05;
const FAINT = 0.55;
/** A page that is busy draws no frames for a while. The picture stands still in the metal then, and the sound goes on for as long as this. */
const PATIENCE = 0.25;
/** A page that scrolls loses the metal for single frames. Its sound outlives the last bite by this. */
const HOLD = 0.045;

/**
 * Opens and closes the way for the sound of the edge. Call it on every frame; `loud` is 0 in the air. An edge that is `led` by
 * the visitor is heard as an average already: it has left the metal when it says so. Tells whether the sound begins only now.
 */
export function gate(param: AudioParam) {
	/** The last frame with metal: when it was, how loud, and how loud it and the one before were at most. */
	let last = { now: -1, loud: 0, strong: 0 };
	let open = false;
	/** When this sound began, and when everything will have died away. */
	let began = -1;
	let silent = -1;

	const close = (at: number, slow = last.strong < FAINT ? AWAY : OFF) => {
		param.setTargetAtTime(0, at, slow);
		silent = at + slow * 3;
	};

	return (now: number, loud: number, most = 1, led = false): boolean => {
		if (loud > 0 && now >= silent) began = now;
		const fresh = now - began < YOUNG;
		if (loud > 0) {
			glide(param, now, loud * most, fresh ? IN : led || loud > last.loud ? UP : DOWN);
			// The very last frame may have only half a bite, so it cannot tell alone.
			last = { now, loud, strong: Math.max(loud, last.loud) };
			close(now + PATIENCE);
		} else if (open) {
			param.cancelScheduledValues(now);
			if (led) close(now, OFF);
			else close(Math.max(now, last.now + HOLD));
		}
		open = loud > 0;
		return fresh;
	};
}
