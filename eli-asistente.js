(() => {
  const appUrl = 'https://ywkqfmxtceyktovyzhbt.supabase.co';
  const appKey = 'sb_publishable_2ZgoXcKwdlpE7RsAj98zbw_7eVCNVCf';
  const clubUrl = 'https://zhqgtbbcnycsieqzbpro.supabase.co';
  const clubKey = 'sb_publishable_d3KzzBG8sXIz_p9YJ1jR4A_2x6xbKJb';
  const endpoint = appUrl + '/functions/v1/whatseli-chat';
  const privateEntry = new URLSearchParams(location.search).get('privado') === '1';
  const get = id => document.getElementById(id);
  const messages = get('messages');
  const status = get('messageStatus');
  const input = get('message');
  const send = get('sendButton');
  const links = {
    citas: ['./#citas-club-eli', 'Pedir cita'],
    tarjetas: ['./eli-gift-card-preview.html', 'Abrir ELI Gift Card'],
    club: ['./#club-eli', 'Abrir el Club ELI'],
    academia: ['./', 'Ir a EDDELI para abrir Academia'],
    eddeli: ['./', 'Abrir EDDELI']
  };
  let client, owner, ready = false, guestQuestions = [], pending, revision = 0, sending = false;
  const greeting = '¡Hola! Soy ELI. ¿En qué te puedo ayudar?';

  function bubble(body, own = false, link) {
    const row = document.createElement('p');
    row.className = own ? 'message mine' : 'message';
    row.textContent = body;
    if (Object.hasOwn(links, link)) {
      const [href, label] = links[link];
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.target = '_top';
      anchor.textContent = label;
      row.append(document.createElement('br'), anchor);
    }
    messages.append(row);
    messages.scrollTop = messages.scrollHeight;
  }

  function paint() {
    input.disabled = !ready || sending;
    send.disabled = !ready || sending;
    send.textContent = pending && !sending ? 'Reintentar' : 'Enviar';
  }

  async function linkedClubClient() {
    const club = window.supabase.createClient(clubUrl, clubKey, {
      auth: {storageKey:'eddeli-club-community-auth', detectSessionInUrl:false}
    });
    const {data:{session}} = await club.auth.getSession();
    if (!session) return null;
    async function exchange(body) {
      const response = await fetch(appUrl + '/functions/v1/whatseli-community-access', {
        method:'POST',
        headers:{Authorization:'Bearer ' + session.access_token, 'Content-Type':'application/json'},
        body:JSON.stringify(body), signal:AbortSignal.timeout(7000)
      });
      if (!response.ok) return null;
      return response.json();
    }
    if (!(await exchange({action:'status'}))?.linked) return null;
    const linked = await exchange({});
    if (!linked) return null;
    club.auth.onAuthStateChange((_event, current) => {
      if (current?.user.id !== session.user.id) invalidate();
    });
    if (linked.legacy) {
      const previous = window.supabase.createClient(appUrl, appKey, {
        auth:{storageKey:'whatseli-anterior-' + session.user.id, detectSessionInUrl:false}
      });
      const {data:{user}} = await previous.auth.getUser();
      return user?.id === linked.chat_id ? previous : null;
    }
    if (!linked.token_hash) return null;
    const temporary = window.supabase.createClient(appUrl, appKey, {
      auth:{persistSession:false, storageKey:'eli-comunidad-temporal', detectSessionInUrl:false}
    });
    const verified = await temporary.auth.verifyOtp({token_hash:linked.token_hash, type:'magiclink'});
    return verified.error ? null : temporary;
  }

  function invalidate() {
    revision++;
    owner = undefined;
    ready = false;
    sending = false;
    guestQuestions = [];
    pending = undefined;
    input.value = '';
    messages.replaceChildren();
    paint();
    location.reload();
  }

  async function loadHistory() {
    const currentRevision = revision;
    const {data, error} = await client.from('whatseli_messages')
      .select('sender,body,id').eq('user_id', owner).order('id',{ascending:false}).limit(100);
    if (error) throw error;
    if (revision !== currentRevision) return;
    messages.replaceChildren();
    bubble(greeting);
    for (const row of data.reverse()) bubble(row.body, row.sender === 'user');
  }

  function startGuest() {
    ready = !privateEntry;
    status.textContent = privateEntry ? 'Vuelve a abrir una sesión de administración.' : '';
    bubble(greeting);
    paint();
  }

  async function init() {
    paint();
    if (!window.supabase) {
      if (!privateEntry) return startGuest();
      throw Error('No pudimos comprobar tu sesión.');
    }
    const primary = window.supabase.createClient(appUrl, appKey, {auth:{detectSessionInUrl:false}});
    const {data:{session}} = await primary.auth.getSession();
    client = session ? primary : privateEntry ? null : await linkedClubClient().catch(() => null);
    if (!client) return startGuest();
    const {data:{user}, error} = await client.auth.getUser();
    if (error || !user) throw Error('No pudimos comprobar tu sesión. Vuelve a abrir ELI.');
    const {data:contact, error:contactError} = await client.from('whatseli_contacts')
      .select('user_id').eq('user_id', user.id).maybeSingle();
    if (contactError) throw contactError;
    if (!contact) return startGuest();
    owner = user.id;
    client.auth.onAuthStateChange((_event, current) => {
      if (current?.user.id !== owner) invalidate();
    });
    await loadHistory();
    ready = true;
    paint();
  }

  get('send').addEventListener('submit', async event => {
    event.preventDefault();
    const message = input.value.trim();
    if (!ready || sending || !message) return;
    if (!pending || pending.message !== message) pending = {message, id:crypto.randomUUID()};
    const request = pending;
    const currentRevision = revision;
    sending = true;
    status.textContent = 'ELI está respondiendo…';
    paint();
    try {
      const headers = {apikey:appKey, 'Content-Type':'application/json'};
      if (owner) {
        const expectedOwner = owner;
        const {data:{session}} = await client.auth.getSession();
        if (revision !== currentRevision) return;
        if (session?.user.id !== expectedOwner) return invalidate();
        headers.Authorization = 'Bearer ' + session.access_token;
      }
      const response = await fetch(owner ? endpoint : endpoint + '/publico', {
        method:'POST', headers,
        body:JSON.stringify(owner ? {message, request_id:request.id} : {message, previous:guestQuestions}),
        signal:AbortSignal.timeout(25000)
      });
      const result = await response.json();
      if (revision !== currentRevision) return;
      if (!response.ok || typeof result.reply !== 'string') throw Error(result.error || 'ELI no pudo responder. Intenta de nuevo.');
      pending = undefined;
      input.value = '';
      bubble(message, true);
      bubble(result.reply, false, result.link);
      if (!owner) guestQuestions = [...guestQuestions, message.slice(0,450)].slice(-2);
      status.textContent = '';
    } catch (error) {
      if (revision === currentRevision) status.textContent = error.message || 'No se pudo enviar la consulta.';
    } finally {
      if (revision === currentRevision) {
        sending = false;
        paint();
        input.focus();
      }
    }
  });

  input.addEventListener('input', () => {
    if (pending && input.value.trim() !== pending.message) {
      pending = undefined;
      status.textContent = '';
      paint();
    }
  });
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Recognition && 'processLocally' in Recognition.prototype) {
    const recognition = new Recognition();
    const dictate = get('dictate');
    recognition.processLocally = true;
    recognition.lang = 'es-ES';
    dictate.hidden = false;
    recognition.onstart = () => dictate.setAttribute('aria-pressed', 'true');
    recognition.onend = () => dictate.setAttribute('aria-pressed', 'false');
    recognition.onresult = event => {
      input.value = Array.from(event.results, result => result[0].transcript).join(' ').slice(0, input.maxLength);
      input.dispatchEvent(new Event('input'));
      input.focus();
    };
    recognition.onerror = () => { status.textContent = 'Puedes escribir tu pregunta si el dictado no está disponible.'; };
    dictate.onclick = () => {
      try {
        if (dictate.getAttribute('aria-pressed') === 'true') recognition.stop();
        else recognition.start();
      } catch {
        status.textContent = 'Puedes escribir tu pregunta si el dictado no está disponible.';
      }
    };
  }
  init().catch(() => { status.textContent = 'ELI no pudo comprobar el acceso. Cierra y vuelve a abrir el asistente.'; });
})();
