/**
 * Ground-burn state of the opening film, shared with ground cover (grass) so
 * it chars and disappears where the film's grass fire and wildfire scorch
 * have burned. Written every frame by CinematicEffects, reset when it unmounts.
 */
export const cinematicGroundBurn = {
  /** wildfire scorch footprint growth, 0..1 (same value as the scorch decal) */
  wildfireChar: 0,
  /** radius (m) of the burned ring around the ember landing spot */
  grassFireRadius: 0,
};
