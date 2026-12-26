/** What the whole page needs to know. Everything that changes on every frame is written straight to the elements instead. */
export const page = $state({
	/** The stop being shown, counted through `stops`, and the one before it. */
	stop: 0,
	from: 0,
	/** The picture is still on its way to this stop, and the words wait for it. */
	riding: false,
	/** The 3D scene has drawn its first frame. */
	ready: false,
	sound: false,
	/** What the visitor wants to see cut with, on the finished shaft. It ends with that stop. */
	tool: '',
	/** The header sits on paper instead of in the workshop. */
	paper: false,
	/** How far down the screen the words of this stop begin, in pixels. */
	floor: 0,
	/** The 3D scene has scrolled away, only the drawing sheet is left. */
	past: false
});
