export type StreamingPlatform = "twitch" | "kick" | "youtube" | "tiktok";

export const platformLabels: Record<StreamingPlatform, string> = {
  twitch: "Twitch",
  kick: "Kick",
  youtube: "YouTube",
  tiktok: "TikTok",
};

export interface LiveEmbedConfig {
  normalizedChannel: string;
  videoUrl: string | null;
  chatUrl: string | null;
  externalUrl: string | null;
  helpText: string | null;
}

export function normalizeChannelInput(
  platform: StreamingPlatform,
  input: string
): string {
  const value = input.trim();
  if (!value) {
    return "";
  }

  if (platform === "youtube") {
    return extractYouTubeVideoId(value) || value;
  }

  try {
    const url = new URL(value.includes("://") ? value : `https://${value}`);
    const parts = url.pathname.split("/").filter(Boolean);

    if (platform === "twitch" && url.hostname.includes("twitch.tv")) {
      return (parts[0] || "").toLowerCase();
    }
    if (platform === "kick" && url.hostname.includes("kick.com")) {
      return (parts[0] || "").toLowerCase();
    }
    if (platform === "tiktok" && url.hostname.includes("tiktok.com")) {
      return (parts[0] || "").replace(/^@/, "").toLowerCase();
    }
  } catch {
    return value.replace(/^@/, "").toLowerCase();
  }

  return value.replace(/^@/, "").toLowerCase();
}

export function getLiveEmbedConfig(
  platform: StreamingPlatform,
  input: string,
  browserHost: string
): LiveEmbedConfig {
  const normalizedChannel = normalizeChannelInput(platform, input);
  if (!normalizedChannel) {
    return {
      normalizedChannel: "",
      videoUrl: null,
      chatUrl: null,
      externalUrl: null,
      helpText: "Enter a channel or live URL to open monitoring.",
    };
  }

  if (platform === "twitch") {
    return {
      normalizedChannel,
      videoUrl: `https://player.twitch.tv/?channel=${encodeURIComponent(
        normalizedChannel
      )}&parent=${encodeURIComponent(browserHost)}&muted=true`,
      chatUrl: `https://www.twitch.tv/embed/${encodeURIComponent(
        normalizedChannel
      )}/chat?parent=${encodeURIComponent(browserHost)}`,
      externalUrl: `https://www.twitch.tv/${normalizedChannel}`,
      helpText: null,
    };
  }

  if (platform === "youtube") {
    const videoId = extractYouTubeVideoId(input) || normalizedChannel;
    const looksLikeVideoId = /^[A-Za-z0-9_-]{8,}$/.test(videoId);

    return {
      normalizedChannel: videoId,
      videoUrl: looksLikeVideoId
        ? `https://www.youtube.com/embed/${encodeURIComponent(videoId)}`
        : null,
      chatUrl: looksLikeVideoId
        ? `https://www.youtube.com/live_chat?v=${encodeURIComponent(
            videoId
          )}&embed_domain=${encodeURIComponent(browserHost)}`
        : null,
      externalUrl: looksLikeVideoId
        ? `https://www.youtube.com/watch?v=${videoId}`
        : null,
      helpText: looksLikeVideoId
        ? null
        : "YouTube live chat needs a live video URL or video ID.",
    };
  }

  if (platform === "kick") {
    return {
      normalizedChannel,
      videoUrl: `https://player.kick.com/${encodeURIComponent(
        normalizedChannel
      )}`,
      chatUrl: `https://kick.com/${encodeURIComponent(
        normalizedChannel
      )}/chatroom`,
      externalUrl: `https://kick.com/${normalizedChannel}`,
      helpText:
        "Kick embed availability depends on the channel and browser policy.",
    };
  }

  return {
    normalizedChannel,
    videoUrl: null,
    chatUrl: null,
    externalUrl: `https://www.tiktok.com/@${normalizedChannel}/live`,
    helpText:
      "TikTok does not provide a stable public live chat embed. Open the channel externally for chat.",
  };
}

function extractYouTubeVideoId(input: string): string | null {
  try {
    const url = new URL(input.includes("://") ? input : `https://${input}`);
    if (url.hostname.includes("youtu.be")) {
      return url.pathname.split("/").filter(Boolean)[0] || null;
    }
    if (url.hostname.includes("youtube.com")) {
      return (
        url.searchParams.get("v") ||
        url.pathname.split("/").filter(Boolean).at(-1) ||
        null
      );
    }
  } catch {
    return /^[A-Za-z0-9_-]{8,}$/.test(input.trim()) ? input.trim() : null;
  }

  return null;
}
