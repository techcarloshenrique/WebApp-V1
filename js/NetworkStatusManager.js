/**
 * NetworkStatusManager.js (v1.1)
 * Monitoramento de conexão, proteção de formulários e fila offline — Nexus ERP
 * Padrão Nexus ERP: IIFE + window.NetworkStatusManager
 */
(function (window, document) {
  'use strict';

  const CONFIG_PADRAO = {
    pingUrl: null,               // Opcional: URL leve para teste ativo (ex: 'index.html')
    intervaloPingMs: 30000,      // Verifica a cada 30s se pingUrl estiver configurado
    seletorBotoesProtegidos: [
      '[data-network-guard]',
      '.erp-modal button[type="submit"]',
      '#ocorrencia-btn-salvar',
      '#aluno-btn-salvar'
    ].join(', ')
  };

  let config = { ...CONFIG_PADRAO };
  let online = navigator.onLine !== false;
  let bannerEl = null;
  let observerDOM = null;
  let timerPing = null;
  let timerOcultarReconexao = null;
  const filaOffline = [];
  const listeners = [];

  /**
   * Injeta os estilos CSS utilizando as variáveis nativas do Nexus ERP
   */
  function _injetarEstilos() {
    if (document.getElementById('nexus-network-status-style')) return;

    const style = document.createElement('style');
    style.id = 'nexus-network-status-style';
    style.textContent = `
      .nexus-net-banner {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        z-index: 99999;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        padding: 8px 16px;
        font-size: 0.85rem;
        font-weight: 600;
        color: #ffffff;
        transform: translateY(-100%);
        opacity: 0;
        visibility: hidden;
        transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s ease, visibility 0.25s ease, background-color 0.25s ease;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      }
      .nexus-net-banner.visivel {
        transform: translateY(0);
        opacity: 1;
        visibility: visible;
      }
      .nexus-net-banner.offline {
        background-color: #dc2626;
      }
      .nexus-net-banner.online {
        background-color: #059669;
      }
      .nexus-net-banner svg {
        flex-shrink: 0;
      }
      .nexus-net-badge-fila {
        background: rgba(0, 0, 0, 0.25);
        padding: 2px 8px;
        border-radius: 99px;
        font-size: 0.75rem;
      }
      [data-net-locked="true"] {
        opacity: 0.55 !important;
        cursor: not-allowed !important;
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * Cria o elemento DOM do banner discreto no topo
   */
  function _criarBanner() {
    if (bannerEl) return bannerEl;

    bannerEl = document.createElement('div');
    bannerEl.id = 'nexus-network-banner';
    bannerEl.className = 'nexus-net-banner';
    bannerEl.setAttribute('role', 'status');
    bannerEl.setAttribute('aria-live', 'polite');

    document.body.appendChild(bannerEl);
    return bannerEl;
  }

  /**
   * Atualiza o visual e mensagem do banner
   */
  function _renderizarBanner(statusOnline) {
    const el = _criarBanner();
    clearTimeout(timerOcultarReconexao);

    if (!statusOnline) {
      const qtdFila = filaOffline.length;
      const badgeFila = qtdFila > 0
        ? `<span class="nexus-net-badge-fila">${qtdFila} ${qtdFila === 1 ? 'ação na fila' : 'ações na fila'}</span>`
        : '';

      el.className = 'nexus-net-banner offline visivel';
      el.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="1" y1="1" x2="23" y2="23"></line>
          <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"></path>
          <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"></path>
          <path d="M10.71 5.05A16 16 0 0 1 22.58 9"></path>
          <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"></path>
          <path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path>
          <line x1="12" y1="20" x2="12.01" y2="20"></line>
        </svg>
        <span>Sem conexão com a internet. Envios bloqueados temporariamente para proteger seus dados.</span>
        ${badgeFila}
      `;
    } else {
      el.className = 'nexus-net-banner online visivel';
      el.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M5 12.55a11 11 0 0 1 14.08 0"></path>
          <path d="M1.42 9a16 16 0 0 1 21.16 0"></path>
          <path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path>
          <line x1="12" y1="20" x2="12.01" y2="20"></line>
        </svg>
        <span>Conexão restabelecida. Sistema pronto para envio.</span>
      `;

      timerOcultarReconexao = setTimeout(() => {
        el.classList.remove('visivel');
      }, 3500);
    }
  }

  /**
   * Bloqueia ou desbloqueia botões críticos de envio na tela e dentro de modais
   */
  function _aplicarProtecaoBotoes(bloquear) {
    if (!config.seletorBotoesProtegidos) return;

    const botoes = document.querySelectorAll(config.seletorBotoesProtegidos);
    botoes.forEach((btn) => {
      if (bloquear) {
        if (!btn.disabled) {
          btn.disabled = true;
          btn.setAttribute('data-net-locked', 'true');
          btn.setAttribute('data-net-title-orig', btn.title || '');
          btn.title = 'Aguardando retorno da internet para enviar...';
        }
      } else if (btn.getAttribute('data-net-locked') === 'true') {
        btn.disabled = false;
        btn.removeAttribute('data-net-locked');
        btn.title = btn.getAttribute('data-net-title-orig') || '';
        btn.removeAttribute('data-net-title-orig');
      }
    });
  }

  /**
   * Processa tarefas enfileiradas durante o período offline
   */
  async function _processarFilaOffline() {
    if (!online || filaOffline.length === 0) return;

    while (filaOffline.length > 0 && online) {
      const tarefa = filaOffline.shift();
      try {
        await tarefa.fn();
      } catch (erro) {
        console.error(`[NetworkStatusManager] Falha ao reprocessar tarefa "${tarefa.descricao}":`, erro);
      }
    }
  }

  /**
   * Atualiza o estado global de rede e notifica componentes inscritos
   */
  function _definirEstado(novoEstadoOnline, forcarRender = false) {
    const mudou = online !== novoEstadoOnline;
    online = novoEstadoOnline;

    if (!mudou && !forcarRender) return;

    _aplicarProtecaoBotoes(!online);
    _renderizarBanner(online);

    if (online) {
      _processarFilaOffline();
    }

    listeners.forEach((cb) => {
      try {
        cb(online);
      } catch (e) {
        console.error('[NetworkStatusManager] Erro em listener:', e);
      }
    });
  }

  /**
   * Teste ativo seguro: só marca como offline se houver falha real de rede ou navigator.onLine === false
   */
  async function _verificarPingAtivo() {
    if (!navigator.onLine) {
      _definirEstado(false);
      return;
    }

    if (!config.pingUrl) {
      _definirEstado(true);
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const separador = config.pingUrl.includes('?') ? '&' : '?';
      await fetch(`${config.pingUrl}${separador}_net=${Date.now()}`, {
        method: 'GET',
        mode: 'no-cors',
        cache: 'no-store',
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      // Se o fetch resolveu sem erro de rede (mesmo em no-cors ou 404), há rede ativa
      _definirEstado(true);
    } catch (e) {
      // Só aciona offline se realmente houver falha de rede ou timeout
      _definirEstado(false);
    }
  }

  /**
   * Observa modais injetados dinamicamente no DOM enquanto o sistema está offline
   */
  function _iniciarObservadorDOM() {
    if (observerDOM || typeof MutationObserver === 'undefined') return;

    observerDOM = new MutationObserver(() => {
      if (!online) {
        _aplicarProtecaoBotoes(true);
      }
    });

    observerDOM.observe(document.body, { childList: true, subtree: true });
  }

  /**
   * Inicializa o gerenciador na aplicação
   */
  function init(opcoesUsuario = {}) {
    config = { ...CONFIG_PADRAO, ...opcoesUsuario };

    _injetarEstilos();
    _criarBanner();
    _iniciarObservadorDOM();

    window.addEventListener('online', () => {
      if (config.pingUrl) {
        _verificarPingAtivo();
      } else {
        _definirEstado(true);
      }
    });

    window.addEventListener('offline', () => {
      _definirEstado(false);
    });

    if (config.pingUrl && config.intervaloPingMs > 0) {
      clearInterval(timerPing);
      timerPing = setInterval(_verificarPingAtivo, config.intervaloPingMs);
    }

    // Sincroniza estado inicial sem exibir falso alerta de offline
    if (!navigator.onLine) {
      _definirEstado(false, true);
    } else {
      online = true;
    }
  }

  /**
   * Retorna true se houver conexão ativa
   */
  function isOnline() {
    return online;
  }

  /**
   * Guarda de segurança para chamar antes de qualquer erpApiPost crítico
   */
  function validarAntesDeEnviar(mensagemCustomizada) {
    if (online) return true;

    const msg = mensagemCustomizada || 'Você está sem internet no momento. Aguarde a conexão voltar antes de salvar para não perder seus dados.';
    if (typeof window.Toast !== 'undefined') {
      window.Toast.aviso('Sem Conexão', msg);
    } else if (window.ModalManager?.alerta) {
      window.ModalManager.alerta({
        titulo: 'Sem Conexão',
        mensagem: msg,
        variante: 'aviso'
      });
    }
    return false;
  }

  /**
   * Enfileira uma ação assíncrona para rodar automaticamente quando a internet voltar
   */
  function enfileirarAcao(fn, descricao = 'Sincronização pendente') {
    if (typeof fn !== 'function') return;

    if (online) {
      return fn();
    }

    filaOffline.push({ fn, descricao });
    _renderizarBanner(false);
  }

  /**
   * Permite que páginas ou componentes reajam a mudanças de rede
   */
  function onStatusChange(callback) {
    if (typeof callback === 'function') {
      listeners.push(callback);
    }
  }

  window.NetworkStatusManager = {
    init,
    isOnline,
    validarAntesDeEnviar,
    enfileirarAcao,
    onStatusChange
  };
})(window, document);
