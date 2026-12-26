const short = /^([а-яё]{1,2}|для|без|при|под|над|про|или) $/iu;

/**
 * Russian print leaves no word of one or two letters at the end of a line, and starts none with a dash. Firefox breaks lines inside
 * C++, unless something invisible holds it together. Search engines read the description, so that stays without it.
 */
export const bind = <T>(words: T): T =>
	JSON.parse(JSON.stringify(words), (key, text) => {
		if (typeof text !== 'string') return text;
		const bound = text.replace(/[а-яё]+ /giu, (word) => (short.test(word) ? word.replace(' ', '\u00a0') : word)).replaceAll(' —', '\u00a0—');
		return key === 'description' ? bound : bound.replaceAll('C++', 'C+\u2060+');
	});
