// The original preview may be scrolled or clipped. Present a separate 720×960 copy whose
// complete capture rectangle (including the host watermark) is visible for the entire SDK call.
export async function captureVisibleCard(source: HTMLCanvasElement, capture: (target: HTMLElement) => Promise<unknown>) {
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#060913;overflow:hidden;';
  const target = document.createElement('div');
  target.style.cssText = 'position:absolute;box-sizing:content-box;padding:0 0 64px;background:#060913;overflow:hidden;';
  const card = document.createElement('canvas');
  card.width = source.width;
  card.height = source.height;
  card.style.cssText = 'display:block;width:100%;height:100%';
  const ctx = card.getContext('2d');
  if (!ctx) throw new Error('Card image unavailable');
  ctx.drawImage(source, 0, 0);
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
    const scale = Math.min(1, width / source.width, (height - 64) / source.height);
    if (scale <= 0) throw new Error('Window too small for the card');
    const w = Math.floor(source.width * scale), h = Math.floor(source.height * scale);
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
