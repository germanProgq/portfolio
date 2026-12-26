/** The shader behind metal.ts. Lengths are millimetres on the part itself. */
export const vertexPars = /* glsl */ `
	attribute vec4 color;
	varying vec3 vSpot;
	centroid varying vec3 vFace;
	varying vec3 vPlace;
	varying vec2 vAtlas;
	centroid varying vec2 vMade;
	varying float vEdge;
	varying vec2 vSeed;
	varying mat3 vTurn;
`;

export const vertexMain = /* glsl */ `
	vSpot = position;
	vFace = normal;
	vAtlas = uv;
	vMade = color.rg;
	vEdge = color.r;
	vSeed = vec2(0.0);
	vTurn = normalMatrix;
	vec4 place = vec4(position, 1.0);
	#ifdef USE_INSTANCING
		place = instanceMatrix * place;
		vSeed = instanceMatrix[0].xz;
		vTurn = normalMatrix * mat3(instanceMatrix);
	#endif
	vPlace = (modelMatrix * place).xyz;
`;

export const pars = /* glsl */ `
	uniform sampler2D uAtlas;
	uniform sampler2D uGrind;
	uniform sampler2D uHands;
	uniform vec3 uBare;
	uniform float uWorn;
	uniform float uMarks;
	uniform float uSmear;
	uniform float uPaper;
	varying vec3 vSpot;
	centroid varying vec3 vFace;
	varying vec3 vPlace;
	varying vec2 vAtlas;
	centroid varying vec2 vMade;
	varying float vEdge;
	varying vec2 vSeed;
	varying mat3 vTurn;

	/** Side of the tiles. All of them fit a whole number of times into ROUND, one turn around the axis. */
	const float GRIND = 40.0;
	const float HANDS = 120.0;
	const float CLOUDS = 240.0;
	const float PEEL = 30.0;
	const float CAST = 240.0;
	const float ROUND = 480.0;
	/** Nothing round on the machine is thicker. The wall of the headstock begins behind it, and it is flat. */
	const float THICKEST = 113.0;
	const vec3 PRIMER = vec3(0.2, 0.19, 0.165);
	/** What the floor of the workshop sends back up, and what the white paper does in the last scene. */
	const vec3 FLOOR = vec3(0.022, 0.0225, 0.0215);
	const vec3 PAPER = vec3(0.42, 0.405, 0.38);
	/** A lamp mirrored in the wet chip tray, low behind the machine: where it is seen, its colour, and its size squared. */
	const vec3 GLEAM = vec3(0.66, -0.36, -0.66);
	const vec3 GLEAMS = vec3(3.0, 2.97, 2.85);
	const float WIDE = 0.004;

	/** The surface rolled out flat: x along the marks, y across them. */
	struct Lay {
		vec3 along;
		vec3 across;
		vec2 at;
	};

	Lay unroll(vec3 face) {
		Lay lay;
		vec3 size = abs(face);
		bool end = size.y > max(size.x, size.z);
		vec3 long_ = end ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
		lay.along = normalize(long_ - face * dot(long_, face));
		lay.across = cross(lay.along, face);
		lay.at = vec2(dot(vSpot, long_), end || size.x > size.z ? vSpot.z : vSpot.x);
		#ifdef RINGS
			float far = length(vSpot.xz) + 1e-4;
			vec3 out_ = vec3(vSpot.x, 0.0, vSpot.z) / far;
			// The angle jumps once around. A block of four pixels on the jump counts from the other side, all four or none, or it would blur.
			float turn = fract(atan(out_.z, out_.x) / PI2);
			float step_ = dFdx(turn);
			if (abs(step_) + abs(dFdy(turn)) + abs(dFdy(step_)) > 0.5) turn = fract(turn + 0.5) - 0.5;
			vec3 ring = vec3(-out_.z, 0.0, out_.x);
			if (abs(dot(face, ring)) < 0.5 && far < THICKEST) {
				lay.along = ring;
				lay.across = normalize(cross(ring, face));
				lay.at = vec2(turn * ROUND, far * dot(lay.across, out_) + vSpot.y * lay.across.y);
			}
		#endif
		return lay;
	}

	#ifdef BAR
		/** How far beside the middle of the bar a look goes past. The bar lies on the X axis of the room. */
		float beside(vec3 way) {
			return (vPlace.y * way.z - vPlace.z * way.y) * inversesqrt(max(dot(way.yz, way.yz), 1e-4));
		}

		/** The bar, 60 mm thick, in the reflection. xyz: which way its surface looks there. w: how much of it shows. smeared: the reflection half way out in the smear. */
		vec4 barSeen(vec3 way, vec3 smeared) {
			float a = max(dot(way.yz, way.yz), 1e-4);
			float b = dot(vPlace.yz, way.yz);
			float run = (-b - sqrt(max(b * b - a * (dot(vPlace.yz, vPlace.yz) - 900.0), 0.0))) / a;
			float past = beside(way);
			float blur = 0.6 + 0.12 * max(run, 0.0) + 2.0 * abs(beside(smeared) - past);
			float there = smoothstep(30.0 + blur, 30.0 - blur, abs(past)) * min(1.0, 30.0 / blur);
			return vec4(0.0, vPlace.yz + way.yz * run, step(0.0, -b) * smoothstep(-1.0, 1.0, run) * there);
		}
	#endif
`;

