export function drawOverview(ctx, dpr, viewState, theme, layout, settings) {
  const { size, scale, offsetX, offsetY } = viewState;
  const { canvas, sourceOffset, sourceSize } = layout.getBitmap(
    settings.opacity,
    settings.circleSize
  );

  const gridSize = size * scale;
  const gridLeft = offsetX - gridSize / 2;
  const gridTop = offsetY - gridSize / 2;

  const left = Math.round(gridLeft * dpr);
  const top = Math.round(gridTop * dpr);
  const right = Math.round((gridLeft + gridSize) * dpr);
  const bottom = Math.round((gridTop + gridSize) * dpr);
  const drawWidth = Math.max(1, right - left);
  const drawHeight = Math.max(1, bottom - top);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    canvas,
    sourceOffset,
    sourceOffset,
    sourceSize,
    sourceSize,
    left,
    top,
    drawWidth,
    drawHeight
  );

  // The bitmap holds opacity only: tint it, then fill in the layers below.
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = theme.accent;
  ctx.fillRect(left, top, drawWidth, drawHeight);

  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = theme.surface;
  ctx.fillRect(left, top, drawWidth, drawHeight);
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  ctx.globalCompositeOperation = 'source-over';
}
