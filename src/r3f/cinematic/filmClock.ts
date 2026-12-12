// ============================================================
// Film clock. The story itself runs 200 s; the yellow tanker's attack is cut
// in between the helicopter and the hose crew. While it plays, story time
// stands still, so nothing after it had to be re-timed.
// ============================================================

/** Story second at which the tanker sequence is inserted. */
export const PLANE_CUT = 167.4;
export const PLANE_LENGTH = 10.6;
export const PLANE_END = PLANE_CUT + PLANE_LENGTH;
export const STORY_DURATION = 200;
export const FILM_DURATION = STORY_DURATION + PLANE_LENGTH;

export function filmToStory(film: number): number {
  if (film < PLANE_CUT) return film;
  if (film < PLANE_END) return PLANE_CUT - 0.001;
  return film - PLANE_LENGTH;
}
