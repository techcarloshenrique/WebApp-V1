// ================= CONFIGURAÇÃO DA API =================
const API_URL = 'https://script.google.com/macros/s/AKfycbz2QQ82wpa_9YwVjHn_SXc5KoR024L7dIgv7dAWYQCuflY0AtIU2Q4tfXr7lH0EbiVkRQ/exec';
// =======================================================

const REGRAS_FRONT = {
  admin: [
    'dashboard', 
    'usuarios', 
    'escola', 
    'alunos',
    'secretaria',
    'atendimentos',
    'frequencias',
    'ficha-aluno', 
    'usuarios',
    'ocorrencias', 
    'rel1', 
    'logs', 
    'perfil', 
    'configuracoes',
    'auditoria',
    'documentos'
  ],
  editor: [
    'dashboard', 
    'ocorrencias', 
    'alunos', 
    'escola', 
    'atendimentos', 
    'ficha-aluno', 
    'perfil', 
    'documentos'
  ],
  usuario: ['dashboard', 'perfil']
};

  // Mapa de Lazy Loading: relaciona cada página HTML aos seus scripts e inicializador
  const ROTAS_MODULOS = {
    'sistema-config': {
      scripts: ['../js/sistema-config.js'],
      init: () => window.SistemaConfigPage?.init()
    },
    'documentos-emitidos': {
      scripts: ['../js/documentoAutenticacao.js', '../js/documentosEmitidosPage.js'],
      init: () => window.DocumentosEmitidosPage?.init()
    },
    'logs': {
      scripts: ['../js/logsPage.js'],
      init: () => window.LogsPage?.init()
    },
    'alunos': {
      scripts: ['../js/dossieAlunoManager.js', '../js/alunosPage.js'],
      init: () => window.AlunosPage?.init()
    },
    'ocorrencias': {
      scripts: ['../js/documentoAutenticacao.js', '../js/ocorrenciasPage.js'],
      init: () => window.OcorrenciasPage?.init()
    },
    'usuarios': {
      scripts: ['../js/usuariosPage.js'],
      init: () => window.UsuariosPage?.init()
    }
    // Adicione aqui outras rotas do seu menu lateral seguindo o mesmo padrão
  };

  /**
   * Normaliza o nome da rota (ex: 'pages/sistema-config.html?tab=1' -> 'sistema-config')
   * e baixa seus scripts sob demanda antes de inicializar
   */
  async function prepararModuloDaPagina(caminhoPagina) {
    const chaveRota = String(caminhoPagina || '')
      .split('?')[0]
      .split('/')
      .pop()
      .replace(/\.html$/i, '')
      .trim()
      .toLowerCase();

    const configRota = ROTAS_MODULOS[chaveRota];
    if (!configRota) return false;

    if (Array.isArray(configRota.scripts) && configRota.scripts.length > 0 && window.ScriptLoader) {
      await ScriptLoader.carregarSequencia(configRota.scripts, { versao: '4' });
    }

    if (typeof configRota.init === 'function') {
      configRota.init();
    }

    return true;
  }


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

