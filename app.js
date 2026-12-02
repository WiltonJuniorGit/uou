/* Uouestudos local-first: browser storage is for a single-device prototype only. */
(() => {
  "use strict";

  // Chave usada para armazenar os dados da comunidade no armazenamento local do navegador.
  const DB_KEY = "uouestudos.local.v1";
  // Chave que identifica a conta conectada neste navegador.
  const SESSION_KEY = "uouestudos.session.v1";
  // Limite de tamanho de arquivos anexados no modo local (500 KB).
  const MAX_UPLOAD_BYTES = 500 * 1024;
  // Elemento da página onde são montadas as telas e a navegação principal.
  const root = document.getElementById("app");
  // Elemento separado onde são exibidas janelas modais.
  const modalRoot = document.getElementById("modal-root");
  // Estrutura vazia usada para iniciar ou recuperar o banco local.
  const emptyDB = { users: [], schools: [], posts: [], stories: [], reports: [] };
  // Carrega os dados salvos antes de renderizar as telas.
  let db = loadDB();
  // Guarda a aba selecionada na página de perfil.
  let profileTab = "posts";
  // Guarda o termo digitado na busca de escolas.
  let schoolSearch = "";

  // Lê e valida os dados persistidos no navegador.
  function loadDB() {
    try {
      // Converte o JSON salvo; sem conteúdo, usa a estrutura inicial vazia.
      const value = JSON.parse(localStorage.getItem(DB_KEY) || "null");
      // Se não houver um objeto válido, devolve uma cópia dos dados vazios.
      if (!value || typeof value !== "object") return structuredCloneSafe(emptyDB);
      // Combina valores padrão com os dados existentes para manter campos novos compatíveis.
      return { ...structuredCloneSafe(emptyDB), ...value };
    } catch (error) {
      // Registra falhas de leitura e inicia com dados vazios para manter a aplicação utilizável.
      console.error("Não foi possível ler os dados locais.", error);
      return structuredCloneSafe(emptyDB);
    }
  }
  // Faz uma cópia profunda simples de dados serializáveis para evitar compartilhar referências.
  function structuredCloneSafe(value) { return JSON.parse(JSON.stringify(value)); }
  // Salva o banco atual no navegador e informa sucesso ou falha ao usuário.
  function saveDB() {
    try {
      // Serializa todos os dados da aplicação antes de gravá-los.
      localStorage.setItem(DB_KEY, JSON.stringify(db));
      // Informa ao fluxo chamador que o salvamento terminou com sucesso.
      return true;
    } catch (error) {
      // Informa no console e na interface quando o navegador não consegue armazenar os dados.
      console.error("Não foi possível salvar. O armazenamento local pode estar cheio.", error);
      notify("Não foi possível salvar: o armazenamento deste navegador pode estar cheio. Remova anexos antigos ou exporte seus dados antes de continuar.", "error");
      // Informa ao fluxo chamador que não deve tratar o salvamento como concluído.
      return false;
    }
  }
  // Adiciona a conta atual à escola ou registra uma solicitação que aguarda aprovação.
  function joinSchool(school) {
    // Recupera a conta ativa para aplicar a associação ao usuário correto.
    const user = currentUser();
    // Impede entrada em escola inexistente ou duplicação de associação.
    if (!school || isMember(school, user)) return false;
    // Se a escola exige aprovação, registra a conta na lista de solicitações pendentes.
    if (school.requireApproval && !canAdmin(school, user)) {
      // Inicializa a lista antiga ou inexistente de solicitações pendentes.
      school.pendingIds ||= [];
      // Evita inserir o mesmo pedido mais de uma vez.
      if (!school.pendingIds.includes(user.id)) school.pendingIds.push(user.id);
      // Persiste o pedido e abre a página da escola para exibir seu estado.
      if (saveDB()) { notify("Solicitação enviada para aprovação.", "success"); setRoute(`/school/${school.id}`); }
      return false;
    }
    // Adiciona o usuário como membro, salva e abre a página da escola.
    // Registra o identificador do usuário na lista de membros.
    school.memberIds.push(user.id);
    // Interrompe o fluxo se a alteração não puder ser persistida.
    if (!saveDB()) return false;
    // Abre a página da escola depois que a associação foi salva.
    setRoute(`/school/${school.id}`);
    // Sinaliza que a entrada foi concluída sem aprovação pendente.
    return true;
  }
  // Localiza a conta autenticada usando o identificador salvo na sessão local.
  function currentUser() {
    // Lê o identificador gravado no login atual.
    const id = localStorage.getItem(SESSION_KEY);
    // Retorna a conta correspondente ou null quando nenhuma conta está conectada.
    return db.users.find(user => user.id === id) || null;
  }
  // Gera identificadores únicos para contas, escolas, publicações e demais registros.
  function id() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
  // Converte caracteres especiais em entidades HTML antes de inserir texto do usuário na página.
  function esc(value = "") {
    // Substitui cada caractere especial para que dados digitados sejam exibidos como texto seguro.
    return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  }
  // Formata datas para português brasileiro; devolve texto vazio se a data for inválida.
  function dateLabel(value) {
    try { return new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }
    // Evita quebrar a tela se o valor recebido não puder ser convertido em data.
    catch { return ""; }
  }
  // Mostra uma notificação temporária para confirmar ações ou avisar sobre erros.
  function notify(message, type = "") {
    const old = document.querySelector(".toast");
    // Remove qualquer notificação anterior para não empilhar mensagens na tela.
    if (old) old.remove();
    const toast = document.createElement("div");
    // Define as classes que controlam a aparência visual da notificação.
    toast.className = `toast notice ${type}`;
    // Insere a mensagem como texto para evitar interpretar conteúdo como HTML.
    toast.textContent = message;
    // Posiciona a notificação acima do conteúdo e limita sua largura em telas pequenas.
    toast.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:90;max-width:min(420px,calc(100vw - 36px));box-shadow:0 10px 40px #0008";
    document.body.append(toast);
    // Retira a notificação automaticamente após alguns segundos.
    setTimeout(() => toast.remove(), 4200);
  }
  // Navega para uma tela atualizando o fragmento da URL do site.
  function setRoute(route) { location.hash = route.startsWith("#") ? route : `#${route}`; }
  // Divide a rota atual em segmentos para selecionar página, escola e painel.
  function routeParts() { return (location.hash.slice(1) || "/home").split("/").filter(Boolean); }
  // Monta o avatar do usuário com imagem ou inicial do nome.
  function avatar(user, size = "") {
    // Usa a foto existente ou a primeira letra do nome/usuário como alternativa.
    const content = user && user.avatar ? `<img src="${user.avatar}" alt="">` : esc((user?.name || user?.username || "?").trim().charAt(0).toUpperCase());
    // Devolve o elemento visual do avatar com a classe de tamanho solicitada.
    return `<span class="avatar ${size}">${content}</span>`;
  }
  // Procura uma escola pelo identificador no banco local.
  // Retorna a escola correspondente ou undefined se o identificador não estiver cadastrado.
  function getSchool(schoolId) { return db.schools.find(school => school.id === schoolId); }
  // Verifica se a conta indicada possui permissão administrativa na escola.
  // Converte a validação de escola, usuário e lista administrativa em um booleano.
  function canAdmin(school, user = currentUser()) { return Boolean(school && user && school.adminIds.includes(user.id)); }
  // Verifica se a conta indicada pertence à escola.
  // Confere se a lista de membros contém o identificador da conta.
  function isMember(school, user = currentUser()) { return Boolean(school && user && school.memberIds.includes(user.id)); }
  // Obtém o nome de uma conta pelo identificador ou informa que ela foi removida.
  function memberName(userId) {
    // Procura a conta associada ao identificador recebido.
    const user = db.users.find(item => item.id === userId);
    // Exibe o nome salvo ou uma indicação para contas que não existem mais.
    return user ? user.name : "Conta removida";
  }
  // Exibe o aviso de que autenticação e dados ainda funcionam somente localmente.
  function authNotice() {
    // Consulta se existe configuração do Firebase, sem substituir o funcionamento local atual.
    const configured = window.UOUFirebase?.isConfigured();
    // Retorna o aviso de protótipo local exibido em login, cadastro e ajuda.
    return `<div class="notice warning"><strong>Modo local.</strong> ${configured ? "A configuração do Firebase foi preenchida, mas as telas ainda usam armazenamento local." : "O Firebase ainda não está configurado."} Autenticação real, sincronização, arquivos compartilhados e permissões seguras dependem de concluir a integração. Não use dados pessoais ou senhas reais.</div>`;
  }
  // Desenha o conteúdo da tela atual e, quando aplicável, inclui navegação e rodapé.
  function shell(content, options = {}) {
    // Obtém a conta conectada para decidir quais partes comuns da página mostrar.
    const user = currentUser();
    // Oculta a barra para telas que pedem isso e para visitantes sem sessão.
    const showHeader = options.header !== false && user;
    // Substitui o conteúdo da aplicação pelo cabeçalho, tela e aviso de modo local.
    root.innerHTML = `${showHeader ? header(user) : ""}${content}${showHeader ? `<p class="footer-note">Modo local · Firebase ainda não conectado · dados somente neste navegador</p>` : ""}`;
    // Para telas públicas sem usuário, mostra os links de entrar e cadastrar.
    if (!user && options.header !== false) root.insertAdjacentHTML("afterbegin", header(null));
  }
  // Gera a barra superior com navegação, busca, conta e botão de saída.
  function header(user) {
    // Define opções de navegação diferentes para usuário autenticado e visitante.
    const nav = user ? `
      <a href="#/home" class="${routeParts()[0] === "home" ? "active" : ""}">Início</a>
      <a href="#/schools" class="${routeParts()[0] === "schools" ? "active" : ""}">Escolas</a>
      <a href="#/profile" class="${routeParts()[0] === "profile" ? "active" : ""}">Perfil</a>
      <a href="#/help" class="${routeParts()[0] === "help" ? "active" : ""}">Ajuda</a>
      ${user.adminIds?.length ? `<a href="#/admin" class="admin-link ${routeParts()[0] === "admin" ? "active" : ""}">Painel ADM</a>` : ""}
      <button type="button" data-action="logout" title="Sair">Sair</button>` : `<a href="#/login">Entrar</a><a href="#/register">Cadastrar</a>`;
    // Monta a barra visual e os controles de navegação adequados ao estado da conta.
    return `<header class="topbar">
      <a class="brand" href="${user ? "#/home" : "#/login"}"><span class="brand-mark">U</span><span>UOU<small>Uouestudos</small></span></a>
      ${user ? `<label class="search"><span>⌕</span><input aria-label="Pesquisar escolas" placeholder="Pesquisar escolas..." value="${esc(schoolSearch)}" data-action="global-search"></label>` : ""}
      <nav class="nav" aria-label="Navegação principal">${nav}</nav>
      ${user ? `<a class="account-link" href="#/profile">${avatar(user)}<span class="account-name">${esc(user.name)}</span></a>` : ""}
    </header>`;
  }
  // Seleciona e renderiza a tela correspondente à rota atual.
  function render() {
    // Recarrega o banco para refletir alterações feitas no armazenamento local.
    db = loadDB();
    // Separa a rota em segmentos como nome da página, identificador e aba.
    const parts = routeParts();
    // Identifica a sessão para bloquear rotas privadas quando não há login.
    const user = currentUser();
    // Exige autenticação para qualquer rota diferente de entrar ou cadastrar.
    if (!user && !["login", "register"].includes(parts[0])) return renderAuth("login");
    // Abre as telas públicas de autenticação quando solicitadas.
    if (parts[0] === "login" || parts[0] === "register") return renderAuth(parts[0]);
    // Direciona as demais rotas para suas respectivas páginas do site.
    if (parts[0] === "home") return renderHome();
    if (parts[0] === "schools") return parts[1] === "new" ? renderSchoolCreate() : renderSchools();
    if (parts[0] === "school") return renderSchool(parts[1], parts[2] || "feed");
    if (parts[0] === "admin") return renderAdmin(parts[1], parts[2] || "overview");
    if (parts[0] === "post") return renderSharedPost(parts[1]);
    if (parts[0] === "profile") return renderProfile();
    if (parts[0] === "help") return renderHelp();
    // Redireciona qualquer rota desconhecida para o início.
    return setRoute("/home");
  }

  // Desenha o formulário de entrada ou cadastro conforme o modo recebido.
  function renderAuth(mode) {
    // Define se o formulário exibido deve conter os campos de cadastro.
    const register = mode === "register";
    // Monta o formulário adequado e oculta a barra de navegação nesta tela pública.
    shell(`<main class="auth-wrap"><section class="auth-card card">
      <a class="brand" href="#/login"><span class="brand-mark">U</span><span>UOU<small>Uouestudos</small></span></a>
      <h1>${register ? "Criar conta" : "Boas-vindas"}</h1>
      <p class="muted">${register ? "Crie seu perfil para começar." : "Entre para continuar para sua comunidade escolar."}</p>
      ${authNotice()}
      <form data-form="${register ? "register" : "login"}" class="stack" style="gap:0;margin-top:18px">
        ${register ? `<div class="field"><label for="name">Nome</label><input id="name" name="name" required maxlength="70" autocomplete="name"></div>
          <div class="field"><label for="username">Nome de usuário</label><input id="username" name="username" required minlength="3" maxlength="24" pattern="[A-Za-z0-9_]+" autocomplete="username"><small class="muted">Letras, números e _</small></div>
          <div class="field"><label for="email">E-mail</label><input id="email" name="email" type="email" required autocomplete="email"></div>` :
          `<div class="field"><label for="login">E-mail ou nome de usuário</label><input id="login" name="login" required autocomplete="username"></div>`}
        <div class="field"><label for="password">Senha</label><input id="password" name="password" type="password" required minlength="8" autocomplete="${register ? "new-password" : "current-password"}"></div>
        ${register ? `<div class="field"><label for="confirm">Confirmar senha</label><input id="confirm" name="confirm" type="password" required minlength="8" autocomplete="new-password"></div>` : ""}
        <button class="button" type="submit">${register ? "Cadastrar" : "Entrar"}</button>
      </form>
      <p class="muted small" style="margin:18px 0 0">${register ? `Já tem conta? <a href="#/login">Entrar</a>` : `Ainda não tem conta? <a href="#/register">Cadastrar</a>`}</p>
    </section></main>`, { header: false });
  }

  // Encaminha a senha e o salt ao serviço local de criação de hash.
  async function passwordDigest(password, salt) {
    // Aguarda o serviço de senha devolver o hash correspondente à senha e ao salt.
    return window.UOUPasswords.digest(password, salt);
  }
  // Valida e processa o cadastro de uma conta ou a autenticação de uma conta existente.
  async function handleAuth(form) {
    // Lê os campos preenchidos pelo usuário em um objeto chave/valor.
    const fields = Object.fromEntries(new FormData(form).entries());
    // No cadastro, normaliza identificadores e valida senha e duplicidade antes de salvar.
    if (form.dataset.form === "register") {
      // Remove espaços e padroniza maiúsculas para evitar duplicidades de usuário/e-mail.
      const username = fields.username.trim().toLowerCase();
      const email = fields.email.trim().toLowerCase();
      // Interrompe o cadastro e mostra erro se as duas senhas forem diferentes.
      if (fields.password !== fields.confirm) return notify("As senhas não conferem.", "error");
      // Impede criar outra conta com um e-mail ou nome de usuário já usado.
      if (db.users.some(user => user.username === username || user.email === email)) return notify("Este usuário ou e-mail já está cadastrado neste navegador.", "error");
      // Gera um salt independente para proteger o hash da senha desta conta.
      const salt = id();
      try {
        // Gera hash da senha, cria a conta e persiste os dados sem armazenar a senha original.
        const passwordHash = await passwordDigest(fields.password, salt);
        // Cria o objeto da conta com perfil, permissões e listas iniciais vazias.
        const user = { id: id(), name: fields.name.trim(), username, email, salt, passwordHash, avatar: "", bio: "", adminIds: [], savedPostIds: [], createdAt: new Date().toISOString() };
        // Adiciona a conta recém-criada ao banco em memória.
        db.users.push(user);
        // Se a gravação falhar, remove a conta da memória e encerra o cadastro.
        if (!saveDB()) { db.users = db.users.filter(item => item.id !== user.id); return; }
        // Inicia a sessão local da nova conta.
        localStorage.setItem(SESSION_KEY, user.id);
        // Abre o início e atualiza seu conteúdo após o cadastro.
        setRoute("/home");
        render();
      } catch (error) { notify(error.message || "Não foi possível criar a conta.", "error"); }
      return;
    }
    // No login, procura a conta por e-mail ou nome de usuário.
    // Normaliza o identificador informado para fazer a busca sem diferenciar maiúsculas.
    const login = fields.login.trim().toLowerCase();
    // Procura a conta usando o e-mail ou o nome de usuário digitado.
    const user = db.users.find(item => item.email === login || item.username === login);
    // Avisa e interrompe quando não há conta correspondente neste navegador.
    if (!user) return notify("Conta não encontrada neste navegador.", "error");
    try {
      // Compara o hash informado com o hash guardado antes de iniciar a sessão local.
      if (await passwordDigest(fields.password, user.salt) !== user.passwordHash) return notify("Senha incorreta.", "error");
      // Marca a conta encontrada como sessão ativa neste navegador.
      localStorage.setItem(SESSION_KEY, user.id);
      // Redireciona à página inicial e renderiza a sessão autenticada.
      setRoute("/home");
      render();
    } catch (error) { notify(error.message || "Não foi possível entrar.", "error"); }
  }

  // Monta o início com stories, publicações, eventos e escolas acompanhadas pela conta.
  function renderHome() {
    // Recupera a conta para personalizar o conteúdo do feed.
    const user = currentUser();
    // Seleciona as escolas em que a pessoa participa para filtrar o conteúdo do início.
    const followedSchools = db.schools.filter(school => isMember(school, user));
    // Mostra publicações gerais e publicações das escolas da pessoa, da mais recente à mais antiga.
    const posts = db.posts.filter(post => !post.schoolId || followedSchools.some(school => school.id === post.schoolId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    // Exibe apenas stories ainda válidos e permitidos para as escolas acompanhadas.
    const stories = db.stories.filter(story => story.expiresAt > Date.now() && (!story.schoolId || followedSchools.some(school => school.id === story.schoolId)));
    // Reúne eventos futuros das escolas acompanhadas, ordena por data e limita a três resultados.
    const upcomingEvents = followedSchools.flatMap(school => (school.events || []).map(event => ({ ...event, schoolId: school.id, schoolName: school.name })))
      .filter(event => new Date(`${event.date}T00:00:00`) >= new Date(new Date().toDateString()))
      .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
    // Constrói a tela inicial com os stories, publicações e painéis laterais.
    shell(`<main class="main">
      <div class="feed-layout"><section class="stack">
        <section class="stories-panel card card-pad"><div class="row between"><div><h2 style="margin-bottom:4px">Stories</h2><span class="muted small">Pessoas e escolas que você acompanha</span></div><button class="button secondary" data-action="story-create">＋ Adicionar story</button></div>
          <div class="story-row" style="margin-top:14px">${stories.length ? stories.map(story => `<button class="story" data-action="story-open" data-id="${story.id}">${avatar(db.users.find(item => item.id === story.userId))}<span>${esc(memberName(story.userId))}</span></button>`).join("") : `<span class="muted small">Ainda não há stories.</span>`}</div>
        </section>
        <section class="compose-card card card-pad"><div class="row">${avatar(user)}<button class="compose-trigger" data-action="post-create">No que você está pensando?</button></div><div class="row between compose-tools"><span class="muted small">Texto, foto, vídeo ou arquivo</span><button class="button" data-action="post-create">Publicar</button></div></section>
        ${posts.length ? posts.map(postCard).join("") : `<section class="card empty"><strong>Ainda não há publicações.</strong>Quando alguém publicar, você verá o conteúdo aqui.</section>`}
      </section><aside class="feed-aside stack">
        <section class="card card-pad"><div class="row between"><h3>Eventos das escolas</h3><a class="small" href="#/schools">Ver escolas →</a></div>${upcomingEvents.length ? `<div class="stack">${upcomingEvents.map(event => `<a class="event-preview" href="#/school/${event.schoolId}/events"><strong>${esc(event.title)}</strong><span>${new Date(`${event.date}T00:00:00`).toLocaleDateString("pt-BR")}${event.time ? ` · ${esc(event.time)}` : ""}</span><small>${esc(event.schoolName)}</small></a>`).join("")}</div>` : `<p class="muted small">Nenhum evento cadastrado nas suas escolas.</p>`}</section>
        <section class="card card-pad"><h3>Suas escolas</h3>${followedSchools.length ? `<div class="stack">${followedSchools.slice(0,5).map(school => `<a class="row" href="#/school/${school.id}"><span class="avatar">⌂</span><span>${esc(school.name)}</span></a>`).join("")}</div>` : `<p class="muted small">Você ainda não entrou em uma escola.</p>`}<a class="button secondary" style="width:100%;margin-top:14px" href="#/schools">Explorar escolas</a></section>
      </aside></div>
    </main>`);
  }
  // Constrói um cartão do feed com autor, mídia, curtidas, comentários e ações disponíveis.
  function postCard(post) {
    // Obtém a conta conectada, usada para marcar ações próprias e salvas.
    const user = currentUser();
    // Busca informações do autor e da escola para preencher o cabeçalho da publicação.
    const author = db.users.find(item => item.id === post.userId);
    const school = post.schoolId ? getSchool(post.schoolId) : null;
    // Prepara comentários e identifica se a conta atual curtiu ou salvou a publicação.
    const comments = post.comments || [];
    const liked = (post.likes || []).includes(user.id);
    const saved = (user.savedPostIds || []).includes(post.id);
    // Escolhe como exibir um anexo: imagem, vídeo ou link para baixar outro tipo de arquivo.
    const media = post.attachment ? post.attachment.type.startsWith("image/") ? `<img class="post-media" src="${post.attachment.data}" alt="${esc(post.attachment.name)}">` :
      post.attachment.type.startsWith("video/") ? `<video class="post-media" controls src="${post.attachment.data}"></video>` :
        `<a class="pill" href="${post.attachment.data}" download="${esc(post.attachment.name)}">📎 ${esc(post.attachment.name)}</a>` : "";
    // Gera o cartão com dados escapados, controles de interação e comentários quando abertos.
    return `<article class="card post" data-post="${post.id}">
      <div class="post-header">${avatar(author)}<div class="post-meta"><strong>${esc(author?.name || "Conta removida")}</strong><div class="muted small">${school ? `<a href="#/school/${school.id}">${esc(school.name)}</a> · ` : ""}${dateLabel(post.createdAt)}</div></div>
      ${post.userId === user.id ? `<button class="icon-button" aria-label="Opções da publicação" data-action="post-menu" data-id="${post.id}">⋯</button>` : `<button class="icon-button" aria-label="Denunciar publicação" data-action="report" data-id="${post.id}">⚑</button>`}</div>
      ${post.text ? `<div class="post-body">${esc(post.text)}</div>` : ""}${media}
      <div class="post-actions"><button class="${liked ? "is-active" : ""}" data-action="like" data-id="${post.id}">♥ ${post.likes?.length || 0}</button>
        <button data-action="comments" data-id="${post.id}">◯ ${comments.length} comentários</button>
        <button class="${saved ? "is-active" : ""}" data-action="save" data-id="${post.id}">${saved ? "★ Salvo" : "☆ Salvar"}</button>
        <button data-action="share" data-id="${post.id}">↗ Compartilhar</button></div>
      ${post.showComments ? `<div class="comments">${comments.length ? comments.map(comment => `<div class="comment"><div class="row between"><strong>${esc(memberName(comment.userId))}</strong>${comment.userId === user.id ? `<button class="button ghost small" data-action="comment-delete" data-id="${post.id}" data-comment="${comment.id}">Excluir</button>` : ""}</div><div style="margin-top:5px">${esc(comment.text)}</div></div>`).join("") : `<span class="muted small">Ainda não há comentários.</span>`}
        <form class="row" data-form="comment" data-id="${post.id}"><input class="input" name="text" required maxlength="500" placeholder="Escreva um comentário..." aria-label="Escreva um comentário"><button class="button secondary" type="submit">Enviar</button></form></div>` : ""}
    </article>`;
  }

  // Desenha a lista de escolas e aplica o filtro de pesquisa digitado no site.
  function renderSchools() {
    // Normaliza o termo para permitir buscas sem diferença entre maiúsculas e minúsculas.
    const query = schoolSearch.trim().toLowerCase();
    // Filtra escolas pelo nome, instituição ou descrição.
    const schools = db.schools.filter(school => !query || `${school.name} ${school.institution} ${school.description}`.toLowerCase().includes(query));
    // Renderiza cartões com dados das escolas ou a mensagem apropriada para lista vazia.
    shell(`<main class="main schools-page">
      <section class="schools-hero card"><div class="schools-hero-icon" aria-hidden="true">⌂</div><div class="schools-hero-copy"><h1>Escolas</h1><p>Encontre ou crie sua comunidade escolar.</p></div><a class="button" href="#/schools/new">＋ Criar nova escola</a></section>
      <label class="schools-search"><span aria-hidden="true">⌕</span><input id="school-search" aria-label="Pesquisar pelo nome da escola" value="${esc(schoolSearch)}" placeholder="Pesquisar por nome da escola..." data-action="school-search"></label>
      ${schools.length ? `<div class="school-grid">${schools.map(school => `<article class="card school-card"><div class="cover">${school.cover ? `<img src="${school.cover}" alt="" style="width:100%;height:130px;object-fit:cover">` : "⌂"}</div><div class="body"><h3>${esc(school.name)}</h3><p class="muted small">${esc(school.institution || "Instituição não informada")}</p>${school.description ? `<p class="small">${esc(school.description)}</p>` : ""}<div class="row between"><span class="pill">${school.memberIds.length} ${school.memberIds.length === 1 ? "membro" : "membros"} · ${school.isPrivate === false ? "Aberta" : "Privada"}</span>${isMember(school) ? `<a class="button secondary" href="#/school/${school.id}">Abrir →</a>` : `<button class="button" data-action="school-join" data-id="${school.id}">Entrar →</button>`}</div></div></article>`).join("")}</div>` : `<section class="card empty schools-empty"><span class="empty-icon" aria-hidden="true">⌂</span><strong>${query ? "Nenhuma escola encontrada." : "Ainda não há escolas cadastradas."}</strong>${query ? "Tente outro termo de pesquisa." : "Sua escola poderá aparecer aqui após ser cadastrada."}</section>`}
    </main>`);
  }
  // Exibe o formulário para cadastrar uma escola e configurar acesso, descrição e imagem.
  function renderSchoolCreate() {
    // Exibe campos de cadastro para dados da escola e senha/imagem opcionais conforme o acesso.
    shell(`<main class="main narrow"><div class="page-heading"><div><a class="muted small" href="#/schools">← Voltar para Escolas</a><h1 style="margin-top:10px">Criar escola</h1><p class="muted">Configure sua comunidade e defina uma senha de acesso.</p></div></div>${authNotice()}
      <form class="card card-pad" data-form="school-create" style="margin-top:18px">
        <div class="form-grid">
          <div class="field span-2"><label for="school-name">Nome da escola *</label><input id="school-name" name="name" required maxlength="100"></div>
          <div class="field"><label for="institution">Instituição responsável</label><input id="institution" name="institution" maxlength="100"></div>
          <div class="field"><label for="creator-name">Nome de quem está criando</label><input id="creator-name" name="creatorName" maxlength="70" value="${esc(currentUser().name)}"></div>
          <div class="field"><label for="room-type">Tipo de sala *</label><select id="room-type" name="roomType" required><option value="Sala de Estudos">Sala de Estudos</option><option value="Sala de Vídeo Game">Sala de Vídeo Game</option><option value="Sala Livre">Sala Livre</option></select></div>
          <div class="field"><label for="visibility">Acesso</label><select id="visibility" name="visibility" data-action="school-privacy"><option value="private">Privada — solicitar senha</option><option value="open">Aberta — entrada livre</option></select></div>
          <div class="field span-2" id="school-password-field"><label for="school-password">Senha de acesso *</label><input id="school-password" name="password" type="password" minlength="8"><small class="muted">Mínimo de 8 caracteres; guardada localmente como hash.</small></div>
          <div class="field span-2"><label for="description">Descrição (opcional)</label><textarea id="description" name="description" maxlength="600"></textarea></div>
          <div class="field span-2"><label for="school-cover">Imagem da escola (opcional)</label><input id="school-cover" name="cover" type="file" accept="image/*"><small class="muted">No modo local, imagens de até 500 KB.</small></div>
        </div><button class="button" type="submit">Criar escola</button>
      </form></main>`);
  }

  // Controla o acesso à escola, exibindo estado de aprovação ou solicitando a senha.
  function schoolAccess(school, tab) {
    // Usa a conta autenticada para conferir aprovação e associação à escola.
    const user = currentUser();
    // Mostra uma mensagem enquanto o pedido de entrada ainda aguarda decisão administrativa.
    if (school.pendingIds?.includes(user.id)) {
      shell(`<main class="main narrow"><section class="card empty"><strong>Solicitação aguardando aprovação.</strong>O administrador da escola precisa aprovar sua entrada.</section></main>`);
      return true;
    }
    // Se a escola for aberta, tenta adicionar a pessoa; se for privada, apresenta o formulário de senha.
    if (!isMember(school, user)) {
      if (school.isPrivate === false) {
        if (joinSchool(school)) return false;
        shell(`<main class="main narrow"><section class="card empty"><strong>Solicitação aguardando aprovação.</strong>O administrador da escola precisa aprovar sua entrada.</section></main>`);
        return true;
      }
      shell(`<main class="main narrow"><section class="card card-pad"><h1>Acesso à escola</h1><p class="muted">${esc(school.name)}</p><p>Esta comunidade exige uma senha definida por seu administrador.</p><form data-form="school-enter" data-id="${school.id}"><div class="field"><label for="entry-password">Senha de acesso</label><input id="entry-password" name="password" type="password" required></div><div class="inline-actions"><button class="button" type="submit">Entrar na escola</button><a class="button secondary" href="#/schools">Cancelar</a></div></form></section></main>`);
      return true;
    }
    // Retorna false para permitir que a página da escola seja renderizada.
    return false;
  }
  // Desenha uma página de escola e suas abas: feed, ranking, arquivos, eventos e sobre.
  function renderSchool(schoolId, tab) {
    // Busca os dados usados para renderizar a escola selecionada.
    const school = getSchool(schoolId);
    // Envia para a lista caso o identificador da escola não exista.
    if (!school) return setRoute("/schools");
    // Interrompe a renderização se for necessário solicitar entrada ou aguardar aprovação.
    if (schoolAccess(school, tab)) return;
    // Impede a visualização da área da escola por contas que não são membros nem administradores.
    if (!isMember(school) && !canAdmin(school)) return setRoute("/schools");
    // Define as abas aceitas e corrige nomes de aba inválidos para o feed.
    const tabs = ["feed", "ranking", "files", "events", "about"];
    // Se a aba pedida não existir, mostra o feed como padrão.
    if (!tabs.includes(tab)) tab = "feed";
    // Seleciona a seção solicitada e aplica a privacidade configurada para o ranking.
    const contents = tab === "feed" ? renderSchoolFeed(school) : tab === "ranking" && school.ranking?.visibility === "admin" && !canAdmin(school) ?
      `<div class="card empty"><strong>Ranking privado.</strong>Somente administradores podem visualizar a classificação desta escola.</div>` :
      tab === "ranking" ? renderRanking(school) :
      tab === "files" ? renderSchoolFiles(school) : tab === "events" ? renderSchoolEvents(school) : renderSchoolAbout(school);
    // Exibe a capa, identificação, navegação e conteúdo da aba escolhida.
    shell(`<main class="main">
      <section class="school-banner card"><div class="school-cover">${school.cover ? `<img src="${school.cover}" alt="">` : ""}<div><span class="pill">${esc(school.roomType)}</span><h1 style="margin:10px 0 4px">${esc(school.name)}</h1><p style="margin:0">${esc(school.description || school.institution || "Comunidade escolar")}</p><p class="small muted" style="margin:9px 0 0">${school.memberIds.length} ${school.memberIds.length === 1 ? "membro" : "membros"} · ${esc(school.institution || "Instituição não informada")}</p></div></div></section>
      <nav class="school-tabs" aria-label="Navegação da escola">${tabs.map(key => `<a class="${tab === key ? "active" : ""}" href="#/school/${school.id}/${key}">${({ feed: "Feed", ranking: "Ranking", files: "Arquivos", events: "Eventos", about: "Sobre" })[key]}</a>`).join("")}</nav>
      ${contents}</main>`);
  }
  // Monta o feed da escola e uma prévia do ranking ao lado das publicações.
  function renderSchoolFeed(school) {
    // Seleciona e ordena publicações pertencentes à escola.
    const posts = db.posts.filter(post => post.schoolId === school.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    // Limita a prévia às cinco primeiras posições e esconde-a se o ranking for privado.
    const rows = school.ranking?.visibility === "admin" && !canAdmin(school) ? [] : rankRows(school).filter(row => row.score !== null).slice(0, 5);
    const rankingSidebar = school.ranking?.visibility === "admin" && !canAdmin(school)
      ? `<div class="empty small">Ranking privado.</div>`
      : rows.length ? `<div class="ranking-preview-list">${rows.map(row => `<div class="ranking-preview-row"><span class="rank-number">${row.position}</span>${avatar(row.user)}<strong>${esc(row.user.name)}</strong><span>${row.score.toFixed(2)}</span></div>`).join("")}</div>`
        : `<div class="empty small">O ranking será exibido após o registro das avaliações.</div>`;
    // Monta o formulário para publicar na escola, lista de posts e painel lateral do ranking.
    return `<div class="school-feed-layout"><section class="stack"><div class="compose-card card card-pad"><div class="row">${avatar(currentUser())}<button class="compose-trigger" data-action="post-create" data-school="${school.id}">Compartilhe algo nesta sala...</button></div><div class="row between compose-tools"><span class="muted small">Foto · vídeo · arquivo</span><button class="button" data-action="post-create" data-school="${school.id}">Publicar</button></div></div>${posts.length ? posts.map(postCard).join("") : `<div class="card empty"><strong>Ainda não há publicações nesta escola.</strong>Seja a primeira pessoa a compartilhar algo.</div>`}</section>
      <aside class="school-feed-aside stack"><section class="card card-pad"><div class="row between"><h3>Ranking da sala</h3><span aria-hidden="true">♛</span></div>${rankingSidebar}<a class="text-link" href="#/school/${school.id}/ranking">Ver ranking completo →</a></section></aside>
    </div>`;
  }
  // Solicita ao serviço de ranking a classificação calculada para a escola.
  function rankRows(school) {
    return window.UOURanking.calculate(school, db.users);
  }
  // Desenha classificação completa, colocação da conta atual e estado da evolução.
  function renderRanking(school) {
    // Descarta pessoas sem pontuação e localiza a posição da conta autenticada.
    const rows = rankRows(school).filter(row => row.score !== null);
    // Procura o registro da conta atual para compor o cartão de colocação pessoal.
    const mine = rows.find(row => row.user.id === currentUser().id);
    // Traduz o identificador do método salvo para o rótulo visível no ranking.
    const methodName = ({ simple: "Média simples", sum: "Soma de pontos", highest: "Maior nota" })[school.ranking?.method] || "Média simples";
    // Renderiza classificação, pontuação do usuário e painel de evolução.
    return `<section class="ranking-layout"><div class="ranking-main"><div class="ranking-title"><div><h2>Classificação</h2><p class="muted small">${methodName} · escala de 0 a ${Number(school.ranking?.scaleMax || 10)}</p></div><span class="pill">${rows.length} ${rows.length === 1 ? "participante" : "participantes"}</span></div>
      ${rows.length ? `<div class="card table-wrap ranking-table"><table><thead><tr><th>Posição</th><th>Membro</th><th>Pontuação</th><th>Evolução</th></tr></thead><tbody>${rows.map(row => `<tr><td><span class="rank-badge rank-${Math.min(row.position, 3)}">${row.position}</span></td><td><div class="ranking-member">${avatar(row.user)}<strong>${esc(row.user.name)}</strong></div></td><td><strong>${row.score.toFixed(2)}</strong><span class="muted"> / ${Number(school.ranking?.scaleMax || 10)}</span></td><td class="muted">—</td></tr>`).join("")}</tbody></table></div>` : `<div class="card empty"><strong>O ranking será exibido após o registro das avaliações.</strong>O administrador ainda não registrou notas válidas.</div>`}
      </div><aside class="ranking-aside stack">
        <section class="card card-pad personal-rank"><span class="muted small">Sua posição</span>${mine ? `<div class="personal-rank-user">${avatar(mine.user)}<div><strong>${mine.position}º lugar</strong><span>Sua pontuação</span></div></div><strong class="personal-score">${mine.score.toFixed(2)}</strong>` : `<div class="empty small">Sua posição aparecerá após o registro das avaliações.</div>`}</section>
        <section class="card card-pad"><h3>Sua evolução</h3><div class="evolution-empty"><span aria-hidden="true">⌁</span><p class="muted small">Ainda não há histórico de avaliações para mostrar.</p></div></section>
      </aside></section>`;
  }
  // Lista materiais da escola com categoria, autor e opção para baixar.
  function renderSchoolFiles(school) {
    // Usa a lista salva ou uma lista vazia em escolas sem arquivos cadastrados.
    const files = school.files || [];
    // Cria os links de download ou uma mensagem quando ainda não há materiais.
    return `<section class="stack"><div><h2>Arquivos</h2><p class="muted small">Materiais disponibilizados pela comunidade.</p></div>${files.length ? `<div class="stack">${files.map(file => `<article class="card card-pad row between"><div><strong>${esc(file.name)}</strong><div class="muted small">${esc(file.category || "Geral")} · enviado por ${esc(memberName(file.userId))}</div></div><a class="button secondary" href="${file.data}" download="${esc(file.name)}">Baixar</a></article>`).join("")}</div>` : `<div class="card empty"><strong>Nenhum arquivo disponível.</strong>Os materiais compartilhados aparecerão aqui.</div>`}</section>`;
  }
  // Exibe eventos ainda não realizados, ordenados pela data.
  function renderSchoolEvents(school) {
    // Filtra eventos a partir de hoje e ordena os próximos pela data.
    const events = (school.events || []).filter(event => new Date(event.date) >= new Date(new Date().toDateString())).sort((a, b) => a.date.localeCompare(b.date));
    // Exibe cartões com informações dos eventos ou aviso quando não existem eventos futuros.
    return `<section class="stack"><div><h2>Eventos</h2><p class="muted small">Próximas atividades desta escola.</p></div>${events.length ? `<div class="stack">${events.map(event => `<article class="card card-pad"><div class="row between"><h3>${esc(event.title)}</h3>${event.time ? `<span class="pill">${esc(event.time)}</span>` : ""}</div><p class="muted small">${new Date(`${event.date}T00:00:00`).toLocaleDateString("pt-BR")}${event.location ? ` · ${esc(event.location)}` : ""}</p><p>${esc(event.description || "")}</p></article>`).join("")}</div>` : `<div class="card empty"><strong>Nenhum evento cadastrado.</strong>Quando a escola criar eventos, eles aparecerão aqui.</div>`}</section>`;
  }
  // Mostra descrição, instituição, tipo de sala e quantidade de membros da escola.
  function renderSchoolAbout(school) {
    // Monta a seção Sobre usando os dados cadastrados e textos alternativos quando faltam.
    return `<section class="card card-pad"><h2>Sobre a comunidade</h2><p>${esc(school.description || "Esta comunidade ainda não adicionou uma descrição.")}</p><div class="stack"><div><span class="muted small">Instituição responsável</span><div>${esc(school.institution || "Não informada")}</div></div><div><span class="muted small">Tipo de sala</span><div>${esc(school.roomType)}</div></div><div><span class="muted small">Membros</span><div>${school.memberIds.length}</div></div></div></section>`;
  }
  // Abre uma publicação compartilhada e exige participação na escola quando necessário.
  function renderSharedPost(postId) {
    // Busca a publicação que será aberta pela rota de compartilhamento.
    const post = db.posts.find(item => item.id === postId);
    // Retorna ao início se a publicação não estiver mais cadastrada.
    if (!post) return setRoute("/home");
    // Envia para a escola se a publicação for restrita a seus membros.
    if (post.schoolId && !isMember(getSchool(post.schoolId))) return setRoute(`/school/${post.schoolId}`);
    // Expande os comentários antes de exibir o cartão compartilhado.
    post.showComments = true;
    // Renderiza apenas a publicação compartilhada e o link de retorno ao início.
    shell(`<main class="main narrow"><div class="page-heading"><div><a class="muted small" href="#/home">← Voltar ao início</a><h1 style="margin-top:10px">Publicação compartilhada</h1></div></div>${postCard(post)}</main>`);
  }

  // Monta o painel administrativo da escola e seleciona a seção solicitada.
  function renderAdmin(schoolId, panel) {
    // Recupera a conta atual para verificar permissões de administração.
    const user = currentUser();
    // Limita a lista de escolas às administradas pela conta autenticada.
    const schools = db.schools.filter(school => canAdmin(school, user));
    // Exibe aviso e encerra a renderização quando não há acesso administrativo.
    if (!schools.length) {
      shell(`<main class="main narrow"><section class="card empty"><strong>Sem acesso administrativo.</strong>O painel só aparece para administradores das escolas que você criou ou administra.<p><a class="button secondary" href="#/schools">Ver escolas</a></p></section></main>`);
      return;
    }
    // Seleciona a escola da rota ou a primeira escola administrada.
    const school = schoolId ? getSchool(schoolId) : schools[0];
    // Redireciona para uma escola autorizada se a selecionada não existir ou não pertencer ao usuário.
    if (!school || !canAdmin(school, user)) return setRoute(`/admin/${schools[0].id}/overview`);
    // Lista as áreas válidas do painel e volta à visão geral para uma rota desconhecida.
    const panels = ["overview", "feed", "ranking", "members", "events", "files", "about", "settings", "security"];
    // Substitui por "overview" qualquer nome de painel que não seja reconhecido.
    if (!panels.includes(panel)) panel = "overview";
    // Relaciona as chaves internas de cada painel com o rótulo que aparece na navegação.
    const panelLabels = { overview: "Visão geral", feed: "Gerenciar feed", ranking: "Configurar ranking", members: "Gerenciar membros", events: "Gerenciar eventos", files: "Gerenciar arquivos", about: "Editar sobre", settings: "Configurações", security: "Segurança" };
    // Cria os links das seções administrativas com destaque para a seção atual.
    const links = panels.map(key => `<a class="${key === panel ? "active" : ""}" href="#/admin/${school.id}/${key}">${panelLabels[key]}</a>`).join("");
    let content = "";
    // Na visão geral, cria atalhos para as ferramentas administrativas da escola.
    if (panel === "overview") {
      // Define as áreas, ícones e descrições dos atalhos da tela inicial administrativa.
      const tools = [
        ["feed", "☷", "Gerenciar Feed", "Modere publicações e comentários."],
        ["ranking", "♛", "Configurar Ranking", "Defina cálculo e registre notas."],
        ["members", "♙", "Gerenciar Membros", "Consulte membros e permissões."],
        ["events", "▦", "Gerenciar Eventos", "Crie e edite eventos da sala."],
        ["files", "▣", "Gerenciar Arquivos", "Organize e compartilhe materiais."],
        ["about", "ⓘ", "Editar Sobre", "Atualize informações da escola."],
        ["settings", "⚙", "Configurações", "Ajuste privacidade e entrada."],
        ["security", "⬡", "Segurança", "Defina acesso e revise denúncias."]
      ];
      // Mostra contadores da escola e cartões que abrem cada ferramenta do painel.
      content = `<div class="admin-summary"><span class="pill">${school.memberIds.length} membros</span><span class="pill">${school.events.length} eventos</span><span class="pill">${school.files.length} arquivos</span></div><div class="admin-grid">${tools.map(([key, icon, title, description]) => `<a href="#/admin/${school.id}/${key}"><span class="admin-icon" aria-hidden="true">${icon}</span><strong>${title}</strong><span>${description}</span></a>`).join("")}</div>`;
    }
    // Na seção de feed, lista as publicações da escola para moderação e remoção.
    if (panel === "feed") {
      // Busca as publicações da escola e coloca as mais recentes primeiro.
      const posts = db.posts.filter(post => post.schoolId === school.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      // Mostra ação para remover cada publicação ou aviso de lista vazia.
      content = posts.length ? `<div class="stack">${posts.map(post => `<article class="card card-pad row between"><div><strong>${esc(memberName(post.userId))}</strong><p class="muted small" style="margin:5px 0">${esc(post.text || "Publicação com anexo")} · ${dateLabel(post.createdAt)}</p></div><button class="button danger" data-action="admin-post-delete" data-id="${post.id}" data-school="${school.id}">Remover</button></article>`).join("")}</div>` : `<div class="card empty"><strong>Nenhuma publicação para moderar.</strong></div>`;
    }
    // Renderiza o conteúdo específico da área administrativa escolhida.
    // Chama a função de interface vinculada à seção atual do painel.
    if (panel === "ranking") content = renderAdminRanking(school);
    if (panel === "members") content = renderAdminMembers(school);
    if (panel === "events") content = renderAdminEvents(school);
    if (panel === "files") content = renderAdminFiles(school);
    if (panel === "about") content = renderAdminAbout(school);
    if (panel === "settings") content = renderAdminSettings(school);
    if (panel === "security") content = renderAdminSecurity(school);
    // Monta o cabeçalho com seletor de escola, navegação e conteúdo administrativo escolhido.
    shell(`<main class="main admin-main"><div class="page-heading admin-page-heading"><div class="row"><span class="admin-crown" aria-hidden="true">♛</span><div><h1>Painel Administrativo</h1><p class="muted">${esc(school.name)} · gerencie sua sala e personalize a escola</p></div></div><select class="input" style="max-width:280px" data-action="admin-school" aria-label="Selecionar escola administrada">${schools.map(item => `<option value="${item.id}" ${item.id === school.id ? "selected" : ""}>${esc(item.name)}</option>`).join("")}</select></div>${panel === "overview" ? "" : `<nav class="subnav">${links}</nav>`}<section class="stack">${content}</section></main>`);
  }
  // Exibe as opções de cálculo do ranking e os campos para registrar notas.
  function renderAdminRanking(school) {
    // Carrega configuração, avaliações e membros que aparecem no formulário.
    const ranking = school.ranking || defaultRanking();
    // Usa as avaliações configuradas ou uma lista vazia quando ainda não há nenhuma.
    const evaluations = ranking.evaluations || [];
    // Converte os identificadores de membros em dados de usuário existentes.
    const members = school.memberIds.map(userId => db.users.find(user => user.id === userId)).filter(Boolean);
    // Define os métodos disponíveis no formulário de cálculo do ranking.
    const methods = [
      ["simple", "Média simples", "Todas as avaliações válidas têm a mesma importância."],
      ["sum", "Soma de pontos", "Some as notas normalizadas das avaliações."],
      ["highest", "Maior nota", "Use a maior nota registrada."]
    ];
    // Gera a tela de configuração e a tabela para entrada de notas por estudante.
    return `<section class="card card-pad ranking-config-card"><div class="ranking-config-heading"><div><h2>Configurar Ranking</h2><p class="muted small">Defina como a classificação será calculada nesta escola.</p></div><span class="pill">${evaluations.length} avaliações</span></div><form data-form="ranking-config" data-id="${school.id}">
      <div class="ranking-settings-grid"><fieldset class="calculation-methods"><legend>Método de cálculo</legend>${methods.map(([value, label, description]) => `<label class="calculation-option"><input type="radio" name="method" value="${value}" ${ranking.method === value ? "checked" : ""}><span><strong>${label}</strong><small>${description}</small></span></label>`).join("")}</fieldset>
        <div class="ranking-config-side"><div class="field"><label>Escala máxima</label><input type="number" name="scaleMax" min="1" max="1000" step="any" value="${Number(ranking.scaleMax || 10)}" required><small class="muted">As notas serão normalizadas para esta escala.</small></div><div class="field"><label>Avaliações ausentes</label><select name="missing"><option value="ignore" ${ranking.missing === "ignore" ? "selected" : ""}>Ignorar avaliação ausente</option><option value="zero" ${ranking.missing === "zero" ? "selected" : ""}>Considerar como zero</option></select></div></div>
      </div>
      <div class="row between evaluations-heading"><div><h3>Avaliações</h3><p class="muted small">Adicione quantas avaliações forem necessárias.</p></div><button class="button secondary" type="button" data-action="evaluation-add" data-id="${school.id}">＋ Adicionar avaliação</button></div>
      <div class="stack">${evaluations.length ? evaluations.map(evaluation => `<div class="form-grid evaluation-row" data-evaluation="${evaluation.id}"><div class="field"><label>Nome</label><input name="evalName" value="${esc(evaluation.name)}" required></div><div class="field"><label>Nota máxima</label><input name="evalMax" type="number" min="0.01" step="any" value="${evaluation.max}" required></div><div class="field"><label>Período (opcional)</label><input name="evalPeriod" value="${esc(evaluation.period || "")}"></div><button class="button ghost" type="button" data-action="evaluation-remove" data-id="${school.id}" data-evaluation="${evaluation.id}">Remover avaliação</button></div>`).join("") : `<p class="muted small">Nenhuma avaliação configurada ainda.</p>`}</div><button class="button" type="submit">Salvar configurações</button>
    </form></section>
    <section class="card card-pad"><h2>Registrar notas</h2><p class="muted small">Notas ausentes permanecem sem nota até serem preenchidas.</p>${members.length && evaluations.length ? `<form data-form="grades" data-id="${school.id}"><div class="table-wrap"><table><thead><tr><th>Estudante</th>${evaluations.map(evaluation => `<th>${esc(evaluation.name)}<br><span class="muted">0–${evaluation.max}</span></th>`).join("")}</tr></thead><tbody>${members.map(member => `<tr><td>${esc(member.name)}</td>${evaluations.map(evaluation => `<td><input class="input grade-input" style="min-width:88px;padding:8px" name="${member.id}:${evaluation.id}" type="number" min="0" max="${evaluation.max}" step="any" value="${school.grades?.[member.id]?.[evaluation.id] ?? ""}" aria-label="Nota de ${esc(member.name)} em ${esc(evaluation.name)}"></td>`).join("")}</tr>`).join("")}</tbody></table></div><button class="button" type="submit" style="margin-top:14px">Salvar notas</button></form>` : `<div class="empty"><strong>${members.length ? "Crie avaliações para registrar as notas." : "Esta escola ainda não tem membros."}</strong></div>`}</section>
    <p class="notice">A prévia usa apenas os dados já cadastrados. Alterações de regra não apagam notas. Resultado mostrado com escala normalizada.</p>`;
  }
  // Lista membros da escola e solicitações de entrada pendentes para administração.
  function renderAdminMembers(school) {
    // Obtém os registros de usuários associados aos identificadores de membros.
    const members = school.memberIds.map(userId => db.users.find(user => user.id === userId)).filter(Boolean);
    // Recupera solicitações pendentes ou inicia uma lista vazia.
    const pending = school.pendingIds || [];
    // Renderiza a pesquisa, os membros e as ações para aprovação das solicitações.
    return `<section class="card card-pad"><h2>Membros (${members.length})</h2><div class="field"><label>Pesquisar membros</label><input data-action="member-search" placeholder="Nome ou usuário..."></div><div class="stack">${members.length ? members.map(member => `<article class="row between member-row" data-member-search="${esc(`${member.name} ${member.username}`.toLowerCase())}"><div class="row">${avatar(member)}<div><strong>${esc(member.name)}</strong><div class="muted small">@${esc(member.username)}${canAdmin(school, member) ? " · Administrador" : ""}</div></div></div>${member.id !== currentUser().id ? `<button class="button danger" data-action="member-remove" data-id="${member.id}" data-school="${school.id}">Remover</button>` : `<span class="pill">Você</span>`}</article>`).join("") : `<div class="empty"><strong>Sua escola ainda não possui membros.</strong></div>`}</div></section>
      ${pending.length ? `<section class="card card-pad"><h2>Solicitações pendentes (${pending.length})</h2>${pending.map(userId => `<div class="row between"><span>${esc(memberName(userId))}</span><button class="button" data-action="member-approve" data-id="${userId}" data-school="${school.id}">Aprovar</button></div>`).join("")}</section>` : ""}`;
  }
  // Exibe formulário de criação e lista de eventos com ações de editar e excluir.
  function renderAdminEvents(school) {
    // Cria campos para evento novo e botões para editar ou excluir os eventos já salvos.
    return `<section class="card card-pad"><h2>${school.events.length ? "Eventos" : "Criar evento"}</h2><form data-form="event" data-id="${school.id}"><div class="form-grid"><div class="field"><label>Título *</label><input name="title" required maxlength="100"></div><div class="field"><label>Data *</label><input name="date" type="date" required></div><div class="field"><label>Horário</label><input name="time" type="time"></div><div class="field"><label>Local ou formato</label><input name="location" maxlength="120"></div><div class="field span-2"><label>Descrição</label><textarea name="description" maxlength="800"></textarea></div></div><button class="button" type="submit">Criar evento</button></form>${school.events.length ? `<div class="stack" style="margin-top:22px">${school.events.map(event => `<article class="row between"><div><strong>${esc(event.title)}</strong><div class="muted small">${esc(event.date)} ${esc(event.time || "")}</div></div><div class="inline-actions"><button class="button secondary" data-action="event-edit" data-id="${event.id}" data-school="${school.id}">Editar</button><button class="button danger" data-action="event-delete" data-id="${event.id}" data-school="${school.id}">Excluir</button></div></article>`).join("")}</div>` : ""}</section>`;
  }
  // Exibe formulário de envio e gerenciamento de arquivos compartilhados da escola.
  function renderAdminFiles(school) {
    // Exibe envio de material, categoria e botões de edição/exclusão para arquivos existentes.
    return `<section class="card card-pad"><h2>Adicionar arquivo</h2><form data-form="file" data-id="${school.id}"><div class="field"><label>Arquivo (até 500 KB)</label><input type="file" name="file" required></div><div class="field"><label>Categoria</label><input name="category" maxlength="50" placeholder="Ex.: Material didático"></div><button class="button" type="submit">Enviar arquivo</button></form>${school.files.length ? `<div class="stack" style="margin-top:20px">${school.files.map(file => `<div class="row between"><div><strong>${esc(file.name)}</strong><span class="muted small"> · ${esc(file.category || "Geral")}</span></div><div class="inline-actions"><button class="button secondary" data-action="file-edit" data-id="${file.id}" data-school="${school.id}">Editar categoria</button><button class="button danger" data-action="file-delete" data-id="${file.id}" data-school="${school.id}">Excluir</button></div></div>`).join("")}</div>` : `<p class="muted small" style="margin-top:18px">Nenhum arquivo enviado.</p>`}</section>`;
  }
  // Monta o formulário administrativo para editar nome, instituição, descrição e capa.
  function renderAdminAbout(school) {
    // Preenche o formulário com os dados atuais para edição da página Sobre.
    return `<section class="card card-pad"><h2>Informações da escola</h2><form data-form="school-about" data-id="${school.id}"><div class="field"><label>Nome da escola</label><input name="name" required maxlength="100" value="${esc(school.name)}"></div><div class="field"><label>Instituição responsável</label><input name="institution" maxlength="100" value="${esc(school.institution || "")}"></div><div class="field"><label>Descrição</label><textarea name="description" maxlength="600">${esc(school.description || "")}</textarea></div><div class="field"><label>Imagem da escola (até 500 KB)</label><input name="cover" type="file" accept="image/*"></div><button class="button" type="submit">Salvar informações</button></form></section>`;
  }
  // Exibe a troca de senha de acesso e a lista de denúncias da escola.
  function renderAdminSecurity(school) {
    // Filtra denúncias relacionadas à escola e mostra o formulário para atualizar a senha.
    return `<section class="card card-pad"><h2>Segurança da escola</h2><form data-form="school-security" data-id="${school.id}"><div class="field"><label>Nova senha de acesso</label><input name="password" type="password" minlength="8" placeholder="Mínimo 8 caracteres"></div><p class="notice warning">Esta senha é protegida por hash apenas no armazenamento local. O modo atual não oferece proteção contra alterações no navegador.</p><button class="button" type="submit">Atualizar senha</button></form><hr style="border-color:var(--border);margin:24px 0"><h3>Denúncias</h3>${db.reports.filter(report => report.schoolId === school.id).length ? db.reports.filter(report => report.schoolId === school.id).map(report => `<div class="card card-pad"><p>${esc(report.reason)}</p><button class="button secondary" data-action="report-resolve" data-id="${report.id}">Marcar como analisada</button></div>`).join("") : `<p class="muted small">Nenhuma denúncia pendente.</p>`}</section>`;
  }
  // Permite configurar privacidade, aprovação de membros e visibilidade do ranking.
  function renderAdminSettings(school) {
    // Seleciona as opções que refletem o estado atual da escola e do ranking.
    return `<section class="card card-pad"><h2>Configurações da comunidade</h2><p class="muted small">Escolha como novos membros entram e quem pode ver o ranking.</p><form data-form="school-settings" data-id="${school.id}"><div class="field"><label>Privacidade da escola</label><select name="visibility"><option value="private" ${school.isPrivate !== false ? "selected" : ""}>Privada — entrada com senha</option><option value="open" ${school.isPrivate === false ? "selected" : ""}>Aberta — entrada livre</option></select></div><label class="row settings-toggle"><input type="checkbox" name="approval" ${school.requireApproval ? "checked" : ""}> Exigir aprovação para novos membros</label><div class="field" style="margin-top:18px"><label>Visibilidade do ranking</label><select name="rankingVisibility"><option value="members" ${school.ranking?.visibility !== "admin" ? "selected" : ""}>Membros da escola</option><option value="admin" ${school.ranking?.visibility === "admin" ? "selected" : ""}>Somente administradores</option></select></div><button class="button" type="submit">Salvar configurações</button></form></section>`;
  }
  // Retorna as configurações iniciais do ranking para uma escola recém-criada.
  function defaultRanking() { return { method: "simple", scaleMax: 10, evaluations: [], missing: "ignore", visibility: "members" }; }

  // Monta o perfil com publicações próprias, salvas ou curtidas e seus indicadores.
  function renderProfile() {
    // Lê os dados da conta atual que serão exibidos no perfil.
    const user = currentUser();
    // Reúne publicações da conta, seleções de salvos/curtidos e curtidas recebidas.
    const ownPosts = db.posts.filter(post => post.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    // Recupera identificadores de itens salvos ou usa uma lista vazia para contas antigas.
    const savedIds = user.savedPostIds || [];
    // Seleciona publicações próprias, salvas ou curtidas conforme a aba aberta.
    const posts = profileTab === "saved" ? db.posts.filter(post => savedIds.includes(post.id)) : profileTab === "liked" ? db.posts.filter(post => post.likes?.includes(user.id)) : ownPosts;
    // Soma as curtidas de todas as publicações próprias.
    const receivedLikes = ownPosts.reduce((total, post) => total + (post.likes?.length || 0), 0);
    // Conta as escolas das quais o usuário atual é membro.
    const schoolCount = db.schools.filter(school => isMember(school, user)).length;
    // Renderiza identidade, estatísticas, ações e a grade de publicações do perfil.
    shell(`<main class="main profile-layout"><aside class="profile-sidebar card"><div class="profile-avatar">${avatar(user)}</div><h1>${esc(user.name)}</h1><p class="muted">@${esc(user.username)}</p>${user.bio ? `<p class="profile-bio">${esc(user.bio)}</p>` : ""}<div class="profile-stats"><div><strong>${ownPosts.length}</strong><span>Publicações</span></div><div><strong>${receivedLikes}</strong><span>Curtidas</span></div><div><strong>${schoolCount}</strong><span>Escolas</span></div></div><div class="profile-edit-actions"><button class="button secondary" data-action="profile-edit">Editar perfil</button><label class="button secondary" for="avatar-upload">Alterar foto</label><input id="avatar-upload" type="file" accept="image/*" hidden data-action="avatar-upload"></div></aside>
      <section class="profile-content"><div class="profile-tabs"><button class="${profileTab === "posts" ? "active" : ""}" data-action="profile-tab" data-tab="posts">Publicações</button><button class="${profileTab === "saved" ? "active" : ""}" data-action="profile-tab" data-tab="saved">Salvos</button><button class="${profileTab === "liked" ? "active" : ""}" data-action="profile-tab" data-tab="liked">Curtidas</button></div>
      ${posts.length ? `<div class="profile-post-grid">${posts.map(profilePostCard).join("")}</div>` : `<div class="card empty"><strong>${profileTab === "posts" ? "Você ainda não publicou." : profileTab === "saved" ? "Nenhum conteúdo salvo." : "Você ainda não curtiu publicações."}</strong>Seu conteúdo aparecerá aqui quando houver.</div>`}</section></main>`);
  }
  // Cria uma miniatura clicável de publicação na grade do perfil.
  function profilePostCard(post) {
    // Escolhe prévia de imagem, ícone de vídeo/arquivo ou trecho do texto da publicação.
    const preview = post.attachment?.type.startsWith("image/") ? `<img src="${post.attachment.data}" alt="">` :
      post.attachment?.type.startsWith("video/") ? `<span class="profile-media-icon" aria-hidden="true">▶</span>` :
        post.attachment ? `<span class="profile-media-icon" aria-hidden="true">▤</span>` : `<p>${esc(post.text.slice(0, 150))}</p>`;
    // Liga a miniatura à publicação completa e exibe uma legenda segura.
    return `<a class="profile-post-card" href="#/post/${post.id}"><div class="profile-post-preview">${preview}</div><span class="profile-post-caption">${esc(post.text || post.attachment?.name || "Publicação")}</span></a>`;
  }
  // Exibe instruções de uso, limites do modo local e orientações de privacidade.
  function renderHelp() {
    shell(`<main class="main narrow"><div class="page-heading"><div><h1>Ajuda e Segurança</h1><p class="muted">Orientações de uso e cuidado com sua conta.</p></div></div>${authNotice()}
      <section class="stack" style="margin-top:18px">
        <article class="card card-pad"><h2>Como usar</h2><p>Use Escolas para encontrar ou criar uma comunidade. Dentro dela, acesse Feed, Ranking, Arquivos, Eventos e Sobre.</p><p>O conteúdo neste modo fica somente no armazenamento deste navegador. Limpar os dados do navegador pode removê-lo.</p></article>
        <article class="card card-pad"><h2>Integração Firebase pendente</h2><p>O inicializador modular de Authentication, Firestore e Storage está preparado em <code>services/firebase.js</code>. Preencha a configuração da aplicação Web em <code>services/firebase-config.js</code>; não coloque chaves privadas ou contas de serviço no frontend.</p><p>O aplicativo ainda usa armazenamento local. Para produção, conecte os fluxos de conta, escolas, feed, eventos, arquivos e ranking ao Firebase e publique regras de Firestore e Storage que validem as permissões no servidor.</p></article>
        <article class="card card-pad"><h2>Privacidade e permissões</h2><p>Não cadastre senhas reais, dados sensíveis ou informações de menores neste protótipo. A interface local não pode garantir as permissões e a privacidade exigidas para uma rede social real.</p><p>Limpar os dados deste navegador pode apagar as informações cadastradas localmente.</p></article>
        <article class="card card-pad"><h2>Denunciar publicação</h2><p class="muted small">Use o ícone de bandeira no conteúdo que deseja reportar. Denúncias locais só são visíveis aos administradores desta demonstração.</p></article>
      </section></main>`);
  }

  // Abre uma janela modal com título, conteúdo e botões opcionais de confirmação.
  function openModal(title, body, submitLabel = "") {
    modalRoot.innerHTML = `<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="row between"><h2 id="modal-title">${esc(title)}</h2><button class="icon-button" type="button" data-action="modal-close" aria-label="Fechar">×</button></div>${body}${submitLabel ? `<div class="modal-footer"><button class="button secondary" type="button" data-action="modal-close">Cancelar</button><button class="button" type="button" data-action="modal-submit">${esc(submitLabel)}</button></div>` : ""}</section></div>`;
  }
  // Fecha a janela modal removendo seu conteúdo da página.
  function closeModal() { modalRoot.innerHTML = ""; }
  // Converte um arquivo local em texto para armazená-lo no banco do navegador.
  function fileToData(file) {
    return new Promise((resolve, reject) => {
      // Recusa arquivos acima do limite local antes de tentar carregá-los.
      if (file.size > MAX_UPLOAD_BYTES) return reject(new Error("O arquivo excede o limite de 500 KB deste modo local."));
      const reader = new FileReader();
      // Devolve os dados do arquivo quando a leitura termina.
      reader.onload = () => resolve(reader.result);
      // Informa ao fluxo que a leitura do arquivo falhou.
      reader.onerror = () => reject(new Error("Não foi possível ler o arquivo selecionado."));
      // Lê o arquivo como Data URL para permitir sua exibição ou download.
      reader.readAsDataURL(file);
    });
  }
  // Cria o formulário modal para publicar texto ou anexar um arquivo ao feed.
  function createPostModal(schoolId = "") {
    openModal("Criar publicação", `<form id="post-form"><div class="field"><label>Publicar em</label><select name="schoolId"><option value="">Feed geral</option>${db.schools.filter(school => isMember(school)).map(school => `<option value="${school.id}" ${school.id === schoolId ? "selected" : ""}>${esc(school.name)}</option>`).join("")}</select></div><div class="field"><label>Texto</label><textarea name="text" maxlength="3000" placeholder="Compartilhe algo..."></textarea></div><div class="field"><label>Imagem, vídeo ou documento (até 500 KB)</label><input name="attachment" type="file" accept="image/*,video/*,.pdf,.doc,.docx,.txt"></div><div id="post-preview" class="muted small"></div></form>`, "Publicar");
    const input = document.querySelector('#post-form input[type="file"]');
    input.addEventListener("change", () => document.getElementById("post-preview").textContent = input.files[0]?.name || "");
  }
  // Converte os campos de qualquer formulário para um objeto simples de valores.
  function defaultSchoolForm(form) { return Object.fromEntries(new FormData(form).entries()); }

  // Direciona o envio dos formulários do site para a rotina correspondente.
  async function handleSubmit(form) {
    // Lê o tipo do formulário para escolher qual operação da comunidade executar.
    const kind = form.dataset.form;
    // Login e cadastro usam a rotina específica que valida a sessão e a senha.
    if (kind === "login" || kind === "register") return handleAuth(form);
    // Converte os valores do formulário selecionado em propriedades acessíveis pelo nome.
    const fields = defaultSchoolForm(form);
    // Salva um comentário na publicação, abre sua lista de comentários e atualiza o feed.
    if (kind === "comment") {
      // Localiza a publicação que recebeu o comentário.
      const post = db.posts.find(item => item.id === form.dataset.id);
      // Interrompe se a publicação tiver sido removida antes do envio.
      if (!post) return;
      // Garante que publicações antigas também tenham uma lista de comentários.
      post.comments ||= [];
      // Insere o comentário com autor e horário de criação.
      post.comments.push({ id: id(), userId: currentUser().id, text: fields.text.trim(), createdAt: new Date().toISOString() });
      // Mantém a seção de comentários aberta após o envio.
      post.showComments = true;
      // Salva e redesenha a tela somente quando o armazenamento confirma sucesso.
      if (saveDB()) render();
    }
    // Lê imagem e senha, cria a escola e concede à conta criadora associação administrativa.
    if (kind === "school-create") {
      // Obtém a imagem opcional selecionada no formulário de criação.
      const coverFile = form.elements.cover.files[0];
      // Inicia a capa vazia caso nenhuma imagem tenha sido escolhida.
      let cover = "";
      // Converte a capa selecionada para dados locais e mostra qualquer erro de leitura.
      try { if (coverFile) cover = await fileToData(coverFile); } catch (error) { return notify(error.message, "error"); }
      // Determina se a escola deve exigir senha a partir da opção de acesso.
      const isPrivate = fields.visibility !== "open";
      // Exige senha válida antes de criar uma escola privada.
      if (isPrivate && fields.password.length < 8) return notify("A senha da escola deve ter pelo menos 8 caracteres.", "error");
      // Cria salt e hash somente para escolas privadas.
      const schoolSalt = isPrivate ? id() : "";
      let passwordHash = "";
      try { if (isPrivate) passwordHash = await passwordDigest(fields.password, schoolSalt); } catch (error) { return notify(error.message, "error"); }
      // Monta a escola com criador como membro e administrador e listas iniciais vazias.
      const school = { id: id(), name: fields.name.trim(), institution: fields.institution.trim(), creatorName: fields.creatorName.trim(), roomType: fields.roomType, description: fields.description.trim(), cover, isPrivate, salt: schoolSalt, passwordHash, requireApproval: false, memberIds: [currentUser().id], adminIds: [currentUser().id], pendingIds: [], events: [], files: [], grades: {}, ranking: defaultRanking(), createdAt: new Date().toISOString() };
      // Acrescenta a nova escola à coleção mantida em memória.
      db.schools.push(school);
      // Registra o identificador da escola entre as permissões administrativas do criador.
      const user = currentUser(); user.adminIds ||= []; user.adminIds.push(school.id);
      // Salva os dados e abre o painel administrativo da escola criada.
      if (saveDB()) setRoute(`/admin/${school.id}`);
    }
    // Valida o acesso à escola por entrada livre ou por senha e pedido de aprovação.
    if (kind === "school-enter") {
      // Localiza a escola associada ao formulário de entrada.
      const school = getSchool(form.dataset.id);
      // Encerra se o registro da escola não existir.
      if (!school) return;
      try {
        if (school.isPrivate === false) {
          // Para escolas abertas, tenta entrar sem pedir senha.
          if (joinSchool(school)) return;
          // Atualiza o estado caso a entrada esteja aguardando aprovação.
          render();
          return;
        }
        // Compara a senha digitada ao hash armazenado para a escola privada.
        if (await passwordDigest(fields.password, school.salt) !== school.passwordHash) return notify("Senha incorreta. Confira com o administrador da escola.", "error");
        if (school.requireApproval && !canAdmin(school)) {
          // Inicializa a lista de solicitações para dados antigos.
          school.pendingIds ||= [];
          // Registra somente uma solicitação por usuário.
          if (!school.pendingIds.includes(currentUser().id)) school.pendingIds.push(currentUser().id);
          // Salva o pedido, informa a pessoa e atualiza o estado visual.
          if (saveDB()) { notify("Solicitação enviada para aprovação.", "success"); render(); }
          return;
        }
        // Adiciona à lista de membros quando a senha foi aceita e não há aprovação pendente.
        school.memberIds.push(currentUser().id);
        // Persiste a entrada e abre a página da escola.
        if (saveDB()) setRoute(`/school/${school.id}`);
      } catch (error) { notify(error.message, "error"); }
    }
    // Salva método, escala, regra para notas ausentes e avaliações do ranking.
    if (kind === "ranking-config") {
      // Recupera a escola cuja configuração de ranking foi enviada.
      const school = getSchool(form.dataset.id);
      // Seleciona todas as linhas de avaliação presentes no formulário.
      const rows = [...form.querySelectorAll(".evaluation-row")];
      // Converte cada linha visual em objeto e preserva seu identificador anterior se existir.
      const evaluations = rows.map(row => {
        const old = school.ranking?.evaluations?.find(item => item.id === row.dataset.evaluation);
        return { id: old?.id || id(), name: row.querySelector('[name="evalName"]').value.trim(), max: Number(row.querySelector('[name="evalMax"]').value), period: row.querySelector('[name="evalPeriod"]').value.trim() };
      });
      // Recusa nomes vazios ou notas máximas inválidas.
      if (!evaluations.every(item => item.name && item.max > 0)) return notify("Revise os nomes e notas máximas das avaliações.", "error");
      // Mantém compatibilidade com configurações antigas e grava os novos parâmetros.
      const method = fields.method === "weighted" ? "simple" : fields.method;
      school.ranking = { method, scaleMax: Number(fields.scaleMax), missing: fields.missing, visibility: fields.visibility, evaluations };
      // Salva a configuração, confirma preservação das notas e redesenha o painel.
      if (saveDB()) { notify("Configuração e notas existentes foram preservadas.", "success"); render(); }
    }
    // Valida e registra notas por estudante, removendo do banco campos deixados vazios.
    if (kind === "grades") {
      // Recupera a escola e percorre as notas submetidas na tabela.
      const school = getSchool(form.dataset.id);
      // Processa separadamente cada par de identificador estudante/avaliação.
      for (const [key, value] of Object.entries(fields)) {
        // Separa os dois identificadores codificados no nome do campo.
        const [userId, evaluationId] = key.split(":");
        if (value === "") {
          // Remove do registro a nota apagada no formulário, se houver.
          if (school.grades[userId]) delete school.grades[userId][evaluationId];
          continue;
        }
        // Procura os limites da avaliação para validar a nota inserida.
        const evaluation = school.ranking.evaluations.find(item => item.id === evaluationId);
        // Converte o valor do campo em número antes da validação.
        const score = Number(value);
        // Rejeita nota sem avaliação correspondente, não numérica, negativa ou acima do máximo.
        if (!evaluation || !Number.isFinite(score) || score < 0 || score > evaluation.max) return notify("Há uma nota fora do intervalo permitido.", "error");
        // Cria o objeto de notas do estudante, se ainda não existir.
        school.grades[userId] ||= {};
        // Salva a nota validada para aquela pessoa e avaliação.
        school.grades[userId][evaluationId] = score;
      }
      // Persiste as notas e atualiza a tela do ranking.
      if (saveDB()) { notify("Notas salvas e ranking atualizado.", "success"); render(); }
    }
    // Cria um evento da escola com data, horário, local e descrição.
    if (kind === "event") {
      // Localiza a escola que receberá o evento.
      const school = getSchool(form.dataset.id);
      // Cria o evento usando os campos informados e marca a data de cadastro.
      school.events.push({ id: id(), title: fields.title.trim(), description: fields.description.trim(), date: fields.date, time: fields.time, location: fields.location.trim(), createdAt: new Date().toISOString() });
      // Salva o evento e atualiza a lista no painel.
      if (saveDB()) render();
    }
    // Atualiza os dados de um evento existente após confirmar permissão administrativa.
    if (kind === "event-update") {
      // Localiza a escola e, dentro dela, o evento que está sendo editado.
      const school = getSchool(form.dataset.id);
      const event = school?.events.find(item => item.id === form.dataset.event);
      // Impede alterações quando o evento não existe ou a pessoa não é administradora.
      if (!event || !canAdmin(school)) return;
      // Atualiza título, descrição e data com os valores normalizados do formulário.
      event.title = fields.title.trim(); event.description = fields.description.trim(); event.date = fields.date;
      // Atualiza horário e local/formato do evento.
      event.time = fields.time; event.location = fields.location.trim();
      // Fecha a janela de edição depois de aplicar os novos valores.
      closeModal();
      // Salva as mudanças e atualiza o painel.
      if (saveDB()) render();
    }
    // Lê e salva um arquivo na escola junto com categoria e identificação de quem enviou.
    if (kind === "file") {
      // Recupera a escola e o arquivo selecionado no formulário.
      const school = getSchool(form.dataset.id), file = form.elements.file.files[0];
      try {
        // Lê o arquivo e transforma seus dados para armazenamento local.
        const data = await fileToData(file);
        // Registra metadados, conteúdo e autor na lista de arquivos da escola.
        school.files.push({ id: id(), name: file.name, type: file.type, data, category: fields.category.trim(), userId: currentUser().id });
        // Persiste e atualiza a listagem após envio bem-sucedido.
        if (saveDB()) render();
      } catch (error) { notify(error.message, "error"); }
    }
    // Atualiza informações da escola e substitui a imagem de capa se uma nova foi enviada.
    if (kind === "school-about") {
      // Recupera a escola e a nova imagem de capa selecionada, se existir.
      const school = getSchool(form.dataset.id), coverFile = form.elements.cover.files[0];
      // Substitui a capa apenas quando foi enviada outra imagem.
      try { if (coverFile) school.cover = await fileToData(coverFile); } catch (error) { return notify(error.message, "error"); }
      // Atualiza os campos de texto da seção Sobre.
      school.name = fields.name.trim(); school.institution = fields.institution.trim(); school.description = fields.description.trim();
      // Salva e informa que os dados da escola foram atualizados.
      if (saveDB()) { notify("Informações atualizadas.", "success"); render(); }
    }
    // Altera privacidade, necessidade de aprovação e visibilidade do ranking da escola.
    if (kind === "school-settings") {
      // Recupera a escola e traduz a escolha de acesso em valor booleano.
      const school = getSchool(form.dataset.id);
      const isPrivate = fields.visibility !== "open";
      // Não permite tornar privada uma escola sem senha configurada.
      if (isPrivate && !school.passwordHash) return notify("Defina uma senha na área Segurança antes de tornar a escola privada.", "error");
      // Salva modo de acesso e configuração de aprovação de novos membros.
      school.isPrivate = isPrivate;
      school.requireApproval = form.elements.approval.checked;
      // Garante uma configuração de ranking para escolas criadas em versões antigas.
      school.ranking ||= defaultRanking();
      // Aplica a visibilidade escolhida para a classificação da escola.
      school.ranking.visibility = fields.rankingVisibility;
      // Persiste as configurações e redesenha a tela.
      if (saveDB()) { notify("Configurações atualizadas.", "success"); render(); }
    }
    // Gera um novo hash para a senha de acesso da escola e salva a configuração.
    if (kind === "school-security") {
      // Localiza a escola a que pertence o formulário de senha.
      const school = getSchool(form.dataset.id);
      // Exige o mínimo de caracteres antes de calcular o hash.
      if (fields.password.length < 8) return notify("A senha precisa ter pelo menos 8 caracteres.", "error");
      // Gera novo salt e hash sem guardar a senha original.
      try { school.salt = id(); school.passwordHash = await passwordDigest(fields.password, school.salt); }
      catch (error) { return notify(error.message, "error"); }
      // Persiste a senha protegida e informa o resultado na tela.
      if (saveDB()) { notify("Configurações de acesso salvas.", "success"); render(); }
    }
  }

  // Valida e salva uma publicação geral ou vinculada a uma escola.
  async function handlePostCreate() {
    const form = document.getElementById("post-form");
    // Encerra sem ação quando o formulário de publicação não está aberto.
    if (!form) return;
    // Lê todos os campos preenchidos no modal de publicação.
    const fields = Object.fromEntries(new FormData(form).entries());
    // Obtém o arquivo selecionado para anexar à publicação, se houver.
    const attachmentFile = form.elements.attachment.files[0];
    // Exige texto ou arquivo para evitar publicar um cartão vazio.
    if (!fields.text.trim() && !attachmentFile) return notify("Adicione um texto ou anexo.", "error");
    let attachment = null;
    try {
      // Lê os dados do arquivo e guarda nome e tipo junto com seu conteúdo.
      if (attachmentFile) attachment = { name: attachmentFile.name, type: attachmentFile.type || "application/octet-stream", data: await fileToData(attachmentFile) };
    } catch (error) { return notify(error.message, "error"); }
    // Usa null para publicações do feed geral e o identificador selecionado para publicações escolares.
    const schoolId = fields.schoolId || null;
    // Confirma que a conta tem acesso à escola escolhida antes de vincular a publicação.
    if (schoolId && !isMember(getSchool(schoolId))) return notify("Você não tem acesso a esta escola.", "error");
    // Adiciona a publicação com listas de curtidas e comentários inicialmente vazias.
    db.posts.push({ id: id(), userId: currentUser().id, schoolId, text: fields.text.trim(), attachment, likes: [], comments: [], createdAt: new Date().toISOString() });
    // Fecha o modal depois de criar a publicação em memória.
    closeModal();
    // Salva e atualiza o feed após registrar a publicação.
    if (saveDB()) render();
  }
  // Abre o formulário para criar story pessoal ou associado a uma escola.
  async function handleStoryCreate() {
    openModal("Criar story", `<form id="story-form"><div class="field"><label>Texto (opcional)</label><textarea name="text" maxlength="500"></textarea></div><div class="field"><label>Imagem ou vídeo (até 500 KB)</label><input name="attachment" type="file" accept="image/*,video/*"></div><div class="field"><label>Escola (opcional)</label><select name="schoolId"><option value="">Story pessoal</option>${db.schools.filter(school => isMember(school)).map(school => `<option value="${school.id}">${esc(school.name)}</option>`).join("")}</select></div></form>`, "Compartilhar");
  }
  // Valida e salva um story que expira automaticamente após 24 horas.
  async function handleStorySubmit() {
    // Obtém o formulário modal do story aberto.
    const form = document.getElementById("story-form");
    // Lê campos textuais e o arquivo opcional do formulário.
    const fields = Object.fromEntries(new FormData(form).entries()), file = form.elements.attachment.files[0];
    // Impede o envio se não houver texto nem mídia.
    if (!fields.text.trim() && !file) return notify("Adicione texto ou um anexo ao story.", "error");
    // Inicializa o anexo como ausente até que um arquivo seja lido.
    let attachment = null;
    try {
      // Converte o arquivo escolhido para dados que podem ser armazenados no navegador.
      if (file) attachment = { name: file.name, type: file.type, data: await fileToData(file) };
    }
    catch (error) { return notify(error.message, "error"); }
    // Registra texto, mídia, autor e validade de 24 horas do story.
    db.stories.push({ id: id(), userId: currentUser().id, schoolId: fields.schoolId || null, text: fields.text.trim(), attachment, createdAt: Date.now(), expiresAt: Date.now() + 24 * 60 * 60 * 1000 });
    // Fecha o modal após criar o story.
    closeModal();
    // Persiste o story e redesenha a tela.
    if (saveDB()) render();
  }

  // Trata cliques em botões e links de ação usando delegação no conteúdo principal.
  async function onClick(event) {
    // Encontra o botão/link mais próximo que declara uma ação da aplicação.
    const target = event.target.closest("[data-action]");
    // Ignora cliques que não vieram de um controle marcado com uma ação.
    if (!target) return;
    // Lê o nome da ação e a conta atual para usar nos controles que exigem autenticação.
    const action = target.dataset.action, user = currentUser();
    // Encerra a sessão local e volta à tela de entrada.
    if (action === "logout") {
      // Apaga o identificador de sessão deste navegador.
      localStorage.removeItem(SESSION_KEY);
      // Abre a rota de login e encerra o processamento do clique.
      setRoute("/login");
      return;
    }
    // Fecha o modal quando a ação de fechar ou cancelar é acionada.
    if (action === "modal-close") { closeModal(); return; }
    // Encaminha a confirmação do modal para o fluxo de publicação ou story aberto.
    if (action === "modal-submit") {
      // Se o modal contém uma publicação, processa o envio desse formulário.
      if (document.getElementById("post-form")) return handlePostCreate();
      // Se o modal contém um story, processa o envio desse formulário.
      if (document.getElementById("story-form")) return handleStorySubmit();
    }
    // Abre o formulário modal para criar uma publicação no feed geral ou da escola.
    if (action === "post-create") return createPostModal(target.dataset.school || "");
    // Abre o formulário de criação de story.
    if (action === "story-create") return handleStoryCreate();
    // Alterna a exibição dos comentários em uma publicação.
    if (action === "comments") {
      // Localiza a publicação que recebeu o clique em comentários.
      const post = db.posts.find(item => item.id === target.dataset.id);
      // Alterna a exibição dos comentários e atualiza a tela se o post existe.
      if (post) { post.showComments = !post.showComments; saveDB(); render(); }
    }
    // Alterna a curtida da conta atual e atualiza a contagem exibida.
    if (action === "like") {
      // Localiza a publicação para alterar a lista de curtidas.
      const post = db.posts.find(item => item.id === target.dataset.id);
      // Encerra a ação caso a publicação já não exista.
      if (!post) return;
      // Inicializa a lista para registros antigos que ainda não tenham curtidas.
      post.likes ||= [];
      // Remove a curtida atual se já existir; caso contrário, inclui a conta na lista.
      post.likes = post.likes.includes(user.id) ? post.likes.filter(idValue => idValue !== user.id) : [...post.likes, user.id];
      // Persiste a alteração e redesenha a contagem/estado do botão.
      if (saveDB()) render();
    }
    // Adiciona ou remove a publicação da lista de itens salvos no perfil.
    if (action === "save") {
      // Obtém o identificador da publicação e prepara a lista de salvos da conta.
      const postId = target.dataset.id; user.savedPostIds ||= [];
      // Remove o item se já estiver salvo ou adiciona se ainda não estiver na lista.
      user.savedPostIds = user.savedPostIds.includes(postId) ? user.savedPostIds.filter(value => value !== postId) : [...user.savedPostIds, postId];
      // Salva e atualiza o estado visual do botão de salvar.
      if (saveDB()) render();
    }
    // Copia para a área de transferência o link direto da publicação.
    if (action === "share") {
      // Monta uma URL permanente para a publicação sem reaproveitar a rota atual.
      const url = `${location.href.split("#")[0]}#/post/${target.dataset.id}`;
      try { await navigator.clipboard.writeText(url); notify("Link da publicação copiado.", "success"); }
      catch { notify("Não foi possível copiar. Compartilhe a URL desta página.", "error"); }
    }
    // Abre opções de edição e exclusão apenas para a publicação da própria conta.
    if (action === "post-menu") {
      // Recupera o post associado ao botão de opções.
      const post = db.posts.find(item => item.id === target.dataset.id);
      // Só permite abrir as opções se o post existir e pertencer à conta atual.
      if (!post || post.userId !== user.id) return;
      // Abre o formulário com texto atual e adiciona a ação de excluir.
      openModal("Editar publicação", `<form id="post-edit-form"><div class="field"><label>Texto</label><textarea name="text" maxlength="3000">${esc(post.text)}</textarea></div></form><button class="button danger" style="margin-top:8px" data-action="post-delete-modal" data-id="${post.id}">Excluir publicação</button>`, "Salvar");
      // Marca o botão principal do modal para que o manipulador salve a publicação.
      modalRoot.querySelector('[data-action="modal-submit"]').dataset.submit = "post-edit";
    }
    // Permite excluir comentário somente à conta que o escreveu.
    if (action === "comment-delete") {
      // Recupera a publicação que contém o comentário selecionado.
      const post = db.posts.find(item => item.id === target.dataset.id);
      // Mantém os demais comentários e remove somente o comentário do usuário atual.
      if (post) { post.comments = post.comments.filter(comment => comment.id !== target.dataset.comment || comment.userId !== user.id); if (saveDB()) render(); }
    }
    // Processa entrada em uma escola aberta ou mostra o fluxo de acesso à privada.
    if (action === "school-join") {
      // Procura a escola indicada pelo botão Entrar.
      const school = getSchool(target.dataset.id);
      // Ignora escola inexistente ou associação já realizada.
      if (!school || isMember(school)) return;
      // Entra diretamente em escola aberta; escolas privadas passam pela solicitação de senha.
      if (school.isPrivate === false) joinSchool(school);
      else schoolAccess(school, "feed");
    }
    // Acrescenta uma avaliação vazia ao formulário de configuração do ranking.
    if (action === "evaluation-add") {
      // Carrega a escola e prepara as estruturas necessárias para editar o ranking.
      const school = getSchool(target.dataset.id); school.ranking ||= defaultRanking(); school.ranking.evaluations ||= [];
      // Insere uma avaliação nova com valores iniciais para nome e nota máxima.
      school.ranking.evaluations.push({ id: id(), name: "", max: 10, period: "" });
      // Salva a nova linha e redesenha a configuração do ranking.
      if (saveDB()) render();
    }
    // Solicita confirmação e remove uma avaliação da configuração do ranking.
    if (action === "evaluation-remove") {
      // Localiza a escola que contém a avaliação selecionada.
      const school = getSchool(target.dataset.id);
      // Exige confirmação antes de remover a avaliação da configuração.
      if (!confirm("Remover esta avaliação da configuração? Notas antigas serão mantidas, mas deixarão de contar no ranking.")) return;
      // Cria nova lista excluindo somente a avaliação selecionada.
      school.ranking.evaluations = school.ranking.evaluations.filter(item => item.id !== target.dataset.evaluation);
      // Persiste a remoção e atualiza o painel administrativo.
      if (saveDB()) render();
    }
    // Permite ao administrador remover uma publicação do feed da escola.
    if (action === "admin-post-delete") {
      // Localiza a escola para validar as permissões e remover o conteúdo correto.
      const school = getSchool(target.dataset.school);
      // Exige administração e confirmação antes de remover a publicação.
      if (!canAdmin(school) || !confirm("Remover esta publicação da escola?")) return;
      // Mantém no banco todos os posts, exceto o que foi selecionado para remoção.
      db.posts = db.posts.filter(post => post.id !== target.dataset.id);
      // Salva a remoção e atualiza o feed administrativo.
      if (saveDB()) render();
    }
    // Remove um membro da escola após validar permissão e confirmação.
    if (action === "member-remove") {
      // Lê a escola e o identificador do membro que será removido.
      const school = getSchool(target.dataset.school), memberId = target.dataset.id;
      // Bloqueia não administradores, autoexclusão e cancelamentos da confirmação.
      if (!canAdmin(school) || memberId === user.id || !confirm("Remover esta pessoa da escola?")) return;
      // Reconstrói a lista de membros sem a conta selecionada.
      school.memberIds = school.memberIds.filter(idValue => idValue !== memberId);
      // Salva a associação atualizada e redesenha a lista de membros.
      if (saveDB()) render();
    }
    // Aprova a solicitação de entrada e adiciona o usuário como membro da escola.
    if (action === "member-approve") {
      // Lê a escola e o identificador da solicitação a aprovar.
      const school = getSchool(target.dataset.school), memberId = target.dataset.id;
      // Confirma que a conta atual administra a escola.
      if (!canAdmin(school)) return;
      // Remove o pedido da fila de pendências.
      school.pendingIds = school.pendingIds.filter(idValue => idValue !== memberId);
      // Adiciona à lista de membros apenas se ainda não estiver presente.
      if (!school.memberIds.includes(memberId)) school.memberIds.push(memberId);
      // Salva e atualiza a área administrativa.
      if (saveDB()) render();
    }
    // Exclui o evento selecionado após confirmação do administrador.
    if (action === "event-delete") {
      // Procura a escola para verificar a permissão de exclusão.
      const school = getSchool(target.dataset.school);
      // Exclui o evento somente se a conta for administradora e confirmar a ação.
      if (canAdmin(school) && confirm("Excluir este evento?")) { school.events = school.events.filter(item => item.id !== target.dataset.id); if (saveDB()) render(); }
    }
    // Abre um formulário modal preenchido para editar o evento selecionado.
    if (action === "event-edit") {
      // Localiza escola e evento selecionados para preencher o formulário de edição.
      const school = getSchool(target.dataset.school), eventItem = school?.events.find(item => item.id === target.dataset.id);
      // Impede edição para não administradores ou quando o evento não existe.
      if (!canAdmin(school) || !eventItem) return;
      // Preenche o modal com os dados do evento e prepara a ação de salvamento.
      openModal("Editar evento", `<form id="event-edit-form" data-form="event-update" data-id="${school.id}" data-event="${eventItem.id}"><div class="field"><label>Título</label><input name="title" required maxlength="100" value="${esc(eventItem.title)}"></div><div class="field"><label>Data</label><input name="date" type="date" required value="${esc(eventItem.date)}"></div><div class="field"><label>Horário</label><input name="time" type="time" value="${esc(eventItem.time || "")}"></div><div class="field"><label>Local ou formato</label><input name="location" maxlength="120" value="${esc(eventItem.location || "")}"></div><div class="field"><label>Descrição</label><textarea name="description" maxlength="800">${esc(eventItem.description || "")}</textarea></div></form>`, "Salvar");
      // Informa ao botão principal que deve processar a edição do evento.
      modalRoot.querySelector('[data-action="modal-submit"]').dataset.submit = "event-update";
    }
    // Exclui o arquivo selecionado quando a conta tem permissão administrativa.
    if (action === "file-delete") {
      // Recupera a escola que contém o arquivo.
      const school = getSchool(target.dataset.school);
      // Remove o arquivo somente para administrador e após confirmação.
      if (canAdmin(school) && confirm("Excluir este arquivo?")) { school.files = school.files.filter(item => item.id !== target.dataset.id); if (saveDB()) render(); }
    }
    // Solicita uma nova categoria para o arquivo e salva a edição feita pelo administrador.
    if (action === "file-edit") {
      // Procura a escola e o arquivo selecionados para edição.
      const school = getSchool(target.dataset.school), file = school?.files.find(item => item.id === target.dataset.id);
      // Interrompe se faltar permissão ou se o arquivo já tiver sido removido.
      if (!canAdmin(school) || !file) return;
      // Abre uma caixa de texto com a categoria atual para edição.
      const category = prompt("Categoria do arquivo:", file.category || "");
      // Não altera os dados se a pessoa cancelar a caixa de texto.
      if (category === null) return;
      // Remove espaços externos e limita o tamanho da categoria salva.
      file.category = category.trim().slice(0, 50);
      // Persiste a categoria e atualiza a listagem.
      if (saveDB()) render();
    }
    // Registra uma denúncia associada à publicação e à conta que a enviou.
    if (action === "report") {
      // Solicita uma justificativa antes de registrar a denúncia.
      const reason = prompt("Descreva brevemente o motivo da denúncia:");
      // Descarta denúncias canceladas ou preenchidas somente com espaços.
      if (!reason?.trim()) return;
      // Localiza a publicação que será reportada.
      const post = db.posts.find(item => item.id === target.dataset.id);
      // Interrompe se a publicação tiver sido removida.
      if (!post) return;
      // Registra motivo, autor da denúncia, publicação, escola e data.
      db.reports.push({ id: id(), postId: post.id, schoolId: post.schoolId, reason: reason.trim(), reporterId: user.id, createdAt: new Date().toISOString() });
      // Salva e confirma o registro da denúncia.
      if (saveDB()) notify("Denúncia registrada neste navegador.", "success");
    }
    // Remove a denúncia da lista após sua análise administrativa.
    if (action === "report-resolve") {
      // Remove da coleção a denúncia marcada como analisada.
      db.reports = db.reports.filter(report => report.id !== target.dataset.id);
      // Persiste a conclusão e redesenha a lista de denúncias.
      if (saveDB()) render();
    }
    // Alterna a aba atual do perfil e redesenha seu conteúdo.
    if (action === "profile-tab") { profileTab = target.dataset.tab; render(); }
    // Abre o formulário modal para editar nome e biografia do perfil.
    if (action === "profile-edit") {
      // Preenche o modal com as informações atuais da conta.
      openModal("Editar perfil", `<form id="profile-form"><div class="field"><label>Nome</label><input name="name" maxlength="70" required value="${esc(user.name)}"></div><div class="field"><label>Sobre você</label><textarea name="bio" maxlength="240">${esc(user.bio || "")}</textarea></div></form>`, "Salvar");
      // Configura o botão de confirmação para salvar dados do perfil.
      document.querySelector('[data-action="modal-submit"]').dataset.submit = "profile";
    }
    // Abre o conteúdo de um story em uma janela modal.
    if (action === "story-open") {
      // Procura o story selecionado na lista local.
      const story = db.stories.find(item => item.id === target.dataset.id);
      // Encerra sem abrir modal quando o story não existe.
      if (!story) return;
      // Prepara a mídia adequada conforme o tipo de anexo armazenado.
      const media = story.attachment?.type.startsWith("image/") ? `<img class="post-media" src="${story.attachment.data}" alt="">` : story.attachment?.type.startsWith("video/") ? `<video class="post-media" controls autoplay src="${story.attachment.data}"></video>` : "";
      // Exibe texto, mídia e data de publicação do story em uma janela.
      openModal(memberName(story.userId), `<p>${esc(story.text)}</p>${media}<p class="muted small">${dateLabel(story.createdAt)}</p>`);
    }
  }
  // Atualiza as buscas de escolas e de membros enquanto a pessoa digita.
  function onInput(event) {
    // Guarda o campo que disparou a digitação para identificar o filtro solicitado.
    const target = event.target;
    // Atualiza o filtro global ou da página de escolas e preserva o cursor na busca local.
    if (target.dataset.action === "global-search" || target.dataset.action === "school-search") {
      // Atualiza o termo compartilhado pelas buscas de escolas.
      schoolSearch = target.value;
      // Identifica se a digitação veio da busca global ou da própria página de escolas.
      const focused = target.dataset.action === "global-search";
      // Abre a página de escolas quando a busca global recebe um termo.
      if (focused && target.value) setRoute("/schools");
      else if (!focused) {
        // Guarda a posição do cursor antes de reconstruir a página de escolas.
        const cursor = target.selectionStart;
        // Atualiza os cartões com o filtro digitado.
        renderSchools();
        // Localiza novamente o campo que foi recriado durante a renderização.
        const newSearch = document.getElementById("school-search");
        // Devolve o foco e o cursor à posição anterior para continuar digitando.
        newSearch?.focus(); newSearch?.setSelectionRange(cursor, cursor);
      }
    }
    // Filtra visualmente os membros no painel administrativo pelo nome ou usuário.
    if (target.dataset.action === "member-search") {
      // Normaliza o texto buscado para comparar sem diferença de maiúsculas.
      const query = target.value.trim().toLowerCase();
      // Oculta cada linha de membro cujo texto pesquisável não contenha o termo.
      document.querySelectorAll(".member-row").forEach(row => row.hidden = !row.dataset.memberSearch.includes(query));
    }
  }
  // Trata alterações em seletores e campos de arquivo da interface.
  async function onChange(event) {
    // Guarda o seletor ou campo de arquivo que acabou de mudar.
    const target = event.target;
    // Abre a visão geral da escola selecionada no painel administrativo.
    if (target.dataset.action === "admin-school") return setRoute(`/admin/${target.value}/overview`);
    // Mostra ou oculta o campo de senha conforme a escola esteja privada ou aberta.
    if (target.dataset.action === "school-privacy") {
      // Encontra os elementos do campo de senha que dependem da privacidade escolhida.
      const password = document.getElementById("school-password");
      const field = document.getElementById("school-password-field");
      // Exige e mostra senha para escolas privadas; oculta e torna opcional para escolas abertas.
      if (password && field) { password.required = target.value !== "open"; field.hidden = target.value === "open"; }
    }
    // Lê e salva a nova imagem de avatar selecionada no perfil.
    if (target.dataset.action === "avatar-upload" && target.files[0]) {
      try {
        // Converte a foto escolhida e atualiza a imagem da conta conectada.
        currentUser().avatar = await fileToData(target.files[0]);
        // Salva a foto e redesenha o perfil quando a gravação tem sucesso.
        if (saveDB()) render();
      } catch (error) { notify(error.message, "error"); }
    }
  }
  // Intercepta o envio de formulários e delega o processamento ao manipulador central.
  function onSubmit(event) {
    const form = event.target.closest("form[data-form]");
    // Ignora envios que não pertencem a formulários reconhecidos pela aplicação.
    if (!form) return;
    // Evita recarregar a página e mantém a navegação controlada pelo JavaScript.
    event.preventDefault();
    handleSubmit(form);
  }
  // Centraliza cliques dentro do modal para confirmar, cancelar, salvar ou excluir conteúdo.
  modalRoot.addEventListener("click", event => {
    // Trata a exclusão de publicação solicitada dentro do modal de edição.
    if (event.target.closest('[data-action="post-delete-modal"]')) {
      // Lê no botão o identificador da publicação que deve ser excluída.
      const postId = event.target.closest('[data-action="post-delete-modal"]').dataset.id;
      // Só remove os dados após confirmação explícita da pessoa.
      if (confirm("Excluir esta publicação? Esta ação não pode ser desfeita.")) {
        // Cria uma lista sem a publicação escolhida.
        db.posts = db.posts.filter(post => post.id !== postId);
        // Fecha o modal e salva/redesenha se a exclusão foi persistida.
        closeModal(); if (saveDB()) render();
      }
      return;
    }
    // Encaminha o botão principal do modal para salvar o formulário correto.
    if (event.target.closest('[data-action="modal-submit"]')) {
      // Identifica qual formulário ou operação o botão do modal deve confirmar.
      const action = event.target.closest("[data-action]").dataset.submit;
      // Salva as alterações de nome e biografia do perfil.
      if (action === "profile") {
        // Lê o nome e a biografia preenchidos no formulário de perfil.
        const fields = Object.fromEntries(new FormData(document.getElementById("profile-form")).entries());
        // Atualiza os dados textuais da conta conectada.
        const user = currentUser(); user.name = fields.name.trim(); user.bio = fields.bio.trim();
        // Fecha o formulário e salva/redesenha os dados atualizados.
        closeModal(); if (saveDB()) render();
      // Atualiza o texto da publicação se ela ainda pertencer à conta atual.
      } else if (action === "post-edit") {
        // Recupera o formulário e procura a publicação associada ao botão de exclusão do modal.
        const form = document.getElementById("post-edit-form");
        const post = db.posts.find(item => item.id === modalRoot.querySelector('[data-action="post-delete-modal"]')?.dataset.id);
        // Aplica o texto novo somente se a publicação ainda pertencer à conta conectada.
        if (post?.userId === currentUser().id) post.text = new FormData(form).get("text").trim();
        // Fecha o modal e persiste a edição.
        closeModal(); if (saveDB()) render();
      // Valida os campos e envia o formulário de edição de evento.
      } else if (action === "event-update") {
        // Localiza o formulário de evento que está aberto no modal.
        const form = document.getElementById("event-edit-form");
        // Usa a validação nativa dos campos obrigatórios antes de salvar.
        if (form.reportValidity()) handleSubmit(form);
      // Também permite confirmar publicação se esse formulário estiver aberto no modal.
      } else if (document.getElementById("post-form")) handlePostCreate();
      // Ou processa o story quando seu formulário estiver aberto no modal.
      else if (document.getElementById("story-form")) handleStorySubmit();
      // Evita que o mesmo clique continue sendo tratado como outro controle do modal.
      return;
    }
    // Fecha o modal ao clicar em cancelar, fechar ou fora do cartão.
    if (event.target.closest('[data-action="modal-close"]') || event.target.classList.contains("modal-backdrop")) closeModal();
  });
  // Registra o manipulador de cliques para os controles da aplicação.
  root.addEventListener("click", onClick);
  // Registra o manipulador de digitação para as buscas.
  root.addEventListener("input", onInput);
  // Registra o manipulador de alteração para seletores e arquivos.
  root.addEventListener("change", onChange);
  // Registra o manipulador de envio dos formulários.
  root.addEventListener("submit", onSubmit);
  // Atualiza a tela sempre que a rota hash da URL mudar.
  window.addEventListener("hashchange", render);
  // Abre a tela de login na primeira visita ou renderiza a rota já presente na URL.
  if (!location.hash) location.hash = "#/login";
  else render();
})();
