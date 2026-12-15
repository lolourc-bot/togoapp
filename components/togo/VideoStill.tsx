/** First frame of an uploaded video, used as its thumbnail (YouTube videos use YouTube's own image). */
export function VideoStill({ url }: { url: string }) {
  return (
    <video
      src={`${url}#t=0.5`}
      muted
      playsInline
      preload="metadata"
      aria-hidden="true"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none" }}
    />
  );
}
