// ================= CONFIGURAÇÃO DA API =================
const API_URL = 'https://script.google.com/macros/s/AKfycbyqqiykRkfiC_azhCRJOSsMeMlwrg-b_K4uU4jMk6uHo9CkVQrrv8KRETt9FCOh6YqsTA/exec';
// =======================================================

const REGRAS_FRONT = {
  admin: ['dashboard', 'usuarios', 'clientes', 'logs', 'perfil', 'configuracoes'],
  editor: ['dashboard', 'perfil'], // Ajuste aqui o que o 'editor' pode ver
  usuario: ['dashboard', 'perfil']
};

const LoadingOverlay = {
  mostrar(texto = 'Processando...') {
    const overlay = document.getElementById('loading-overlay');
    const label = document.getElementById('loading-texto');
    if (label) label.textContent = texto;
    if (overlay) overlay.classList.add('ativo');
  },
  ocultar() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) overlay.classList.remove('ativo');
  }
};


function usuarioTemAcessoRota(nomeTela, usuarioLogado = USUARIO_ATUAL) {
  const nivel = String(usuarioLogado?.nivel_acesso || 'usuario').toLowerCase().trim();
  const telasPermitidas = REGRAS_FRONT[nivel] || REGRAS_FRONT.usuario;
  return telasPermitidas.includes(nomeTela);
}

// 1. Executa logo após carregar os dados do usuário logado
function aplicarPermissoesMenu(usuarioLogado) {
  const usuario = (typeof AuthGuard !== 'undefined' && AuthGuard.obterUsuario)
    ? (AuthGuard.obterUsuario() || usuarioLogado)
    : usuarioLogado;

   // 1. Oculta e remove qualquer link com data-route não permitido na sidebar inteira
  document.querySelectorAll('.sidebar [data-route]').forEach((link) => {
    const rota = link.getAttribute('data-route');
    if (!usuarioTemAcessoRota(rota, usuario)) {
      const liPai = link.closest('li');
      if (liPai) {
        liPai.style.display = 'none';
        liPai.remove();
      } else {
        link.style.display = 'none';
        link.remove();
      }
    }
  });

  // 2. Oculta e remove os grupos (has-submenu) que ficaram sem nenhum item
  document.querySelectorAll('.sidebar .has-submenu').forEach((submenu) => {
    const itensRestantes = submenu.querySelectorAll('.submenu li');
    if (itensRestantes.length === 0) {
      submenu.style.display = 'none';
      submenu.remove();
    }
  });
}

function obterTokenSessao() {
  const sessao = AuthGuard.obterUsuario() || USUARIO_ATUAL;
  return sessao?.token || '';
}

async function tratarRespostaAuth(resJson) {
  if (resJson && resJson.authError) {
    await ModalAlert.erro('Sessão Expirada', resJson.error || 'Seu token expirou. Faça login novamente.');
    AuthGuard.sair();
    return false;
  }
  return true;
}

async function erpApiGet(params = {}) {
  const url = new URL(API_URL);
  const token = obterTokenSessao();
  if (token) url.searchParams.append('token', token);

  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) url.searchParams.append(k, v);
  });

  const res = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
  const json = await res.json();
  await tratarRespostaAuth(json);
  // Logo após receber e converter a resposta JSON da API:
  if (json.accessDenied) {
    await ModalAlert.erro('Acesso Negado', json.error || 'Você não tem permissão para acessar este módulo.');
    window.location.hash = '#dashboard';
    return json;
  }
  return json;
}

async function erpApiPost(payload = {}) {
  const token = obterTokenSessao();
  const body = { ...(token && { token }), ...payload };

  const res = await fetch(API_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body)
  });
  const json = await res.json();
  await tratarRespostaAuth(json);
  return json;
}