/** After three.js has worked out colour, roughness and normal: what really lies there. */
export const surface = /* glsl */ `
	Lay lay = unroll(normalize(vFace));
	vec3 baked = texture2D(uAtlas, vAtlas).rgb;
	vec2 seed = vSeed * vec2(37.1, 53.7);
	float raw = vMade.g;
	float hands = texture2D(uHands, (lay.at + seed) / HANDS).r - 0.36;
	#ifdef PLAIN
		float cloud = hands * 0.5;
	#else
		float cloud = texture2D(uHands, (lay.at.yx + seed) / CLOUDS + 0.37, 2.6).r - 0.36;
	#endif

	// An edge thinner than a pixel would turn into a string of dots, so it fades with the distance.
	float thick = smoothstep(2.0, 0.6, fwidth(vEdge));
	float edge = vMade.r * thick;
	float rub = edge * (0.95 + cloud * 4.0 + hands * 1.5) + baked.g * 0.8 + hands * 1.4 + cloud * 1.3;
	float worn = smoothstep(0.34, 0.86, rub) * uWorn * (1.0 - 0.75 * raw);
	float grime = clamp(baked.b * (0.75 + cloud * 2.0), 0.0, 1.0);
	vec3 across = normalize(vTurn * lay.across);
	// How much of the light is only a wide sheen: metal in use is scratched too finely to see.
	float haze = 0.22 + 0.2 * raw;

	#ifdef COAT
		// Fine orange peel on a casting that was never quite flat.
		vec2 slope = texture2D(uGrind, (lay.at + seed) / PEEL).rg * 2.0 - 1.0;
		slope += (texture2D(uGrind, lay.at / CAST).rg * 2.0 - 1.0) * 0.6;
		worn = smoothstep(0.74, 0.8, rub) * uWorn;
		diffuseColor.rgb = mix(diffuseColor.rgb, PRIMER, smoothstep(0.62, 0.66, rub) * uWorn);
		normal = normalize(normal - (across * slope.y + normalize(vTurn * lay.along) * slope.x) * uMarks);
		metalnessFactor = worn;
	#else
		vec2 marks = texture2D(uGrind, (lay.at + seed) / GRIND).rb * 2.0 - 1.0;
		normal = normalize(normal - across * marks.x * uMarks * (1.0 + raw));
		// The deep marks are dull. They show where the metal has nothing to mirror.
		haze += marks.y * uMarks * 2.0;
		metalnessFactor = mix(1.0, 0.55, grime * 0.7);
	#endif

	diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + cloud * 0.9), uBare, worn);
	diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.39, 0.35), raw * 0.8);
	diffuseColor.rgb *= mix(vec3(1.0), vec3(0.2, 0.16, 0.115), grime * 0.85);
	// A thin film of oil fills the marks and shines, thick dirt is dull.
	roughnessFactor = clamp(roughnessFactor + hands * 0.34 - worn * 0.05 + raw * 0.2 + grime * (grime - 0.55) * 0.5, 0.07, 0.9);
`;

