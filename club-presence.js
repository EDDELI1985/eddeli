(() => {
  const selector = '[data-club-presence]';
  let client;
  let active;
  let user;
  let pageId;
  let announced = false;
  let pendingWrite = Promise.resolve();
  let online = new Set();
  let lastActive = new Map();
  let refreshTimer;
  let refreshing = false;

  function elapsed(minutes) {
    if (minutes === undefined) return '';
    if (minutes === 0) return 'Hace menos de 1 min';
    if (minutes < 60) return `Hace ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `Hace ${hours} h`;
    const days = Math.floor(hours / 24);
    return `Hace ${days} ${days === 1 ? 'día' : 'días'}`;
  }

  function paint(node) {
    const isOnline = online.has(node.dataset.clubPresence);
    const indicator = node.querySelector('.club-presence-dot');
    const label = node.querySelector('.club-presence-label');
    indicator.hidden = !isOnline;
    if (label) {
      label.textContent = isOnline ? 'En línea' : elapsed(lastActive.get(node.dataset.clubPresence));
      label.hidden = !label.textContent;
      label.classList.toggle('is-online', isOnline);
    }
  }

  function wrap(avatar, id, label = false) {
    if (!id) return avatar;
    const container = document.createElement('span');
    const picture = document.createElement('span');
    const dot = document.createElement('span');
    container.className = 'club-presence';
    container.dataset.clubPresence = id;
    picture.className = 'club-presence-picture';
    if (avatar.classList.contains('profile-avatar')) picture.classList.add('club-presence-large');
    dot.className = 'club-presence-dot';
    dot.setAttribute('role', 'img');
    dot.setAttribute('aria-label', 'En línea');
    if (label) dot.setAttribute('aria-hidden', 'true');
    picture.append(avatar, dot);
    container.append(picture);
    if (label) {
      const status = document.createElement('span');
      status.className = 'club-presence-label';
      container.append(status);
    }
    paint(container);
    scheduleRefresh();
    return container;
  }

  function visible() {
    return active() && document.visibilityState === 'visible' && navigator.onLine;
  }

  async function refresh() {
    if (!client || !visible() || refreshing) return;
    const ids = [...new Set(Array.from(document.querySelectorAll(selector), node => node.dataset.clubPresence))];
    if (!ids.length) return;
    refreshing = true;
    const viewer = user;
    const endpoint = viewer ? 'club_community_profile_activity' : 'club_community_online_profiles';
    try {
      const requests = [];
      for (let i = 0; i < ids.length; i += 100) {
        requests.push(client.rpc(endpoint, { p_profile_ids: ids.slice(i, i + 100) }));
      }
      const replies = await Promise.all(requests);
      if (viewer !== user || !visible()) return;
      const records = replies.flatMap(reply => reply.error ? [] : reply.data ?? []);
      online = new Set(viewer ? records.filter(record => record.is_online).map(record => record.profile_id) : records);
      lastActive = new Map(viewer ? records.map(record => [record.profile_id, record.minutes_ago]) : []);
    } catch {
      online = new Set();
      lastActive.clear();
    } finally {
      refreshing = false;
    }
    document.querySelectorAll(selector).forEach(paint);
  }

  function scheduleRefresh() {
    if (refreshTimer) return;
    refreshTimer = window.setTimeout(() => {
      refreshTimer = null;
      void refresh();
    }, 140);
  }

  function report(status) {
    const reportingUser = user;
    if (!reportingUser || !pageId) return Promise.resolve();
    announced = status;
    pendingWrite = pendingWrite.then(async () => {
      if (user !== reportingUser) return;
      await client.rpc('club_community_set_presence', { p_page_id: pageId, p_online: status });
    }).catch(() => { /* An interrupted heartbeat expires on the server. */ });
    return pendingWrite;
  }

  function updateActivity() {
    if (visible()) {
      if (user) void report(true).then(scheduleRefresh);
      else scheduleRefresh();
    } else if (announced) {
      void report(false);
    }
  }

  function start(database, isActive = () => true) {
    if (client) return;
    client = database;
    active = isActive;
    pageId = window.crypto?.randomUUID?.();
    client.auth.onAuthStateChange((_event, session) => {
      const next = session?.user?.id;
      if (user !== next) {
        user = next;
        announced = false;
        lastActive.clear();
        document.querySelectorAll(selector).forEach(paint);
      }
      // Defer database calls until Supabase has finished updating its auth state.
      window.setTimeout(updateActivity, 0);
    });
    document.addEventListener('visibilitychange', updateActivity);
    window.addEventListener('pageshow', updateActivity);
    window.addEventListener('online', updateActivity);
    window.addEventListener('offline', () => {
      online = new Set();
      lastActive.clear();
      document.querySelectorAll(selector).forEach(paint);
    });
    window.setInterval(updateActivity, 30000);
    window.setInterval(refresh, 15000);
    scheduleRefresh();
  }

  window.clubPresence = { start, wrap, updateActivity, leave: () => report(false) };
})();