const PAGINAS_ERP = {
  dashboard: {
    titulo: 'Início / Dashboard',
    render: () => `
      <div class="erp-card">
        <h2 style="margin-top:0;">Bem-vindo ao NexusERP, ${USUARIO_ATUAL.nome}!</h2>
        <p style="color:var(--erp-muted);">
          Utilize o menu lateral para navegar entre os módulos do sistema.
        </p>
      </div>
    `
  },

  usuarios: {
    titulo: 'Cadastros / Usuários',
    arquivo: '../pages/usuarios.html',
    init: () => {
      if (typeof UsuariosPage !== 'undefined') UsuariosPage.init();
    }
  },

  clientes: {
    titulo: 'Cadastros / Clientes',
    render: () => `
      <div class="erp-card">
        <h2 style="margin-top:0;">Cadastro de Clientes</h2>
        <p style="color:var(--erp-muted);">Área destinada ao módulo de clientes.</p>
      </div>
    `
  },

  logs: {
    titulo: 'Auditoria / Logs de Acesso',
    arquivo: '../pages/logs.html',
    init: () => {
      if (typeof LogsPage !== 'undefined') LogsPage.init();
    }
  },

  perfil: {
    titulo: 'Usuário / Meu Perfil',
    arquivo: '../pages/perfil.html',
    init: () => {
      if (typeof PerfilPage !== 'undefined') PerfilPage.init();
    }
  },

  configuracoes: {
    titulo: 'Sistema / Configurações',
    render: () => `
      <div class="erp-card">
        <h2 style="margin-top:0;">Configurações do ERP</h2>
        <p style="color:var(--erp-muted);">Parâmetros gerais e integrações da API.</p>
      </div>
    `
  }
};

document.addEventListener('DOMContentLoaded', () => {
  if (!USUARIO_ATUAL) return;

  AuthGuard.aplicarPermissoesVisuais();
  preencherDadosUsuario();
  inicializarTema();
  inicializarSidebar();
  inicializarDropdownUsuario();
  aplicarPermissoesMenu(USUARIO_ATUAL);
  carregarRotaAtual();
});

function gerarAvatarTopbarSVG(nome) {
  const textoLimpo = String(nome || 'US').trim();
  const palavras = textoLimpo.split(/\s+/);
  const primeiraPalavra = palavras.at(0) || 'U';
  const ultimaPalavra = palavras.length > 1 ? palavras.at(-1) : '';

  const primeiraLetra = primeiraPalavra.slice(0, 1);
  const segundaLetra = ultimaPalavra
    ? ultimaPalavra.slice(0, 1)
    : (primeiraPalavra.slice(1, 2) || 'S');

  const letras = (primeiraLetra + segundaLetra).toUpperCase();

  const svg = `<svg xmlns="http://w3.org" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#2563eb"/><text x="32" y="34" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-size="26" font-weight="bold">${letras}</text></svg>`;

  return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}


function preencherDadosUsuario() {
  const user = AuthGuard.obterUsuario() || USUARIO_ATUAL;
  if (!user) return;

  // 1. Calcula e exibe as iniciais no fundo do círculo
  const textoLimpo = String(user.nome || 'US').trim();
  const palavras = textoLimpo.split(/\s+/);
  const primeira = (palavras.at(0) || 'U').slice(0, 1);
  const segunda = palavras.length > 1
    ? (palavras.at(-1) || '').slice(0, 1)
    : ((palavras.at(0) || '').slice(1, 2) || 'S');

  const initialsEl = document.getElementById('topbar-initials');
  if (initialsEl) {
    initialsEl.textContent = (primeira + segunda).toUpperCase();
  }

  // 2. Se houver foto real cadastrada, exibe a imagem por cima das iniciais
  const fotoStr = String(user.foto || '').trim();
  const temFotoValida = fotoStr.startsWith('http') || fotoStr.startsWith('data:image');
  const imgTopbar = document.getElementById('topbar-avatar');

  if (imgTopbar) {
    if (temFotoValida) {
      imgTopbar.onload = () => {
        imgTopbar.style.display = 'block';
      };
      imgTopbar.onerror = () => {
        imgTopbar.style.display = 'none';
      };
      imgTopbar.src = fotoStr;
    } else {
      imgTopbar.style.display = 'none';
      imgTopbar.removeAttribute('src');
    }
  }

  // 3. Preenche o nome na topbar e no dropdown
  const primeiroNome = palavras.at(0) || 'Usuário';
  const usernameEl = document.getElementById('topbar-username');
  if (usernameEl) usernameEl.textContent = primeiroNome;

  const fullnameEl = document.getElementById('drop-fullname');
  if (fullnameEl) fullnameEl.textContent = user.nome || 'Usuário';

  const roleEl = document.getElementById('drop-role');
  if (roleEl) roleEl.textContent = `Nível: ${user.nivel_acesso || 'usuario'}`;
}



