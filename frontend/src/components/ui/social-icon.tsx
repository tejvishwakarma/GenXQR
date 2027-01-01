/**
 * SocialIcon — renders a brand-coloured square tile with the platform's
 * official SVG logo (via simple-icons) for 30+ social networks.
 *
 * Website / unknown platforms fall back to a globe outline icon.
 */
import {
  siX, siYoutube, siTiktok, siSnapchat,
  siPinterest, siGithub, siSpotify, siDiscord, siTwitch, siReddit,
  siWhatsapp, siTelegram, siBehance, siDribbble, siVimeo, siSoundcloud,
  siMedium, siSubstack, siPatreon, siThreads, siBluesky, siMastodon,
  siLine, siViber, siSignal, siSinaweibo, siKakaotalk,
} from "simple-icons"
import { BrandTile, OWN_BRANDS, type Brand } from "./brand-tile"

const PLATFORM_MAP: Record<string, Brand> = {
  ...OWN_BRANDS,
  twitter:    { si: siX,          bg: "#000000", fg: "#fff" },
  youtube:    { si: siYoutube,    bg: "#FF0000", fg: "#fff" },
  tiktok:     { si: siTiktok,     bg: "#010101", fg: "#fff" },
  whatsapp:   { si: siWhatsapp,   bg: "#25D366", fg: "#fff" },
  telegram:   { si: siTelegram,   bg: "#26A5E4", fg: "#fff" },
  github:     { si: siGithub,     bg: "#333333", fg: "#fff" },
  spotify:    { si: siSpotify,    bg: "#1DB954", fg: "#fff" },
  discord:    { si: siDiscord,    bg: "#5865F2", fg: "#fff" },
  twitch:     { si: siTwitch,     bg: "#9146FF", fg: "#fff" },
  reddit:     { si: siReddit,     bg: "#FF4500", fg: "#fff" },
  pinterest:  { si: siPinterest,  bg: "#BD081C", fg: "#fff" },
  snapchat:   { si: siSnapchat,   bg: "#FFFC00", fg: "#000" },
  behance:    { si: siBehance,    bg: "#1769FF", fg: "#fff" },
  dribbble:   { si: siDribbble,   bg: "#EA4C89", fg: "#fff" },
  vimeo:      { si: siVimeo,      bg: "#1AB7EA", fg: "#fff" },
  soundcloud: { si: siSoundcloud, bg: "#FF5500", fg: "#fff" },
  medium:     { si: siMedium,     bg: "#000000", fg: "#fff" },
  substack:   { si: siSubstack,   bg: "#FF6719", fg: "#fff" },
  patreon:    { si: siPatreon,    bg: "#FF424D", fg: "#fff" },
  threads:    { si: siThreads,    bg: "#000000", fg: "#fff" },
  bluesky:    { si: siBluesky,    bg: "#0085FF", fg: "#fff" },
  mastodon:   { si: siMastodon,   bg: "#6364FF", fg: "#fff" },
  line:       { si: siLine,       bg: "#00B900", fg: "#fff" },
  viber:      { si: siViber,      bg: "#7360F2", fg: "#fff" },
  signal:     { si: siSignal,     bg: "#2592E9", fg: "#fff" },
  weibo:      { si: siSinaweibo,  bg: "#E6162D", fg: "#fff" },
  kakao:      { si: siKakaotalk,  bg: "#FAE100", fg: "#000" },
  // "website" intentionally omitted → falls through to globe fallback
}

export function SocialIcon({ platform, size }: { platform: string; size?: number }) {
  return <BrandTile brand={PLATFORM_MAP[platform]} size={size} />
}
