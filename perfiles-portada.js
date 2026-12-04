(() => {
  const list = document.querySelector('#club-eli .fan-profile-list');
  if (!list) return;

  const examples = ['María Pérez', 'Lucía Torres', 'Nadia Rojas', 'Valeria Cruz', 'Camila Reyes'];
  const cards = examples.map((name, index) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = './perfiles-club.html#perfil-' + (index + 1);

    const portrait = document.createElement('span');
    portrait.className = 'fan-profile-avatar';
    portrait.setAttribute('aria-hidden', 'true');
    portrait.style.backgroundImage = 'url("./perfiles-ejemplo.webp")';
    portrait.style.backgroundSize = '500% auto';
    portrait.style.backgroundPosition = index * 25 + '% center';

    const label = document.createElement('span');
    label.className = 'fan-profile-name';
    label.textContent = name;

    const badge = document.createElement('small');
    badge.textContent = 'Ejemplo';

    link.append(portrait, label, badge);
    item.append(link);
    return item;
  });

  list.append(...cards);
  list.hidden = false;

  // Keep the previews after the public profiles when a page of results loads.
  new MutationObserver(() => {
    if (list.lastElementChild !== cards.at(-1)) list.append(...cards);
    if (list.hidden) list.hidden = false;
  }).observe(list, { childList: true, attributes: true, attributeFilter: ['hidden'] });
})();