function inicializarTema() {
  const temaSalvo = localStorage.getItem('erp_theme') || 'light';
  aplicarTema(temaSalvo);

  document.getElementById('btn-theme-toggle').addEventListener('click', () => {
    const atual = document.documentElement.getAttribute('data-theme');
    const proximo = atual === 'dark' ? 'light' : 'dark';
    aplicarTema(proximo);
    localStorage.setItem('erp_theme', proximo);
  });
}

function aplicarTema(tema) {
  document.documentElement.setAttribute('data-theme', tema);
  document.getElementById('theme-icon').textContent = tema === 'dark' ? '☀️' : '🌙';
  document.getElementById('theme-label').textContent = tema === 'dark' ? 'Light' : 'Dark';
}

function inicializarSidebar() {
  const wrapper = document.getElementById('erp-wrapper');
  const estadoSalvo = localStorage.getItem('erp_sidebar_collapsed') === 'true';
  if (estadoSalvo) wrapper.classList.add('sidebar-collapsed');

  document.getElementById('btn-toggle-sidebar').addEventListener('click', () => {
    wrapper.classList.toggle('sidebar-collapsed');
    localStorage.setItem('erp_sidebar_collapsed', wrapper.classList.contains('sidebar-collapsed'));
  });

  document.querySelectorAll('.submenu-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (wrapper.classList.contains('sidebar-collapsed')) {
        wrapper.classList.remove('sidebar-collapsed');
        localStorage.setItem('erp_sidebar_collapsed', 'false');
      }
      btn.parentElement.classList.toggle('open');
    });
  });
}

function inicializarDropdownUsuario() {
  const btnMenu = document.getElementById('btn-user-menu');
  const menu = document.getElementById('user-dropdown-menu');

  btnMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    const aberto = menu.classList.toggle('show');
    btnMenu.setAttribute('aria-expanded', String(aberto));
  });

  document.addEventListener('click', () => {
    menu.classList.remove('show');
    btnMenu.setAttribute('aria-expanded', 'false');
  });
}

window.addEventListener('hashchange', carregarRotaAtual);

async function carregarRotaAtual() {
  const rota = window.location.hash.replace('#', '').trim() || 'dashboard';

  if (!usuarioTemAcessoRota(rota, USUARIO_ATUAL)) {
    if (typeof ModalAlert !== 'undefined') {
      ModalAlert.erro('Acesso Negado', 'Seu perfil não possui permissão para acessar esta tela.');
    }
    window.location.hash = '#dashboard';
    return; // PARA AQUI: não faz fetch do .html e não chama .init()
  }

  const hash = window.location.hash.replace('#', '') || 'dashboard';
  const pagina = PAGINAS_ERP[hash] || PAGINAS_ERP.dashboard;
  const container = document.getElementById('app-content');

  document.getElementById('page-breadcrumb').textContent = pagina.titulo;

  document.querySelectorAll('.nav-link[data-route]').forEach((link) => {
    const ativo = link.getAttribute('data-route') === hash;
    link.classList.toggle('active', ativo);

    if (ativo) {
      const submenuPai = link.closest('.has-submenu');
      if (submenuPai) submenuPai.classList.add('open');
    }
  });

  try {
    if (pagina.arquivo) {
      const resposta = await fetch(pagina.arquivo);
      if (!resposta.ok) throw new Error(`Arquivo não encontrado (${pagina.arquivo})`);
      container.innerHTML = await resposta.text();
    } else if (typeof pagina.render === 'function') {
      container.innerHTML = pagina.render();
    }

    if (typeof pagina.init === 'function') {
      pagina.init();
    }
  } catch (err) {
    container.innerHTML = `
      <div class="erp-card">
        <h3 style="margin-top:0; color:#ef4444;">Erro ao carregar página</h3>
        <p style="color:var(--erp-muted);">${err.message}</p>
      </div>
    `;
  }
}

async function executarLogoutERP() {
  const confirmou = await ModalAlert.confirmar(
    'Encerrar Sessão',
    'Deseja realmente sair do NexusERP?',
    'Sim, sair',
    'Cancelar'
  );

  if (!confirmou) return;

  LoadingOverlay.mostrar('Encerrando sessão...');

  try {
    await fetch(API_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        acao: 'logout',
        token: obterTokenSessao(),
        login: USUARIO_ATUAL.login
      })
    });
  } catch (e) {
    // Continua o logout local mesmo em caso de falha de rede
  } finally {
    LoadingOverlay.ocultar();
  }

  AuthGuard.sair();
}
