// dependszu.vhs — what makes the glass liquid: the player bends the page behind its edges, and a light follows your pointer over it.
// bending needs chrome or edge on a computer. everywhere else glass.css blurs instead
'use strict';
(() => {
  const NS = 'http://www.w3.org/2000/svg', deckEl = $('#deck');
  deckEl.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = deckEl.getBoundingClientRect(); deckEl.style.setProperty('--lx', e.clientX - r.left + 'px'); deckEl.style.setProperty('--ly', e.clientY - r.top + 'px'); deckEl.classList.add('lit'); });
  deckEl.addEventListener('pointerleave', () => deckEl.classList.remove('lit'));

  const calm = matchMedia('(prefers-reduced-transparency: reduce), (prefers-contrast: more)').matches;
  if (TOUCH || calm || !window.chrome || !CSS.supports('backdrop-filter', 'url(#a)')) return;
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', 0); svg.setAttribute('height', 0); svg.setAttribute('aria-hidden', 'true'); svg.classList.add('pc-defs'); document.body.append(svg);
  // a picture of the glass's shape: red = push sideways, green = push up or down. flat in the middle, steep at the rounded rim
  function shape(w, h, rad, rim) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2, qx = Math.abs(px) - (w / 2 - rad), qy = Math.abs(py) - (h / 2 - rad);
      let nx = 0, ny = 0, inside;
      if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); inside = rad - l; nx = qx / l; ny = qy / l; } else if (qx > qy) { inside = rad - qx; nx = 1; } else { inside = rad - qy; ny = 1; }
      const k = Math.pow(Math.max(0, 1 - Math.max(0, inside) / rim), 2.2), i = (y * w + x) * 4;
      d[i] = 128 - nx * Math.sign(px) * k * 127; d[i + 1] = 128 - ny * Math.sign(py) * k * 127; d[i + 2] = 128; d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c.toDataURL();
  }
  let last = '';
  function fit() {
    const w = Math.round(deckEl.offsetWidth), h = Math.round(deckEl.offsetHeight), key = w + 'x' + h; if (!w || key === last) return; last = key;
    svg.innerHTML = `<filter id="lens" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feImage href="${shape(w, h, h / 2, h * 0.46)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/>
      <feGaussianBlur in="SourceGraphic" stdDeviation="3.2" result="b"/><feDisplacementMap in="b" in2="m" scale="${Math.round(h * 0.9)}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
    deckEl.classList.add('lens'); deckEl.style.backdropFilter = 'url(#lens) brightness(1.1)';
  }
  let t = 0; new ResizeObserver(() => { clearTimeout(t); t = setTimeout(fit, 120); }).observe(deckEl);
})();
