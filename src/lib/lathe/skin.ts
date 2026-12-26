import { BALL, HOLE, KNURL, SLOTS, THREAD } from './finish.ts';
import { overhead } from './lamps.ts';
import { KERF, LENGTH, RAW, SAMPLES } from './profile.ts';
import { crust } from './raw.ts';

/** Rings of corners that close the free end, from its middle outwards, each 2 less its share of the radius. There are so many because a bowl sinks into it. */
const INNER = 0.1;
export const FREE = [2, 1.6, 1.3, 1 + INNER, 1];

/** Reads the profile texture by hand: many phones cannot filter 32-bit float textures. */
export const shared = /* glsl */ `
	uniform highp sampler2D uProfile;
	/** Where every ring of the mesh is. */
	uniform highp sampler2D uRings;
	uniform float uTurn;
	uniform float uEnd;
	uniform float uFrom;
	uniform float uFace;
	uniform float uThread;
	uniform vec2 uSlots;
	uniform vec2 uBowl;
	const float LAST = ${(SAMPLES - 1).toFixed(1)};
	const float LENGTH = ${LENGTH.toFixed(1)};
	const float TAU = 6.28318530718;

	vec4 profileAt(float s) {
		float f = clamp(s / LENGTH, 0.0, 1.0) * LAST;
		float i = floor(f);
		vec4 a = texelFetch(uProfile, ivec2(int(i), 0), 0);
		vec4 b = texelFetch(uProfile, ivec2(int(min(i + 1.0, LAST)), 0), 0);
		return vec4(mix(a.xy, b.xy, f - i), f - i < 0.5 ? a.z : b.z, mix(a.w, b.w, f - i));
	}

	/** Flat on top, flanks at 60 degrees, and a root as round as the tip that cuts it. It runs out where less than its full size was turned. */
	float threadCut(float s, float angle, float radius) {
		float aside = (fract((s - ${THREAD.from.toFixed(1)}) / ${THREAD.pitch.toFixed(1)} - angle / TAU) - 0.5) * ${THREAD.pitch.toFixed(1)};
		// Each groove is cut from the chuck outwards, and this one may still be to come.
		if (s - aside - ${(THREAD.pitch / 2).toFixed(1)} < uThread) return 0.0;
		float off = abs(aside);
		float high = off < ${(THREAD.root * 0.866).toFixed(3)} ? ${THREAD.root.toFixed(1)} - sqrt(${(THREAD.root ** 2).toFixed(2)} - off * off) : ${(THREAD.root / 2).toFixed(1)} + 1.732 * (off - ${(THREAD.root * 0.866).toFixed(3)});
		return min(0.0, ${(THREAD.radius - THREAD.depth).toFixed(1)} + high - radius);
	}

	/** As round as the ball of the mill, and one after the other: the next one only reaches up to where the mill is, once from the left and once from the right. */
	float slotCut(float s, float angle, float radius) {
		float share = angle * ${SLOTS.count.toFixed(1)} / TAU;
		float order = mod(-floor(share), ${SLOTS.count.toFixed(1)});
		if (order > uSlots.x) return 0.0;
		float off = (fract(share) - 0.5) * TAU / ${SLOTS.count.toFixed(1)} * radius;
		float ahead = order < uSlots.x ? 0.0 : max(0.0, mod(order, 2.0) < 0.5 ? s - uSlots.y : uSlots.y - s);
		return min(0.0, ${(SLOTS.radius - SLOTS.depth + BALL).toFixed(1)} - sqrt(max(0.0, ${(BALL ** 2).toFixed(1)} - off * off - ahead * ahead)) - radius);
	}

	float carved(float s, float angle, float finish, float radius) {
		if (finish > 4.5) return 0.0;
		if (finish > 3.5) return slotCut(s, angle, radius);
		if (finish > 2.5) return threadCut(s, angle, radius);
		return 0.0;
	}

	/** How far out one of the rings lies that close an end, as a share of its radius. For a bowl they move to its edge and into it. */
	float ringAt(float code, float radius) {
		return code > 1.0 && uBowl.x > 0.0 ? (2.0 - code) / ${(1 - INNER).toFixed(1)} * uBowl.y / radius : min(1.0, 2.0 - code);
	}

	/** The lip the saw rolled over where it came out of the raw end: on one side only, and too thin to spoil the round outline. */
	float burr(float s, float angle, float finish) {
		if (finish > 0.5 || s > 1.2 || uFace > 0.5) return 0.0;
		return 0.22 * smoothstep(-0.2, 0.75, sin(angle)) * pow(1.0 - s / 1.2, 2.0);
	}
`;

