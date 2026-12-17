export function initViewControls(root, view, onReset) {
  const resetButton = root.querySelector('[data-action="reset-view"]');

  function sync() {
    const { isDefault } = view.getState();
    resetButton.disabled = isDefault;
  }

  resetButton.addEventListener('click', () => {
    view.reset();
    onReset();
  });

  view.subscribe(sync);
  sync();
}
