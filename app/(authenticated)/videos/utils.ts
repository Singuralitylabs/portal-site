import { YOUTUBE_THUMBNAIL_HOSTNAME } from "@/app/constants/media";
import { formatDate, normalizeTimestamp } from "@/app/utils/date";
import type { VideoWithCategoryType } from "@/app/types";

export function getYouTubeVideoId(url: string): string | undefined {
  const match = url.match(
    /(?:https?:\/\/)?(?:www\.)?(?:m\.)?(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/
  );
  return match?.[1];
}

export function getVideoThumbnailUrl(
  video: Pick<VideoWithCategoryType, "thumbnail_path" | "url">
): string {
  if (video.thumbnail_path) {
    return video.thumbnail_path;
  }

  const videoId = getYouTubeVideoId(video.url);
  return videoId
    ? `https://${YOUTUBE_THUMBNAIL_HOSTNAME}/vi/${videoId}/hqdefault.jpg`
    : "/default_video_thumbnail.png";
}

export function normalizeVideoTimestamp(timestamp: string): string {
  return normalizeTimestamp(timestamp);
}

export function formatVideoUpdatedDate(timestamp: string): string {
  return formatDate(timestamp, "-");
}

export function formatVideoDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return "未設定";

  return `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, "0")}`;
}
