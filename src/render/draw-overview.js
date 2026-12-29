export function drawOverview(ctx, dpr, viewState, theme, layout, settings) {
  const { size, scale, offsetX, offsetY } = viewState;
  const bitmap = layout.getBitmap(
    theme.accentRgb,
    settings.opacity,
    settings.circleSize
  );

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  const gridSize = size * scale;
  const gridLeft = offsetX - gridSize / 2;
  const gridTop = offsetY - gridSize / 2;

  const left = Math.round(gridLeft * dpr);
  const top = Math.round(gridTop * dpr);
  const right = Math.round((gridLeft + gridSize) * dpr);
  const bottom = Math.round((gridTop + gridSize) * dpr);
  const drawWidth = Math.max(1, right - left);
  const drawHeight = Math.max(1, bottom - top);

  ctx.fillStyle = theme.surface;
  ctx.fillRect(left, top, drawWidth, drawHeight);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, left, top, drawWidth, drawHeight);
}
