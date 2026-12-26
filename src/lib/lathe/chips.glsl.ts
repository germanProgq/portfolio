/** The shader behind chips.ts. Lengths are millimetres. */
export const vertexPars = /* glsl */ `
	attribute vec4 aStart;
	attribute vec4 aSpeed;
	attribute vec4 aAxis;
	attribute vec4 aShape;
	attribute vec4 aPose;
	attribute vec4 aMetal;
	uniform float uNow;
	uniform vec3 uDown;
	varying vec3 vMetal;
	varying float vHeat;
	/** Along the chip, across it from edge to edge, and 1 on the side that slid over the tool, -1 on the other. */
	varying vec3 vLie;
	varying vec3 vAlong;

	/** The middle line: a coil that gets tighter towards its older end. */
	vec3 coil(float q) {
		float a = q * aShape.y * 6.28318530718;
		return vec3(vec2(cos(a), sin(a)) * aShape.x * (1.0 - aMetal.w * q), q * abs(aShape.y) * aShape.w);
	}

	vec3 rotated(vec4 by, vec3 v) {
		return v + 2.0 * cross(by.xyz, cross(by.xyz, v) + by.w * v);
	}
`;

/** Bends the straight ribbon into its coil. Every chip turns around its own middle, and starts where its root sits on the tool. */
export const bend = /* glsl */ `
	float age = uNow - aStart.w;
	float q = position.x;
	vec3 at = coil(q);
	vec3 along = normalize(coil(q + 0.002) - coil(q - 0.002));
	vec3 outside = vec3(normalize(at.xy), 0.0);
	vec3 across = normalize(cross(along, outside));
	outside = cross(across, along);

	float far = abs(aShape.y) * 6.28318530718 * aShape.x;
	// A chip grows at its root, so its marks are counted from the other end.
	float mark = (1.0 - q) * far;
	float end = min(q, 1.0 - q);
	// It tore off at both ends, and one of its edges is ragged.
	float broad = 0.5 * aShape.z * mix(0.5, 1.0, smoothstep(0.0, 1.4, end * far));
	broad *= 1.0 - 0.07 * step(0.0, position.y) * (1.0 + sin(mark * 3.1 + aSpeed.w * 40.0) * sin(mark * 1.3));
	float thick = (0.08 + 0.15 * aShape.z) * step(1e-4, end);

	float turned = 0.5 * aAxis.w * age;
	vec4 tumble = vec4(aAxis.xyz * sin(turned), cos(turned));
	vec3 middle = vec3(0.0, 0.0, 0.5 * abs(aShape.y) * aShape.w);
	vec3 root = aStart.xyz + rotated(aPose, middle - coil(0.0));
	vec3 lies = at + across * position.y * broad + outside * position.z * 0.5 * thick;

	// The faces are hollow across, like a gutter.
	vec3 objectNormal = outside * normal.y + across * (normal.x + 0.32 * position.y * abs(normal.y));
	objectNormal = rotated(tumble, rotated(aPose, objectNormal));
	vAlong = normalMatrix * rotated(tumble, rotated(aPose, along));
	vLie = vec3(mark, position.y, normal.y);
	vMetal = aMetal.rgb;
	vHeat = aSpeed.w * mix(0.7, 1.0, smoothstep(0.0, 0.45, q)) * mix(0.85, 1.0, smoothstep(1.0, 0.7, q));
`;

export const fly = /* glsl */ `
	vec3 transformed = root + aSpeed.xyz * age * (1.0 - 0.12 * age) + uDown * 620.0 * age * age + rotated(tumble, rotated(aPose, lies - middle));
	transformed *= step(0.0, age) * step(age, LIFE);
`;

export const fragmentPars = /* glsl */ `
	varying vec3 vMetal;
	varying float vHeat;
	varying vec3 vLie;
	varying vec3 vAlong;

	/** The skins of oxide on hot steel, from bare over straw and brown to blue: how much of its light each one lets through. */
	vec3 temper(float h) {
		vec3 c = mix(vec3(1.0), vec3(1.0, 0.8, 0.46), smoothstep(0.08, 0.3, h));
		c = mix(c, vec3(0.6, 0.36, 0.19), smoothstep(0.28, 0.48, h));
		c = mix(c, vec3(0.26, 0.14, 0.21), smoothstep(0.46, 0.62, h));
		c = mix(c, vec3(0.09, 0.14, 0.33), smoothstep(0.58, 0.74, h));
		return mix(c, vec3(0.28, 0.43, 0.62), smoothstep(0.8, 1.0, h));
	}
`;

export const color = /* glsl */ `
	bool inner = vLie.z < -0.5;
	float uneven = sin(vLie.x * 0.9 + 2.0 * vLie.y) * 0.05 - 0.12 * vLie.y * vLie.y;
	// Inside the curl a chip mostly mirrors itself.
	diffuseColor.rgb = vMetal * temper(vHeat * (1.0 + 2.0 * uneven)) * (inner ? 0.6 : 1.0);
`;

/** The side that slid over the tool is polished. On the other one the metal has piled up in fine ridges. */
export const grain = /* glsl */ `
	float fine = 1.0 - smoothstep(0.1, 0.3, fwidth(vLie.x) / RIDGE);
	float ridges = sin(vLie.x * 6.28318530718 / RIDGE + 2.5 * sin(vLie.x * 1.7) + 1.2 * vLie.y);
	if (inner) normal = normalize(normal + normalize(vAlong) * 0.38 * fine * ridges);
	else normal = normalize(normal + cross(normalize(vAlong), normal) * 0.05 * sin(vLie.y * 23.0 + 3.0 * sin(vLie.y * 7.0)));
`;