export const vertexPars = /* glsl */ `
	${shared}
	${overhead}
	centroid varying float vS;
	centroid varying float vPhi;
	centroid varying float vCap;
	centroid varying vec3 vRadial;
	centroid varying vec2 vAcross;
	centroid varying vec3 vAxis;
	centroid varying float vWall;
	varying float vMiddle;
	varying float vReach;
	centroid varying float vSunk;
	centroid varying float vLamp;

	/** The radius at a corner of the mesh: these always lie on a sample. */
	float radiusAt(float s) {
		return texelFetch(uProfile, ivec2(int(clamp(s / LENGTH, 0.0, 1.0) * LAST + 0.5), 0), 0).x;
	}
`;

/** Tessellation stays still while the pattern turns through it, so edges never shimmer. */
export const place = /* glsl */ `
	float s = texelFetch(uRings, ivec2(int(position.x), 0), 0).x;
	float phi = position.y * TAU;
	vec4 here = profileAt(s);
	float reach = max(0.0, here.x + carved(s, phi - uTurn, here.z, here.x) + burr(s, phi - uTurn, here.z)) * ringAt(position.z, here.x) * step(s, uEnd);
	vec3 outward = vec3(0.0, sin(phi), cos(phi));
`;

/** The sheet of paper behind the bar at the end of the page. It hides the shop from all that looks away from the eye, and lights the rest a little. */
export const sheet = /* glsl */ `
	uniform float uPaper;
	const vec3 PAPER = vec3(2.36, 2.34, 2.26);
	vec3 overPaper(vec3 light, vec3 tint, vec3 face, vec3 eye) {
		float away = smoothstep(-0.4, 0.6, -dot(reflect(-eye, face), eye));
		return mix(light, PAPER * tint, 0.9 * uPaper * away) + 0.14 * uPaper * PAPER * tint;
	}
`;

