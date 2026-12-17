export function drawOverview(ctx, dpr, viewState, theme, layout) {
  const { size, width, height, scale, offsetX, offsetY } = viewState;
  const bitmap = layout.getBitmap();

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  const gridSize = size * scale;
  const gridLeft = offsetX - gridSize / 2;
  const gridTop = offsetY - gridSize / 2;

  ctx.fillStyle = theme.surface;
  ctx.fillRect(gridLeft, gridTop, gridSize, gridSize);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, gridLeft, gridTop, gridSize, gridSize);
}
