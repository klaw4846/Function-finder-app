import { SocialLinks, SocialPlatform } from '../types';

/** `color` is left out for black-and-white brands, which use the theme's text color instead. */
type PlatformInfo = { label: string; color?: string; profileUrl: (username: string) => string };

export const socialPlatforms: Record<SocialPlatform, PlatformInfo> = {
  instagram: { label: 'Instagram', color: '#c13584', profileUrl: (u) => `https://www.instagram.com/${u}` },
  tiktok: { label: 'TikTok', profileUrl: (u) => `https://www.tiktok.com/@${u}` },
  x: { label: 'X', profileUrl: (u) => `https://x.com/${u}` },
  facebook: { label: 'Facebook', color: '#1877f2', profileUrl: (u) => `https://www.facebook.com/${u}` },
  snapchat: { label: 'Snapchat', color: '#d4a600', profileUrl: (u) => `https://www.snapchat.com/add/${u}` },
};

export const socialPlatformOrder = Object.keys(socialPlatforms) as SocialPlatform[];

/**
 * Turns whatever the user typed ("@name", "name", or a pasted profile link)
 * into a bare username. Returns "" if nothing usable is left.
 */
export function normalizeUsername(input: string): string {
  let value = input.trim();
  const link = value.match(/^(?:https?:\/\/)?(?:www\.|m\.)?[a-z]+\.(?:com|net)\/(?:add\/)?(.+)$/i);
  if (link) value = link[1];
  value = value.split(/[/?#]/)[0].replace(/^@/, '');
  return /^[\w.\-]{1,60}$/.test(value) ? value : '';
}

/** Social links that have a username, in display order. */
export function filledLinks(links: SocialLinks | undefined): { platform: SocialPlatform; username: string }[] {
  return socialPlatformOrder.flatMap((platform) => {
    const username = links?.[platform];
    return username ? [{ platform, username }] : [];
  });
}
