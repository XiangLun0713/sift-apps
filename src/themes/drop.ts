/** Something that is dropped beside its place would open in place of Sift, so nothing happens there. */
export function holdDrops() {
  const hold = (e: DragEvent) => {
    const text = e.target instanceof Element && e.target.closest('input, textarea, [contenteditable]');
    if (!text || e.dataTransfer?.types.includes('Files')) e.preventDefault();
  };
  addEventListener('dragover', hold);
  addEventListener('drop', hold);
}
