// Inline in the sandboxed authoring preview, before any generated code runs.
export const PREVIEW_PROBE_SCRIPT = `(() => {
  // Keep browser APIs separate from global names declared by the generated program.
  const win = window;
  const doc = win.document;
  const { Node, NodeFilter } = win;
  const post = win.parent.postMessage.bind(win.parent);
  const getComputedStyle = win.getComputedStyle.bind(win);
  const setTimeout = win.setTimeout.bind(win);
  let hadError = false;
  function recordError(event) {
    if (event.error != null || (event.message && !event.message.startsWith('ResizeObserver loop'))) {
      hadError = true;
    }
  }
  function recordRejection(event) {
    const name = event.reason?.name;
    if (name !== 'NotAllowedError' && name !== 'AbortError') hadError = true;
  }
  function report(phase, result) {
    // The payload carries only boolean signals. Never send error text or content.
    post({ type: 'lun-preview-probe', v: 1, phase, ...result }, '*');
  }

  function onscreen(rect) {
    return rect.width * rect.height > 16 && rect.right > 0 && rect.bottom > 0
      && rect.left < win.innerWidth && rect.top < win.innerHeight;
  }

  function visible(element) {
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      if (style.display === 'none' || Number(style.opacity) === 0
        || style.contentVisibility === 'hidden') return false;
    }
    return getComputedStyle(element).visibility === 'visible';
  }

  function hasContent() {
    const body = doc.body;
    if (!body) return false;
    const walker = doc.createTreeWalker(body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.nodeType === Node.ELEMENT_NODE && node.matches('script, style, template, noscript')
          ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      },
    });
    let checked = 0;
    while (walker.nextNode()) {
      // A large document is inconclusive. Never flag it as blank based on a partial search.
      if (++checked > 400) return true;
      const node = walker.currentNode;
      if (node.nodeType === Node.TEXT_NODE) {
        if (!node.textContent.trim() || !visible(node.parentElement)) continue;
        const range = doc.createRange();
        range.selectNodeContents(node);
        if (onscreen(range.getBoundingClientRect())) return true;
        continue;
      }

      const rect = node.getBoundingClientRect();
      if (!onscreen(rect) || !visible(node)) continue;
      if (node.matches('img, svg, video, canvas, input:not([type="hidden"]), button, select, textarea, audio[controls]')) {
        return true;
      }
      const style = getComputedStyle(node);
      // Full-viewport solid backgrounds and borders alone are often just the page shell.
      const coversViewport = rect.width >= win.innerWidth * 0.95 && rect.height >= win.innerHeight * 0.95;
      if (style.backgroundImage !== 'none' || (!coversViewport
        && style.backgroundColor !== 'transparent' && style.backgroundColor !== 'rgba(0, 0, 0, 0)')) {
        return true;
      }
    }
    return false;
  }

  function finish(blank) {
    report('result', { blank, hadError });
    win.removeEventListener('error', recordError);
    win.removeEventListener('unhandledrejection', recordRejection);
  }

  win.addEventListener('error', recordError);
  win.addEventListener('unhandledrejection', recordRejection);
  report('ready');
  win.addEventListener('load', () => {
    setTimeout(() => {
      if (hasContent()) finish(false);
      else setTimeout(() => finish(!hasContent()), 4500);
    }, 1500);
  }, { once: true });
})();`;