export const fragmentPars = /* glsl */ `
	${shared}
	centroid varying float vS;
	centroid varying float vPhi;
	centroid varying float vCap;
	centroid varying vec3 vRadial;
	centroid varying vec2 vAcross;
	centroid varying vec3 vAxis;
	/** Exactly 1 all over a wall at a step, or -1 if it faces the chuck. Next to it the value runs to 0, or past 1 where a pixel guesses beyond its triangle. */
	centroid varying float vWall;
	varying float vMiddle;
	varying float vReach;
	/** How far the free end is sunk in here, for the bowl. Around the bowl it is exactly 0. */
	centroid varying float vSunk;
	/** What the lamp over this cut gives, for one part of light from the workshop. */
	centroid varying float vLamp;
	uniform float uPixel;
	uniform sampler2D uSkin;
	uniform sampler2D uForm;
	uniform sampler2D uSawn;
	uniform vec4 uPaint[3];
	uniform float uSpread;
	uniform float uGrain;
	uniform float uCentre;
	uniform vec2 uAhead;
	uniform vec3 uFoot;
	uniform vec2 uKnurl;

	/** Millimetres the tool moves in one turn: the width of its finest marks. */
	const float FEED = 0.34;
	/** The outermost look, where the bell curve has all but ended. */
	const float WIDEST = 2.2;

	float hash(vec3 p) {
		p = fract(p * vec3(0.1031, 0.1030, 0.0973));
		p += dot(p, p.yxz + 33.33);
		return fract((p.x + p.y) * p.z);
	}

	float noise(vec3 p) {
		vec3 i = floor(p);
		vec3 f = fract(p);
		f = f * f * (3.0 - 2.0 * f);
		return mix(
			mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
			mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
			f.z
		);
	}

	/** Grain finer than a pixel turns into its average: drawn as it is, it would flicker like an old television. */
	float grain(vec3 p, float pixel) {
		return pixel > 0.5 ? 0.5 : mix(noise(p), 0.5, smoothstep(0.2, 0.5, pixel));
	}

	float bell(float x) {
		return exp(-0.5 * x * x);
	}

	${crust}

	/** Thread, slots or knurl. The knurl is only shaded, never displaced. */
	float relief(float s, float angle, float finish, float radius) {
		if (finish > 2.5) return carved(s, angle, finish, radius);
		float around = floor(TAU * radius / ${KNURL.toFixed(1)});
		float u = abs(fract(s / ${KNURL.toFixed(1)} + around * angle / TAU) - 0.5) * 2.0;
		float v = abs(fract(s / ${KNURL.toFixed(1)} - around * angle / TAU) - 0.5) * 2.0;
		return 0.62 * min(u, v) * (s < uKnurl.x ? 1.0 : uKnurl.y);
	}

	/** How deep a look goes into a cone that is \`radius\` wide at the face and gets \`lean\` narrower with every millimetre. It enters at \`spot\` and slips aside by \`slip\`. */
	float sink(vec2 spot, vec2 slip, float radius, float lean) {
		float room = radius * radius - dot(spot, spot);
		float share = dot(spot, slip) + lean * radius;
		return room / (share + sqrt(max(0.0, share * share + (dot(slip, slip) - lean * lean) * room)));
	}

	/** The hole for the live centre, seen into. Returns the way its side looks, and how much of the room that sees. A pixel is \`soft\` wide. */
	vec4 bored(vec2 spot, vec3 across, vec3 up, vec3 axis, vec3 eye, float soft) {
		vec2 slip = -vec2(dot(eye, across), dot(eye, up)) / max(0.05, dot(eye, axis));
		float deep = sink(spot, slip, ${HOLE.mouth.toFixed(1)}, 1.732);
		float mouth = smoothstep(soft, -soft, deep - ${((HOLE.mouth - HOLE.cone) / 1.155).toFixed(3)});
		vec2 hit = spot + slip * mix(sink(spot, slip, ${HOLE.cone.toFixed(1)}, 0.577), deep, mouth);
		float wide = length(hit);
		vec3 inwards = -(across * hit.x + up * hit.y) / max(wide, 1e-4);
		float dim = 0.03 + 0.6 * smoothstep(${(HOLE.bore - 0.1).toFixed(1)}, ${HOLE.cone.toFixed(1)}, wide) * smoothstep(-soft, soft, wide - ${HOLE.bore.toFixed(1)});
		return mix(vec4(axis * 0.5 + inwards * 0.866, dim), vec4(axis * 0.866 + inwards * 0.5, 0.8), mouth);
	}

	/** The bowl of the mill: part of a ball, with a flat floor. A look enters it at \`spot\` and slips aside by \`slip\` with every millimetre. Returns where it lands, and how deep. */
	vec3 landing(vec2 spot, vec2 slip) {
		float a = 1.0 + dot(slip, slip);
		float b = dot(spot, slip);
		float deep = min(uBowl.x, (sqrt(max(0.0, b * b + a * (uBowl.y * uBowl.y - dot(spot, spot)))) - b) / a);
		return vec3(spot + slip * deep, deep);
	}

	/** How much of a look gets out of the bowl over its rim, from \`dish\` and by \`way\`. The next look leaves \`apart\` higher or lower, and it fades that far, or a few looks would show as terraces. */
	float leaves(vec3 dish, vec3 axis, vec3 way, float apart) {
		float deep = -dot(dish, axis);
		float rise = dot(way, axis);
		float level = sqrt(max(1e-6, 1.0 - rise * rise));
		float aside = (dot(dish, way) + rise * deep) / level;
		float rim = sqrt(max(0.0, aside * aside + uBowl.y * uBowl.y - dot(dish, dish) + deep * deep)) - aside;
		return smoothstep(-apart, apart, (rise * rim - deep * level) / max(1e-4, length(vec2(rim, deep))));
	}

	/** The foot of what stands before a wall: its radius, and the gap between the two. */
	vec2 footOf(float facing) {
		vec2 foot = vec2(profileAt(vS - 4.0 * facing).x, 0.0);
		return profileAt(vS - 1.5 * facing).x < foot.x - 0.1 ? vec2(foot.x, ${KERF.toFixed(1)}) : foot;
	}

	/** How much of the room a wall still sees beside such a foot, or under it. */
	float beside(float radius, vec2 foot) {
		float near = radius - foot.x;
		float far = radius + foot.x;
		return 1.0 - 0.5 * (far / length(vec2(far, foot.y)) - near / length(vec2(near, foot.y + (near > 0.0 ? 6.0 : 0.01))));
	}

	/** Whether a look off a wall ends on that foot, 1, or gets past it, 0. It leaves outwards and around by \`way\`. */
	float meets(float radius, vec2 foot, vec2 way) {
		float past = way.x < 0.0 ? radius * abs(way.y) / length(way) : radius;
		return smoothstep(1.1, 0.85, past / foot.x) * smoothstep(40.0, 6.0, foot.y);
	}

	/** One of the places a pixel looks at. */
	struct Spot {
		vec3 face;
		/** Where the tool marks push the reflection. */
		float slide;
		float weight;
		/** How much of the room it sees. */
		float open;
	};

	${sheet}

	/** The lamp's glint is far thinner than a groove, so every spot also answers for the bend up to the next one. */
	vec3 glint(Spot spot, float rough, vec3 bend, vec3 marks, vec3 eye, IncidentLight lamp, PhysicalMaterial material) {
		vec3 between = normalize(lamp.direction + eye);
		vec3 side = normalize(cross(spot.face, marks));
		vec3 fore = cross(side, spot.face);
		float blunt = pow2(rough);
		float blunterX = sqrt(blunt * blunt + pow2(dot(bend, fore)));
		float blunterY = sqrt(blunt * blunt + pow2(dot(bend, side)));
		float off = pow2(dot(between, fore) / blunterX) + pow2(dot(between, side) / blunterY) + pow2(dot(between, spot.face));
		float lit = saturate(dot(spot.face, lamp.direction));
		return lamp.color * lit * RECIPROCAL_PI / (blunterX * blunterY * off * off)
			* V_GGX_SmithCorrelated(blunt, lit, saturate(dot(spot.face, eye)))
			* F_Schlick(material.specularColorBlended, material.specularF90, saturate(dot(eye, between)));
	}
`;

