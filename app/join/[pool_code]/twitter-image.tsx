import Image from './opengraph-image'

// The same picture for X / Twitter cards. Without this file the root layout's twitter.images (the
// SportPool logo) would win, because Twitter falls back to its own images before Open Graph's.
export const alt = 'An invitation to a pool on SportPool'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const revalidate = 600

export default Image
