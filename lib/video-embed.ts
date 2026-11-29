/** Converte URLs de YouTube / Shorts / Vimeo / Bunny.net em URL de embed. Sem "server-only": usado no cliente e no servidor. */
export type VideoEmbed = { src: string; isShort: boolean; provider: "youtube" | "vimeo" | "bunny" | "other" };

const YT_ID = /^[\w-]{6,15}$/;

export function parseVideoUrl(raw: string): VideoEmbed | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^(www\.|m\.)/, "");
  const yt = (id: string | null | undefined, isShort: boolean): VideoEmbed | null =>
    id && YT_ID.test(id) ? { src: `https://www.youtube.com/embed/${id}?rel=0&modestbranding=1`, isShort, provider: "youtube" } : null;

  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const shorts = u.pathname.match(/^\/shorts\/([^/?]+)/);
    if (shorts) return yt(shorts[1], true);
    const embed = u.pathname.match(/^\/embed\/([^/?]+)/);
    if (embed) return yt(embed[1], false);
    if (u.pathname === "/watch") return yt(u.searchParams.get("v"), false);
    return null;
  }
  if (host === "youtu.be") return yt(u.pathname.slice(1).split("/")[0], false);
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = u.pathname.match(/(?:^|\/)(\d+)(?:\/|$)/);
    return m ? { src: `https://player.vimeo.com/video/${m[1]}`, isShort: false, provider: "vimeo" } : null;
  }
  if (host === "iframe.mediadelivery.net") {
    return /^\/embed\/[^/]+\/[^/]+/.test(u.pathname) ? { src: u.toString(), isShort: false, provider: "bunny" } : null;
  }
  return { src: u.toString(), isShort: false, provider: "other" };
}
