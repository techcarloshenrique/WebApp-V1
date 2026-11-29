// Conteúdo completo e limpo do authGuard.js
const AuthGuard = (() => {
  const STORAGE_KEY = 'usuario_logado';
  const LOGIN_PAGE = '../index.html';
  const TEMPO_EXPIRACAO_MINUTOS = 120;
  const TEMPO_EXPIRACAO_MS = TEMPO_EXPIRACAO_MINUTOS * 60 * 1000;

  let intervaloVerificacao = null;

  function obterSessao() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
  }

  function sessaoExpirada(sessao) {
    if (!sessao || !sessao.ultimoAcesso) return true;
    return Date.now() - sessao.ultimoAcesso > TEMPO_EXPIRACAO_MS;
  }

  function renovarAtividade() {
    const sessao = obterSessao();
    if (!sessao) return;
    if (sessaoExpirada(sessao)) {
      encerrarPorExpiracao();
      return;
    }
    sessao.ultimoAcesso = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessao));
  }

  function encerrarPorExpiracao() {
    if (intervaloVerificacao) clearInterval(intervaloVerificacao);
    localStorage.removeItem(STORAGE_KEY);
    alert('Sua sessão expirou por inatividade. Faça login novamente.');
    window.location.replace(LOGIN_PAGE);
  }

  function iniciarMonitoramento() {
    ['click', 'keydown', 'scroll', 'mousemove'].forEach((evento) => {
      window.addEventListener(evento, renovarAtividade, { passive: true });
    });

    intervaloVerificacao = setInterval(() => {
      const sessao = obterSessao();
      if (!sessao || sessaoExpirada(sessao)) {
        encerrarPorExpiracao();
      }
    }, 30000);
  }

  function proteger(niveisPermitidos = [], paginaFallback = '') {
    const sessao = obterSessao();

    if (!sessao || String(sessao.status).toLowerCase() !== 'ativo' || sessaoExpirada(sessao)) {
      localStorage.removeItem(STORAGE_KEY);
      window.location.replace(LOGIN_PAGE);
      return null;
    }

    if (Array.isArray(niveisPermitidos) && niveisPermitidos.length > 0) {
      const nivelUsuario = String(sessao.nivel_acesso).toLowerCase();
      const permitido = niveisPermitidos.map(n => n.toLowerCase()).includes(nivelUsuario);

      if (!permitido) {
        if (paginaFallback) {
          window.location.replace(paginaFallback);
        } else {
          alert('Acesso negado: seu nível de permissão não permite acessar esta página.');
          window.location.replace(LOGIN_PAGE);
        }
        return null;
      }
    }

    renovarAtividade();
    iniciarMonitoramento();
    return sessao;
  }

  function aplicarPermissoesVisuais() {
    const sessao = obterSessao();
    if (!sessao) return;
    const nivelAtual = String(sessao.nivel_acesso).toLowerCase();

    document.querySelectorAll('[data-nivel]').forEach((el) => {
      const permitidos = el.getAttribute('data-nivel')
        .split(',')
        .map(n => n.trim().toLowerCase());
      if (!permitidos.includes(nivelAtual)) el.remove();
    });
  }

  function sair() {
    if (intervaloVerificacao) clearInterval(intervaloVerificacao);
    localStorage.removeItem(STORAGE_KEY);
    window.location.replace(LOGIN_PAGE);
  }

  return {
    proteger,
    obterUsuario: obterSessao,
    aplicarPermissoesVisuais,
    sair
  };
})();
