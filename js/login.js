// ================= CONFIGURAÇÃO DA API =================
const API_URL = 'https://script.google.com/macros/s/AKfycbz2QQ82wpa_9YwVjHn_SXc5KoR024L7dIgv7dAWYQCuflY0AtIU2Q4tfXr7lH0EbiVkRQ/exec';
const REDIRECT_URL = 'pages/painel.html'; // Página de destino após o login
const STORAGE_KEY = 'usuario_logado';
const TEMPO_EXPIRACAO_MINUTOS = 120; // Deve ser o mesmo valor do authGuard.js
// =======================================================

const LoadingOverlay = {
  mostrar(texto = 'Validando acesso...') {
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

async function apiPost(payload = {}) {
  const res = await fetch(API_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  return res.json();
}

async function coletarDadosDispositivo() {
  const ua = navigator.userAgent || '';

  // Identificação de Navegador
  let navegador = 'Desconhecido';
  if (ua.includes('Edg/')) navegador = 'Microsoft Edge';
  else if (ua.includes('OPR/') || ua.includes('Opera')) navegador = 'Opera';
  else if (ua.includes('Chrome/') && !ua.includes('Edg/')) navegador = 'Google Chrome';
  else if (ua.includes('Firefox/')) navegador = 'Mozilla Firefox';
  else if (ua.includes('Safari/') && !ua.includes('Chrome/')) navegador = 'Apple Safari';

  // Identificação de Sistema Operacional
  let os = 'Desconhecido';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  else if (ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';

  const dispositivo = /Mobi|Android|iPhone|iPad/i.test(ua) ? 'Mobile/Tablet' : 'Desktop';

  // Busca o IP público, cidade/estado e provedor com timeout de 1.5s
  let ipInfo = { ip: 'Não identificado', cidade: '', regiao: '', isp: '' };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const resp = await fetch('https://ipapi.co', { signal: controller.signal });
    clearTimeout(timer);

    if (resp.ok) {
      const dados = await resp.json();
      ipInfo = {
        ip: dados.ip || 'Não identificado',
        cidade: dados.city || '',
        regiao: dados.region_code || '',
        isp: dados.org || ''
      };
    }
  } catch (e) {
    // Fallback silencioso caso bloqueador de anúncios ou rede bloqueie a consulta de IP
  }

  return {
    ip: ipInfo.ip,
    localizacao: [ipInfo.cidade, ipInfo.regiao].filter(Boolean).join('/') || 'N/D',
    provedor: ipInfo.isp || 'N/D',
    navegador,
    os,
    dispositivo,
    resolucao: `${window.screen.width}x${window.screen.height}`,
    idioma: navigator.language || 'pt-BR',
    fuso: Intl.DateTimeFormat().resolvedOptions().timeZone || 'N/D',
    user_agent: ua
  };
}

async function fazerLogout() {
  const confirmou = await ModalAlert.confirmar(
    'Sair do Sistema',
    'Deseja realmente encerrar sua sessão?',
    'Sim, sair',
    'Cancelar'
  );

  if (!confirmou) return;

  const sessao = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  if (sessao) {
    LoadingOverlay.mostrar('Encerrando sessão...');
    try {
      await apiPost({
        acao: 'logout',
        token: sessao.token || '',
        login: sessao.login
      });
    } catch (e) {
      // Ignora falha de rede ao deslogar
    } finally {
      LoadingOverlay.ocultar();
    }
  }

  localStorage.removeItem(STORAGE_KEY);
  document.getElementById('box-perfil').style.display = 'none';
  document.getElementById('box-login').style.display = 'block';
  document.getElementById('form-login').reset();
}

document.getElementById('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();

  const login = document.getElementById('login').value.trim();
  const senha = document.getElementById('senha').value;
  const btn = document.getElementById('btn-entrar');

  btn.disabled = true;
  LoadingOverlay.mostrar('Validando usuário e senha...');

  try {
    // Coleta os metadados apenas no momento do login
    const metaLogin = await coletarDadosDispositivo();

    const res = await apiPost({
      acao: 'login',
      login,
      senha,
      meta_login: metaLogin
    });

    LoadingOverlay.ocultar();

    if (res.success) {
      const sessao = {
        ...res.data,
        ultimoAcesso: Date.now()
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessao));

      if (REDIRECT_URL) {
        window.location.href = REDIRECT_URL;
      } else {
        mostrarSessao(sessao);
      }
    } else {
      await ModalAlert.erro(
        'Acesso Negado',
        res.error || 'Usuário ou senha inválidos.'
      );
    }
  } catch (err) {
    LoadingOverlay.ocultar();
    await ModalAlert.erro(
      'Erro de Conexão',
      'Não foi possível comunicar com o servidor. Tente novamente.'
    );
  } finally {
    btn.disabled = false;
  }
});

window.addEventListener('DOMContentLoaded', () => {
  try {
    const salvo = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!salvo || !salvo.ultimoAcesso || !salvo.token) return;

    const agora = Date.now();
    const tempoPassado = agora - salvo.ultimoAcesso;
    const limiteMs = TEMPO_EXPIRACAO_MINUTOS * 60 * 1000;
    const expServidor = Number(salvo.token_expira || 0);

    // Verifica tanto a inatividade local quanto a validade oficial do token no servidor
    if (tempoPassado > limiteMs || (expServidor > 0 && agora >= expServidor)) {
      localStorage.removeItem(STORAGE_KEY);
      return;
    }

    salvo.ultimoAcesso = agora;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(salvo));

    if (REDIRECT_URL) {
      window.location.href = REDIRECT_URL;
    } else {
      mostrarSessao(salvo);
    }
  } catch (e) {
    localStorage.removeItem(STORAGE_KEY);
  }
});
