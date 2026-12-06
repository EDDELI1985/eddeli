(() => {
  const get = id => document.getElementById(id);
  const notify = message => { get('status').textContent = message; };
  const cardSessionKey = 'eddeli.club.card';
  const cardProfileUrl = './#datos-tarjeta-club-eli';
  if (!window.supabase) {
    const showOffline = () => {
      const rulesOpen = location.hash === '#normas';
      get('rules').hidden = !rulesOpen;
      notify(rulesOpen ? '' : 'La comunidad necesita conexión. Vuelve a abrir la página cuando tengas internet.');
    };
    window.addEventListener('hashchange', showOffline);
    showOffline();
    return;
  }

  const client = window.supabase.createClient(
    'https://zhqgtbbcnycsieqzbpro.supabase.co',
    'sb_publishable_d3KzzBG8sXIz_p9YJ1jR4A_2x6xbKJb',
    { auth: { storageKey: 'eddeli-club-community-auth' } }
  );
  const presence = window.clubPresence;
  presence?.start(client);
  const withPresence = (avatar, id, label = false) => presence?.wrap(avatar, id, label) ?? avatar;
  const profiles = () => client.from('club_community_profiles');
  const posts = () => client.from('club_community_posts');
  const follows = () => client.from('club_community_follows');
  const reports = () => client.from('club_community_reports');
  const targetReports = () => client.from('club_community_target_reports');
  const likes = () => client.from('club_community_likes');
  const comments = () => client.from('club_community_comments');
  const pictures = client.storage.from('club-community');
  const videos = client.storage.from('club-community-videos');
  const profileFields = 'id,display_name,bio,avatar_path,cover_path';
  const postFields = 'id,author_id,image_path,video_path,caption,description,visibility,moderated_at,media_type,is_story,created_at';
  const profileTabs = { publicaciones: 'Publicaciones', fotos: 'Fotos', videos: 'Videos', historias: 'Historias', seguidores: 'Seguidores', seguidos: 'Seguidos' };
  const connectionTabs = new Set(['seguidores', 'seguidos']);
  const videoExtensions = { 'video/mp4': 'mp4', 'video/webm': 'webm' };
  const videoLimitMB = 50;
  const videoLimitSeconds = 15;
  const bytesPerMB = 1024 * 1024;
  const pageSize = 12;
  const storyVisibilityMs = 24 * 60 * 60 * 1000;
  const pageNames = ['descubrir', 'siguiendo', 'publicar', 'perfil', 'entrar', 'crear-perfil', 'cambiar-cuenta', 'editar-perfil', 'recuperar-perfil', 'moderacion', 'normas'];
  const sections = ['feed', 'access', 'profile-guest', 'profile', 'publication-options', 'composer', 'moderation', 'rules', 'session-retry', 'recovery', 'private-messages'];
  const privateMessages = window.eddeliPrivateMessages?.({
    client, get, el, link, result, pictureUrl, ownProfile: () => profile
  });
  const urls = new Set();
  const videoPreviews = new Map();
  const videoObserver = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      videoObserver.unobserve(entry.target);
      void videoPreviews.get(entry.target)?.();
    }
  }) : null;

  let account;
  let profile;
  let moderator = false;
  let pageVersion = 0;
  let sessionVersion = 0;
  let pageOffset = 0;
  let connected = false;
  let connecting;
  let sessionFailed = false;
  let accessMode;
  let editingPost;
  const following = new Set();

  function result(response) {
    if (response.error) throw response.error;
    return response.data;
  }

  function el(tag, value) {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    return node;
  }

  function action(label, callback) {
    const button = el('button', label);
    button.type = 'button';
    button.className = 'secondary';
    button.addEventListener('click', () => perform(button, callback));
    return button;
  }

  function link(label, href) {
    const node = el('a', label);
    node.href = href;
    return node;
  }

  function failure(error) {
    const details = String(error?.message ?? '');
    if (/correo|foto|imagen|video|nombre visible|selecciona/i.test(details) && error instanceof Error) return details;
    if (error?.code === '23505') return 'Esta acción ya está registrada.';
    if (error?.code === 'invalid_credentials') return 'Revisa el correo y la contraseña que usaste al crear tu perfil de Comunidad.';
    if (error?.code === 'email_not_confirmed') return 'Si tu registro anterior quedó pendiente, usa «Crear perfil» para activarlo en la Comunidad.';
    if (error?.code === 'account_exists') return 'Ya existe un perfil de la Comunidad con ese correo. Entra con la contraseña que elegiste.';
    if (error?.code === 'signup_limit' || error?.status === 429) return 'Hay demasiados intentos. Espera un poco y vuelve a intentarlo.';
    if (error?.code === 'weak_password') return 'Elige una contraseña distinta con al menos ocho caracteres.';
    if (error?.code === 'invalid_profile') return 'Revisa tu nombre, apellidos, correo y contraseña.';
    if (error?.code === 'recovery_invalid') return 'Revisa el correo y el código de recuperación. Cada código se usa una vez.';
    if (error?.code === 'recovery_email') return 'Escribe el mismo correo que usas para entrar a tu perfil.';
    if (error?.code === 'recovery_signin') return 'Vuelve a entrar a tu perfil para generar el código.';
    return 'No se pudo completar la acción. Revisa la conexión e inténtalo de nuevo.';
  }

  async function perform(button, callback) {
    if (button.disabled) return;
    button.disabled = true;
    notify('');
    const started = sessionVersion;
    try {
      await callback();
    } catch (error) {
      if (started === sessionVersion) notify(failure(error));
    } finally {
      button.disabled = false;
    }
  }

  function route() {
    const hash = location.hash.slice(1);
    const [main, section, format] = hash.split('/');
    const tab = Object.hasOwn(profileTabs, section) ? section : 'publicaciones';
    const match = /^(persona|publicacion|editar-publicacion)-([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.exec(main);
    if (match) return { page: match[1].toLowerCase(), id: match[2].toLowerCase(), tab };
    if (main === 'mensajes') {
      const peer = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(section) ? section.toLowerCase() : null;
      return { page: 'mensajes', id: peer };
    }
    if (main === 'perfil') return { page: 'perfil', id: account?.id, tab };
    if (main === 'publicar') {
      const story = section === 'historia';
      return { page: 'publicar', story, media: { foto: 'photo', video: 'video' }[story ? format : section] || null };
    }
    return { page: pageNames.includes(hash) ? hash : 'descubrir' };
  }

  function show(section) {
    sections.forEach(id => { { const panel = get(id); if (panel) panel.hidden = id !== section; }; });
  }

  function clearImages() {
    videoObserver?.disconnect();
    for (const player of videoPreviews.keys()) {
      player.pause();
      player.removeAttribute('src');
      player.load();
    }
    videoPreviews.clear();
    urls.forEach(url => URL.revokeObjectURL(url));
    urls.clear();
  }

  function cardSession() {
    try {
      const saved = localStorage.getItem(cardSessionKey);
      return /^[a-f0-9]{64}$/i.test(saved || '') ? saved : '';
    } catch { return ''; }
  }

  async function loadCardPhoto() {
    const token = cardSession();
    const user = account;
    if (!token) return null;
    try {
      const request = client.rpc('club_identity_status', { p_token: token });
      const details = user ? client.rpc('club_profile_details', { p_token: token }) : null;
      const [identity, owner] = await Promise.all([request, details]);
      const source = identity.data?.photo;
      if (typeof source !== 'string' || source.length > 500_000 ||
          !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(source)) return null;
      if (user) {
        const registered = owner?.data?.email?.trim().toLowerCase();
        if (!registered || (user.email !== registered && user.email !== await communityLogin(registered))) return null;
      }
      if (cardSession() !== token || account?.id !== user?.id) return null;
      return { source, token };
    } catch { return null; }
  }

  async function showCardPhoto(target, version, canCopy = false) {
    target.replaceChildren();
    const saved = await loadCardPhoto();
    if (!saved || version !== pageVersion) return;
    const preview = el('div');
    const photo = el('img');
    preview.className = 'card-photo-preview';
    photo.alt = 'Foto privada guardada en mi tarjeta';
    photo.src = saved.source;
    preview.append(photo, el('p', 'Foto privada guardada en tu tarjeta.'));
    if (canCopy) {
      preview.append(action('Usar como foto pública', async () => {
        const user = account?.id;
        if (!user || !profile || cardSession() !== saved.token) return;
        const contents = Uint8Array.from(atob(saved.source.split(',')[1]), char => char.charCodeAt(0));
        await saveProfileImage(user, 'avatar', new Blob([contents], { type: 'image/jpeg' }));
        await render();
        notify('La foto ya aparece en tu perfil público de Comunidad.');
      }));
    }
    target.append(preview);
  }

  async function pictureUrl(path, isCurrent) {
    const file = result(await pictures.download(path));
    if (!isCurrent()) return;
    const url = URL.createObjectURL(file);
    urls.add(url);
    return url;
  }

  async function image(path, text, holder) {
    try {
      const url = await pictureUrl(path, () => holder.isConnected);
      if (!url || !holder.isConnected) return;
      const photo = el('img');
      photo.alt = text;
      photo.loading = 'lazy';
      photo.className = holder.className;
      photo.src = url;
      holder.replaceWith(photo);
    } catch {
      if (!holder.className) holder.textContent = 'Foto no disponible.';
    }
  }

  function identity(person) {
    const row = el('div');
    row.className = 'identity';
    const avatar = el('span', Array.from(person.display_name)[0].toLocaleUpperCase('es'));
    avatar.className = 'avatar';
    avatar.setAttribute('aria-hidden', 'true');
    row.append(withPresence(avatar, person.id), link(person.display_name, '#persona-' + person.id));
    if (person.avatar_path) void image(person.avatar_path, '', avatar);
    return row;
  }

  function followButton(person) {
    if (person.id === account?.id) return el('span');
    const followed = following.has(person.id);
    return action(followed ? 'Dejar de seguir' : 'Seguir', async () => {
      if (!account || !profile) {
        location.hash = 'perfil';
        return;
      }
      if (followed) {
        result(await follows().delete().eq('follower_id', account.id).eq('followed_id', person.id));
        following.delete(person.id);
      } else {
        result(await follows().insert({ followed_id: person.id }));
        following.add(person.id);
      }
      await render();
      notify(followed ? 'Dejaste de seguir esta cuenta.' : 'Ahora sigues a ' + person.display_name + '.');
    });
  }

  async function memberHeader(person, state, target, version) {
    const [followersCount, followingCount] = await Promise.all([
      follows().select('follower_id', { count: 'exact', head: true }).eq('followed_id', person.id),
      follows().select('followed_id', { count: 'exact', head: true }).eq('follower_id', person.id)
    ]);
    if (version !== pageVersion) return;
    result(followersCount);
    result(followingCount);
    const base = state.page === 'perfil' ? '#perfil' : '#persona-' + person.id;
    const box = el('article');
    box.className = 'member-card';
    const cover = el('div');
    cover.className = 'profile-cover';
    const info = el('div');
    info.className = 'member-info';
    const avatar = el('span', Array.from(person.display_name)[0].toLocaleUpperCase('es'));
    avatar.className = 'profile-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    const counts = el('p');
    counts.className = 'profile-counts';
    counts.append(link(`${followersCount.count} seguidores`, base + '/seguidores'), ' · ',
      link(`${followingCount.count} seguidos`, base + '/seguidos'));
    if (connectionTabs.has(state.tab)) counts.querySelector('a[href$="/' + state.tab + '"]').setAttribute('aria-current', 'page');
    const actions = el('div');
    actions.className = 'account-actions';
    if (person.id === account?.id) {
      const publish = el('details');
      publish.className = 'profile-publish';
      const choices = el('div');
      for (const [label, media] of [['Foto', 'foto'], ['Video', 'video'], ['Historia', 'historia']]) {
        const choice = link(label, '#publicar/' + media);
        choice.className = 'button secondary';
        choices.append(choice);
      }
      const publishLabel = el('summary', 'Publicar');
      publishLabel.className = 'button';
      publish.append(publishLabel, choices);
      for (const [label, href] of [['Abrir WhatsEli', './whatseli/?desde=comunidad'], ['Editar perfil', '#editar-perfil'], ['Datos de mi tarjeta', cardProfileUrl]]) {
        const shortcut = link(label, href);
        shortcut.className = 'button secondary';
        actions.append(shortcut);
      }
      actions.insertBefore(publish, actions.lastElementChild);
    } else {
      actions.append(followButton(person));
      if (profile) actions.append(reportForm('perfil', person.id));
    }
    const meta = el('div');
    meta.className = 'profile-meta';
    meta.append(el('h2', person.display_name), counts);
    if (person.bio) {
      const bio = el('p', person.bio);
      bio.className = 'profile-bio';
      meta.append(bio);
    }
    info.append(withPresence(avatar, person.id, true), meta, actions);
    const tabs = el('nav');
    tabs.className = 'profile-tabs';
    tabs.setAttribute('aria-label', 'Contenido del perfil');
    for (const [key, label] of Object.entries(profileTabs)) {
      if (connectionTabs.has(key) || key === 'historias' && person.id !== account?.id) continue;
      const tab = link(label, key === 'publicaciones' ? base : base + '/' + key);
      if (key === state.tab) tab.setAttribute('aria-current', 'page');
      tabs.append(tab);
    }
    box.append(cover, info, tabs);
    target.replaceChildren(box);
    if (person.cover_path) void image(person.cover_path, '', cover);
    if (person.avatar_path) void image(person.avatar_path, '', avatar);
    if (person.id === account?.id && !person.avatar_path) {
      const saved = await loadCardPhoto();
      if (saved && version === pageVersion) {
        const personalAvatar = el('img');
        personalAvatar.className = 'profile-avatar';
        personalAvatar.alt = 'Foto privada de mi tarjeta';
        personalAvatar.src = saved.source;
        avatar.replaceWith(personalAvatar);
        meta.append(el('p', 'Solo tú ves la foto de tu tarjeta aquí.'));
      }
    }
  }

  function videoPlayer(post) {
    const wrapper = el('div');
    wrapper.className = 'post-video';
    const stage = el('div');
    stage.className = 'post-video-stage';
    const player = el('video');
    player.preload = 'auto';
    player.playsInline = true;
    player.setAttribute('aria-label', post.description || 'Video de la publicación');
    const status = el('p');
    status.className = 'post-video-status';
    status.setAttribute('role', 'status');
    const play = el('button', '▶');
    play.type = 'button';
    play.className = 'post-video-play';
    play.setAttribute('aria-label', 'Reproducir video');
    const user = account?.id;
    const version = pageVersion;
    let loading;
    let source;
    const isCurrent = () => player.isConnected && version === pageVersion && account?.id === user;

    function showVideoError() {
      if (!isCurrent()) return;
      player.controls = false;
      play.hidden = false;
      status.textContent = 'No se pudo cargar el video. Pulsa reproducir para reintentar.';
    }

    function loadVideo() {
      if (source) return Promise.resolve(true);
      if (loading) return loading;
      status.textContent = 'Cargando video…';
      loading = (async () => {
        try {
          const media = result(await videos.download(post.video_path));
          if (!isCurrent()) return false;
          source = URL.createObjectURL(media);
          urls.add(source);
          player.src = source;
          return true;
        } catch {
          showVideoError();
          return false;
        } finally {
          loading = null;
        }
      })();
      return loading;
    }

    player.onloadeddata = () => { if (isCurrent()) status.textContent = ''; };
    player.onerror = () => {
      if (!isCurrent()) return;
      if (source) {
        urls.delete(source);
        URL.revokeObjectURL(source);
        source = null;
      }
      showVideoError();
    };
    player.onplay = () => {
      for (const other of videoPreviews.keys()) {
        if (other !== player) other.pause();
      }
    };
    play.onclick = async () => {
      if (!account || !profile) {
        location.hash = 'perfil';
        return;
      }
      play.disabled = true;
      try {
        if (!await loadVideo() || !isCurrent()) return;
        player.controls = true;
        play.hidden = true;
        player.focus();
        await player.play().catch(() => {
          if (!player.error && isCurrent()) status.textContent = 'Pulsa el control de reproducción para iniciar el video.';
        });
      } finally {
        play.disabled = false;
      }
    };
    if (user && profile) {
      videoPreviews.set(player, loadVideo);
      if (videoObserver) videoObserver.observe(player);
      else queueMicrotask(() => { if (isCurrent()) void loadVideo(); });
    } else {
      play.setAttribute('aria-label', 'Inicia sesión para reproducir el video');
      status.textContent = 'Inicia sesión para reproducir este video.';
    }
    stage.append(player, play);
    wrapper.append(stage, status);
    return wrapper;
  }

  function reportForm(kind, id) {
    const details = el('details');
    details.append(el('summary', kind === 'publicacion' ? 'Reportar' : 'Reportar ' + kind));
    const form = el('form');
    const label = el('label', 'Motivo');
    const select = el('select');
    const reasons = ['Contenido inapropiado', 'Privacidad', 'Spam', 'Otro'];
    if (kind !== 'publicacion') reasons.unshift('Acoso o amenazas', 'Suplantación o estafa');
    reasons.forEach(reason => select.add(new Option(reason, reason)));
    label.append(select);
    const submit = el('button', 'Enviar reporte');
    form.append(label, submit);
    details.append(form);
    form.onsubmit = event => {
      event.preventDefault();
      void perform(submit, async () => {
        const request = kind === 'publicacion'
          ? reports().insert({ post_id: id, reason: select.value })
          : targetReports().insert({ [kind === 'perfil' ? 'profile_id' : 'comment_id']: id, reason: select.value });
        const sent = await request;
        if (sent.error?.code === '23505') {
          details.open = false;
          notify('Ya enviaste un reporte sobre este contenido.');
          return;
        }
        result(sent);
        details.open = false;
        notify('Recibimos tu reporte.');
      });
    };
    return details;
  }

  async function postCounts(ids) {
    if (!ids.length) return new Map();
    const response = await client.rpc('club_community_post_counts', { p_posts: ids });
    return new Map((response.data || []).map(row => [row.post_id, row]));
  }

  function commentThread(post, onChanged) {
    const details = el('details');
    const summary = el('summary', 'Comentarios');
    const panel = el('div');
    panel.className = 'comment-thread';
    const list = el('div');
    const showMore = action('Ver más comentarios', () => load(false));
    showMore.hidden = true;
    let offset = 0;
    let loading = false;
    let ready = false;

    async function load(reset) {
      if (loading) return;
      loading = true;
      try {
        if (reset) offset = 0;
        const page = result(await comments().select('id,author_id,body').eq('post_id', post.id)
          .order('created_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + 20));
        if (!details.isConnected) return;
        const visible = page.slice(0, 20);
        const authors = visible.length
          ? result(await profiles().select(profileFields).in('id', [...new Set(visible.map(item => item.author_id))]))
          : [];
        if (!details.isConnected) return;
        const people = new Map(authors.map(person => [person.id, person]));
        if (reset) list.replaceChildren();
        if (!offset && !visible.length) list.append(el('p', 'Aún no hay comentarios.'));
        for (const comment of visible) {
          const author = people.get(comment.author_id);
          if (!author) continue;
          const row = el('article');
          row.className = 'post-comment';
          row.append(link(author.display_name, '#persona-' + author.id), el('p', comment.body));
          if (comment.author_id === account?.id) {
            row.append(action('Eliminar mi comentario', async () => {
              if (!window.confirm('¿Eliminar este comentario?')) return;
              result(await comments().delete().eq('id', comment.id).select('id').single());
              await load(true);
              await onChanged();
            }));
          } else if (profile) {
            row.append(reportForm('comentario', comment.id));
          }
          list.append(row);
        }
        offset += visible.length;
        showMore.hidden = page.length <= 20;
        ready = true;
      } finally {
        loading = false;
      }
    }

    panel.append(list, showMore);
    if (account && profile) {
      const form = el('form');
      const label = el('label', 'Escribe un comentario');
      const field = el('textarea');
      field.rows = 2;
      field.maxLength = 500;
      field.required = true;
      label.append(field);
      const submit = el('button', 'Enviar');
      form.append(label, submit);
      form.onsubmit = event => {
        event.preventDefault();
        const body = field.value.trim();
        if (!body) return;
        if (!account || !profile) {
          location.hash = 'perfil';
          return;
        }
        void perform(submit, async () => {
          result(await comments().insert({ post_id: post.id, body }));
          field.value = '';
          await load(true);
          await onChanged();
        });
      };
      panel.append(form);
    } else {
      panel.append(link('Regístrate o inicia sesión para comentar', '#perfil'));
    }
    details.append(summary, panel);
    details.addEventListener('toggle', () => {
      if (details.open && !ready) void load(true).catch(error => notify(failure(error)));
    });
    return { details, summary };
  }

  function postActionIcon(control, label, name) {
    const paths = {
      heart: 'M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6l1.2 1.2L12 21l7.6-7.6 1.2-1.2a5.4 5.4 0 0 0 0-7.6Z',
      comment: 'M21 11.5a8.6 8.6 0 0 1-8.8 8.4 9 9 0 0 1-3.1-.6L4 21l1.7-4.1A8 8 0 0 1 3.4 11.5a8.8 8.8 0 0 1 17.6 0Z',
      share: 'M14 4v5c-5.8.4-9.2 3.7-10.5 9.5 2.9-3.1 6.1-4.5 10.5-4.5v5l7-7.5L14 4Z'
    };
    const ns = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(ns, 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    icon.classList.add('post-action-icon');
    const shape = document.createElementNS(ns, 'path');
    shape.setAttribute('d', paths[name]);
    icon.append(shape);
    const count = el('span');
    count.className = 'post-action-count';
    count.setAttribute('aria-hidden', 'true');
    count.hidden = true;
    control.classList.add('post-action-icon-button');
    control.setAttribute('aria-label', label);
    control.title = label;
    control.replaceChildren(icon, count);
    return count;
  }

  function sharePost(post) {
    const url = new URL(location.pathname, location.origin);
    url.hash = 'publicacion-' + post.id;
    const fallback = el('input');
    fallback.type = 'url';
    fallback.readOnly = true;
    fallback.hidden = true;
    fallback.setAttribute('aria-label', 'Enlace de la publicación');
    const button = action('Compartir', async () => {
      if (!account || !profile) {
        location.hash = 'perfil';
        return;
      }
      if (navigator.share) {
        try {
          await navigator.share({ title: 'Publicación · Club de Fans ELI', url: url.href });
          return;
        } catch (error) {
          if (error.name === 'AbortError') return;
        }
      }
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(url.href);
          notify('Enlace copiado.');
          return;
        } catch {}
      }
      if (!account || !profile || !fallback.isConnected) return;
      fallback.value = url.href;
      fallback.hidden = false;
      fallback.select();
      notify('Enlace listo para copiar.');
    });
    postActionIcon(button, 'Compartir', 'share');
    return [button, fallback];
  }

  function postInteractions(post, counts) {
    const controls = el('div');
    controls.className = 'post-interactions';
    const thread = commentThread(post, refresh);
    const like = action('Me gusta', async () => {
      if (!account || !profile) {
        location.hash = 'perfil';
        return;
      }
      if (counts?.liked) result(await likes().delete().eq('post_id', post.id).eq('member_id', account.id));
      else result(await likes().upsert({ post_id: post.id }, { onConflict: 'post_id,member_id', ignoreDuplicates: true }));
      await refresh();
    });
    const likeCount = postActionIcon(like, 'Me gusta', 'heart');
    const commentCount = postActionIcon(thread.summary, 'Comentarios', 'comment');
    function paint() {
      for (const [control, output, label, number] of [
        [like, likeCount, 'Me gusta', counts?.likes],
        [thread.summary, commentCount, 'Comentarios', counts?.comments]
      ]) {
        output.hidden = !number;
        output.textContent = number || '';
        control.setAttribute('aria-label', label + (number ? ' · ' + number : ''));
      }
      like.setAttribute('aria-pressed', String(Boolean(counts?.liked)));
    }
    async function refresh() {
      counts = (await postCounts([post.id])).get(post.id);
      paint();
    }
    controls.append(like, thread.details);
    if (post.visibility !== 'private') controls.append(...sharePost(post));
    paint();
    return controls;
  }

  function postCard(post, person, report, counts) {
    const card = el('article');
    card.className = 'post';
    const byline = el('div');
    byline.className = 'post-byline';
    byline.append(identity(person));
    if (!report && person.id !== account?.id) byline.append(followButton(person));
    card.append(byline);
    if (post.media_type === 'video') {
      card.append(videoPlayer(post));
    } else {
      const holder = el('p', 'Cargando foto…');
      holder.className = 'post-media';
      card.append(holder);
      void image(post.image_path, post.description || 'Foto de ' + person.display_name, holder);
    }

    const buttons = el('div');
    buttons.className = 'post-controls';
    if (report) {
      buttons.append(el('p', report.reason), action(post.moderated_at ? 'Ya está oculta' : 'Ocultar publicación', async () => {
        result(await posts().update({ moderated_at: new Date().toISOString() }).eq('id', post.id).select('id').single());
        result(await reports().update({ resolved_at: new Date().toISOString() }).eq('post_id', post.id).is('resolved_at', null));
        await render();
        notify('Publicación oculta.');
      }), action('Cerrar reporte', async () => {
        result(await reports().update({ resolved_at: new Date().toISOString() }).eq('post_id', post.id).eq('reporter_id', report.reporter_id));
        await render();
        notify('Reporte revisado.');
      }));
    } else if (post.author_id === account?.id) {
      const { name, article, tab } = postKind(post);
      const ownerSession = sessionVersion;
      const edit = link('Editar ' + name, '#editar-publicacion-' + post.id);
      edit.className = 'button secondary';
      buttons.append(edit, action('Eliminar ' + name, async () => {
        if (ownerSession !== sessionVersion || !window.confirm(`¿Eliminar ${article} ${name}?`)) return;
        const deleted = result(await posts().delete().eq('id', post.id).eq('author_id', account.id)
          .select('image_path,video_path').single());
        if (ownerSession !== sessionVersion) return;
        const removed = await removePostMedia(deleted);
        if (ownerSession !== sessionVersion) return;
        if (route().page === 'publicacion' && route().id === post.id) {
          history.replaceState(null, '', '#perfil/' + tab);
        }
        await render();
        notify(removed ? `Se eliminó ${article} ${name}.` : `Se eliminó ${article} ${name} del Club, pero no se pudo borrar el archivo.`);
      }));
      if (post.moderated_at) buttons.append(el('p', 'Oculta por moderación.'));
      if (post.is_story && Date.parse(post.created_at) <= Date.now() - storyVisibilityMs) {
        buttons.append(el('p', 'Historia vencida. Solo tú puedes verla.'));
      }
    } else if (profile) {
      buttons.append(reportForm('publicacion', post.id));
    }
    if (!report && !post.moderated_at) card.append(postInteractions(post, counts));
    if (post.caption) card.append(el('p', post.caption));
    if (buttons.childElementCount) card.append(buttons);
    return card;
  }

  function postKind(post) {
    if (post.is_story) return { name: 'historia', article: 'la', tab: 'historias' };
    if (post.media_type === 'video') return { name: 'video', article: 'el', tab: 'videos' };
    return { name: 'foto', article: 'la', tab: 'fotos' };
  }

  async function removePostMedia(post) {
    try {
      result(await (post.video_path ? videos : pictures).remove([post.video_path || post.image_path]));
      return true;
    } catch (error) {
      console.warn('No se pudo borrar el archivo de la Comunidad.', error);
      return false;
    }
  }

  async function openPost(id, version) {
    const post = result(await posts().select(postFields).eq('id', id).maybeSingle());
    if (version !== pageVersion) return;
    if (!post || post.moderated_at && post.author_id !== account?.id) {
      notify('Esta publicación no está disponible para tu cuenta.');
      return;
    }
    const [author, counts] = await Promise.all([
      profiles().select(profileFields).eq('id', post.author_id).single(), postCounts([post.id])
    ]);
    if (version !== pageVersion) return;
    if (post.is_story) get('feed-title').textContent = 'Historia';
    get('gallery').classList.add('profile-timeline');
    get('gallery').append(postCard(post, result(author), null, counts.get(post.id)));
  }

  async function loadConnections(state, version) {
    const incoming = state.tab === 'seguidores';
    const personField = incoming ? 'follower_id' : 'followed_id';
    const filterField = incoming ? 'followed_id' : 'follower_id';
    const items = result(await follows().select(personField).eq(filterField, state.id).order(personField)
      .range(pageOffset, pageOffset + pageSize));
    if (version !== pageVersion) return;
    const ids = items.slice(0, pageSize).map(item => item[personField]);
    if (!ids.length && !pageOffset) {
      get('empty').textContent = incoming ? 'Este perfil todavía no tiene seguidores.' : 'Este perfil aún no sigue a nadie.';
      get('empty').hidden = false;
    }
    if (ids.length) {
      const people = result(await profiles().select(profileFields).in('id', ids));
      if (version !== pageVersion) return;
      const byId = new Map(people.map(person => [person.id, person]));
      ids.forEach(id => {
        const person = byId.get(id);
        if (!person) return;
        const row = el('article');
        row.className = 'profile-person';
        row.append(identity(person), followButton(person));
        get('gallery').append(row);
      });
    }
    pageOffset += ids.length;
    get('more').hidden = items.length <= pageSize;
  }

  async function loadFeed(state, version, append = false) {
    const { page, id, tab } = state;
    if (id && connectionTabs.has(tab)) return loadConnections(state, version);
    const gallery = get('gallery');
    const more = get('more');
    const empty = get('empty');
    const ownStories = tab === 'historias' && id && id === account?.id;
    let query = posts().select(postFields).eq('is_story', Boolean(ownStories)).order('created_at', { ascending: false }).order('id', { ascending: false });
    if (page === 'persona' || page === 'perfil') {
      query = query.eq('author_id', id);
      if (id !== account?.id) query = query.is('moderated_at', null);
      if (tab === 'fotos' || tab === 'videos') query = query.eq('media_type', tab === 'videos' ? 'video' : 'photo');
    } else {
      query = query.is('moderated_at', null);
    }
    if (page === 'siguiendo') {
      if (!following.size) {
        empty.hidden = false;
        empty.textContent = 'Todavía no sigues a nadie. Encuentra personas en Descubrir.';
        return;
      }
      query = query.in('author_id', [...following]);
    }
    const items = result(await query.range(pageOffset, pageOffset + pageSize));
    if (version !== pageVersion) return;
    if (!items.length && !append) {
      empty.hidden = false;
      empty.textContent = id ? 'Aún no hay contenido visible en esta pestaña.' : 'Aún no hay publicaciones aquí.';
      return;
    }
    const visible = items.slice(0, pageSize);
    if (visible.length && id && id !== account?.id && tab === 'fotos') {
      for (const post of visible) {
        const tile = link('', '#publicacion-' + post.id);
        tile.className = 'photo-tile';
        tile.setAttribute('aria-label', post.description || 'Abrir foto de la publicación');
        const placeholder = el('span', 'Foto');
        tile.append(placeholder);
        gallery.append(tile);
        void image(post.image_path, '', placeholder);
      }
    } else if (visible.length) {
      const [authorResponse, counts] = await Promise.all([
        profiles().select(profileFields).in('id', [...new Set(visible.map(item => item.author_id))]),
        postCounts(visible.map(item => item.id))
      ]);
      const authors = result(authorResponse);
      if (version !== pageVersion) return;
      const byId = new Map(authors.map(person => [person.id, person]));
      for (const post of visible) {
        const person = byId.get(post.author_id);
        if (person) gallery.append(postCard(post, person, null, counts.get(post.id)));
      }
    }
    pageOffset += visible.length;
    more.hidden = items.length <= pageSize;
  }

  async function loadStories(version) {
    const target = get('stories');
    try {
      const stories = result(await posts().select('id,author_id').eq('is_story', true)
        .gt('created_at', new Date(Date.now() - storyVisibilityMs).toISOString()).is('moderated_at', null).order('created_at', { ascending: false }).limit(24));
      if (version !== pageVersion || !stories.length) return;
      const people = result(await profiles().select(profileFields).in('id', [...new Set(stories.map(story => story.author_id))]));
      if (version !== pageVersion) return;
      const byId = new Map(people.map(person => [person.id, person]));
      for (const story of stories) {
        const person = byId.get(story.author_id);
        if (!person) continue;
        const item = link('', '#publicacion-' + story.id);
        const avatar = el('span', Array.from(person.display_name)[0].toLocaleUpperCase('es'));
        avatar.className = 'avatar';
        avatar.setAttribute('aria-hidden', 'true');
        item.append(withPresence(avatar, person.id), el('span', person.display_name));
        target.append(item);
        if (person.avatar_path) void image(person.avatar_path, '', avatar);
      }
    } catch (error) {
      if (version === pageVersion) target.textContent = 'No se pudieron cargar las historias.';
    }
  }

  function peopleSearch(target, version) {
    const form = el('form');
    form.className = 'people-search';
    const label = el('label');
    const input = el('input');
    input.type = 'search';
    input.placeholder = 'Buscar personas';
    input.setAttribute('aria-label', 'Buscar personas');
    input.maxLength = 50;
    input.minLength = 2;
    input.required = true;
    label.append(input);
    const submit = el('button', 'Buscar');
    const matches = el('div');
    form.append(label, submit);
    target.append(form, matches);
    form.onsubmit = event => {
      event.preventDefault();
      void perform(submit, async () => {
        const term = input.value.trim().replace(/[%_*\\]/g, '');
        if (term.length < 2) return;
        const people = result(await profiles().select(profileFields).ilike('display_name', '%' + term + '%').limit(15));
        if (version !== pageVersion) return;
        matches.replaceChildren(...people.map(person => {
          const row = identity(person);
          row.append(followButton(person));
          return row;
        }));
        if (!people.length) matches.append(el('p', 'No se encontraron perfiles.'));
      });
    };
  }

  function targetReportCard(report, hidden) {
    const card = el('article');
    card.className = 'post';
    const kind = report.profile_id ? 'Perfil' : 'Comentario';
    const snapshot = el('p', report.snapshot);
    snapshot.className = 'moderation-note';
    const controls = el('div');
    controls.className = 'post-controls';
    async function review(decision, message) {
      result(await client.rpc('club_community_review_target', { p_report: report.id, p_decision: decision }));
      await render();
      notify(message);
    }
    if (hidden) {
      controls.append(action('Restaurar', () => review('restored', 'Contenido restaurado.')));
    } else {
      controls.append(action('Ocultar ' + kind.toLowerCase(), () => review('hidden', 'Contenido oculto.')),
        action('Cerrar reporte', () => review('closed', 'Reporte revisado.')));
    }
    card.append(el('h3', kind + ' reportado'), el('p', report.reason), snapshot, controls);
    return card;
  }

  async function moderationPage(version) {
    const container = get('reports');
    container.replaceChildren();
    const hiddenPanel = get('hidden-reports');
    const hiddenList = get('hidden-report-list');
    hiddenPanel.hidden = true;
    hiddenList.replaceChildren();
    const fields = 'id,profile_id,comment_id,reason,snapshot';
    const [postResponse, targetResponse, hiddenResponse, reviewedResponse] = await Promise.all([
      reports().select('post_id,reporter_id,reason').is('resolved_at', null).order('created_at', { ascending: false }).limit(24),
      targetReports().select(fields).is('resolved_at', null).order('created_at', { ascending: false }).limit(24),
      client.from('club_community_hidden_targets').select('target_kind,target_id'),
      targetReports().select(fields).eq('decision', 'hidden').order('resolved_at', { ascending: false }).limit(100)
    ]);
    if (version !== pageVersion) return;
    const pending = result(postResponse);
    const pendingTargets = result(targetResponse);
    const hiddenTargets = new Set(result(hiddenResponse).map(row => row.target_kind + ':' + row.target_id));
    for (const row of result(reviewedResponse)) {
      const key = row.profile_id ? 'profile:' + row.profile_id : 'comment:' + row.comment_id;
      if (hiddenTargets.delete(key)) hiddenList.append(targetReportCard(row, true));
    }
    hiddenPanel.hidden = !hiddenList.childElementCount;
    for (const report of pendingTargets) container.append(targetReportCard(report, false));
    if (!pending.length && !pendingTargets.length) {
      container.append(el('p', 'No hay reportes pendientes.'));
      return;
    }
    if (!pending.length) return;
    const items = result(await posts().select(postFields).in('id', [...new Set(pending.map(item => item.post_id))]));
    if (version !== pageVersion || !items.length) return;
    const authors = result(await profiles().select(profileFields).in('id', [...new Set(items.map(item => item.author_id))]));
    if (version !== pageVersion) return;
    const byId = new Map(authors.map(person => [person.id, person]));
    const byPost = new Map(items.map(item => [item.id, item]));
    for (const report of pending) {
      const post = byPost.get(report.post_id);
      const person = post && byId.get(post.author_id);
      if (person) container.append(postCard(post, person, report));
    }
  }

  function configureComposer(state, post) {
    const isVideo = (post?.media_type || state.media) === 'video';
    const story = post?.is_story ?? state.story;
    const fileLabel = isVideo ? 'video' : 'foto';
    const fields = postForm.elements;
    postForm.reset();
    resetVideoTrim();
    get('post-upload-status').textContent = '';
    fields.image.required = !post;
    fields.image.accept = isVideo ? 'video/mp4,video/webm,.mp4,.webm' : 'image/jpeg,image/png,image/webp';
    fields.caption.value = post?.caption || '';
    fields.description.value = post?.description || '';
    fields.visibility.value = post?.visibility || 'public';
    if (isVideo) describeSelectedVideo();
    get('composer-title').textContent = post ? 'Editar ' + postKind(post).name : story ? 'Nueva historia' : isVideo ? 'Nuevo video' : 'Nueva foto';
    get('story-composer-note').hidden = !story || Boolean(post);
    get('composer-back').href = post ? '#perfil/' + postKind(post).tab : story ? '#publicar/historia' : '#publicar';
    get('post-file-label').textContent = post ? `Reemplazar ${fileLabel} (opcional)` : isVideo ? 'Video' : 'Foto';
    get('video-limit').hidden = !isVideo;
    get('post-submit').textContent = post ? 'Guardar cambios' : 'Publicar';
    show('composer');
  }

  async function render() {
    if (!connected && !sessionFailed && location.hash !== '#normas') return;
    const version = ++pageVersion;
    const state = route();
    const { page, id } = state;
    privateMessages?.start(profile?.id || null);
    get('private-messages-link').hidden = !privateMessages || !profile || page === 'persona' && id !== profile.id;
    if (page !== 'mensajes') privateMessages?.close();
    editingPost = null;
    if (page !== 'cambiar-cuenta' && accessMode === 'switch') {
      get('account-form').reset();
      hideAccountPassword();
      accessMode = undefined;
    }
    get('story-strip').hidden = page !== 'descubrir';
    get('stories').replaceChildren();
    const ownProfile = Boolean(profile && (page === 'perfil' || page === 'persona' && id === profile.id));
    get('publish-link').hidden = ownProfile || page === 'publicar';
    get('my-profile-link').textContent = 'Mi perfil';
    get('change-account-link').hidden = !account;
    clearImages();
    get('recovery-code-result').hidden = true;
    get('recovery-code-result').querySelector('input').value = '';
    get('card-photo-access').replaceChildren();
    get('card-photo-edit').replaceChildren();
    notify('');
    get('moderation-link').hidden = !moderator;
    document.querySelectorAll('.tabs a').forEach(tab => {
      if (tab.getAttribute('href') === '#' + page) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });

    try {
      if (page === 'normas') {
        show('rules');
        return;
      }
      if (page === 'mensajes') {
        if (sessionFailed) show('session-retry');
        else if (!account) {
          configureAccess('login');
          show('access');
        } else if (!profile) location.hash = 'perfil';
        else if (privateMessages) {
          show('private-messages');
          await privateMessages.open(id && id !== account.id ? id : null);
        } else {
          show(null);
          notify('No pudimos abrir Mensajes. Recarga la página para volver a intentar.');
        }
        return;
      }
      if (page === 'recuperar-perfil') {
        const form = get('recovery-form');
        get('recovery-credentials').hidden = Boolean(account);
        form.elements.email.required = !account;
        form.elements.code.required = !account;
        show('recovery');
        return;
      }
      if (sessionFailed && ['perfil', 'entrar', 'crear-perfil', 'cambiar-cuenta', 'editar-perfil', 'editar-publicacion', 'siguiendo', 'publicar', 'moderacion'].includes(page)) {
        show('session-retry');
        return;
      }
      if (page === 'cambiar-cuenta') {
        configureAccess(account ? 'switch' : 'login');
        show('access');
        return;
      }
      if (!account && page === 'perfil') {
        show('profile-guest');
        return;
      }
      if (!account && ['entrar', 'crear-perfil', 'editar-perfil', 'editar-publicacion', 'siguiendo', 'publicar', 'moderacion'].includes(page)) {
        configureAccess(page === 'crear-perfil' ? 'signup' : 'login');
        show('access');
        if (page === 'entrar') void showCardPhoto(get('card-photo-access'), version);
        return;
      }
      if (page === 'crear-perfil' || page === 'entrar') {
        location.hash = 'perfil';
        return;
      }
      if (page === 'editar-perfil' || (!profile && ['perfil', 'publicar', 'siguiendo'].includes(page))) {
        show('profile');
        const fields = get('profile-form').elements;
        fields.display_name.value = profile?.display_name || account.user_metadata?.community_display_name || '';
        fields.bio.value = profile?.bio || '';
        get('avatar-form').reset();
        get('cover-form').reset();
        get('edit-avatar').hidden = !profile;
        get('edit-cover').hidden = !profile;
        get('recovery-code-form').hidden = account.app_metadata?.community_signup !== true;
        if (!profile) get('edit-description').open = true;
        get('remove-avatar').hidden = !profile?.avatar_path;
        get('remove-cover').hidden = !profile?.cover_path;
        get('back-to-profile').hidden = !profile;
        for (const kind of ['avatar', 'cover']) {
          get('current-' + kind).replaceChildren();
          if (profile && get('edit-' + kind).open) refreshEditorImage(kind, version);
        }
        if (!profile && page !== 'perfil') notify('Guarda tu nombre visible para participar.');
        return;
      }
      if (page === 'publicar') {
        if (!state.media) {
          const base = state.story ? '#publicar/historia/' : '#publicar/';
          get('publication-title').textContent = state.story ? 'Nueva historia' : 'Nueva publicación';
          get('story-expiration').hidden = !state.story;
          get('publish-photo').href = base + 'foto';
          get('publish-video').href = base + 'video';
          get('publish-story').hidden = state.story;
          show('publication-options');
          return;
        }
        configureComposer(state);
        return;
      }
      if (page === 'editar-publicacion') {
        show(null);
        const post = result(await posts().select(postFields).eq('id', id).eq('author_id', account.id).maybeSingle());
        if (version !== pageVersion) return;
        if (!post) {
          notify('Este contenido no está disponible para editar.');
          return;
        }
        editingPost = post;
        configureComposer(state, post);
        return;
      }
      if (page === 'moderacion') {
        if (!moderator) {
          location.hash = 'descubrir';
          return;
        }
        show('moderation');
        await moderationPage(version);
        return;
      }
      show('feed');
      get('gallery').replaceChildren();
      get('member').replaceChildren();
      get('empty').hidden = true;
      get('more').hidden = true;
      get('join').hidden = page !== 'descubrir' || Boolean(profile);
      pageOffset = 0;
      const isProfile = page === 'persona' || page === 'perfil';
      get('feed-title').classList.toggle('profile-feed-title', isProfile);
      get('gallery').classList.toggle('profile-timeline', isProfile && (['publicaciones', 'historias', 'seguidores', 'seguidos'].includes(state.tab) || ownProfile && state.tab === 'fotos'));
      get('gallery').classList.toggle('profile-photos', isProfile && !ownProfile && state.tab === 'fotos');
      get('more').textContent = isProfile && connectionTabs.has(state.tab) ? 'Ver más personas' : 'Ver más publicaciones';
      get('feed-title').textContent = isProfile ? profileTabs[state.tab] : page === 'siguiendo' ? 'Siguiendo' : 'Publicaciones';
      if (page === 'publicacion') {
        get('feed-title').textContent = 'Publicación';
        await openPost(id, version);
        return;
      }
      if (isProfile) {
        const person = id === profile?.id ? profile : result(await profiles().select(profileFields).eq('id', id).maybeSingle());
        if (version !== pageVersion) return;
        if (!person) {
          notify('Este perfil no está disponible.');
          return;
        }
        await memberHeader(person, state, get('member'), version);
      }
      if (version !== pageVersion) return;
      if (page === 'descubrir') {
        peopleSearch(get('member'), version);
        void loadStories(version);
      }
      await loadFeed(state, version);
    } catch (error) {
      if (version === pageVersion) notify(failure(error));
    }
  }

  function connect(session) {
    const next = session?.user ?? null;
    const userId = next?.id ?? null;
    if (connecting?.userId === userId) return connecting.promise;
    if (connected && userId === (account?.id ?? null)) return Promise.resolve();
    const version = ++sessionVersion;
    connected = false;
    sessionFailed = false;
    const promise = loadSession(next, version).catch(async () => {
      if (version !== sessionVersion) return;
      sessionFailed = true;
      account = null;
      profile = null;
      moderator = false;
      following.clear();
      await render();
      if (location.hash !== '#normas') notify('No pudimos cargar los datos de tu perfil. Vuelve a intentarlo.');
    }).finally(() => {
      if (version === sessionVersion) connecting = null;
    });
    connecting = { userId, promise };
    return promise;
  }

  async function loadSession(next, version) {
    ++pageVersion;
    if (account?.id !== next?.id) {
      privateMessages?.start(null);
      get('account-form').reset();
      hideAccountPassword();
      get('recovery-code-form').reset();
      get('recovery-form').reset();
    }
    account = next;
    profile = null;
    moderator = false;
    following.clear();
    if (location.hash !== '#normas') show(null);
    if (account) {
      const [person, people, staff] = await Promise.all([
        profiles().select(profileFields).eq('id', account.id).maybeSingle(),
        follows().select('followed_id').eq('follower_id', account.id),
        client.rpc('club_is_staff')
      ]);
      if (version !== sessionVersion) return;
      profile = result(person);
      if (!profile && account.app_metadata?.community_signup === true) {
        const name = account.user_metadata?.community_display_name;
        if (typeof name === 'string' && name.trim().length >= 2 && name.length <= 50) {
          const created = await profiles().insert({ display_name: name }).select(profileFields).single();
          if (version !== sessionVersion) return;
          if (created.error?.code === '23505') {
            const refreshed = await profiles().select(profileFields).eq('id', account.id).single();
            if (version !== sessionVersion) return;
            profile = result(refreshed);
          } else {
            profile = result(created);
          }
        }
      }
      result(people).forEach(item => following.add(item.followed_id));
      moderator = staff.data === true;
    }
    if (version !== sessionVersion) return;
    connected = true;
    if(profile && new URLSearchParams(location.search).get("volver")==="whatseli"){location.replace("./whatseli/?desde=comunidad");return;}
    await render();
  }

  function hideAccountPassword() {
    get('community-password').type = 'password';
    get('show-account-password').textContent = 'Mostrar';
  }

  function configureAccess(mode) {
    const form = get('account-form');
    const fields = form.elements;
    const signup = mode === 'signup';
    const switching = mode === 'switch';
    if (accessMode !== mode) {
      if (switching || accessMode === 'switch') form.reset();
      fields.password.value = '';
      hideAccountPassword();
      accessMode = mode;
    }
    get('access-title').textContent = switching ? 'Cambiar de cuenta' : signup ? 'Crear mi perfil' : 'Entrar a mi perfil';
    get('change-account-hint').hidden = !switching;
    get('signup-names').hidden = !signup;
    get('account-submit').textContent = switching ? 'Entrar con otra cuenta' : signup ? 'Crear perfil' : 'Entrar';
    get('recovery-link').hidden = signup || switching;
    const alternate = get('account-alternate');
    alternate.textContent = switching ? 'Volver a mi perfil' : signup ? 'Ya tengo cuenta' : 'Registrarme';
    alternate.href = switching ? '#perfil' : signup ? '#entrar' : '#crear-perfil';
    fields.given_name.required = signup;
    fields.family_name.required = signup;
    fields.password.minLength = signup ? 8 : 1;
    fields.password.autocomplete = signup ? 'new-password' : 'current-password';
  }

  async function communityLogin(email) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email));
    const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    return hex + '@comunidad.eddeli1985.github.io';
  }

  async function preparePicture(file, max) {
    if (!file || file.size > 12_000_000) throw Error('Elige una imagen de hasta 12 MB.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw Error('Elige una foto JPG, PNG o WebP.');
    const url = URL.createObjectURL(file);
    try {
      const photo = new Image();
      photo.src = url;
      try { await photo.decode(); } catch { throw Error('La foto no se pudo abrir. Elige otra imagen.'); }
      const ratio = Math.min(1, max / Math.max(photo.naturalWidth, photo.naturalHeight));
      const canvas = el('canvas');
      canvas.width = Math.max(1, Math.round(photo.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(photo.naturalHeight * ratio));
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(photo, 0, 0, canvas.width, canvas.height);
      for (const quality of [.84, .70, .52]) {
        const output = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (output && output.size <= 600_000) return output;
      }
      throw Error('La foto es demasiado grande. Elige una imagen más pequeña.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  get('join').href = '#crear-perfil';
  get('show-account-password').onclick = event => {
    const input = get('community-password');
    input.type = input.type === 'password' ? 'text' : 'password';
    event.currentTarget.textContent = input.type === 'password' ? 'Mostrar' : 'Ocultar';
  };
  get('retry-session').onclick = event => {
    void perform(event.currentTarget, async () => {
      const { session } = result(await client.auth.getSession());
      await connect(session);
    });
  };
  async function recoveryRequest(body) {
    const reply = await client.functions.invoke('club-community-recovery', { body });
    if (reply.error) throw (await reply.error.context?.json?.().catch(() => null)) || reply.error;
    return reply.data;
  }

  get('recovery-code-form').onsubmit = event => {
    event.preventDefault();
    const form = event.currentTarget;
    const userId = account?.id;
    void perform(event.submitter, async () => {
      const { recoveryCode } = await recoveryRequest({ action: 'issue', email: form.elements.email.value });
      if (account?.id !== userId || !['perfil', 'editar-perfil'].includes(route().page)) return;
      const output = get('recovery-code-result');
      output.querySelector('input').value = recoveryCode;
      output.hidden = false;
      notify('Guarda tu código en un lugar privado.');
    });
  };

  get('recovery-form').onsubmit = event => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = form.elements;
    const password = fields.password.value;
    void perform(event.submitter, async () => {
      if (new TextEncoder().encode(password).length > 72) throw { code: 'weak_password' };
      if (!(await client.auth.getSession()).data.session) {
        const { recoveryToken } = await recoveryRequest({
          action: 'redeem', email: fields.email.value, code: fields.code.value,
        });
        result(await client.auth.verifyOtp({ token_hash: recoveryToken, type: 'recovery' }));
        fields.code.value = '';
      }
      result(await client.auth.updateUser({ password }));
      form.reset();
      history.replaceState(null, '', '#perfil');
      await render();
      notify('Contraseña actualizada. Genera un nuevo código en Editar perfil, en Cuenta.');
    });
  };
  get('account-form').onsubmit = event => {
    event.preventDefault();
    const fields = event.currentTarget.elements;
    const page = route().page;
    const registering = page === 'crear-perfil';
    const destination = page === 'mensajes' ? location.hash : '#perfil';
    void perform(event.submitter, async () => {
      const email = fields.email.value.trim().toLowerCase();
      const password = fields.password.value;
      const alias = await communityLogin(email);
      if (registering) {
        const givenName = fields.given_name.value.trim();
        const familyName = fields.family_name.value.trim();
        if (!givenName || !familyName || givenName.length + familyName.length + 1 > 50) {
          throw Error('Escribe tu nombre y tus apellidos con un máximo de 50 caracteres entre los dos.');
        }
        const { error } = await client.functions.invoke('club-community-signup', {
          body: { givenName, familyName, email, password }
        });
        if (error) {
          const reply = await error.context?.json?.().catch(() => null);
          if (reply?.code === 'account_exists') {
            history.replaceState(null, '', '#entrar');
            await render();
          }
          throw reply || error;
        }
      }
      const local = await client.auth.signInWithPassword({ email: alias, password });
      const credentials = !registering && local.error?.code === 'invalid_credentials' && !email.endsWith('@comunidad.eddeli1985.github.io')
        ? await client.auth.signInWithPassword({ email, password })
        : local;
      const { session } = result(credentials);
      fields.password.value = '';
      hideAccountPassword();
      history.replaceState(null, '', destination);
      if (session?.user.id === account?.id && connected) await render();
      else await connect(session);
      if (privateMessages && session?.user.id === profile?.id) {
        const user = session.user.id;
        void privateMessages.onLogin(user, password, page === 'mensajes').then(restored => {
          if (restored && account?.id === user && route().page === 'mensajes') void render();
        }).catch(() => { /* An optional backup or a previous password must never block profile access. */ });
      }
    });
  };

  async function saveProfileImage(user, kind, file) {
    const column = kind + '_path';
    const old = profile?.[column] ?? null;
    const path = file ? user + '/' + kind + '-' + crypto.randomUUID() + '.jpg' : null;
    if (path) result(await pictures.upload(path, file, { contentType: 'image/jpeg' }));
    try {
      const update = profiles().update({ [column]: path }).eq('id', user);
      if (old) update.eq(column, old);
      else update.is(column, null);
      profile = result(await update.select(profileFields).single());
    } catch (error) {
      if (path) await pictures.remove([path]);
      throw error;
    }
    if (old) await pictures.remove([old]);
  }

  function refreshEditorImage(kind, version) {
    const holder = get('current-' + kind);
    if (profile?.[kind + '_path'] && !holder.childNodes.length) {
      const placeholder = el('div');
      placeholder.className = 'editor-preview';
      holder.append(placeholder);
      void image(profile[kind + '_path'], kind === 'cover' ? 'Portada actual' : 'Foto de perfil actual', placeholder);
    }
    if (kind === 'avatar') void showCardPhoto(get('card-photo-edit'), version, true);
  }

  get('profile-form').onsubmit = event => {
    event.preventDefault();
    const fields = event.currentTarget.elements;
    void perform(event.submitter, async () => {
      const user = account.id;
      const data = { display_name: fields.display_name.value.trim(), bio: fields.bio.value.trim() };
      if (data.display_name.length < 2) throw Error('Escribe un nombre visible de al menos dos caracteres.');
      const record = profile ? profiles().update(data).eq('id', user) : profiles().insert(data);
      profile = result(await record.select(profileFields).single());
      history.replaceState(null, '', '#perfil');
      await render();
      notify('Perfil guardado.');
    });
  };

  for (const [kind, message] of [['avatar', 'Foto de perfil retirada.'], ['cover', 'Portada retirada.']]) {
    const option = get('edit-' + kind);
    option.addEventListener('toggle', () => {
      if (option.open && !get('profile').hidden) refreshEditorImage(kind, pageVersion);
    });
    get(kind + '-form').onsubmit = event => {
      event.preventDefault();
      const file = event.currentTarget.elements.image.files[0];
      void perform(event.submitter, async () => {
        const user = account.id;
        const picture = await preparePicture(file, kind === 'avatar' ? 320 : 1280);
        await saveProfileImage(user, kind, picture);
        await render();
        notify(kind === 'avatar' ? 'Foto guardada.' : 'Portada guardada.');
      });
    };
    get('remove-' + kind).onclick = event => {
      void perform(event.currentTarget, async () => {
        await saveProfileImage(account.id, kind, null);
        await render();
        notify(message);
      });
    };
  }

  get('signout').onclick = event => {
    void perform(event.currentTarget, async () => {
      await presence?.leave();
      result(await client.auth.signOut({ scope: 'local' }));
      history.replaceState(null, '', '#perfil');
      await connect(null);
    });
  };

  function videoMime(file) {
    const type = file.type.split(';', 1)[0].trim().toLowerCase();
    if (Object.hasOwn(videoExtensions, type)) return type;
    if (type === 'application/mp4') return 'video/mp4';
    const extension = /\.(mp4|webm)$/i.exec(file.name)?.[1];
    if (extension && (!type || type === 'application/octet-stream' || type === 'binary/octet-stream')) {
      return 'video/' + extension.toLowerCase();
    }
    return '';
  }

  function describeSelectedVideo(file) {
    const size = file && (file.size / bytesPerMB).toLocaleString('es', { maximumFractionDigits: 1 });
    const limit = `MP4 o WebM, hasta ${videoLimitSeconds} segundos y ${videoLimitMB} MB.`;
    get('video-limit').textContent = file ? `Video seleccionado: ${size} MB. ${limit}` : limit;
  }

  function readVideoDuration(file) {
    return new Promise(resolve => {
      const video = el('video');
      const url = URL.createObjectURL(file);
      function finish(duration) {
        clearTimeout(timeout);
        video.onloadedmetadata = null;
        video.onerror = null;
        video.removeAttribute('src');
        video.load();
        URL.revokeObjectURL(url);
        resolve(duration);
      }
      const timeout = setTimeout(() => finish(NaN), 12000);
      video.preload = 'metadata';
      video.onloadedmetadata = () => finish(video.duration);
      video.onerror = () => finish(NaN);
      video.src = url;
    });
  }

  function videoUploadError(error) {
    const code = error?.code || error?.error;
    const status = Number(error?.statusCode || error?.status);
    if (status === 413 || code === 'EntityTooLarge') {
      return 'El servidor rechazó el video por su tamaño. Recórtalo o guárdalo con menor resolución y vuelve a intentarlo.';
    }
    if (status === 401 || status === 403 || code === 'AccessDenied') {
      return 'Tu sesión no pudo subir el video. Vuelve a entrar a tu perfil e inténtalo de nuevo.';
    }
    if (status === 415 || code === 'InvalidMimeType') {
      return 'El servidor no pudo aceptar el formato. Guarda el video como MP4 o WebM y vuelve a seleccionarlo.';
    }
    return 'No se pudo subir el video. Comprueba tu conexión y pulsa Publicar para reintentar.';
  }

  const postForm = get('post-form');
  const trimButton = get('open-video-trim');
  const trimPanel = get('video-trim');
  const trimPreview = get('trim-preview');
  const trimControls = get('trim-controls');
  const trimStart = get('trim-start');
  const trimLength = get('trim-length');
  let trimUrl;
  let preferredTrimLength = videoLimitSeconds;

  function resetVideoTrim(file) {
    trimPreview.pause();
    trimPreview.removeAttribute('src');
    trimPreview.load();
    if (trimUrl) URL.revokeObjectURL(trimUrl);
    trimUrl = null;
    trimControls.disabled = true;
    trimPanel.hidden = true;
    trimButton.hidden = !file || !videoMime(file);
    trimButton.disabled = false;
    trimButton.textContent = 'Recortar video';
    trimButton.setAttribute('aria-expanded', 'false');
  }

  function updateTrimRange() {
    const remaining = Math.floor((trimPreview.duration - trimStart.valueAsNumber + 0.000001) * 10) / 10;
    trimLength.max = Math.min(videoLimitSeconds, remaining);
    trimLength.value = Math.min(preferredTrimLength, Number(trimLength.max));
    for (const [field, output] of [[trimStart, 'trim-start-value'], [trimLength, 'trim-length-value']]) {
      const time = field.valueAsNumber.toLocaleString('es', { maximumFractionDigits: 1 }) + ' s';
      get(output).textContent = time;
      field.setAttribute('aria-valuetext', time);
    }
    trimPreview.pause();
    trimPreview.currentTime = trimStart.valueAsNumber;
  }

  trimButton.onclick = () => {
    const file = postForm.elements.image.files[0];
    if (!trimPanel.hidden) {
      resetVideoTrim(file);
      return;
    }
    trimPanel.hidden = false;
    trimButton.textContent = 'Quitar recorte';
    trimButton.setAttribute('aria-expanded', 'true');
    const mime = videoMime(file);
    trimUrl = URL.createObjectURL(mime === file.type ? file : file.slice(0, file.size, mime));
    trimPreview.src = trimUrl;
  };
  trimPreview.onloadedmetadata = () => {
    const duration = Math.floor(trimPreview.duration * 10) / 10;
    if (!Number.isFinite(duration) || duration < 0.1 || !trimUrl) return;
    trimStart.max = (Math.round(duration * 10) - 1) / 10;
    trimStart.value = 0;
    preferredTrimLength = Math.min(videoLimitSeconds, duration);
    trimControls.disabled = false;
    updateTrimRange();
  };
  trimPreview.onerror = () => {
    if (trimUrl) get('post-upload-status').textContent = 'No se pudo abrir la vista previa. Prueba con otro video MP4 o WebM.';
  };
  trimStart.oninput = updateTrimRange;
  trimLength.oninput = () => {
    preferredTrimLength = trimLength.valueAsNumber;
    updateTrimRange();
  };
  trimPreview.ontimeupdate = () => {
    if (trimPreview.currentTime >= trimStart.valueAsNumber + trimLength.valueAsNumber) trimPreview.pause();
  };
  get('preview-trim').onclick = () => {
    trimPreview.currentTime = trimStart.valueAsNumber;
    void trimPreview.play().catch(() => {
      get('post-upload-status').textContent = 'No se pudo reproducir la vista previa.';
    });
  };

  async function trimVideo(file, mime, range, progress) {
    const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, WebMOutputFormat } =
      await import('https://cdn.jsdelivr.net/npm/mediabunny@1.66.5/dist/bundles/mediabunny.min.mjs');
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const target = new BufferTarget();
    try {
      const format = mime === 'video/mp4' ? new Mp4OutputFormat() : new WebMOutputFormat();
      const output = new Output({ format, target });
      const conversion = await Conversion.init({ input, output, tracks: 'primary', trim: range, showWarnings: false });
      if (!conversion.isValid || conversion.discardedTracks.length) throw Error('No se pudo convertir el video.');
      conversion.onProgress = value => { progress.value = value; };
      await conversion.execute();
      return new Blob([target.buffer], { type: mime });
    } finally {
      input.dispose();
      progress.removeAttribute('value');
    }
  }

  postForm.elements.image.onchange = event => {
    if ((editingPost?.media_type || route().media) === 'video') {
      const file = event.currentTarget.files[0];
      describeSelectedVideo(file);
      resetVideoTrim(file);
    }
    get('post-upload-status').textContent = '';
  };
  postForm.onsubmit = event => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = form.elements;
    const post = editingPost;
    const state = route();
    const story = post?.is_story ?? state.story;
    const isVideo = (post?.media_type || state.media) === 'video';
    const version = pageVersion;
    const session = sessionVersion;
    const progress = get('post-upload-progress');
    const status = get('post-upload-status');
    void perform(event.submitter, async () => {
      const user = account.id;
      const file = fields.image.files[0];
      const caption = fields.caption.value.trim();
      const description = fields.description.value.trim();
      const visibility = fields.visibility.value;
      const trimming = isVideo && !trimPanel.hidden;
      const details = { caption, description, visibility };
      if (post && !file) {
        result(await posts().update(details).eq('id', post.id).eq('author_id', user).select('id').single());
        if (version !== pageVersion || session !== sessionVersion) return;
        history.replaceState(null, '', '#perfil/' + postKind(post).tab);
        await render();
        notify('Cambios guardados.');
        return;
      }
      status.textContent = '';
      let mime = 'image/jpeg';
      let extension = 'jpg';
      let media;
      if (isVideo) {
        if (!file?.size) {
          status.textContent = 'El video está vacío. Elige otro archivo de tu galería.';
          return;
        }
        mime = videoMime(file);
        if (!mime) {
          status.textContent = 'La galería entregó un formato no compatible. Guarda el video como MP4 o WebM y vuelve a seleccionarlo.';
          return;
        }
        extension = videoExtensions[mime];
        media = mime === file.type ? file : file.slice(0, file.size, mime);
      } else {
        media = await preparePicture(file, 1024);
      }
      if (version !== pageVersion || session !== sessionVersion) return;
      const id = post?.id || crypto.randomUUID();
      const prefix = user + '/post-' + id;
      const path = prefix + (post ? '-v-' + crypto.randomUUID() : '') + '.' + extension;
      const bucket = isVideo ? videos : pictures;
      fields.image.disabled = true;
      trimButton.disabled = true;
      progress.hidden = false;
      try {
        if (isVideo) {
          let duration;
          if (trimming && trimControls.disabled) {
            status.textContent = 'Espera a que se abra la vista previa o quita el recorte para volver a intentarlo.';
            return;
          }
          if (trimming) {
            const start = trimStart.valueAsNumber;
            const end = start + trimLength.valueAsNumber;
            trimPreview.pause();
            trimControls.disabled = true;
            status.textContent = 'Preparando el recorte…';
            try {
              const original = media;
              media = await trimVideo(original, mime, { start, end }, progress);
              duration = await readVideoDuration(media);
              if (Number.isFinite(duration) && duration > videoLimitSeconds) {
                // Audio packets and video frames can extend slightly beyond the selected end.
                const adjustedEnd = end - (duration - videoLimitSeconds) - 0.1;
                if (adjustedEnd > start) {
                  media = await trimVideo(original, mime, { start, end: adjustedEnd }, progress);
                  duration = await readVideoDuration(media);
                }
              }
            } catch {
              status.textContent = 'Este navegador no pudo recortar el video. Prueba con otro navegador o recórtalo en tu galería.';
              return;
            } finally {
              trimControls.disabled = false;
            }
          }
          if (media.size > videoLimitMB * bytesPerMB) {
            status.textContent = `El video supera los ${videoLimitMB} MB. Elige un recorte más corto o guárdalo con menor resolución.`;
            return;
          }
          status.textContent = 'Comprobando la duración del video…';
          duration ??= await readVideoDuration(media);
          if (!Number.isFinite(duration) || duration <= 0) {
            status.textContent = 'No pudimos comprobar la duración del video. Guárdalo de nuevo como MP4 o WebM y vuelve a seleccionarlo.';
            return;
          }
          if (duration > videoLimitSeconds) {
            status.textContent = trimming
              ? `El recorte supera los ${videoLimitSeconds} segundos. Reduce la duración seleccionada y vuelve a publicar.`
              : `El video supera los ${videoLimitSeconds} segundos. Pulsa «Recortar video» y elige qué parte conservar.`;
            return;
          }
        }
        if (version !== pageVersion || session !== sessionVersion) return;
        status.textContent = isVideo ? 'Subiendo tu video…' : 'Subiendo tu foto…';
        try {
          result(await bucket.upload(path, media, { contentType: mime }));
        } catch (error) {
          if (!isVideo) throw error;
          status.textContent = videoUploadError(error);
          return;
        }
        if (version !== pageVersion || session !== sessionVersion) {
          if (session === sessionVersion) await bucket.remove([path]).catch(() => {});
          return;
        }
        status.textContent = 'Guardando tu publicación…';
        const mediaFields = isVideo ? { video_path: path } : { image_path: path };
        // Match the preceding path so two replacements cannot both overwrite it.
        const column = isVideo ? 'video_path' : 'image_path';
        const response = post
          ? await posts().update({ ...details, ...mediaFields }).eq('id', id).eq('author_id', user)
            .eq(column, post[column]).select('id').single()
          : await posts().insert({
            id, image_path: prefix + '.jpg', video_path: null, ...mediaFields, ...details, is_story: story === true
          });
        if (response.error) {
          // Without a response from the server, keep the upload in case the write committed.
          if (response.status >= 400 && response.status < 500 && session === sessionVersion) {
            await bucket.remove([path]).catch(() => {});
          }
          if (version === pageVersion) status.textContent = 'No se pudo confirmar el guardado. Revisa el contenido en tu perfil antes de reintentar.';
          return;
        }
        const removed = !post || session === sessionVersion && await removePostMedia(post);
        if (version !== pageVersion || session !== sessionVersion) return;
        status.textContent = '';
        history.replaceState(null, '', post ? '#perfil/' + postKind(post).tab : story ? '#descubrir' : isVideo ? '#perfil/videos' : '#perfil');
        await render();
        if (post) notify(removed ? 'Cambios guardados.' : 'Cambios guardados. No se pudo borrar el archivo anterior.');
        else notify(story ? 'Historia publicada durante 24 horas.' : isVideo ? 'Video publicado.' : 'Foto publicada.');
      } finally {
        fields.image.disabled = false;
        trimButton.disabled = false;
        progress.hidden = true;
      }
    });
  };

  get('more').onclick = event => {
    void perform(event.currentTarget, () => loadFeed(route(), pageVersion, true));
  };
  window.addEventListener('hashchange', render);
  if (location.hash === '#normas') void render();
  window.addEventListener('storage', event => { if (event.key === cardSessionKey) void render(); });
  window.addEventListener('pagehide', event => { if (!event.persisted) clearImages(); });
  client.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => {
      if (session && new URLSearchParams(location.search).get('entrada') === 'correo') {
        const url = new URL(location.href);
        url.searchParams.delete('entrada');
        url.hash = 'perfil';
        history.replaceState(null, '', url);
      }
      void connect(session).catch(error => notify(failure(error)));
    }, 0);
  });
})();
