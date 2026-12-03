(() => {
  const dialog = document.querySelector('#productDialog');
  const dialogContent = document.querySelector('#productDialogContent');
  const { available, price, productUrl } = window.wildSageShopping;
  const sizes = ['XS', 'S', 'M', 'L', 'XL', '2XL'];
  const sizePattern = /^(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL|[0-9]{1,2}(?:\.[0-9])?|ONE SIZE)$/i;
  const apparel = {
    18: {
      fit: 'A slim racerback with a scoop neck and a curved hem. Lightweight 60% combed ring-spun cotton and 40% polyester.',
      width: [14, 15, 16, 17, 18, 19],
      length: [27, 27.5, 28, 28.5, 29, 29.5]
    },
    7253: {
      fit: 'A lightweight festival tank with a scoop neck and a curved hem. 65% polyester and 35% combed ring-spun cotton.',
      width: [16.625, 17.625, 18.625, 19.625, 21.125, 22.625],
      length: [25.25, 25.75, 26.25, 26.75, 27.25, 27.75]
    },
    7254: {
      fit: 'A relaxed crop tank with a soft drape and bound neckline. 65% polyester and 35% combed ring-spun cotton.',
      width: [15, 16, 17, 18, 19.5, 21],
      length: [18.75, 19.375, 20, 20.625, 21.25, 21.875]
    }
  };
  const swatches={mint:'#aecbb3',black:'#111111','solid black':'#111111','vintage black':'#2b2927','dark heather':'#4b4c4f','dark grey':'#555654',charcoal:'#41413f',grey:'#777975',gray:'#777975','heather grey':'#a1a3a1','sport grey':'#b4b4b1','ash':'#c8c7c2',white:'#f7f5ef',natural:'#ddd0b7',cream:'#eadfc8',ivory:'#eee5d3',bone:'#d2c6b2',sand:'#bca98c',tan:'#a98565',brown:'#6e4a35',chocolate:'#55382c','dark chocolate':'#473126',sage:'#89927a','light sage':'#aab39d',olive:'#646a4c','military green':'#596246','forest green':'#304b39','kelly green':'#2f7d4f',green:'#5d7455',navy:'#25344b','dark navy':'#1f2b3d','heather navy':'#3d4b60',blue:'#526d83','royal blue':'#315f9b','light blue':'#91aabd','baby blue':'#a8c7d8','teal':'#3f7473','aqua':'#73aeb1',red:'#9a3e3a','cardinal':'#7a2635','cardinal red':'#7a2635',maroon:'#653a40',burgundy:'#643640',rust:'#a55e43',orange:'#bf7044','burnt orange':'#a95c38',pink:'#c98e91','light pink':'#ddb0b2','hot pink':'#d95b8b',mauve:'#a8747e','dusty rose':'#b47d7b',purple:'#70566f',lavender:'#a496b2','berry':'#8b4d67',yellow:'#c6a85b','mustard':'#b68a37',gold:'#b18a4b','antique gold':'#c59a4b','desert pink':'#c98f91','smoked paprika':'#a45f4e','stonewash denim':'#72879a'};
  const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n||0));
  const swatch=name=>{const n=String(name||'').toLowerCase().trim();if(swatches[n])return swatches[n];const aliases={'solid royal':'royal blue','solid midnight navy':'dark navy','solid mint':'mint','solid tahiti blue':'teal','solid warm gray':'grey','solid indigo':'navy'};if(aliases[n]&&swatches[aliases[n]])return swatches[aliases[n]];const key=Object.keys(swatches).sort((a,b)=>b.length-a.length).find(k=>n.includes(k));return key?swatches[key]:'#9a8a76'};

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    if (tag === 'button') node.type = 'button';
    return node;
  }

  function parts(variant) {
    const [first = '', ...rest] = String(variant.title || '').split(/\s*\/\s*|\s+-\s+/).filter(Boolean);
    if (sizePattern.test(first)) return { ...variant, color: rest.join(' / '), size: first };
    if (sizePattern.test(rest.at(-1) || '')) return { ...variant, color: [first, ...rest.slice(0, -1)].join(' / '), size: rest.at(-1) };
    return { ...variant, color: [first, ...rest].filter(Boolean).join(' / '), size: 'One size' };
  }

  function imageViews(product, variants, color) {
    const map = product.customMockups || {};
    const colorImages = Object.entries(map.colors || {}).find(([key]) => key.toLowerCase() === color.toLowerCase())?.[1] || {};
    const ids = new Set(variants.filter(variant => variant.color === color).map(variant => String(variant.id)));
    const images = (product.images || []).filter(image => {
      const refs = image.variantIds || [];
      return image.src && (!refs.length || refs.some(id => ids.has(String(id))));
    });
    const labels = { front: 'Front', back: 'Back', open: 'Interior', side: 'Side', bottom: 'Bottom' };
    const views = new Map();
    for (const [key, label] of Object.entries(labels)) {
      const sourced = images.find(image => {
        const camera = new URL(image.src, location.origin).searchParams.get('camera_label');
        return new RegExp(`^(?:custom-)?${key}(?:[-_]|$)`, 'i').test(camera || image.position || '');
      })?.src;
      const src = colorImages[key] || map.main?.[key] || sourced;
      if (src) views.set(label, src);
    }
    if (!views.has('Front') && (images[0]?.src || product.images?.[0]?.src)) {
      views.set('Front', images[0]?.src || product.images[0].src);
    }
    return views;
  }

  function sizeGuide(spec, variants) {
    const guide = element('details', null, 'size-guide');
    guide.append(element('summary', 'Size guide'));
    const caption = element('p', 'Garment measurements in inches. Lay a top that fits you flat and compare its chest width and length.');
    const table = element('table');
    const header = table.createTHead().insertRow();
    for (const label of ['Size', 'Chest width', 'Body length']) {
      const cell = element('th', label);
      cell.scope = 'col';
      header.append(cell);
    }
    const offered = new Set(variants.map(variant => variant.size.toUpperCase().replace(/^XXL$/, '2XL')));
    const body = table.createTBody();
    sizes.forEach((size, index) => {
      if (!offered.has(size)) return;
      const row = body.insertRow();
      const name = element('th', size);
      name.scope = 'row';
      row.append(name);
      row.insertCell().textContent = spec.width[index];
      row.insertCell().textContent = spec.length[index];
    });
    guide.append(caption, table);
    return guide;
  }

  function openProduct(product, page) {
    const content = page || dialogContent;
    if (!content) return;
    const variants = available(product).map(parts);
    const isWeekender = Number(product.blueprintId) === 326;
    const spec = apparel[product.blueprintId];
    let color = variants[0]?.color || '';
    let selection = null, amount = 1;
    const layout = element('div', null, 'shopping-product');
    const gallery = element('div', null, 'shopping-gallery');
    const image = element('img');
    const views = element('div', null, 'shopping-views');
    gallery.append(image, views);
    const copy = element('div', null, 'shopping-product-copy');
    const heading = element(page ? 'h1' : 'h2', product.title);
    heading.id = page ? 'productTitle' : 'dialogProductTitle';
    const displayPrice = element('p', price(product), 'shopping-price');
    copy.append(heading, displayPrice);
    if (product.id === '6ab6c393f1a2575c750afee1') {
      copy.append(element('p', 'A moonlit botanical print on an easy-to-layer racerback.', 'shopping-fit'));
    }
    if (spec) copy.append(element('p', spec.fit, 'shopping-fit'));
    if (isWeekender) copy.append(element('p', '24″ × 13″ weekender with rope handles, a flat bottom, and a cream lining.', 'shopping-fit'));
    layout.append(gallery, copy);

    const updateImage = (active = 'Front') => {
      const choices = imageViews(product, variants, color);
      if (!choices.size) {
        gallery.hidden = true;
        return;
      }
      gallery.hidden = false;
      const current = choices.has(active) ? active : choices.keys().next().value;
      image.src = choices.get(current);
      image.alt = `${product.title} — ${current.toLowerCase()} view`;
      views.replaceChildren();
      views.hidden = choices.size < 2;
      for (const name of choices.keys()) {
        const button = element('button', name);
        button.setAttribute('aria-pressed', String(current === name));
        button.onclick = () => updateImage(name);
        views.append(button);
      }
    };
    updateImage();
    if (variants.length) {
      const colors = [...new Set(variants.map(variant => variant.color))];
      const colorGroup = element('div', null, 'shopping-options shopping-colors');
      const colorLabel = element('p');
      const sizeGroup = element('div', null, 'shopping-options');
      const sizeLabel = element('p');
      colorGroup.setAttribute('role', 'group');
      colorGroup.setAttribute('aria-label', 'Choose color');
      sizeGroup.setAttribute('role', 'group');
      sizeGroup.setAttribute('aria-label', 'Choose size');
      if (!isWeekender && colors.some(Boolean)) copy.append(colorLabel, colorGroup);
      if (!isWeekender) copy.append(sizeLabel, sizeGroup);
      if (spec) copy.append(sizeGuide(spec, variants));
      const actions = element('div', null, 'shopping-add');
      const qty = element('div', null, 'bag-quantity');
      const minus = element('button', '−');
      const plus = element('button', '+');
      const value = element('span', '1');
      minus.setAttribute('aria-label', 'Decrease quantity');
      plus.setAttribute('aria-label', 'Increase quantity');
      value.setAttribute('aria-live', 'polite');
      qty.append(minus, value, plus);
      const add = element('button', 'Add to bag', 'shopping-primary');
      actions.append(qty, add);
      copy.append(actions);

      function renderOptions() {
        const matches = variants.filter(variant => !color || variant.color === color);
        const ordered = [...new Set(matches.map(variant => variant.size))].sort((a, b) =>
          (sizes.indexOf(a) < 0 ? 99 : sizes.indexOf(a)) - (sizes.indexOf(b) < 0 ? 99 : sizes.indexOf(b)) || a.localeCompare(b, undefined, { numeric: true })
        );
        if (matches.length === 1 && (isWeekender || ordered[0] === 'One size')) selection = matches[0];
        colorLabel.textContent = `Color · ${color}`;
        sizeLabel.textContent = selection ? `Size · ${selection.size}` : 'Select a size';
        colorGroup.replaceChildren();
        sizeGroup.replaceChildren();
        for (const name of colors) {
          const button = element('button');
          button.setAttribute('aria-label', name);
          button.setAttribute('aria-pressed', String(name === color));
          const dot = element('span');
          dot.style.backgroundColor = swatch(name);
          button.append(dot);
          button.onclick = () => { color = name; selection = null; updateImage(); renderOptions(); colorGroup.querySelector('[aria-pressed="true"]')?.focus(); };
          colorGroup.append(button);
        }
        for (const size of ordered) {
          const button = element('button', size);
          button.setAttribute('aria-pressed', String(selection?.size === size));
          button.onclick = () => { selection = matches.find(variant => variant.size === size); renderOptions(); sizeGroup.querySelector('[aria-pressed="true"]')?.focus(); };
          sizeGroup.append(button);
        }
        displayPrice.textContent = selection ? money(selection.price) : price(product);
        add.disabled = !selection;
      }

      function setQuantity(next) {
        amount = Math.max(1, Math.min(10, next));
        value.textContent = amount;
        minus.disabled = amount === 1;
        plus.disabled = amount === 10;
      }
      minus.onclick = () => setQuantity(amount - 1);
      plus.onclick = () => setQuantity(amount + 1);
      add.onclick = () => {
        if (!selection) return;
        window.addToCart(product, selection, amount);
        if (!page) dialog.close();
        window.openBag();
      };
      setQuantity(1);
      renderOptions();
    }
    const policy = element('p', null, 'shopping-policy');
    policy.innerHTML = 'Made to order. <a href="/shipping.html">Shipping details</a> · <a href="/returns.html">Returns &amp; replacements</a>';
    copy.append(policy);
    if (product.description && (product.storefrontDescription || !spec)) {
      const more = element('details', null, 'shopping-description');
      const description = element('div');
      const parsed = new DOMParser().parseFromString(product.description.replace(/<br\s*\/?\s*>/gi, '\n').replace(/<\/p>/gi, '</p>\n'), 'text/html');
      description.textContent = parsed.body.textContent.trim();
      more.append(element('summary', 'Product details'), description);
      copy.append(more);
    }
    if (!page) {
      const link = element('a', 'Open product page →', 'shopping-product-link');
      link.href = productUrl(product);
      copy.append(link);
    }
    content.replaceChildren(layout);
    if (!page && !dialog.open) dialog.showModal();
  }
  window.__wildSageOpenProduct = openProduct;
  if (dialog) {
    dialog.setAttribute('aria-labelledby', 'dialogProductTitle');
    const close = document.querySelector('#closeProduct');
    close.onclick = () => dialog.close();
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  }
})();
