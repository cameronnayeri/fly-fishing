// Flies (SPEC 6, 7). Graybox has one recipe.

export type FlyFamily = 'dry' | 'nymph' | 'streamer';

export interface FlyPattern {
  key: string;
  name: string;
  family: FlyFamily;
}

export const FLIES: Record<string, FlyPattern> = {
  woolly: { key: 'woolly', name: 'Woolly Bugger', family: 'streamer' },
  // Anything tied at the sandbox bench. Its name comes from the fly itself.
  custom: { key: 'custom', name: 'Your fly', family: 'streamer' },
};
