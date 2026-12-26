import type { Heard } from './ahead.ts';
import { fetched } from './files.ts';
import { mix, type Mix } from './mix.ts';

export interface Sound {
	/** Call on every frame with what will be on stage in `lead()` seconds, and whether only the sheet of paper is left to see. */
	hear: (moment: Heard, past: boolean) => void;
	/** How many seconds a sound that starts now comes later to the ear than this frame to the eye. */
	lead: () => number;
	/** A single sound that has nothing to do with the lathe. */
	play: Mix['play'];
	stop: () => void;
}

/** Milliseconds: the spindle runs down and its echo dies away, and a hidden tab fades out. */
const RUNDOWN = 2000;
const FADE = 300;
/** Seconds a frame needs to get from here to the eye: two refreshes of most screens, and a little, because a sound may be late but never early. */
const SCREEN = 0.04;
/** Wireless headphones are 0.15 to 0.2 s late. Whoever claims more is not believed. */
const LATEST = 0.25;

/** Unpacked once. A few quick taps on the switch would otherwise fill the memory of a phone. */
const unpacked = new Map<string, AudioBuffer>();

/** Starts the workshop, and only then downloads its sounds. Must be called from a click. */
export function lathe(failed: () => void): Sound {
	// Or an iPhone with its ring switch off stays silent. Set before the context is made; only Safari has it.
	const { audioSession } = navigator as { audioSession?: { type: string } };
	if (audioSession) audioSession.type = 'playback';
	// The rate of nearly every sound card, so nothing has to be converted on its way out, and no machine needs more memory than another.
	const context = new AudioContext({ sampleRate: 48000 });
	void context.resume();
	// Firefox and Safari learn how ears hear directions only when first asked, and until then, up to half a second, let nothing
	// through that has a place in the room. Asked at the click, they are ready when the sounds are here.
	const ears = new PannerNode(context, { panningModel: 'HRTF' });
	let playing: Mix | undefined;
	let over = false;
	let nap: ReturnType<typeof setTimeout> | undefined;

	const load = async (name: 'effects' | 'calm' | 'lively') => {
		const known = unpacked.get(name);
		if (known) return known;
		const sound = await context.decodeAudioData(await (await fetched(`${name}.mp3`)).arrayBuffer());
		unpacked.set(name, sound);
		return sound;
	};

	const begin = async () => {
		const machine = async () => {
			const effects = await load('effects');
			if (!over) playing = mix(context, effects);
			ears.disconnect();
		};
		try {
			// The machine starts as soon as it can. The music is the bigger download, and comes in when it is there.
			const [calm, lively] = await Promise.all([load('calm'), load('lively'), machine()]);
			if (!over) playing?.music(calm, lively);
		} catch (error) {
			if (over) return;
			console.error('The sound of the workshop could not be loaded.', error);
			failed();
		}
	};
	void begin();

	const rest = () => {
		clearTimeout(nap);
		if (document.hidden) {
			playing?.fade(0);
			nap = setTimeout(() => void context.suspend(), FADE);
		} else void context.resume().then(() => playing?.fade(1));
	};
	document.addEventListener('visibilitychange', rest);

	return {
		hear: (moment, past) => playing?.hear(moment, past),
		// Asked anew on every frame, because it changes when somebody puts their headphones on.
		lead: () => Math.min(LATEST, Math.max(0, context.baseLatency + (context.outputLatency || 0) - SCREEN)),
		play: (name) => playing?.play(name),
		stop() {
			over = true;
			clearTimeout(nap);
			document.removeEventListener('visibilitychange', rest);
			playing?.stop();
			setTimeout(() => void context.close(), playing ? RUNDOWN : 0);
		}
	};
}
