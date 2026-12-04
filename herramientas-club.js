(() => {
  const club = document.getElementById('club-eli');
  if (!club) return;

  const communityButton = [...club.querySelectorAll('.fan-lead-actions button')]
    .find(button => button.textContent.trim() === '♡ Comunidad' || button.textContent.trim() === 'Comunidad');
  if (communityButton) {
    communityButton.textContent = 'Ver comunidad';
    communityButton.onclick = () => location.assign('./comunidad.html#descubrir');
  }
  const fallbackCommunity = club.querySelector('[data-public-club-view="community"]');
  if (fallbackCommunity) {
    delete fallbackCommunity.dataset.publicClubView;
    fallbackCommunity.textContent = 'Ver comunidad';
    fallbackCommunity.onclick = () => location.assign('./comunidad.html#descubrir');
  }
  const destinations = [
    { label: 'Calendario', icon: '▦', section: 'calendario' },
    { label: 'Juegos', icon: '☆', section: 'juego' }
  ];

  for (const menu of club.querySelectorAll('.fan-dashboard nav, #fan-public-entry nav')) {
    for (const { label, icon, section } of destinations) {
      const tile = document.createElement('a');
      tile.className = 'fan-tool-tile';
      tile.href = './herramientas.html?desde=club#' + section;
      const symbol = document.createElement('span');
      symbol.setAttribute('aria-hidden', 'true');
      symbol.textContent = icon;
      tile.append(symbol, label);
      menu.append(tile);
    }
  }

  const style = document.createElement('style');
  style.textContent = `
    #club-eli .fan-dashboard nav .fan-tool-tile {
      display:grid;place-content:center;justify-items:center;gap:.2rem;
      min-height:3.4rem;min-width:0;padding:.35rem .15rem;
      border:1px solid #e7c2c8;border-radius:9px;
      background:#fff4f3;color:#701937;text-decoration:none;text-align:center;
      font-size:clamp(.68rem,2.7vw,.9rem);line-height:1.2;
    }
    #club-eli .fan-dashboard nav .fan-tool-tile:hover {background:#f8dfec;border-color:#b38b49}
  `;
  club.append(style);
})();
