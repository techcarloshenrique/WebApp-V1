// ================= CONFIGURAÇÃO DA API =================
const API_URL = 'https://script.google.com/macros/s/AKfycbz2QQ82wpa_9YwVjHn_SXc5KoR024L7dIgv7dAWYQCuflY0AtIU2Q4tfXr7lH0EbiVkRQ/exec';
// =======================================================

// Garante fallback seguro caso o script seja executado antes do LoadingManager
window.LoadingOverlay = window.LoadingOverlay || window.LoadingManager || {
  mostrar() {},
  ocultar() {}
};

function usuarioTemAcessoRota(nomeTela, usuarioLogado = USUARIO_ATUAL) {
  const nivel = String(usuarioLogado?.nivel_acesso || 'usuario').toLowerCase().trim();
  const configRota = typeof PAGINAS_ERP !== 'undefined' ? PAGINAS_ERP?.[nomeTela] : null;

  if (!configRota || !Array.isArray(configRota.perfis)) {
    return false;
  }

  return configRota.perfis.includes('*') || configRota.perfis.includes(nivel);
}

function aplicarPermissoesMenu(usuarioLogado = USUARIO_ATUAL) {
  const usuario = (typeof AuthGuard !== 'undefined' && AuthGuard.obterUsuario)
    ? (AuthGuard.obterUsuario() || usuarioLogado)
    : usuarioLogado;

  document.querySelectorAll('.sidebar [data-route]').forEach((link) => {
    const rota = link.getAttribute('data-route');
    if (!usuarioTemAcessoRota(rota, usuario)) {
      const liPai = link.closest('li');
      if (liPai) {
        liPai.remove();
      } else {
        link.remove();
      }
    }
  });

  document.querySelectorAll('.sidebar .has-submenu').forEach((submenu) => {
    const itensRestantes = submenu.querySelectorAll('.submenu li');
    if (itensRestantes.length === 0) {
      submenu.remove();
    }
  });
}

let SESSAO_EXPIRADA_TRAVA = false;

function encerrarPorSessaoExpirada(mensagem = 'Sua sessão expirou. Faça login novamente.') {
  if (SESSAO_EXPIRADA_TRAVA) return;
  SESSAO_EXPIRADA_TRAVA = true;

  LoadingOverlay.ocultar(true);

  if (typeof AuthGuard !== 'undefined' && typeof AuthGuard.encerrarPorExpiracao === 'function') {
    AuthGuard.encerrarPorExpiracao(mensagem);
    return;
  }

  if (typeof ModalAlert !== 'undefined' && typeof ModalAlert.erro === 'function') {
    ModalAlert.erro('Sessão Expirada', mensagem).finally(() => {
      if (typeof AuthGuard !== 'undefined' && typeof AuthGuard.sair === 'function') {
        AuthGuard.sair();
      } else {
        window.location.href = '../index.html';
      }
    });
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
    encerrarPorSessaoExpirada(resJson.error || 'Seu token expirou. Faça login novamente.');
    return false;
  }

  if (resJson && resJson.token_expira && typeof AuthGuard !== 'undefined' && AuthGuard.estenderExpiracaoServidor) {
    AuthGuard.estenderExpiracaoServidor(resJson.token_expira);
  }

  return true;
}

function exibirErroConexaoAPI(detalheTecnico = '', contexto = '') {
  LoadingOverlay.ocultar(true);

  const container = document.getElementById('app-content');
  const urlAtual = typeof API_URL !== 'undefined' ? API_URL : 'Não definida';

  const htmlAviso = `
    <div style="display:flex; align-items:center; justify-content:center; min-height:62vh; padding:20px;">
      <div class="erp-card" style="max-width:540px; width:100%; text-align:center; padding:32px 24px; border:1px solid var(--erp-border); border-radius:12px; background:var(--erp-surface);">
        <div style="width:56px; height:56px; margin:0 auto 16px; border-radius:50%; background:rgba(239,68,68,0.12); color:#ef4444; display:flex; align-items:center; justify-content:center; font-size:26px;">
          ⚠️
        </div>
        <h2 style="margin:0 0 8px; font-size:1.25rem; color:var(--erp-text);">
          Falha de Comunicação com o Servidor
        </h2>
        <p style="margin:0 0 18px; font-size:0.92rem; color:var(--erp-muted); line-height:1.5;">
          Não foi possível conectar à API do Nexus ERP. Verifique sua internet, as permissões de CORS ou o endpoint do Apps Script.
        </p>

        <details style="text-align:left; background:var(--erp-control-bg); border:1px solid var(--erp-border); border-radius:8px; padding:10px 14px; margin-bottom:20px; font-size:0.82rem; color:var(--erp-muted);">
          <summary style="cursor:pointer; font-weight:600; color:var(--erp-text);">Ver detalhes técnicos do erro</summary>
          <div style="margin-top:10px; word-break:break-all; font-family:monospace; line-height:1.45;">
            <div><strong>Operação:</strong> ${contexto || 'Requisição API'}</div>
            <div><strong>Endpoint:</strong> ${urlAtual}</div>
            <div><strong>Erro:</strong> ${detalheTecnico || 'Failed to fetch (CORS / Rede)'}</div>
          </div>
        </details>

        <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
          <button type="button" id="btn-retry-api-conn" class="erp-btn">
            🔄 Tentar Novamente
          </button>
          <button type="button" class="erp-btn secondary" onclick="window.location.hash='#dashboard'">
            Ir para o Início
          </button>
        </div>
      </div>
    </div>
  `;

  if (container) {
    container.innerHTML = htmlAviso;
    const btnRetry = document.getElementById('btn-retry-api-conn');
    if (btnRetry) {
      btnRetry.addEventListener('click', () => carregarRotaAtual());
    }
  } else if (typeof ModalAlert !== 'undefined' && typeof ModalAlert.erro === 'function') {
    ModalAlert.erro(
      'Falha de Comunicação com o Servidor',
      `Não foi possível acessar a API.\n\nDetalhe: ${detalheTecnico}`
    );
  }
}
async function erpApiGet(params = {}, opcoes = {}) {
  if (typeof AuthGuard !== 'undefined' && AuthGuard.estaEncerrando && AuthGuard.estaEncerrando()) {
    return { success: false, authError: true, error: 'Sessão encerrada.' };
  }

  const token = obterTokenSessao();
  if (!token) {
    if (!opcoes.silencioso) {
      encerrarPorSessaoExpirada('Sua sessão expirou. Faça login novamente.');
    }
    return { success: false, authError: true, error: 'Token ausente ou expirado.' };
  }

  try {
    const url = new URL(API_URL);
    url.searchParams.append('token', token);

    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null) url.searchParams.append(k, v);
    });

    const res = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
    const json = await res.json();

    const autenticado = await tratarRespostaAuth(json);
    if (!autenticado) return json;

    if (json.accessDenied && !opcoes.silencioso) {
      await ModalAlert.erro('Acesso Negado', json.error || 'Você não tem permissão para acessar este módulo.');
      window.location.hash = '#dashboard';
      return json;
    }
    return json;
  } catch (err) {
    const detalhe = err?.message || 'Erro de rede ou bloqueio de CORS';
    if (!opcoes.silencioso) {
      exibirErroConexaoAPI(detalhe, `GET (${params.recurso || 'recurso'})`);
    }
    return { success: false, networkError: true, error: detalhe };
  }
}

