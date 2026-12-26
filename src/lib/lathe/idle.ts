/** Longest wait for a graphics card that does not answer, in milliseconds. */
const LONGEST = 1000;

/** Answers with the time at which the graphics card has nothing left to draw. The page goes on meanwhile: asking the card with `readPixels` would hold it up. */
export const idle = (gl: WebGL2RenderingContext) =>
	new Promise<number>((answer) => {
		const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
		const until = performance.now() + LONGEST;
		const { port1, port2 } = new MessageChannel();
		gl.flush();
		port1.onmessage = () => {
			if (mark && performance.now() < until && !gl.isContextLost() && gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED) return port2.postMessage(0);
			gl.deleteSync(mark);
			port1.close();
			answer(performance.now());
		};
		port2.postMessage(0);
	});

/** Lets the page answer a finger before the work goes on. */
export const breath = () => new Promise((done) => setTimeout(done));