function aplicarPermissoesMenu(usuarioLogado = USUARIO_ATUAL) {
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

let SESSAO_EXPIRADA_TRAVA = false;

function encerrarPorSessaoExpirada(mensagem = 'Sua sessão expirou. Faça login novamente.') {
  if (SESSAO_EXPIRADA_TRAVA) return;
  SESSAO_EXPIRADA_TRAVA = true;

  if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

  if (typeof ModalAlert !== 'undefined' && typeof ModalAlert.erro === 'function') {
    ModalAlert.erro('Sessão Expirada', mensagem).finally(() => {
      if (typeof AuthGuard !== 'undefined' && typeof AuthGuard.sair === 'function') {
        AuthGuard.sair();
      } else {
        window.location.href = '../index.html';
      }
    });
  } else if (typeof AuthGuard !== 'undefined' && typeof AuthGuard.sair === 'function') {
    AuthGuard.sair();
  } else {
    window.location.href = '../index.html';
  }
}

function obterTokenSessao() {
  const sessao = (typeof AuthGuard !== 'undefined' && AuthGuard.obterUsuario)
    ? (AuthGuard.obterUsuario() || USUARIO_ATUAL)
    : USUARIO_ATUAL;

  if (!sessao || !sessao.token) return '';

  if (typeof AuthGuard !== 'undefined' && typeof AuthGuard.sessaoExpirada === 'function') {
    if (AuthGuard.sessaoExpirada(sessao)) return '';
  }

  return String(sessao.token).trim();
}

async function tratarRespostaAuth(resJson) {
  if (resJson && resJson.authError) {
    if (typeof AuthGuard !== 'undefined' && typeof AuthGuard.encerrarPorExpiracao === 'function') {
      AuthGuard.encerrarPorExpiracao(resJson.error || 'Seu token expirou. Faça login novamente.');
    } else {
      await ModalAlert.erro('Sessão Expirada', resJson.error || 'Seu token expirou. Faça login novamente.');
      AuthGuard.sair();
    }
    return false;
  }

  // Se o servidor renovou o token_expira, sincroniza no localStorage
  if (resJson && resJson.token_expira && typeof AuthGuard !== 'undefined' && AuthGuard.estenderExpiracaoServidor) {
    AuthGuard.estenderExpiracaoServidor(resJson.token_expira);
  }

  return true;
}


async function erpApiGet(params = {}) {
  if (typeof AuthGuard !== 'undefined' && AuthGuard.estaEncerrando && AuthGuard.estaEncerrando()) {
    return { success: false, authError: true, error: 'Sessão encerrada.' };
  }

  const token = obterTokenSessao();
  if (!token) {
    if (typeof AuthGuard !== 'undefined' && AuthGuard.encerrarPorExpiracao) {
      AuthGuard.encerrarPorExpiracao('Sua sessão expirou. Faça login novamente.');
    }
    return { success: false, authError: true, error: 'Token ausente ou expirado.' };
  }

  const url = new URL(API_URL);
  url.searchParams.append('token', token);

  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null) url.searchParams.append(k, v);
  });

  const res = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
  const json = await res.json();

  const autenticado = await tratarRespostaAuth(json);
  if (!autenticado) return json;

  if (json.accessDenied) {
    await ModalAlert.erro('Acesso Negado', json.error || 'Você não tem permissão para acessar este módulo.');
    window.location.hash = '#dashboard';
    return json;
  }
  return json;
}

