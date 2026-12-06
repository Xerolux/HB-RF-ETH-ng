// Fill colour for the chosen accent when white sits on it: primary buttons,
// active navigation, the OTA chip. Light accents such as the default orange
// do not reach WCAG AA with white, so the accent is darkened just far enough.
// A little above the 4.5:1 WCAG AA threshold, so that rounding to whole
// channels holds.
const TARGET = 4.55
// Near-white accents end around 46%; the floor only guards the loop.
const MIN_SHARE = 40

const HEX = /^#[0-9a-f]{6}$/i
const channel = value => {
  value /= 255
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}
const contrastWithWhite = rgb => 1.05 / (0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]) + 0.05)

export const accentFillColor = (hex) => {
  if (!HEX.test(hex || '')) return hex
  const value = parseInt(hex.slice(1), 16)
  const base = [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]
  let share = 100
  while (share > MIN_SHARE && contrastWithWhite(base.map(part => Math.round(part * share / 100))) < TARGET) share -= 1
  return `#${base.map(part => Math.round(part * share / 100).toString(16).padStart(2, '0')).join('')}`
}
