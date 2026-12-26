import { ROLL, takes, type Take } from './takes.ts';

/** How far the sum may go before it is held back, and where that ends for good. */
const CEILING = { from: 0.6, to: 0.97, reach: 2 };

export interface Space {
	/** Everything passes through here on its way out. */
	out: GainNode;
	/** Lets a sound be heard directly, and `wet` of it by way of the walls. */
	send: <Node extends AudioNode>(node: Node, wet: number) => Node;
	/** A place in front of the visitor, counted like the screen: -1 to 1, right and up. Takes 6 ms to work out. */
	spot: (x: number, y: number, wet: number) => PannerNode;
	/** The same from left to right only, and at once. */
	side: (x: number, wet: number) => StereoPannerNode;
	/** Plays a recording round and round. */
	loop: (take: Take, to: AudioNode) => AudioBufferSourceNode;
	/** Plays a recording once. */
	once: (take: Take, to: AudioNode, loud: number, pace?: number, at?: number) => void;
}

/** Untouched up to `from`, then ever flatter. A compressor would do this better, but it holds everything up for 6 ms. */
export function ceiling(size = 4097): Float32Array<ArrayBuffer> {
	const { from, to, reach } = CEILING;
	const room = to - from;
	return Float32Array.from({ length: size }, (_, i) => {
		const value = ((i / (size - 1)) * 2 - 1) * reach;
		const over = Math.abs(value) - from;
		return over <= 0 ? value : Math.sign(value) * (from + room * Math.tanh(over / room));
	});
}

/** The workshop as a room to put sounds in. `effects` holds all recordings in one file, one behind the other. */
export function space(context: BaseAudioContext, effects: AudioBuffer): Space {
	const data = effects.getChannelData(0);
	// Safari hands the file back a moment late. The first recording starts with a jump, which tells by how much.
	const late = data.findIndex((value) => Math.abs(value) > 0.02) / effects.sampleRate - (takes.idle[0][0] - ROLL);

	const walls = context.createBuffer(2, Math.floor(takes.echo[0][1] * effects.sampleRate), effects.sampleRate);
	takes.echo.forEach(([start], side) => {
		const from = Math.round((late + start) * effects.sampleRate);
		walls.copyToChannel(data.slice(from, from + walls.length), side);
	});

	const out = new GainNode(context);
	out.connect(new GainNode(context, { gain: 1 / CEILING.reach }))
		.connect(new WaveShaperNode(context, { curve: ceiling() }))
		.connect(context.destination);
	const echo = new ConvolverNode(context, { buffer: walls });
	echo.connect(out);

	const send = <Node extends AudioNode>(node: Node, wet: number) => {
		node.connect(out);
		node.connect(new GainNode(context, { gain: wet })).connect(echo);
		return node;
	};

	return {
		out,
		send,
		spot: (x, y, wet) => send(new PannerNode(context, { panningModel: 'HRTF', positionX: x, positionY: y, positionZ: -1 }), wet),
		side: (x, wet) => send(new StereoPannerNode(context, { pan: x }), wet),
		loop([start, length], to) {
			const loopStart = late + start;
			const source = new AudioBufferSourceNode(context, { buffer: effects, loop: true, loopStart, loopEnd: loopStart + length });
			source.connect(to);
			source.start(context.currentTime, loopStart + Math.random() * length);
			return source;
		},
		once([start, length], to, loud, pace = 1, at = context.currentTime) {
			const source = new AudioBufferSourceNode(context, { buffer: effects, playbackRate: pace });
			source.connect(new GainNode(context, { gain: loud })).connect(to);
			source.start(at, late + start, length);
		}
	};
}