async function erpApiPost(payload = {}) {
  const acao = String(payload.acao || '');

  if (acao !== 'login' && acao !== 'logout') {
    if (typeof AuthGuard !== 'undefined' && AuthGuard.estaEncerrando && AuthGuard.estaEncerrando()) {
      return { success: false, authError: true, error: 'Sessão encerrada.' };
    }

    const token = obterTokenSessao();
    if (!token) {
      if (typeof AuthGuard !== 'undefined' && AuthGuard.encerrarPorExpiracao) {
        AuthGuard.encerrarPorExpiracao('Sua sessão expirou. Faça login novamente.');
      }
      return { success: false, authError: true, error: 'Token ausente ou expirado.' };
    }

    payload = { token, ...payload };
  }

  const res = await fetch(API_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  const json = await res.json();

  if (acao !== 'login' && acao !== 'logout') {
    await tratarRespostaAuth(json);
  }
  return json;
}

const PAGINAS_ERP = {
  dashboard: {
    titulo: 'Início / Dashboard',
    arquivo: '../pages/dashboard.html',
    scripts: ['js/dashboardPage.js'],
    init: () => {
      if (typeof dashboardPage !== 'undefined') dashboardPage.init();
    }
  },

  escola: {
    titulo: 'Escola / Dados da Escola',
    arquivo: '../pages/escola.html',
    scripts: ['js/escolaPage.js'],
    init: () => {
      if (typeof EscolaPage !== 'undefined') EscolaPage.init();
    }
  },

  usuarios: {
    titulo: 'Cadastros / Usuários',
    arquivo: '../pages/usuarios.html',
    scripts: ['js/usuariosPage.js'],
    init: () => {
      if (typeof UsuariosPage !== 'undefined') UsuariosPage.init();
    }
  },

  alunos: {
    titulo: 'Cadastros / Alunos',
    arquivo: '../pages/alunos.html',
    scripts: ['../js/dossieAlunoManager.js', '../js/alunosPage.js'],
    init: () => {
      if (typeof AlunosPage !== 'undefined') AlunosPage.init();
    }
  },

  secretaria: {
    titulo: 'Secretaria',
    arquivo: '../pages/secretaria.html',
    scripts: ['js/secretariaPage.js'],
    init: () => {
      if (typeof SecretariaPage !== 'undefined') SecretariaPage.init();
    }
  },

  atendimentos: {
    titulo: 'Acadêmico / Atendimentos à Família',
    arquivo: '../pages/atendimentos.html',
    scripts: ['js/atendimentosPage.js'],
    init: () => {
      if (typeof AtendimentosPage !== 'undefined') AtendimentosPage.init();
    }
  },

  'ficha-aluno': {
    titulo: 'Cadastros / Alunos / Ficha do Estudante',
    arquivo: '../pages/ficha-aluno.html',
    scripts: ['../js/dossieAlunoManager.js', '../js/fichaAlunoPage.js'],
    init: () => {
      if (typeof FichaAlunoPage !== 'undefined') FichaAlunoPage.init();
    }
  },

  ocorrencias: {
    titulo: 'Cadastros / Ocorrências',
    arquivo: '../pages/ocorrencias.html',
    scripts: ['../js/documentoAutenticacao.js', '../js/ocorrenciasPage.js'],
    init: () => {
      if (typeof OcorrenciasPage !== 'undefined') OcorrenciasPage.init();
    }
  },

  logs: {
    titulo: 'Auditoria / Logs de Acesso',
    arquivo: '../pages/logs.html',
    scripts: ['js/logsPage.js'],
    init: () => {
      if (typeof LogsPage !== 'undefined') LogsPage.init();
    }
  },

  perfil: {
    titulo: 'Usuário / Meu Perfil',
    arquivo: '../pages/perfil.html',
    scripts: ['../js/perfilPage.js'],
    init: () => {
      if (typeof PerfilPage !== 'undefined') PerfilPage.init();
    }
  },

  frequencias: {
    titulo: 'Controle de Frequência',
    arquivo: '../pages/frequencias.html',
    scripts: ['../js/frequenciaPage.js'],
    init: () => {
      if (typeof FrequenciaPage !== 'undefined') FrequenciaPage.init();
    }
  },

  documentos: {
    titulo: 'Relatórios / Documentos Emitidos',
    arquivo: '../pages/documentos.html',
    scripts: ['../js/documentoAutenticacao.js', 'js/documentosEmitidosPage.js'],
    init: () => {
      if (typeof DocumentosEmitidosPage !== 'undefined') DocumentosEmitidosPage.init();
    }
  },

  rel1: {
    titulo: 'Central de Relatórios',
    arquivo: '../pages/rel1.html',
    scripts: ['../js/relatoriosPage.js'],
    init: () => {
      if (typeof RelatoriosPage !== 'undefined') RelatoriosPage.init();
    }
  },

  importacao: {
    titulo: 'Importação em Lote & Turmas',
    arquivo: '../pages/importacao.html',
    scripts: ['../js/importacaoPage.js'],
    init: () => {
      if (typeof ImportacaoPage !== 'undefined') ImportacaoPage.init();
    }
  },

  configuracoes: {
    titulo: 'Configurações do Sistema',
    arquivo: '../pages/sistema-config.html',
    scripts: ['js/sistemaConfigPage.js'],
    init: () => {
      if (typeof SistemaConfigPage !== 'undefined') SistemaConfigPage.init();
    }
  }
};

window.CommandPalette = window.CommandPalette || {
  async abrir(...args) {
    if (window.ScriptLoader) {
      await ScriptLoader.carregar('../js/commandPalette.js', { versao: '1' });
      if (window.CommandPalette && window.CommandPalette.abrir !== this.abrir) {
        return window.CommandPalette.abrir(...args);
      }
    }
  }
};

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (window.CommandPalette && typeof window.CommandPalette.abrir === 'function') {
      window.CommandPalette.abrir();
    }
  }
});



function iniciarSistemaERP() {




  if (typeof USUARIO_ATUAL === 'undefined' || !USUARIO_ATUAL || !obterTokenSessao()) {
    encerrarPorSessaoExpirada('Sua sessão expirou. Redirecionando para o login...');
    return;
  }

  aplicarPermissoesMenu(USUARIO_ATUAL);
  if (typeof AuthGuard !== 'undefined' && typeof AuthGuard.aplicarPermissoesVisuais === 'function') {
    AuthGuard.aplicarPermissoesVisuais();
  }
  preencherDadosUsuario();
  inicializarTema();
  inicializarSidebar();
  inicializarDropdownUsuario();
  sincronizarConfiguracoesEscola(),
  carregarRotaAtual();

  if (window.ScriptLoader) {
    ScriptLoader.preCarregarOcioso(['../js/commandPalett.js'], { versao: '1' });
  }



}

async function sincronizarConfiguracoesEscola() {
  try {
    const res = await erpApiGet({ recurso: 'escola' });
    if (res && res.success && res.data && res.data.nome) {
      localStorage.setItem('erp_escola', JSON.stringify(res.data));
    }
  } catch (e) {
    // Mantém o cache local caso haja falha de rede ou perfil sem permissão
  }
}