/** The marks smear the room across them, so the surroundings are added up from several looks. The lamp goes the same way. */
export const gather = /* glsl */ `
	vec3 iblRadiance = vec3(0.0);
	{
		// The shadow in the corners is that of the room. The bar shines into them.
		float open = computeSpecularOcclusion(saturate(dot(normal, geometryViewDir)), baked.r, material.roughness);
		#ifdef BAR
			#define HAZE_OPEN open
		#else
			#define HAZE_OPEN 1.0
		#endif
		// In the directions of the room one look is one lookup.
		vec3 eye = transformDirectionByInverseViewMatrix(geometryViewDir, viewMatrix);
		vec3 up = transformDirectionByInverseViewMatrix(normal, viewMatrix);
		vec3 side = transformDirectionByInverseViewMatrix(across, viewMatrix) * uSmear;
		vec3 skin = transformDirectionByInverseViewMatrix(nonPerturbedNormal, viewMatrix);
		vec3 between = normalize(transformDirectionByInverseViewMatrix(directLight.direction, viewMatrix) + eye);
		vec3 mirrored = reflect(-eye, up);
		// The fewer the looks, the wider each of them: they have to meet, or a window would show several times.
		float alpha = length(vec2(pow2(material.roughness), uSmear / float(TAPS)));
		float mip = roughnessToMip(sqrt(alpha));
		float total = 0.0;
		float glint = 0.0;
		for (int i = 0; i < TAPS; i++) {
			float t = TAPS == 1 ? 0.0 : (float(i) + 0.5) / float(TAPS) * 2.0 - 1.0;
			vec3 facet = normalize(up + side * t);
			vec3 way = reflect(-eye, facet);
			float w = exp(-2.6 * t * t) * (smoothstep(-0.12, 0.08, dot(way, skin)) + 1e-3);
			iblRadiance += textureLod(envMap, envMapRotation * way, mip).rgb * w;
			glint += D_GGX(alpha, saturate(dot(facet, between))) * w;
			total += w;
		}
		iblRadiance /= total;
		vec3 smeared = reflect(-eye, normalize(up + side * 0.5));
		#ifndef COAT
			// The same smear for one small lamp, solved instead of looked up. On a turned face it opens into a fan.
			vec3 drag = smeared - mirrored;
			vec3 off = GLEAM - mirrored;
			float size = WIDE + 4.0 * pow4(material.roughness);
			float along = dot(off, drag) / size;
			float reach = 0.65 + dot(drag, drag) / size;
			iblRadiance += GLEAMS * (1.0 - uPaper) * WIDE / size * sqrt(0.65 / reach) * exp(along * along / reach - dot(off, off) / size);
		#endif
		#ifdef BAR
			vec4 bar = barSeen(mirrored, smeared);
			iblRadiance = mix(iblRadiance * open, textureLod(envMap, envMapRotation * bar.xyz, roughnessToMip(0.5)).rgb * vec3(0.17, 0.16, 0.145), bar.w);
		#endif
		iblRadiance *= envMapIntensity;
		vec3 below = mix(FLOOR, PAPER, uPaper) * smoothstep(0.5, -0.5, mirrored.y);
		// Of a thin edge only the wide sheen is left.
		vec3 wide = getIBLRadiance(geometryViewDir, normal, 0.7) + below * 0.5;
		iblRadiance = mix(iblRadiance + below * HAZE_OPEN, wide * HAZE_OPEN, mix(1.0, haze, thick));
		#ifndef COAT
			// Only the dirt on metal scatters light. For that little the wide sheen is near enough and saves a lookup.
			irradiance += PI * wide;
		#endif
		iblRadiance *= mix(0.6, 1.0, thick);
		float lit = saturate(dot(normal, directLight.direction)) * thick;
		reflectedLight.directSpecular = directLight.color * lit * glint / total
			* V_GGX_SmithCorrelated(alpha, lit, saturate(dot(normal, geometryViewDir)))
			* F_Schlick(material.specularColorBlended, material.specularF90, saturate(dot(eye, between)));
	}
`;

export const occlusion = /* glsl */ `
	float openness = baked.r;
	reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion(openness, material.diffuseContribution);
	#ifndef BAR
		reflectedLight.indirectSpecular *= computeMultiBounceOcclusion(
			computeSpecularOcclusion(saturate(dot(normal, geometryViewDir)), openness, material.roughness), material.specularColorBlended);
	#endif
	reflectedLight.directSpecular *= smoothstep(0.0, 0.25, openness);
`;
