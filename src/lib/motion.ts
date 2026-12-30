/** True when the visitor's device is set to show less motion. */
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
