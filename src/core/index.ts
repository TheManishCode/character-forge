/**
 * Public surface of the library.
 *
 * A character is a plain object of parameters. Build one with buildCharacter,
 * drive it with an AnimationMixer using the clips it returns, and export it
 * with exportGLB. The base is swappable through BaseProvider (see adapter.ts)
 * without the customiser changing.
 */

export * from './params';
export * from './sdf';
export * from './anatomy';
export * from './head';
export * from './limbs';
export * from './skeleton';
export * from './garments';
export * from './hair';
export * from './materials';
export * from './animations';
export * from './character';
export * from './export';
export * from './adapter';
export * from './cc0Head';
