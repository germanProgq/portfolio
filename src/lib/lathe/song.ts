import { fader, follow, glide } from './fader.ts';
import { BEAT, ROLL, ROUND } from './takes.ts';

/** How loud the two layers are, and what is left of both while the edge is at work. */
const LOUD = { calm: 1, lively: 0.75, below: 0.63 };
/** The recorded notes sound this long after each beat. */
const TOUCH = 0.026;

/** Two layers of one piece. The second opens up while metal is coming off. */
export function song(context: BaseAudioContext, out: AudioNode) {
	const both = fader(context, out, 1);
	const veil = new BiquadFilterNode(context, { type: 'lowpass', frequency: 500, Q: 0.5 });
	veil.connect(both);
	const [bed, work] = [fader(context, both), fader(context, veil)];
	let first: number | undefined;

	const round = (buffer: AudioBuffer, length: number, to: AudioNode, at: number) => {
		const source = new AudioBufferSourceNode(context, { buffer, loop: true, loopStart: ROLL, loopEnd: ROLL + length });
		source.connect(to);
		source.start(at, ROLL);
	};

	return {
		play(calm: AudioBuffer, lively: AudioBuffer) {
			const at = context.currentTime + 0.1;
			round(calm, ROUND.calm, bed, at);
			round(lively, ROUND.lively, work, at);
			bed.gain.setTargetAtTime(LOUD.calm, at, 1.2);
			first = at + TOUCH;
		},
		hear(busy: boolean) {
			const now = context.currentTime;
			follow(work.gain, now, busy ? LOUD.lively : 0, busy ? 0.9 : 4);
			follow(both.gain, now, busy ? LOUD.below : 1, busy ? 0.06 : 0.5, 1);
			veil.frequency.setTargetAtTime(busy ? 9000 : 500, now, busy ? 1.2 : 3);
		},
		/** The next thirty-second note, which is soon enough to be an answer. Now, while there is no music. */
		beat() {
			const now = context.currentTime;
			const step = BEAT / 8;
			return first === undefined ? now : first + Math.max(0, Math.ceil((now - first) / step)) * step;
		},
		stop: () => [bed, work].forEach(({ gain }) => glide(gain, context.currentTime, 0, 0.15))
	};
}