if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', iniciarSistemaERP);
} else {
  iniciarSistemaERP();
}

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

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#2563eb"/><text x="32" y="34" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-size="26" font-weight="bold">${letras}</text></svg>`;

  return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}

function preencherDadosUsuario() {
  const user = AuthGuard.obterUsuario() || USUARIO_ATUAL;
  if (!user) return;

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

  const btnTheme = document.getElementById('btn-theme-toggle');
  if (btnTheme) {
    btnTheme.addEventListener('click', () => {
      const atual = document.documentElement.getAttribute('data-theme');
      const proximo = atual === 'dark' ? 'light' : 'dark';
      aplicarTema(proximo);
      localStorage.setItem('erp_theme', proximo);
    });
  }
}

function aplicarTema(tema) {
  document.documentElement.setAttribute('data-theme', tema);
  const iconEl = document.getElementById('theme-icon');
  const labelEl = document.getElementById('theme-label');
  if (iconEl) iconEl.textContent = tema === 'dark' ? '☀️' : '🌙';
  if (labelEl) labelEl.textContent = tema === 'dark' ? 'Light' : 'Dark';
}

function inicializarSidebar() {
  const wrapper = document.getElementById('erp-wrapper');
  if (!wrapper) return;

  const estadoSalvo = localStorage.getItem('erp_sidebar_collapsed') === 'true';
  if (estadoSalvo) wrapper.classList.add('sidebar-collapsed');

  const btnToggle = document.getElementById('btn-toggle-sidebar');
  if (btnToggle) {
    btnToggle.addEventListener('click', () => {
      wrapper.classList.toggle('sidebar-collapsed');
      localStorage.setItem('erp_sidebar_collapsed', wrapper.classList.contains('sidebar-collapsed'));
    });
  }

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
  if (!btnMenu || !menu) return;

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
  const hashLimpo = window.location.hash.replace('#', '').trim();
  const rota = hashLimpo.split('?').at(0) || 'dashboard';

  const usuarioSessao = (typeof AuthGuard !== 'undefined' && AuthGuard.obterUsuario)
    ? (AuthGuard.obterUsuario() || USUARIO_ATUAL)
    : USUARIO_ATUAL;

  if (!usuarioTemAcessoRota(rota, usuarioSessao)) {
    if (typeof ModalAlert !== 'undefined') {
      ModalAlert.erro('Acesso Negado', 'Seu perfil não possui permissão para acessar esta tela.');
    }
    window.location.hash = '#dashboard';
    return;
  }

  const pagina = PAGINAS_ERP[rota] || PAGINAS_ERP.dashboard;
  const container = document.getElementById('app-content');
  const breadcrumb = document.getElementById('page-breadcrumb');

  if (breadcrumb) breadcrumb.textContent = pagina.titulo;

  document.querySelectorAll('.nav-link[data-route]').forEach((link) => {
    const ativo = link.getAttribute('data-route') === rota;
    link.classList.toggle('active', ativo);

    if (ativo) {
      const submenuPai = link.closest('.has-submenu');
      if (submenuPai) submenuPai.classList.add('open');
    }
  });

  try {
    // Dispara o download do HTML e dos Scripts da rota ao mesmo tempo (mais rápido)
    const promessaHtml = pagina.arquivo
      ? fetch(pagina.arquivo).then((r) => {
          if (!r.ok) throw new Error(`Arquivo não encontrado (${pagina.arquivo})`);
          return r.text();
        })
      : Promise.resolve(typeof pagina.render === 'function' ? pagina.render() : '');

    const promessaScripts = (Array.isArray(pagina.scripts) && pagina.scripts.length > 0 && window.ScriptLoader)
      ? ScriptLoader.carregarSequencia(pagina.scripts, { versao: '4' })
      : Promise.resolve();

    const [html] = await Promise.all([promessaHtml, promessaScripts]);

    if (container) container.innerHTML = html;

    if (typeof pagina.init === 'function') {
      pagina.init();
    }

    // Pré-carrega o Command Palette silenciosamente após a primeira tela abrir
    //if (window.ScriptLoader) {
    //  ScriptLoader.preCarregarOcioso(['../js/commandPalette.js'], { versao: '4' });
    //}
  } catch (err) {
    if (container) {
      container.innerHTML = `
        <div class="erp-card">
          <h3 style="margin-top:0; color:#ef4444;">Erro ao carregar página</h3>
          <p style="color:var(--erp-muted);">${err.message}</p>
        </div>
      `;
    }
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
