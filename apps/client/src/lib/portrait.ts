/** One character's select-screen portrait: an image URL rendered from the in-game art. */
export type Portrait = {
  readonly url: string;
  /** Sprite art: scale it up with nearest-neighbour so pixels stay crisp. */
  readonly isPixelArt: boolean;
};
