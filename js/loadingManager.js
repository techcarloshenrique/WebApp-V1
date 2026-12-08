window.LoadingManager = window.LoadingManager || (() => {
  let overlayGlobal = null;
  let contadorAtivo = 0;

  const TIPOS_VALIDOS = ['spinner', 'dots', 'bars', 'pulse', 'progress'];

  function initStyles() {
    if (document.getElementById('erp-loading-manager-styles')) return;

    const style = document.createElement('style');
    style.id = 'erp-loading-manager-styles';
    style.textContent = `
      /* ================= OVERLAY GLOBAL (TELA CHEIA) ================= */
      .erp-lm-backdrop {
        position: fixed;
        inset: 0;
        z-index: 99995;
        background: rgba(15, 23, 42, 0.58);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        opacity: 0;
        visibility: hidden;
        pointer-events: none;
        transition: opacity 0.2s ease, visibility 0.2s ease;
      }

      :root[data-theme="dark"] .erp-lm-backdrop {
        background: rgba(2, 6, 23, 0.76);
      }

      .erp-lm-backdrop.ativo {
        opacity: 1;
        visibility: visible;
        pointer-events: auto;
      }

      .erp-lm-card {
        background: var(--erp-surface, #ffffff);
        color: var(--erp-text, #1e293b);
        border: 1px solid var(--erp-border, #e2e8f0);
        border-radius: 16px;
        padding: 28px 32px;
        min-width: 240px;
        max-width: 380px;
        text-align: center;
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35);
        transform: translateY(10px) scale(0.96);
        transition: transform 0.24s cubic-bezier(0.16, 1, 0.3, 1);
      }

      .erp-lm-backdrop.ativo .erp-lm-card {
        transform: translateY(0) scale(1);
      }

      /* ================= OVERLAY LOCAL (DENTRO DE UM CARD/CONTAINER) ================= */
      .erp-lm-scoped-host {
        position: relative !important;
      }

      .erp-lm-scoped {
        position: absolute;
        inset: 0;
        z-index: 40;
        background: rgba(255, 255, 255, 0.78);
        backdrop-filter: blur(2px);
        -webkit-backdrop-filter: blur(2px);
        border-radius: inherit;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 16px;
        text-align: center;
        animation: erpLmFadeIn 0.18s ease forwards;
      }

      :root[data-theme="dark"] .erp-lm-scoped {
        background: rgba(17, 24, 39, 0.82);
      }

      /* ================= TEXTOS ================= */
      .erp-lm-visual {
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 46px;
        margin-bottom: 14px;
      }

      .erp-lm-texto {
        font-size: 0.96rem;
        font-weight: 600;
        color: var(--erp-text, #1e293b);
        margin: 0;
        line-height: 1.4;
      }

      .erp-lm-subtexto {
        font-size: 0.82rem;
        color: var(--erp-muted, #64748b);
        margin: 6px 0 0;
        line-height: 1.4;
      }

      /* ================= LOADER 1: SPINNER DUPLO ================= */
      .erp-loader-spinner {
        width: 42px;
        height: 42px;
        border: 3.5px solid var(--erp-border, #e2e8f0);
        border-top-color: var(--erp-primary, #2563eb);
        border-right-color: var(--erp-primary, #2563eb);
        border-radius: 50%;
        animation: erpLmSpin 0.75s linear infinite;
      }

      /* ================= LOADER 2: DOTS (3 PONTOS) ================= */
      .erp-loader-dots {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }

      .erp-loader-dots span {
        width: 11px;
        height: 11px;
        border-radius: 50%;
        background: var(--erp-primary, #2563eb);
        animation: erpLmBounce 0.65s ease-in-out infinite alternate;
      }

      .erp-loader-dots span:nth-child(2) { animation-delay: 0.18s; }
      .erp-loader-dots span:nth-child(3) { animation-delay: 0.36s; }

      /* ================= LOADER 3: BARS (ONDA VERTICAL) ================= */
      .erp-loader-bars {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 36px;
      }

      .erp-loader-bars span {
        width: 5px;
        height: 16px;
        border-radius: 99px;
        background: var(--erp-primary, #2563eb);
        animation: erpLmBars 0.85s ease-in-out infinite;
      }

      .erp-loader-bars span:nth-child(2) { animation-delay: 0.12s; }
      .erp-loader-bars span:nth-child(3) { animation-delay: 0.24s; }
      .erp-loader-bars span:nth-child(4) { animation-delay: 0.36s; }

      /* ================= LOADER 4: PULSE (RADAR) ================= */
      .erp-loader-pulse {
        position: relative;
        width: 44px;
        height: 44px;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .erp-loader-pulse::before,
      .erp-loader-pulse::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: 50%;
        border: 3px solid var(--erp-primary, #2563eb);
        animation: erpLmPulse 1.4s cubic-bezier(0.21, 0.53, 0.56, 0.8) infinite;
      }

      .erp-loader-pulse::after {
        animation-delay: 0.7s;
      }

      .erp-loader-pulse span {
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background: var(--erp-primary, #2563eb);
      }

      /* ================= LOADER 5: PROGRESS (BARRA CONTÍNUA) ================= */
      .erp-loader-progress {
        width: 190px;
        height: 6px;
        border-radius: 99px;
        background: var(--erp-control-bg, #f1f5f9);
        border: 1px solid var(--erp-border, #e2e8f0);
        overflow: hidden;
        position: relative;
      }

      .erp-loader-progress span {
        position: absolute;
        top: 0;
        bottom: 0;
        width: 45%;
        border-radius: 99px;
        background: var(--erp-primary, #2563eb);
        animation: erpLmProgress 1.15s ease-in-out infinite;
      }

      /* ================= KEYFRAMES ================= */
      @keyframes erpLmSpin {
        to { transform: rotate(360deg); }
      }

      @keyframes erpLmBounce {
        from { transform: translateY(4px); opacity: 0.45; }
        to { transform: translateY(-6px); opacity: 1; }
      }

      @keyframes erpLmBars {
        0%, 100% { height: 12px; opacity: 0.45; }
        50% { height: 34px; opacity: 1; }
      }

      @keyframes erpLmPulse {
        0% { transform: scale(0.35); opacity: 0.9; }
        100% { transform: scale(1); opacity: 0; }
      }

      @keyframes erpLmProgress {
        0% { left: -45%; }
        100% { left: 100%; }
      }

      @keyframes erpLmFadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }
    `;
    document.head.appendChild(style);
  }
  function gerarHtmlLoader(tipo = 'spinner') {
    const t = TIPOS_VALIDOS.includes(tipo) ? tipo : 'spinner';

    switch (t) {
      case 'dots':
        return '<div class="erp-loader-dots"><span></span><span></span><span></span></div>';
      case 'bars':
        return '<div class="erp-loader-bars"><span></span><span></span><span></span><span></span></div>';
      case 'pulse':
        return '<div class="erp-loader-pulse"><span></span></div>';
      case 'progress':
        return '<div class="erp-loader-progress"><span></span></div>';
      case 'spinner':
      default:
        return '<div class="erp-loader-spinner"></div>';
    }
  }

  function garantirOverlayGlobal() {
    if (overlayGlobal && document.body.contains(overlayGlobal)) return overlayGlobal;

    initStyles();

    // Remove overlay estático antigo caso exista no HTML
    const legado = document.getElementById('loading-overlay');
    if (legado) legado.remove();

    overlayGlobal = document.createElement('div');
    overlayGlobal.id = 'loading-overlay';
    overlayGlobal.className = 'erp-lm-backdrop';
    overlayGlobal.setAttribute('role', 'status');
    overlayGlobal.setAttribute('aria-live', 'polite');
    overlayGlobal.innerHTML = `
      <div class="erp-lm-card">
        <div class="erp-lm-visual" id="erp-lm-visual"></div>
        <p class="erp-lm-texto" id="loading-texto">Processando...</p>
        <p class="erp-lm-subtexto" id="erp-lm-subtexto" style="display:none;"></p>
      </div>
    `;

    document.body.appendChild(overlayGlobal);
    return overlayGlobal;
  }

  /**
   * Exibe o loader em tela cheia
   * @param {string} texto Mensagem principal
   * @param {object} opcoes { tipo: 'spinner'|'dots'|'bars'|'pulse'|'progress', subtexto: string }
   */
  function mostrar(texto = 'Processando...', opcoes = {}) {
    const el = garantirOverlayGlobal();
    contadorAtivo += 1;

    const visualEl = el.querySelector('#erp-lm-visual');
    const textoEl = el.querySelector('#loading-texto');
    const subEl = el.querySelector('#erp-lm-subtexto');

    if (visualEl) visualEl.innerHTML = gerarHtmlLoader(opcoes.tipo || 'spinner');
    if (textoEl) textoEl.textContent = texto || 'Processando...';

    if (subEl) {
      if (opcoes.subtexto) {
        subEl.textContent = opcoes.subtexto;
        subEl.style.display = 'block';
      } else {
        subEl.textContent = '';
        subEl.style.display = 'none';
      }
    }

    requestAnimationFrame(() => {
      el.classList.add('ativo');
    });
  }

  /**
   * Atualiza o texto sem reiniciar a animação do loader
   */
  function atualizarTexto(texto, subtexto) {
    if (!overlayGlobal) return;
    const textoEl = overlayGlobal.querySelector('#loading-texto');
    const subEl = overlayGlobal.querySelector('#erp-lm-subtexto');

    if (textoEl && texto !== undefined) textoEl.textContent = texto;
    if (subEl && subtexto !== undefined) {
      subEl.textContent = subtexto;
      subEl.style.display = subtexto ? 'block' : 'none';
    }
  }

  /**
   * Oculta o loader em tela cheia
   */
  function ocultar(forcar = false) {
    contadorAtivo = forcar ? 0 : Math.max(0, contadorAtivo - 1);
    if (contadorAtivo > 0 && !forcar) return;

    if (overlayGlobal) {
      overlayGlobal.classList.remove('ativo');
    }
  }

  /**
   * Exibe um loader isolado dentro de um elemento específico (ex: '#meu-card')
   */
  function noElemento(alvo, texto = 'Carregando...', opcoes = {}) {
    initStyles();
    const container = typeof alvo === 'string' ? document.querySelector(alvo) : alvo;
    if (!container) return;

    container.classList.add('erp-lm-scoped-host');
    removerDoElemento(container);

    const camada = document.createElement('div');
    camada.className = 'erp-lm-scoped';
    camada.innerHTML = `
      <div class="erp-lm-visual" style="margin-bottom:10px;">${gerarHtmlLoader(opcoes.tipo || 'dots')}</div>
      <p class="erp-lm-texto" style="font-size:0.9rem;">${texto}</p>
      ${opcoes.subtexto ? `<p class="erp-lm-subtexto">${opcoes.subtexto}</p>` : ''}
    `;

    container.appendChild(camada);
  }

  /**
   * Remove o loader de um container específico
   */
  function removerDoElemento(alvo) {
    const container = typeof alvo === 'string' ? document.querySelector(alvo) : alvo;
    if (!container) return;
    container.querySelectorAll('.erp-lm-scoped').forEach((el) => el.remove());
  }

  /**
   * Helper para envolver funções assíncronas automaticamente
   */
  async function executar(fnAsync, texto = 'Processando...', opcoes = {}) {
    mostrar(texto, opcoes);
    try {
      return await fnAsync();
    } finally {
      ocultar();
    }
  }

  return {
    mostrar,
    ocultar,
    atualizarTexto,
    noElemento,
    removerDoElemento,
    executar
  };
})();

// Alias global para compatibilidade retroativa com todas as páginas existentes
window.LoadingOverlay = window.LoadingManager;
