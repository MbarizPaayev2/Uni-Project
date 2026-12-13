// ============================================================
// Film clock. The story itself runs 200 s. Three sequences are cut into it:
// the scouts' drive, the yellow tanker's attack, and the relief convoy with
// the water inspectors. While one of them plays, story time stands still, so
// nothing after it had to be re-timed.
// ============================================================

export const STORY_DURATION = 200;

interface Insert {
  /** Story second at which the sequence is cut in. */
  at: number;
  length: number;
}

const CONVOY: Insert = { at: 146.8, length: 9.2 };
const PLANE: Insert = { at: 167.4, length: 10.6 };
const RELIEF: Insert = { at: 179.8, length: 26.4 };
const INSERTS = [CONVOY, PLANE, RELIEF];

export const FILM_DURATION = STORY_DURATION + INSERTS.reduce((n, i) => n + i.length, 0);

export function filmToStory(film: number): number {
  let shift = 0;
  for (const i of INSERTS) {
    const start = i.at + shift;
    if (film < start) break;
    if (film < start + i.length) return i.at - 0.001;
    shift += i.length;
  }
  return film - shift;
}

/** Film second of a story moment (the first frame after a sequence cut in there). */
export function storyToFilm(story: number): number {
  return INSERTS.reduce((f, i) => (story >= i.at ? f + i.length : f), story);
}

const startOf = (i: Insert) => storyToFilm(i.at) - i.length;

/** Film seconds. */
export const CONVOY_CUT = startOf(CONVOY);
export const CONVOY_END = CONVOY_CUT + CONVOY.length;
export const PLANE_CUT = startOf(PLANE);
export const PLANE_END = PLANE_CUT + PLANE.length;
export const RELIEF_CUT = startOf(RELIEF);
export const RELIEF_END = RELIEF_CUT + RELIEF.length;

/** The helicopter flies home during the tanker's run, so its clock does not stop there. */
export function filmToHeli(film: number): number {
  return film < PLANE_CUT ? filmToStory(film) : film - CONVOY.length;
}