/** Where a pixel lands on the bar, how much of it the pixel covers, and what the metal is like there. */
export const surface = /* glsl */ `
	vec4 here = profileAt(vS);
	float inward = length(vAcross);
	vec3 axis = normalize(vAxis);
	vec3 outward = normalize(vRadial + 1e-5);
	vec3 around = cross(outward, axis);
	vec3 eye = normalize(vViewPosition);
	float soft = fwidth(here.x * inward);
	// Where on the end this is, as a share of its radius. In the bowl it is where the look lands, counted from the middle of its mouth.
	vec2 span = vAcross;
	vec3 dish = vec3(0.0);
	bool bowl = vCap > 0.5 && vSunk > 0.0;
	if (bowl) {
		vec2 way = vAcross / max(inward, 1e-4);
		vec3 sideways = outward * way.x - around * way.y;
		vec3 upwards = outward * way.y + around * way.x;
		vec2 slip = -vec2(dot(eye, sideways), dot(eye, upwards)) / max(0.05, dot(eye, axis));
		vec3 hit = landing(vAcross * here.x - slip * vSunk, slip);
		dish = sideways * hit.x + upwards * hit.y - axis * hit.z;
		outward = normalize(sideways * hit.x + upwards * hit.y + 1e-5);
		around = cross(outward, axis);
		span = hit.xy / here.x;
		inward = length(span);
	}
	// The first pass along the bar cleans its end as well, from the edge to the middle. Until then a sawn end stays raw,
	// and the face the last piece was cut from stays the wall it was: otherwise it would change its looks in one blink.
	float faced = vCap > 0.5 ? profileAt(8.0 * (1.0 - inward)).z : here.z;
	bool parted = vCap > 0.5 && uFace > 0.5 && faced < 0.5 && !bowl;
	bool cap = vCap > 0.5 && !parted;
	float finish = cap && uFace > 0.5 ? 1.0 : faced;
	bool worked = !cap && finish > 1.5 && finish < 4.5;
	bool deep = worked && finish > 2.5;
	float angle = (cap ? atan(span.y, span.x) : vPhi) - uTurn;
	// The turned face, and the way across its tool marks: along the bar, or outwards on its ends.
	vec3 front = cap ? axis * (vS < LENGTH * 0.5 ? 1.0 : -1.0) : outward;
	vec3 marks = cap ? outward : axis;
	float hollow = 1.0;
	float apart = here.x * inward;
	if (bowl) {
		float blur = vViewPosition.z * uPixel / max(0.12, dot(axis, eye));
		float floored = smoothstep(blur, -blur, apart - sqrt(max(0.0, uBowl.y * uBowl.y - uBowl.x * uBowl.x)));
		front = normalize(mix(normalize(-dish), axis, floored));
		marks = cross(front, around);
	}
	if (cap && uFace < 0.5 && vS < LENGTH * 0.5) {
		float bore = smoothstep(soft, -soft, apart - ${HOLE.mouth.toFixed(1)});
		if (bore > 0.0) {
			vec2 way = vAcross / max(inward, 1e-4);
			vec4 side = bored(vAcross * here.x, outward * way.x - around * way.y, outward * way.y + around * way.x, axis, eye, soft);
			if (bore > 0.5) finish = 1.0;
			front = normalize(mix(front, side.xyz, bore));
			marks = normalize(outward - front * dot(outward, front));
			hollow = mix(1.0, side.w, bore);
		}
		// Nothing gets into the seam around the point, and little next to it.
		hollow *= 1.0 - uCentre * (0.3 * exp((${HOLE.mouth.toFixed(1)} - max(apart, ${HOLE.mouth.toFixed(1)})) / 2.5) + 0.6 * smoothstep(${HOLE.mouth.toFixed(1)}, ${HOLE.cone.toFixed(1)}, apart));
	}

	// Where the face leans away from the eye, a pixel covers more of it, and what stands higher shifts sideways.
	// Past the edge of the bar only the walls of the slots still show, and nothing of this holds.
	float facing = max(deep ? 0.4 : 0.12, dot(front, eye));
	float lean = dot(marks, eye) / facing * smoothstep(0.0, 0.3, dot(front, eye));
	float stretch = sqrt(1.0 + lean * lean);
	float pixel = vViewPosition.z * uPixel;
	float wide = pixel / facing;
	float cover = pixel * stretch;

	// Where the tool has just been, a freshly faced wall steps up to the raw skin. It is a triangle or two wide, and the
	// profile turns raw somewhere within them, so the triangles have to say themselves that they are a wall.
	bool wall = parted || (!cap && abs(abs(vWall) - 1.0) < 0.001);
	vec3 flank = axis * (parted ? 1.0 : sign(vWall));
	// The skin is only where nothing has touched the bar.
	float raw = finish < 0.5 && !wall && (cap || here.x > ${(RAW - 0.05).toFixed(2)}) ? 1.0 : 0.0;
	float painted = step(4.5, finish);
	float fine = (1.0 - smoothstep(0.2, 0.5, cover / FEED)) * (1.0 - raw) * (1.0 - painted) * (bowl ? 0.5 : 1.0);
	vec2 bump = vec2(0.0);
	// Rings run around the wall, one behind the other: how far they lean, and the finest of them as its height and its phase,
	// with how much of that phase a pixel covers.
	float rings = 0.0;
	vec3 finest = vec3(0.0);
	vec2 foot = vec2(0.0);
	if (wall) {
		float ring = pixel * sqrt(1.0 + pow2(dot(front, eye) / max(0.15, abs(dot(axis, eye)))));
		float crisp = 1.0 - smoothstep(0.25, 0.6, ring / FEED);
		float coarse = grain(vec3(vReach * 1.7, 1.5, 7.5), ring * 1.7) - 0.5;
		float broad = grain(vec3(vReach * 0.6, 4.5, 2.5), ring * 0.6) - 0.5;
		float deep = grain(vec3(vReach * 1.1, 9.5, 4.5), ring * 1.1);
		rings = uGrain * (1.8 * coarse + 1.4 * broad);
		finest = vec3(uGrain * 1.5 * deep * crisp, vReach * TAU / FEED + 9.0 * coarse, ring * TAU / FEED);
		// The bar is steel, whatever colour the piece has that comes out of it. The tool leaves one ring brighter than the next.
		diffuseColor.rgb = vec3(0.63, 0.62, 0.595) * (1.0 + 0.9 * coarse + 0.5 * broad);
		roughnessFactor = 0.15;
		foot = parted ? uAhead : footOf(sign(vWall));
	}
	// Two sizes of scratches: the finer ones are gone from further away.
	float scratch = 0.6 * (grain(vec3(angle * 7.0, vS * 5.0, 3.0), wide * 2.5) + noise(vec3(angle * 5.0, vS * 1.6, 9.0))) - 0.1;
	if (!wall) roughnessFactor += scratch * 0.06;
	if (raw > 0.0) {
		// One pixel to the side and one up, laid down on the skin.
		vec3 level = normalize(axis - eye * dot(axis, eye) + 1e-5);
		vec3 upright = cross(eye, level);
		level -= eye * dot(level, front) / facing;
		upright -= eye * dot(upright, front) / facing;
		vec3 along = cap ? outward : -axis;
		vec2 across = pixel * vec2(dot(level, along), dot(level, around));
		vec2 down = pixel * vec2(dot(upright, along), dot(upright, around));
		Crust crust;
		if (cap) crust = sawn(inward, angle, across, down);
		else {
			crust = rolled(vS, angle, across, down);
			// Millimetres to a wall or to the parted end.
			float edge = min((1.0 - abs(vWall)) * 0.4, uFace > 0.5 ? vS : 0.4);
			if (edge < 0.4) chip(crust, edge, vS, angle, pixel);
		}
		diffuseColor.rgb = crust.color;
		metalnessFactor = crust.metal;
		roughnessFactor = crust.rough;
		bump = crust.lean;
	}
	if (finish > 4.5) {
		vec4 paint = uPaint[int(finish - 4.5)];
		diffuseColor.rgb = paint.rgb;
		metalnessFactor = 0.0;
		roughnessFactor = 0.22;
		totalEmissiveRadiance += paint.rgb * paint.a;
	}

	// How far a pixel looks to its sides, as a share of its own size: further where grooves get too fine for it.
	float sight = mix(0.45, 0.58, smoothstep(0.15, 0.35, cover));
	float reach = cover * sight;
	// Triangles thinner than a pixel must all look at its middle, or the mesh itself shows through as a weave.
	float middle = bowl ? uBowl.y * asin(min(1.0, apart / uBowl.y)) : cap ? apart : vS + clamp(vMiddle - vS, -0.7 * cover, 0.7 * cover);
	vec2 before = cap ? vec2(0.0) : profileAt(middle - reach).xy;
	vec2 after = cap ? vec2(0.0) : profileAt(middle + reach).xy;
	normal = wall ? flank : normalize(front + marks * (0.5 * (before.y + after.y) + bump.x) - around * bump.y);
	nonPerturbedNormal = front;
	float open = 0.0;
	float seen = 0.0;
`;

