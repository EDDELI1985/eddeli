(() => {
  const scale = 3;
  const wholeCup = new Intl.NumberFormat('es-ES', { useGrouping: 'always', maximumFractionDigits: 0 });
  const fractionalCup = new Intl.NumberFormat('es-ES', { useGrouping: 'always', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = amount => (Number.isInteger(Number(amount)) ? wholeCup : fractionalCup).format(amount);
  const imageCache = new Map();

  function loadArt(model) {
    if (!imageCache.has(model.src)) {
      const image = new Image();
      image.src = model.src;
      imageCache.set(model.src, image.decode().then(() => image));
    }
    return imageCache.get(model.src);
  }

  function centeredAmount(ctx, width, height, amount) {
    const value = amount == null ? '— CUP' : money(amount) + ' CUP';
    ctx.fillStyle = '#382003';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let size = width * .041;
    do {
      ctx.font = 'italic bold ' + size + 'px Georgia, serif';
      if (ctx.measureText(value).width <= width * .285) break;
      size--;
    } while (size > 10);
    ctx.fillText(value, width * .812, height * .143, width * .285);
  }

  function drawQr(ctx, width, height, value, center) {
    if (!value) {
      ctx.fillStyle = '#5e4760';
      ctx.textAlign = 'center';
      ctx.font = 'bold ' + width * .016 + 'px system-ui, sans-serif';
      ctx.fillText('QR AL CREAR', width * center, height * .46);
      return;
    }
    if (typeof window.qrcode !== 'function') throw Error('No se pudo cargar el generador del QR.');
    const qr = window.qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const modules = qr.getModuleCount();
    const cell = Math.floor(Math.min(width * .147, height * .35) / (modules + 8));
    const size = cell * (modules + 8);
    const left = Math.round(width * center - size / 2);
    const top = Math.round(height * .457 - size / 2);
    ctx.fillStyle = '#fff';
    ctx.fillRect(left, top, size, size);
    ctx.fillStyle = '#000';
    for (let row = 0; row < modules; row++) {
      for (let col = 0; col < modules; col++) {
        if (qr.isDark(row, col)) ctx.fillRect(left + (col + 4) * cell, top + (row + 4) * cell, cell, cell);
      }
    }
  }

  function wrap(ctx, text, maxWidth) {
    const lines = [];
    for (const paragraph of text.split(/\r?\n/)) {
      let line = '';
      for (const word of paragraph.split(/\s+/)) {
        const candidate = line ? line + ' ' + word : word;
        if (ctx.measureText(candidate).width <= maxWidth) {
          line = candidate;
          continue;
        }
        if (line) lines.push(line);
        line = '';
        for (const character of word) {
          if (line && ctx.measureText(line + character).width > maxWidth) {
            lines.push(line);
            line = '';
          }
          line += character;
        }
      }
      lines.push(line);
    }
    return lines;
  }

  function drawMessage(ctx, width, height, card) {
    const parts = [
      { text: 'Para ' + (card.holder || 'tu persona especial'), emphasis: true },
      { text: card.sender ? 'De ' + card.sender : '', emphasis: false },
      { text: card.dedication || '', emphasis: false },
    ].filter(part => part.text);
    const font = (size, emphasis) => (emphasis ? 'italic bold ' : 'italic ') + size + 'px Georgia, serif';
    const maxWidth = width * .285;
    const maxHeight = height * .363;
    let size = width * .029;
    let lines;
    let lineHeight;
    let gap;
    do {
      lineHeight = size * 1.14;
      gap = size * .25;
      lines = parts.map(part => {
        ctx.font = font(part.emphasis ? size * 1.08 : size, part.emphasis);
        return wrap(ctx, part.text.replace(/\s*\n\s*/g, ' '), maxWidth);
      });
      if (lines.flat().length * lineHeight + (parts.length - 1) * gap <= maxHeight) break;
      size--;
    } while (size > 10);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#1f0b20';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * .12;
    let top = height * .395;
    parts.forEach((part, index) => {
      ctx.font = font(part.emphasis ? size * 1.08 : size, part.emphasis);
      for (const line of lines[index]) {
        ctx.strokeText(line, width * .241, top);
        ctx.fillText(line, width * .241, top);
        top += lineHeight;
      }
      top += gap;
    });
  }

  async function render(canvas, model, card) {
    const art = await loadArt(model);
    const width = canvas.width = art.naturalWidth * scale;
    const height = canvas.height = art.naturalHeight * scale;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(art, 0, 0, width, height);
    centeredAmount(ctx, width, height, card.amount);
    drawQr(ctx, width, height, card.qr, model.qrCenter);
    drawMessage(ctx, width, height, card);
    canvas.setAttribute('aria-label', [
      'ELI Gift Card · ' + model.name,
      card.holder && 'Para ' + card.holder,
      card.sender && 'De ' + card.sender,
      card.dedication,
      card.amount != null && money(card.amount) + ' CUP',
      card.qr ? 'Con QR de regalo' : 'Vista previa sin QR',
    ].filter(Boolean).join(' · '));
  }

  function png(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('No se pudo generar el PNG.')), 'image/png');
    });
  }

  function download(file) {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function share(file) {
    const files = [file];
    if (navigator.share && navigator.canShare?.({ files })) {
      try {
        await navigator.share({ files, title: 'ELI Gift Card' });
        return 'shared';
      } catch (error) {
        if (error.name === 'AbortError') return 'cancelled';
      }
    }
    download(file);
    return 'downloaded';
  }

  window.eliGiftArtwork = { render, png, download, share };
})();