async function erpApiPost(payload = {}) {
  const acao = String(payload.acao || '');

  if (acao !== 'login' && acao !== 'logout') {
    if (typeof AuthGuard !== 'undefined' && AuthGuard.estaEncerrando && AuthGuard.estaEncerrando()) {
      return { success: false, authError: true, error: 'Sessão encerrada.' };
    }

    const token = obterTokenSessao();
    if (!token) {
      encerrarPorSessaoExpirada('Sua sessão expirou. Faça login novamente.');
      return { success: false, authError: true, error: 'Token ausente ou expirado.' };
    }

    payload = { token, ...payload };
  }

  try {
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
  } catch (err) {
    const detalhe = err?.message || 'Erro de rede ou bloqueio de CORS';
    if (acao !== 'login' && acao !== 'logout') {
      exibirErroConexaoAPI(detalhe, `POST (${acao || 'ação'})`);
    }
    return { success: false, networkError: true, error: detalhe };
  }
}

window.CommandPalette = window.CommandPalett = window.CommandPalette || window.CommandPalett || {
  async abrir(...args) {
    if (window.ScriptLoader) {
      await ScriptLoader.carregar('../js/commandPalett.js', { versao: '6' });
      const instancia = window.CommandPalette || window.CommandPalett;
      if (instancia && instancia.abrir !== this.abrir) {
        return instancia.abrir(...args);
      }
    }
  }
};

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    const instancia = window.CommandPalette || window.CommandPalett;
    if (instancia && typeof instancia.abrir === 'function') {
      instancia.abrir('');
    }
  }

  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
    e.preventDefault();
    const instancia = window.CommandPalette || window.CommandPalett;
    if (instancia && typeof instancia.abrir === 'function') {
      instancia.abrir('>');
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
  sincronizarConfiguracoesEscola();
  carregarRotaAtual();

  if (window.ScriptLoader) {
    ScriptLoader.preCarregarOcioso(['../js/commandPalett.js'], { versao: '6' });
  }
}

async function sincronizarConfiguracoesEscola() {
  try {
    const res = await erpApiGet({ recurso: 'escola' }, { silencioso: true });

    if (res && res.success && res.data && res.data.nome) {
      localStorage.setItem('erp_escola', JSON.stringify(res.data));
      return;
    }

    if (res && res.networkError && !localStorage.getItem('erp_escola')) {
      if (typeof Toast !== 'undefined' && typeof Toast.aviso === 'function') {
        Toast.aviso('Não foi possível sincronizar os dados da escola em segundo plano.');
      }
    }
  } catch (e) {
    // Mantém cache local em caso de falha silenciosa
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', iniciarSistemaERP);
} else {
  iniciarSistemaERP();
}
function preencherDadosUsuario() {
  const user = (typeof AuthGuard !== 'undefined' && AuthGuard.obterUsuario)
    ? (AuthGuard.obterUsuario() || USUARIO_ATUAL)
    : USUARIO_ATUAL;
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
      imgTopbar.onload = () => { imgTopbar.style.display = 'block'; };
      imgTopbar.onerror = () => { imgTopbar.style.display = 'none'; };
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
    const promessaHtml = pagina.arquivo
      ? fetch(pagina.arquivo).then((r) => {
          if (!r.ok) throw new Error(`Arquivo não encontrado (${pagina.arquivo})`);
          return r.text();
        })
      : Promise.resolve(typeof pagina.render === 'function' ? pagina.render() : '');

    const promessaScripts = (Array.isArray(pagina.scripts) && pagina.scripts.length > 0 && window.ScriptLoader)
      ? ScriptLoader.carregarSequencia(pagina.scripts, { versao: '15' })
      : Promise.resolve();

    const [html] = await Promise.all([promessaHtml, promessaScripts]);

    if (container) container.innerHTML = html;

    if (typeof pagina.init === 'function') {
      pagina.init();
    }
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

  LoadingOverlay.mostrar('Encerrando sessão...', { tipo: 'pulse' });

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
    LoadingOverlay.ocultar(true);
  }

  AuthGuard.sair();
}
