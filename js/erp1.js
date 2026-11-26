// ================= CONFIGURAÇÃO DA API =================
const API_URL = 'https://script.google.com/macros/s/AKfycbyqqiykRkfiC_azhCRJOSsMeMlwrg-b_K4uU4jMk6uHo9CkVQrrv8KRETt9FCOh6YqsTA/exec';
const API_TOKEN = 'seu_token_super_secreto_aqui'; // Deixe '' se EXIGIR_TOKEN = false
// =======================================================

// Controle global do overlay de carregamento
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

// Registro modular das rotas/páginas do ERP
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
    render: () => {
      if (typeof UsuariosPage !== 'undefined') {
        return UsuariosPage.renderHTML();
      }
      return `<div class="erp-card"><p>Erro: Módulo <strong>usuariosPage.js</strong> não carregado.</p></div>`;
    },
    init: () => {
      if (typeof UsuariosPage !== 'undefined') {
        UsuariosPage.init();
      }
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
    render: () => {
      if (typeof LogsPage !== 'undefined') {
        return LogsPage.renderHTML();
      }
      return `<div class="erp-card"><p>Erro: Módulo <strong>logsPage.js</strong> não carregado.</p></div>`;
    },
    init: () => {
      if (typeof LogsPage !== 'undefined') {
        LogsPage.init();
      }
    }
  },

  perfil: {
    titulo: 'Usuário / Meu Perfil',
	arquivo: 'pages/perfil.html',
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

// ================= INICIALIZAÇÃO DO ERP =================
document.addEventListener('DOMContentLoaded', () => {
  if (!USUARIO_ATUAL) return;

  AuthGuard.aplicarPermissoesVisuais();
  preencherDadosUsuario();
  inicializarTema();
  inicializarSidebar();
  inicializarDropdownUsuario();
  carregarRotaAtual();
});

function preencherDadosUsuario() {
  const avatarUrl = USUARIO_ATUAL.foto ||
    `https://ui-avatars.com{encodeURIComponent(USUARIO_ATUAL.nome)}&background=2563eb&color=fff`;

  const primeiroNome = String(USUARIO_ATUAL.nome).trim().split(' ');

  document.getElementById('topbar-avatar').src = avatarUrl;
  document.getElementById('topbar-username').textContent = primeiroNome;
  document.getElementById('drop-fullname').textContent = USUARIO_ATUAL.nome;
  document.getElementById('drop-role').textContent = `Nível: ${USUARIO_ATUAL.nivel_acesso}`;
}

// ================= TEMA DARK / LIGHT =================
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

// ================= SIDEBAR E SUBMENUS =================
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

// ================= DROPDOWN DO USUÁRIO =================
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

// ================= ROTEADOR MODULAR (MANTÉM AO DAR F5) =================
window.addEventListener('hashchange', carregarRotaAtual);

function carregarRotaAtual() {
  const hash = window.location.hash.replace('#', '') || 'dashboard';
  const pagina = PAGINAS_ERP[hash] || PAGINAS_ERP.dashboard;

  document.getElementById('page-breadcrumb').textContent = pagina.titulo;
  document.getElementById('app-content').innerHTML = pagina.render();

  if (typeof pagina.init === 'function') {
    pagina.init();
  }

  // Atualiza destaque ativo no menu lateral e abre o submenu correspondente
  document.querySelectorAll('.nav-link[data-route]').forEach((link) => {
    const ativo = link.getAttribute('data-route') === hash;
    link.classList.toggle('active', ativo);

    if (ativo) {
      const submenuPai = link.closest('.has-submenu');
      if (submenuPai) submenuPai.classList.add('open');
    }
  });
}

// ================= LOGOUT DO ERP =================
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
        ...(API_TOKEN && { token: API_TOKEN }),
        acao: 'registrar_log',
        usuario: USUARIO_ATUAL.login,
        evento: 'LOGOUT',
        status: 'SUCESSO',
        detalhes: 'Logout realizado pelo painel ERP'
      })
    });
  } catch (e) {
    // Ignora falha de rede para não impedir a saída
  } finally {
    LoadingOverlay.ocultar();
  }

  AuthGuard.sair();
}
