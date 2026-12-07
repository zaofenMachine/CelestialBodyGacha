// Use a decoded PNG for the visible capture surface. The mobile Host can drop a live canvas
// from the album image even when the canvas is already fully painted on screen.
export async function captureVisibleCard(source: HTMLCanvasElement, capture: (target: HTMLElement) => Promise<unknown>) {
  const card = new Image();
  card.alt = '';
  const png = source.toDataURL('image/png');
  await new Promise<void>((resolve, reject) => {
    card.onload = () => resolve();
    card.onerror = () => reject(new Error('Could not load the share card PNG'));
    card.src = png;
  });
  if (typeof card.decode === 'function') await card.decode();
  card.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain';

  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#060913;overflow:hidden;';
  const target = document.createElement('div');
  target.style.cssText = 'position:absolute;box-sizing:content-box;padding:0 0 64px;background:#060913;overflow:hidden;';
  target.appendChild(card);
  overlay.appendChild(target);
  document.body.appendChild(overlay);

  const fit = () => {
    const viewport = window.visualViewport;
    const css = getComputedStyle(document.documentElement);
    const inset = (name: string) => parseFloat(css.getPropertyValue(name)) || 0;
    const left = (viewport?.offsetLeft ?? 0) + inset('--safe-area-left') + 8;
    const top = (viewport?.offsetTop ?? 0) + inset('--safe-area-top') + 8;
    const width = (viewport?.width ?? document.documentElement.clientWidth) - inset('--safe-area-left') - inset('--safe-area-right') - 16;
    const height = (viewport?.height ?? window.innerHeight) - inset('--safe-area-top') - inset('--safe-area-bottom') - 16;
    const scale = Math.min(1, width / card.naturalWidth, (height - 64) / card.naturalHeight);
    if (scale <= 0) throw new Error('Window too small for the card');
    const w = Math.floor(card.naturalWidth * scale), h = Math.floor(card.naturalHeight * scale);
    target.style.width = w + 'px';
    target.style.height = h + 'px';
    target.style.left = Math.floor(left + (width - w) / 2) + 'px';
    target.style.top = Math.floor(top + (height - h - 64) / 2) + 'px';
  };
  // update the rectangle during a rotation, including while the native request is queued.
  const observer = () => { try { fit(); } catch { /* the SDK will report an invalid rectangle */ } };
  try {
    fit();
    window.addEventListener('resize', observer);
    window.visualViewport?.addEventListener('resize', observer);
    window.visualViewport?.addEventListener('scroll', observer);
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    await capture(target);
  } finally {
    window.removeEventListener('resize', observer);
    window.visualViewport?.removeEventListener('resize', observer);
    window.visualViewport?.removeEventListener('scroll', observer);
    overlay.remove();
  }
}
