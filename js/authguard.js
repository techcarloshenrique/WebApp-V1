window.AuthGuard = window.AuthGuard || (() => {
  const STORAGE_KEY = 'usuario_logado';
  const LOGIN_PAGE = '../index.html';
  const TEMPO_EXPIRACAO_MINUTOS = 120;
  const TEMPO_EXPIRACAO_MS = TEMPO_EXPIRACAO_MINUTOS * 60 * 1000;
  const INTERVALO_GRAVACAO_ATIVIDADE_MS = 15000;

  let intervaloVerificacao = null;
  let jaEncerrando = false;
  let monitoramentoAtivo = false;
  let ultimaGravacaoLocal = 0;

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
    if (!sessao || !sessao.token) return true;

    const agora = Date.now();

    // 1. Verifica a expiração oficial do token gerada pelo UsuariosService (em ms)
    const expServidor = Number(sessao.token_expira || 0);
    if (expServidor > 0 && agora >= expServidor) {
      return true;
    }

    // 2. Verifica inatividade local
    if (!sessao.ultimoAcesso || (agora - sessao.ultimoAcesso > TEMPO_EXPIRACAO_MS)) {
      return true;
    }

    return false;
  }

  function renovarAtividade(forcar = false) {
    if (jaEncerrando) return;

    const agora = Date.now();
    if (!forcar && (agora - ultimaGravacaoLocal < INTERVALO_GRAVACAO_ATIVIDADE_MS)) {
      return;
    }

    const sessao = obterSessao();
    if (!sessao) return;

    if (sessaoExpirada(sessao)) {
      encerrarPorExpiracao('Sua sessão expirou. Faça login novamente.');
      return;
    }

    sessao.ultimoAcesso = agora;
    ultimaGravacaoLocal = agora;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessao));
  }

  function estenderExpiracaoServidor(novoTokenExpira) {
    if (!novoTokenExpira) return;
    const sessao = obterSessao();
    if (!sessao) return;

    const agora = Date.now();
    sessao.token_expira = Number(novoTokenExpira);
    sessao.ultimoAcesso = agora;
    ultimaGravacaoLocal = agora;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessao));
  }

  function encerrarPorExpiracao(mensagem = 'Sua sessão expirou. Faça login novamente.') {
    if (jaEncerrando) return;
    jaEncerrando = true;

    if (intervaloVerificacao) clearInterval(intervaloVerificacao);
    localStorage.removeItem(STORAGE_KEY);
    window.USUARIO_ATUAL = null;

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

    if (typeof ModalAlert !== 'undefined' && typeof ModalAlert.erro === 'function') {
      ModalAlert.erro('Sessão Expirada', mensagem).finally(() => {
        window.location.replace(LOGIN_PAGE);
      });
    } else {
      alert(mensagem);
      window.location.replace(LOGIN_PAGE);
    }
  }

  function iniciarMonitoramento() {
    if (monitoramentoAtivo) return;
    monitoramentoAtivo = true;

    ['click', 'keydown', 'scroll', 'mousemove'].forEach((evento) => {
      window.addEventListener(evento, () => renovarAtividade(false), { passive: true });
    });

    intervaloVerificacao = setInterval(() => {
      const sessao = obterSessao();
      if (!sessao || sessaoExpirada(sessao)) {
        encerrarPorExpiracao('Sua sessão expirou. Faça login novamente.');
      }
    }, 15000);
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
      const permitido = niveisPermitidos.map((n) => n.toLowerCase()).includes(nivelUsuario);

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

    window.USUARIO_ATUAL = sessao;
    renovarAtividade(true);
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
        .map((n) => n.trim().toLowerCase());
      if (!permitidos.includes(nivelAtual)) el.remove();
    });
  }

  function sair() {
    jaEncerrando = true;
    if (intervaloVerificacao) clearInterval(intervaloVerificacao);
    localStorage.removeItem(STORAGE_KEY);
    window.USUARIO_ATUAL = null;
    window.location.replace(LOGIN_PAGE);
  }

  function estaEncerrando() {
    return jaEncerrando;
  }

  return {
    proteger,
    obterUsuario: obterSessao,
    sessaoExpirada,
    estenderExpiracaoServidor,
    encerrarPorExpiracao,
    estaEncerrando,
    aplicarPermissoesVisuais,
    sair
  };
})();