/**
 * A groove seen from afar is a few pixels wide, and the room turns over completely in each one. So a pixel adds up the
 * light from several spots, spread over exactly what it covers: a single spot would beat against the grooves.
 */
export const gather = /* glsl */ `
	vec3 iblRadiance = vec3(0.0);
	// three.js dulls a shine where the surface bends within a pixel. The wall is flat, only the way outwards turns quickly near its middle, and the bowl only bends like that against its rim.
	if (wall || bowl) material.roughness = roughnessFactor;
	{
		// Two ways to look aside, each along the bar and around it. The first is the finer one, so it follows what changes most.
		vec3 aside = (marks - front * lean) / stretch;
		vec3 turning = (around - front * dot(around, eye) / facing) / here.x * pixel * sight;
		// Up a steep shoulder a pixel covers less of the bar's length.
		float steep = max(1.0, abs(1.0 + lean * (after.x - before.x) / (2.0 * reach)));
		vec2 first = vec2(-reach / steep, dot(turning, aside));
		vec2 second = vec2(0.0, dot(turning, cross(eye, aside)));
		vec2 stride = max(0.5 * vec2(reach, length(turning)), 0.03 / vec2(1.0, here.x));
		if (deep && finish > 3.5) {
			first = vec2(0.0, 2.0 * stride.y);
			second = vec2(reach, 0.0);
			steep = 1.0;
		}
		float centre = profileAt(middle).x;
		float high = cap ? here.x : centre + carved(middle, angle, finish, centre);
		float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
		// A wall is flat and a bowl has the same rings everywhere, so there it would show as a weave.
		dither *= wall || bowl ? 0.0 : 0.9 * (1.0 - smoothstep(0.05, 0.4, abs(after.y - before.y)));
		// Tool marks smear the reflection. Smearing the way the surface already bends keeps the two from cancelling out.
		// On the raw bar the lines run along it, and the reflection is smeared around it.
		float rolls = cap ? 0.0 : 0.1 * raw;
		// On the sawn end they are straight lines that turn with it.
		bool sawnEnd = cap && raw > 0.5;
		vec3 rake = wall ? front : sawnEnd ? outward * sin(angle) + around * cos(angle) : marks;
		float smear = wall ? 1.0 : painted > 0.5 ? 0.02 : mix(cap ? 0.16 : uSpread * (1.0 - 0.45 * fine), cap ? 0.4 : 0.05, raw);
		smear *= after.y > before.y ? -1.0 : 1.0;
		// Added up the way the film will show it: otherwise one spot as bright as a lamp drowns out all the others. A face cut
		// square across the bar has the same fine marks everywhere, so there it is simply the sum, and that makes it bright.
		// The lamp over the cut dims all of it alike, so it is enough to say so here and at the end.
		float film = wall || sawnEnd ? 0.0 : vLamp;

		// The skin is too dull to need as many looks as the grooves.
		int looks = raw > 0.0 && !cap ? min(TAPS, 5) : TAPS;
		float room = wall ? sqrt(max(1e-4, beside(vReach, foot))) : 1.0;
		float met = 0.0;
		float total = 0.0;
		Spot last;
		Spot now;
		Spot next;
		for (int i = 0; i <= looks; i++) {
			if (i < looks) {
				float t = (float(i) + 0.5 + dither) / float(looks) * 2.0 - 1.0;
				float mixed = fract(float(i) * 0.618034 + 0.5) * 2.0 - 1.0;
				vec2 off = t * WIDEST * first;
				float w = 1.0;
				if (worked) {
					float y = mixed * WIDEST;
					off += y * second;
					w = bell(y);
				}
				float s = middle + off.x;
				vec4 at = cap ? vec4(here.x, 0.0, 1.0, hollow) : profileAt(s);
				vec2 climb = vec2(at.y + uGrain * fine * sin(s * TAU / FEED), 0.0);
				if (worked && at.z > 1.5 && at.z < 4.5) {
					float a = angle + off.y;
					climb += 0.5 / stride / vec2(1.0, at.x) * vec2(
						relief(s + stride.x, a, at.z, at.x) - relief(s - stride.x, a, at.z, at.x),
						relief(s, a + stride.y, at.z, at.x) - relief(s, a - stride.y, at.z, at.x)
					);
					float sunk = carved(s, a, at.z, at.x);
					at.x += sunk;
					// The flanks of the thread take the room away from its root.
					if (at.z > 2.5 && at.z < 3.5) at.w *= max(0.1, 1.0 + 0.6 * sunk / ${THREAD.depth.toFixed(1)});
				}
				w *= bell(t * WIDEST / steep - (at.x - high) * lean / reach) * max(0.0, 1.0 + climb.x * lean) + 1e-4;
				// The wall is drawn as a steep cone, but was cut square, and nothing stands before it.
				vec3 face = wall ? flank + front * (rings + finest.x * sin(finest.y + finest.z * mixed)) : front + marks * (climb.x + bump.x) - around * (climb.y + bump.y + t * rolls);
				// Seen at a slant, it mostly shows the ridges that lean towards the eye.
				if (wall) w = bell(t * WIDEST) * max(0.0, dot(eye, face + front * t * smear)) + 1e-4;
				next = Spot(normalize(face), t * smear, w, wall ? room : at.w);
			}
			if (i == 0) {
				last = now = next;
				continue;
			}
			vec3 bend = 0.4 * (next.face - last.face);
			if (wall) bend = 0.25 * (next.face - last.face + (next.slide - last.slide) * front);
			// Scale shines twice: a tight gloss, and a wide haze from all that is broken in it. Every other look sees the haze.
			float own = raw > 0.0 && (i & 1) == 0 ? min(1.0, material.roughness * 1.35 + 0.12) : material.roughness;
			float rough = min(1.0, sqrt(sqrt(pow4(own) + 0.12 * dot(bend, bend))));
			vec3 shine = normalize(now.face + rake * now.slide);
			if (wall) {
				vec3 way = reflect(-eye, shine);
				met += meets(vReach, foot, vec2(dot(way, front), dot(way, around))) * now.weight;
			}
			vec3 c = getIBLRadiance(eye, shine, rough) * now.open * now.open * material.specularColorBlended;
			if (bowl) {
				// What does not get out meets the metal again. It goes on from there, and takes the colour of the metal along.
				vec3 way = reflect(-eye, shine);
				float free = leaves(dish, axis, way, 4.0 * smear / float(looks));
				if (free < 1.0) c = mix(getIBLRadiance(-way, normalize(shine - 2.0 * dot(shine, way) * way), rough) * material.specularColorBlended * material.specularColorBlended, c, free);
			}
			c += glint(now, own, bend, rake, eye, directLight, material) * now.open;
			// A wall sees less of the sheet the deeper it goes, and the sheet lies on one side of its rings. Turned steel is bright enough to show the dark shop as well.
			if (uPaper > 0.0) c = mix(c, overPaper(c, material.specularColorBlended * (wall ? (0.32 + 0.8 * rings) * here.w : 1.0), now.face, eye), raw > 0.0 || wall ? 1.0 : 0.5);
			iblRadiance += c / (1.0 + film * max(c.r, max(c.g, c.b))) * now.weight;
			total += now.weight;
			open += now.open * now.weight;
			seen += now.open * now.open * now.weight;
			last = now;
			now = next;
		}
		open /= total;
		seen /= total;
		iblRadiance /= total;
		iblRadiance *= vLamp / ((1.0 - film * max(iblRadiance.r, max(iblRadiance.g, iblRadiance.b))) * material.specularColorBlended * seen);
		// Under a lamp of its own the metal is a little warmer.
		iblRadiance *= mix(vec3(1.0), vec3(1.09, 0.97, 0.87), saturate(0.25 * (vLamp - 1.0)));
		// Bare steel is grey. The warm light beside the camera would turn a flat face as yellow as straw.
		if (wall || sawnEnd) iblRadiance = mix(vec3(dot(iblRadiance, vec3(0.3, 0.59, 0.11))), iblRadiance, 0.2);
		// What stands on a wall shows in it, in its own colour.
		iblRadiance *= mix(vec3(1.0), parted ? uFoot : diffuse, met / total);
		// On the sheet, light that gets into a closed groove is thrown from wall to wall. Without it the groove would be a black hole.
		float closed = raw > 0.0 || wall ? 0.0 : uPaper * smoothstep(0.45, 0.2, open);
		seen = mix(seen, 0.2, closed);
		iblRadiance += 0.2 * closed * PAPER;
		irradiance += raw * PI * uPaper * PAPER * mix(0.75, 0.3, saturate(dot(normal, eye)));
	}
	reflectedLight.directSpecular = vec3(0.0);
`;
