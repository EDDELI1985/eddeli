(() => {
  const subtle = () => window.crypto.subtle;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const ecdh = { name: 'ECDH', namedCurve: 'P-256' };
  const pageSize = 40;
  const recipientPageSize = 8;
  const random = size => crypto.getRandomValues(new Uint8Array(size));
  const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
  const decode = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
  const writeKey = (user, value) => deviceKey(user, value);
  const readKey = user => deviceKey(user);
  const envelopeData = user => encoder.encode('EDDELI clave de mensajes v1:' + user);
  const messageData = (thread, sender, id) => encoder.encode(['EDDELI mensaje v1', thread, sender, id].join(':'));
  let database;

  function deviceKey(user, value) {
    database ??= new Promise((resolve, reject) => {
      const request = indexedDB.open('eddeli-club-private-messages', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('device-keys');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    return database.then(db => new Promise((resolve, reject) => {
      const transaction = db.transaction('device-keys', value ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('device-keys');
      const request = value ? store.put(value, user) : store.get(user);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    }));
  }

  async function sealKey(user, key, exported) {
    const nonce = random(12);
    const sealed = await subtle().encrypt({ name: 'AES-GCM', iv: nonce, additionalData: envelopeData(user) }, key, exported);
    return { nonce: encode(nonce), sealed_key: encode(sealed) };
  }

  function unsealKey(user, key, envelope) {
    return subtle().decrypt({
      name: 'AES-GCM', iv: decode(envelope.nonce), additionalData: envelopeData(user)
    }, key, decode(envelope.sealed_key));
  }

  async function passwordKey(password, salt) {
    const input = await subtle().importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
    return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, input,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function deviceIdentity(user, exported, publicKey) {
    const protect = await subtle().generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const envelope = await sealKey(user, protect, exported);
    return {
      publicKey, protect, envelope,
      privateKey: await subtle().importKey('pkcs8', exported, ecdh, false, ['deriveBits'])
    };
  }

  async function createIdentity(user) {
    const pair = await subtle().generateKey(ecdh, true, ['deriveBits']);
    const publicKey = encode(await subtle().exportKey('raw', pair.publicKey));
    const exported = await subtle().exportKey('pkcs8', pair.privateKey);
    return deviceIdentity(user, exported, publicKey);
  }

  async function restoreIdentity(user, exported, publicKey) {
    const key = await subtle().importKey('pkcs8', exported, ecdh, true, ['deriveBits']);
    const { x, y } = await subtle().exportKey('jwk', key);
    const publicPart = await subtle().importKey('jwk', { kty: 'EC', crv: 'P-256', x, y }, ecdh, true, []);
    if (encode(await subtle().exportKey('raw', publicPart)) !== publicKey) throw Error('La clave no pertenece a esta cuenta.');
    const local = await deviceIdentity(user, exported, publicKey);
    await writeKey(user, local);
    return local;
  }

  async function conversationKey(identity, publicKey, thread, user, peerId) {
    const contact = 'contact:' + user + ':' + peerId;
    const known = await readKey(contact);
    if (known && known !== publicKey) throw Error('Cambió la clave de esta conversación. Verifica la identidad de la otra persona antes de continuar.');
    const peer = await subtle().importKey('raw', decode(publicKey), ecdh, false, []);
    const shared = await subtle().deriveBits({ name: 'ECDH', public: peer }, identity.privateKey, 256);
    const base = await subtle().importKey('raw', shared, 'HKDF', false, ['deriveBits', 'deriveKey']);
    const options = { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode(thread) };
    const key = await subtle().deriveKey({ ...options, info: encoder.encode('EDDELI chat v1') }, base,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const proof = await subtle().deriveBits({ ...options, info: encoder.encode('EDDELI verificación v1') }, base, 128);
    if (!known) await writeKey(contact, publicKey);
    const verification = Array.from(new Uint8Array(proof), byte => byte.toString(16).padStart(2, '0')).join('').match(/.{4}/g).join(' ');
    return { key, verification };
  }

  async function encrypt(key, thread, sender, id, text) {
    const nonce = random(12);
    const ciphertext = await subtle().encrypt({
      name: 'AES-GCM', iv: nonce, additionalData: messageData(thread, sender, id)
    }, key, encoder.encode(text));
    return { p_id: id, p_ciphertext: encode(ciphertext), p_nonce: encode(nonce) };
  }

  async function decrypt(key, thread, message) {
    const text = await subtle().decrypt({
      name: 'AES-GCM', iv: decode(message.nonce), additionalData: messageData(thread, message.sender, message.id)
    }, key, decode(message.ciphertext));
    return decoder.decode(text);
  }

  window.eddeliPrivateMessages = ({ client, get, el, link, result, pictureUrl, ownProfile }) => {
    const panel = get('private-messages');
    const badge = get('private-message-count');
    const nav = get('private-messages-link');
    const status = get('dm-status');
    const body = get('dm-body');
    let session;
    let active;
    let ticking = false;
    let badgeRequest = 0;

    function start(user) {
      if (session === user) return;
      session = user;
      ++badgeRequest;
      nav.hidden = !user;
      badge.hidden = true;
      nav.setAttribute('aria-label', 'Mensajes');
      close();
      if (user) void updateBadge();
    }

    function close() {
      active = null;
      status.textContent = '';
      body.replaceChildren();
    }

    function report(error) {
      const code = error?.message;
      if (code === 'dm_follow') return 'Sigue a esta persona para iniciar el chat.';
      if (code === 'dm_recipient') return 'Puedes iniciar un chat con alguien que te sigue.';
      if (code === 'dm_activate') return 'Las dos personas deben activar los mensajes privados para escribir.';
      if (code === 'dm_request') return 'La solicitud cambió. Vuelve a abrir la conversación.';
      if (code === 'dm_session') return 'Vuelve a entrar a tu cuenta para abrir Mensajes.';
      return error instanceof Error ? error.message : 'No se pudo completar la acción. Inténtalo otra vez.';
    }

    function action(text, context, callback, secondary = false) {
      const button = el('button', text);
      button.type = 'button';
      if (secondary) button.className = 'secondary';
      button.onclick = () => run(button, context, callback);
      return button;
    }

    async function run(button, context, callback) {
      if (button.disabled || active !== context) return;
      button.disabled = true;
      status.textContent = '';
      try {
        await callback();
      } catch (error) {
        if (active === context) status.textContent = report(error);
      } finally {
        button.disabled = false;
      }
    }

    const rpc = async (name, args) => result(await client.rpc('club_dm_' + name, args));
    const keyFor = async user => (result(await client.from('club_dm_keys').select('public_key').eq('user_id', user).maybeSingle()))?.public_key;
    const userProfiles = () => client.from('club_community_profiles');

    async function updateBadge() {
      if (!session) return;
      const user = session;
      const request = ++badgeRequest;
      try {
        const unread = Number(await rpc('unread'));
        if (session !== user || request !== badgeRequest) return;
        badge.textContent = unread > 99 ? '99+' : String(unread);
        badge.hidden = !unread;
        nav.setAttribute('aria-label', unread ? `Mensajes, ${unread} sin leer` : 'Mensajes');
      } catch { /* Retain the last known count on a temporary connection error. */ }
    }

    function contactAvatar(person) {
      const avatar = el('span', Array.from(person.display_name)[0].toLocaleUpperCase('es'));
      avatar.className = 'avatar dm-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      if (person.avatar_path && active && pictureUrl) {
        const context = active;
        const path = person.avatar_path;
        if (!context.avatarUrls.has(path)) {
          const url = pictureUrl(path, () => active === context).catch(() => {
            context.avatarUrls.delete(path);
          });
          context.avatarUrls.set(path, url);
        }
        void context.avatarUrls.get(path).then(url => {
          if (!url || active !== context) return;
          const photo = el('img');
          photo.alt = '';
          photo.src = url;
          avatar.replaceChildren(photo);
        });
      }
      return window.clubPresence?.wrap(avatar, person.id, true) ?? avatar;
    }

    function conversationIdentity(person, user) {
      const row = el('h3');
      row.className = 'dm-contact identity';
      row.append(contactAvatar(person), link(person.display_name, '#persona-' + user));
      return row;
    }

    const pendingActivation = new Map();
    const backupFor = async user => result(await client.from('club_dm_backups')
      .select('sealed_key,nonce,password_salt').eq('user_id', user).maybeSingle());

    async function identityStatus(user, activate = true) {
      const [publicKey, local] = await Promise.all([keyFor(user), readKey(user)]);
      if (publicKey) return { publicKey, local: publicKey === local?.publicKey ? local : null };
      if (!activate || !window.crypto?.subtle) return { publicKey: null, local: null };
      if (!pendingActivation.has(user)) {
        const activateDevice = async () => {
          const known = await keyFor(user);
          if (known) return identityStatus(user, false);
          let device = await readKey(user);
          if (!device) {
            device = await createIdentity(user);
            await writeKey(user, device);
          }
          await rpc('activate_device', { p_actor: user, p_public_key: device.publicKey });
          return identityStatus(user, false);
        };
        const activateOnce = navigator.locks
          ? navigator.locks.request('eddeli-dm-activation:' + user, activateDevice)
          : activateDevice();
        pendingActivation.set(user, activateOnce.finally(() => pendingActivation.delete(user)));
      }
      return pendingActivation.get(user);
    }

    async function savePasswordBackup(user, password, identity, previous) {
      const salt = random(16);
      const exported = await unsealKey(user, identity.protect, identity.envelope);
      const envelope = await sealKey(user, await passwordKey(password, salt), exported);
      await rpc('password_backup', {
        p_actor: user, p_public_key: identity.publicKey, p_sealed_key: envelope.sealed_key,
        p_nonce: envelope.nonce, p_salt: encode(salt), p_previous_nonce: previous?.nonce || null
      });
    }

    async function usePassword(user, password, activate = false) {
      const identity = await identityStatus(user, activate);
      if (!identity.publicKey) return false;
      const backup = await backupFor(user);
      if (identity.local) {
        if (identity.local.protect && !backup) {
          await savePasswordBackup(user, password, identity.local, null);
        } else if (identity.local.protect && backup.password_salt) {
          const access = await passwordKey(password, decode(backup.password_salt));
          try { await unsealKey(user, access, backup); }
          catch { await savePasswordBackup(user, password, identity.local, backup); }
        }
        return true;
      }
      if (!backup?.password_salt) return false;
      let exported;
      try {
        exported = await unsealKey(user, await passwordKey(password, decode(backup.password_salt)), backup);
      } catch {
        throw Error('No pudimos abrir el historial con esa contraseña. Si la cambiaste, abre Mensajes en el dispositivo donde ya los usabas.');
      }
      await restoreIdentity(user, exported, identity.publicKey);
      return true;
    }

    async function onLogin(user, password, enteringMessages) {
      if (!window.crypto?.subtle) return false;
      return usePassword(user, password, enteringMessages);
    }

    async function confirmPassword(user, password) {
      const { user: account } = result(await client.auth.getUser());
      if (account?.id !== user || !account.email) throw Error('Vuelve a iniciar sesión para continuar.');
      const confirmed = await client.auth.signInWithPassword({ email: account.email, password });
      if (confirmed.error || confirmed.data.user?.id !== user) throw Error('Revisa la contraseña de tu cuenta de EDDELI.');
    }

    function passwordForm(context, label, onPassword) {
      const form = el('form');
      const field = el('input');
      field.type = 'password';
      field.autocomplete = 'current-password';
      field.required = true;
      const name = el('label', 'Contraseña de EDDELI');
      name.append(field);
      const submit = el('button', label);
      submit.type = 'submit';
      form.append(name, submit);
      form.onsubmit = event => {
        event.preventDefault();
        void run(submit, context, async () => {
          const password = field.value;
          field.value = '';
          await confirmPassword(context.user, password);
          if (active === context) await onPassword(password);
        });
      };
      return form;
    }

    async function identityPanel(context, identity, after) {
      const box = el('div');
      box.className = 'dm-device';
      if (!window.crypto?.subtle || !identity.publicKey) {
        box.append(el('p', 'Abre EDDELI en un navegador compatible con el cifrado para usar Mensajes.'));
        return box;
      }
      const backup = await backupFor(context.user);
      if (backup?.password_salt) {
        box.append(el('p', 'Abre tus conversaciones en este navegador con tu contraseña de EDDELI.'),
          passwordForm(context, 'Abrir mis mensajes', async password => {
            if (await usePassword(context.user, password) && active === context) await after();
          }));
      } else {
        box.append(el('p', 'Tus mensajes están vinculados al navegador donde los activaste. En ese navegador, abre Mensajes y elige «Usar Mensajes en otro dispositivo».'));
        if (backup) {
          const previous = el('details');
          const form = el('form');
          const label = el('label', 'Código anterior de Mensajes');
          const field = el('input');
          field.type = 'password';
          field.autocomplete = 'off';
          field.required = true;
          label.append(field);
          const submit = el('button', 'Recuperar historial anterior');
          submit.type = 'submit';
          form.append(label, submit);
          form.onsubmit = event => {
            event.preventDefault();
            void run(submit, context, async () => {
              const old = field.value.trim();
              field.value = '';
              if (!/^[A-Za-z0-9_-]{43}$/.test(old)) throw Error('Revisa el código anterior de Mensajes.');
              try {
                const bytes = decode(old.replaceAll('-', '+').replaceAll('_', '/') + '=');
                const aes = await subtle().importKey('raw', bytes, 'AES-GCM', false, ['decrypt']);
                await restoreIdentity(context.user, await unsealKey(context.user, aes, backup), identity.publicKey);
              } catch {
                throw Error('Ese código no pudo recuperar tu historial anterior.');
              }
              if (active === context) await after();
            });
          };
          previous.append(el('summary', 'Recuperar un historial de la versión anterior'), form);
          box.append(previous);
        }
      }
      return box;
    }

    async function deviceOptions(context, identity) {
      if (!identity.local?.protect) return null;
      const backup = await backupFor(context.user);
      if (backup?.password_salt) return null;
      const details = el('details');
      details.className = 'dm-device';
      details.append(el('summary', 'Usar Mensajes en otro dispositivo'),
        el('p', 'Vincula tus conversaciones a la contraseña de EDDELI para abrirlas en otro navegador.'),
        passwordForm(context, 'Vincular con mi cuenta', async password => {
          await savePasswordBackup(context.user, password, identity.local, backup);
          if (active !== context) return;
          details.remove();
          status.textContent = 'Ya puedes abrir tus mensajes en otro dispositivo con tu contraseña de EDDELI.';
        }));
      return details;
    }

    async function inbox(context, append = false) {
      const previous = append ? context.inbox?.at(-1) : null;
      const rows = await rpc('inbox', previous ? { p_before: previous.updated_at, p_before_id: previous.id } : {});
      const all = append ? [...context.inbox, ...rows] : rows;
      const ids = [...new Set(all.map(row => row.requester === context.user ? row.recipient : row.requester))];
      const people = ids.length ? result(await userProfiles().select('id,display_name,avatar_path').in('id', ids)) : [];
      if (active !== context) return;
      const signature = JSON.stringify(all);
      if (context.inboxSignature === signature) return;
      context.inbox = all;
      context.inboxSignature = signature;
      const index = new Map(people.map(person => [person.id, person]));
      const list = context.list;
      list.replaceChildren();
      if (!all.length) list.append(el('p', 'Todavía no tienes conversaciones.'));
      for (const row of all) {
        const peer = row.requester === context.user ? row.recipient : row.requester;
        const person = index.get(peer);
        if (!person) continue;
        const item = link('', '#mensajes/' + peer);
        item.className = 'dm-inbox-item';
        const label = el('span', person.display_name);
        if (row.status === 'pending') label.append(el('small', row.recipient === context.user ? 'Solicitud recibida' : 'Solicitud enviada'));
        item.append(contactAvatar(person), label);
        if (Number(row.unread)) {
          const count = el('span', String(row.unread));
          count.className = 'dm-count';
          count.setAttribute('aria-label', row.unread + ' sin leer');
          item.append(count);
        }
        list.append(item);
      }
      if (rows.length === pageSize) list.append(action('Más conversaciones', context, () => inbox(context, true), true));
    }

    function recipientPicker(context) {
      const container = el('div');
      const title = el('h3', 'Nuevo mensaje');
      const label = el('label', 'Buscar entre mis seguidores');
      const search = el('input');
      search.type = 'search';
      search.maxLength = 50;
      search.autocomplete = 'off';
      label.append(search);
      const summary = el('p');
      summary.setAttribute('role', 'status');
      const list = el('div');
      list.className = 'dm-recipient-list';
      container.append(title, label, summary, list);
      let request = 0;
      let debounce;

      async function load(query, version, cursor = null) {
        summary.textContent = 'Buscando seguidores…';
        try {
          const args = { p_query: query, p_limit: recipientPageSize + 1 };
          if (cursor) Object.assign(args, { p_after_name: cursor.sort_name, p_after_id: cursor.id });
          const rows = await rpc('recipients', args);
          if (active !== context || version !== request) return;
          list.querySelector('button')?.remove();
          if (!cursor) list.replaceChildren();
          const visible = rows.slice(0, recipientPageSize);
          for (const person of visible) {
            const contact = link('', '#mensajes/' + person.id);
            contact.className = 'dm-inbox-item';
            contact.setAttribute('aria-label', 'Enviar mensaje a ' + person.display_name);
            const icon = el('span', '✉');
            icon.className = 'dm-recipient-icon';
            icon.setAttribute('aria-hidden', 'true');
            contact.append(contactAvatar(person), el('span', person.display_name), icon);
            list.append(contact);
          }
          summary.textContent = visible.length || cursor ? '' : query
            ? 'Ningún seguidor coincide con ese nombre.'
            : 'Cuando alguien te siga, podrás elegirlo aquí para escribirle.';
          if (rows.length > recipientPageSize) {
            list.append(action('Ver más seguidores', context, () => load(query, version, visible.at(-1)), true));
          }
        } catch {
          if (active !== context || version !== request) return;
          summary.textContent = 'No pudimos cargar tus seguidores.';
          if (!cursor) list.append(action('Reintentar', context, () => {
            list.replaceChildren();
            return load(query, version);
          }, true));
        }
      }

      search.oninput = () => {
        clearTimeout(debounce);
        const query = search.value.trim();
        const version = ++request;
        list.replaceChildren();
        debounce = setTimeout(() => {
          if (active === context) void load(query, version);
        }, 240);
      };
      void load('', ++request);
      return container;
    }

    async function findThread(context) {
      return result(await client.from('club_dm_threads').select('*').or(
        `and(requester.eq.${context.user},recipient.eq.${context.peer}),and(recipient.eq.${context.user},requester.eq.${context.peer})`
      ).maybeSingle());
    }

    async function openThread(context) {
      return rpc('open', { p_actor: context.user, p_peer: context.peer });
    }

    function fillMessages(context, model, older = false) {
      const task = (model.messageUpdate || Promise.resolve()).catch(() => {}).then(() => loadMessages(context, model, older));
      model.messageUpdate = task;
      return task;
    }

    async function loadMessages(context, model, older) {
      const { thread, crypto, timeline, olderButton } = model;
      if (!thread || !crypto || active !== context || context.model !== model) return;
      const newer = !older && model.newest > 0;
      let query = client.from('club_dm_messages').select('position,id,sender,ciphertext,nonce,created_at')
        .eq('thread_id', thread.id).order('position', { ascending: newer }).limit(pageSize);
      if (older) query = query.lt('position', model.oldest);
      if (newer) query = query.gt('position', model.newest);
      const rows = result(await query);
      if (active !== context || context.model !== model) return;
      if (!rows.length) {
        if (!older) await markRead(context, model);
        return;
      }
      if (!newer) rows.reverse();
      const items = await Promise.all(rows.map(async row => {
        let text;
        try { text = await decrypt(crypto.key, thread.id, row); }
        catch { text = 'No se pudo verificar este mensaje.'; }
        const item = el('li');
        const mine = row.sender === context.user;
        if (mine) item.className = 'dm-mine';
        const author = el('span', mine ? 'Tú' : model.person.display_name);
        author.className = 'dm-message-detail';
        const time = el('time', new Date(row.created_at).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }));
        time.className = 'dm-message-detail';
        time.dateTime = row.created_at;
        const bubble = el('div');
        bubble.className = 'dm-message-text';
        bubble.append(author, el('p', text), time);
        item.append(contactAvatar(mine ? ownProfile() || { display_name: 'Tú' } : model.person), bubble);
        return item;
      }));
      if (active !== context || context.model !== model) return;
      if (older || model.newest === 0) {
        model.oldest = Number(rows[0].position);
        olderButton.hidden = model.oldest <= 1;
      }
      if (older) timeline.prepend(...items);
      else {
        const wasNearBottom = timeline.scrollHeight - timeline.clientHeight - timeline.scrollTop < 100;
        timeline.append(...items);
        if (wasNearBottom || !model.newest) timeline.scrollTop = timeline.scrollHeight;
        model.newest = Number(rows.at(-1).position);
        if (rows.some(row => row.sender !== context.user)) model.pendingRead = model.newest;
        await markRead(context, model);
      }
    }

    async function markRead(context, model) {
      if (!model.pendingRead || document.visibilityState !== 'visible') return;
      await rpc('read', { p_actor: context.user, p_thread: model.thread.id, p_position: model.pendingRead });
      model.pendingRead = null;
      void updateBadge();
    }

    function chatForm(context, model) {
      const form = el('form');
      const label = el('label', 'Mensaje para ' + model.person.display_name);
      const field = el('textarea');
      field.rows = 3;
      field.required = true;
      field.maxLength = 2000;
      field.placeholder = 'Escribe un mensaje…';
      label.append(field);
      const button = el('button', 'Enviar');
      button.type = 'submit';
      form.append(label, button);
      let attempt;
      form.onsubmit = event => {
        event.preventDefault();
        void run(button, context, async () => {
          const text = field.value.trim();
          if (!text) return;
          if (!model.thread) model.thread = await openThread(context);
          if (active !== context || context.model !== model) return;
          if (!model.crypto) model.crypto = await conversationKey(model.identity.local, model.peerKey, model.thread.id, context.user, context.peer);
          if (attempt?.text !== text) {
            attempt = { text, data: await encrypt(model.crypto.key, model.thread.id, context.user, crypto.randomUUID(), text) };
          }
          if (active !== context) return;
          await rpc('send', { p_actor: context.user, p_thread: model.thread.id, ...attempt.data });
          attempt = undefined;
          if (active !== context) return;
          field.value = '';
          await chat(context);
          void updateBadge();
        });
      };
      return form;
    }

    async function chat(context, refreshing = false) {
      const [thread, person, identity, peerKey, follower] = await Promise.all([
        findThread(context),
        userProfiles().select('id,display_name,avatar_path').eq('id', context.peer).maybeSingle().then(result),
        identityStatus(context.user),
        keyFor(context.peer),
        client.from('club_community_follows').select('follower_id').eq('follower_id', context.peer).eq('followed_id', context.user).maybeSingle().then(result)
      ]);
      if (active !== context) return;
      if (!person) { body.replaceChildren(el('p', 'Este perfil no está disponible.')); return; }
      const signature = JSON.stringify([thread?.id, thread?.status, thread?.status === 'pending' && thread.last_position > 0, peerKey, Boolean(identity.local), Boolean(follower)]);
      if (refreshing && context.model?.signature === signature) {
        await fillMessages(context, context.model);
        return;
      }
      const model = { person, thread, identity, peerKey, signature, newest: 0 };
      if (thread && identity.local && peerKey) model.crypto = await conversationKey(identity.local, peerKey, thread.id, context.user, context.peer);
      if (active !== context) return;
      context.model = model;
      const header = conversationIdentity(person, context.peer);
      body.replaceChildren(header);
      if (thread?.status === 'declined') {
        body.append(el('p', 'Esta solicitud se cerró.'));
        return;
      }
      if (!thread && !follower) {
        body.append(el('p', 'Solo puedes iniciar un chat con alguien que te sigue.'), link('Elegir de mis seguidores', '#mensajes'));
        return;
      }
      const incoming = thread?.status === 'pending' && thread.recipient === context.user;
      if (incoming) {
        const buttons = el('div');
        buttons.className = 'account-actions';
        const decide = accept => async () => {
          await rpc('decide', { p_actor: context.user, p_thread: thread.id, p_accept: accept });
          if (active !== context) return;
          await chat(context);
          void updateBadge();
        };
        if (identity.local) buttons.append(action('Aceptar solicitud', context, decide(true)));
        buttons.append(action('Rechazar solicitud', context, decide(false), true));
        body.append(el('p', 'Solicitud de mensaje privado'), buttons);
      }
      if (!identity.local) {
        const device = await identityPanel(context, identity, () => chat(context));
        if (active === context) body.append(device);
        return;
      }
      if (model.crypto) {
        const details = el('details');
        details.className = 'dm-verification';
        details.append(el('summary', 'Verificar cifrado'), el('p', 'Compara este código con el de la otra persona por un medio de confianza.'), el('code', model.crypto.verification));
        model.timeline = el('ol');
        model.timeline.className = 'dm-timeline';
        model.timeline.setAttribute('aria-label', 'Conversación privada');
        model.timeline.setAttribute('aria-live', 'polite');
        model.olderButton = action('Mensajes anteriores', context, () => fillMessages(context, model, true), true);
        model.olderButton.hidden = true;
        body.append(details, model.olderButton, model.timeline);
        await fillMessages(context, model);
        if (active !== context || context.model !== model) return;
      }
      if (incoming) return;
      if (!peerKey && !thread) {
        body.append(el('p', `Envía una solicitud para empezar a conversar con ${person.display_name} cuando abra Mensajes.`),
          action('Enviar solicitud privada', context, async () => {
            await openThread(context);
            if (active === context) await chat(context);
          }));
        return;
      }
      if (thread?.status === 'pending' && (!peerKey || !follower || Number(thread.last_position) > 0)) {
        body.append(el('p', 'Solicitud enviada. Podrás volver a escribir cuando la otra persona la acepte.'));
      } else if (peerKey) {
        if (!thread) body.append(el('p', 'Tu primer mensaje llegará como una solicitud privada.'));
        body.append(chatForm(context, model));
      }
    }

    async function open(peer) {
      close();
      if (!session) return;
      const context = { user: session, peer, avatarUrls: new Map() };
      active = context;
      get('dm-back').hidden = !peer;
      get('dm-title').textContent = peer ? 'Mensaje privado' : 'Mensajes privados';
      status.textContent = 'Cargando…';
      try {
        if (peer) await chat(context);
        else {
          const identity = await identityStatus(context.user);
          if (active !== context) return;
          const device = identity.local ? await deviceOptions(context, identity) : await identityPanel(context, identity, () => open(null));
          if (active !== context) return;
          body.append(recipientPicker(context), el('h3', 'Conversaciones'));
          context.list = el('div');
          body.append(context.list);
          if (device) body.append(device);
          await inbox(context);
        }
        if (active === context) status.textContent = '';
      } catch (error) {
        if (active === context) {
          status.textContent = report(error);
          body.append(action('Volver a intentar', context, () => open(peer), true));
        }
      }
    }

    async function refresh() {
      if (!session || document.visibilityState !== 'visible' || ticking) return;
      ticking = true;
      try {
        const context = active;
        if (context && !panel.hidden) {
          if (context.peer && context.model) {
            // Keep an unfinished message or a device activation form on screen while the user is typing.
            if (!body.querySelector('.dm-device') && !body.querySelector('textarea')?.value) await chat(context, true);
            else if (context.model.timeline) await fillMessages(context, context.model);
          } else if (context.list && (context.inbox?.length || 0) <= pageSize) await inbox(context);
        }
      } catch { /* A transient refresh does not interrupt an open conversation. */ }
      finally {
        ticking = false;
        if (session) void updateBadge();
      }
    }

    window.setInterval(refresh, 12000);
    document.addEventListener('visibilitychange', refresh);
    return { start, open, close, onLogin };
  };
})();
