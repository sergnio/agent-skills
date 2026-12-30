export const FPS = 30;
export const even = (n) => Math.round(n / 2) * 2;
export const cropOf = ({ width, height, x, y }) => `crop=${even(width)}:${even(height)}:${even(x)}:${even(y)}`;

/** Fits any caption panel into one fixed area, so runs with different panel sizes can be composed. */
const fitCaption = (width) => {
  const height = even(width / 4);
  return `scale=${width}:${height}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${width}:${height}:-1:-1:black,setsar=1`;
};

/** Builds the ffmpeg filter graph that stacks title, browser window, step strip, and caption panel. */
export function videoGraph({ window, captionPanel, outWidth, steps, duration, firstLabel }) {
  const labelCount = 3 + steps.length;
  const [title, idle, captionTitle, ...stepLabels] = Array.from({ length: labelCount }, (_, i) => `[${firstLabel + i}:v]`);
  const stepOverlays = steps.map(({ t }, i) => {
    const end = steps[i + 1]?.t ?? duration;
    return `${i ? `[k${i - 1}]` : idle}${stepLabels[i]}overlay=enable='between(t,${t},${end})'[k${i}]`;
  });
  const strip = steps.length ? `[k${steps.length - 1}]` : idle;
  return [
    `[0:v]fps=${FPS},split[w][c]`,
    `[w]${cropOf(window)},scale=${outWidth}:-2,setsar=1[win]`,
    `[c]${cropOf(captionPanel)},${fitCaption(outWidth)}[cap]`,
    ...stepOverlays,
    `${title}[win]${strip}${captionTitle}[cap]vstack=5,format=yuv420p[out]`,
  ].join(';');
}
