const ButtonManager = (() => {
  const estadosSalvos = new WeakMap();

  function initStyles() {
    if (document.getElementById('erp-btn-manager-styles')) return;

    const style = document.createElement('style');
    style.id = 'erp-btn-manager-styles';
    style.textContent = `
      .erp-btn-spinner {
        display: inline-block;
        width: 14px;
        height: 14px;
        border: 2px solid currentColor;
        border-right-color: transparent;
        border-radius: 50%;
        animation: erpBtnSpin 0.7s linear infinite;
        flex-shrink: 0;
      }

      .erp-btn.is-processing {
        opacity: 0.75 !important;
        cursor: not-allowed !important;
        pointer-events: none;
      }

      .erp-btn.is-success {
        background-color: #16a34a !important;
        border-color: #16a34a !important;
        color: #ffffff !important;
        animation: erpBtnPop 0.3s ease;
      }

      .erp-btn.is-error {
        background-color: #dc2626 !important;
        border-color: #dc2626 !important;
        color: #ffffff !important;
        animation: erpBtnShake 0.35s ease;
      }

      .erp-btn.is-warning {
        background-color: #d97706 !important;
        border-color: #d97706 !important;
        color: #ffffff !important;
      }

      @keyframes erpBtnSpin {
        to { transform: rotate(360deg); }
      }

      @keyframes erpBtnPop {
        0%   { transform: scale(1); }
        50%  { transform: scale(1.04); }
        100% { transform: scale(1); }
      }

      @keyframes erpBtnShake {
        0%, 100% { transform: translateX(0); }
        25%      { transform: translateX(-4px); }
        50%      { transform: translateX(4px); }
        75%      { transform: translateX(-3px); }
      }
    `;
    document.head.appendChild(style);
  }

  function resolverElemento(alvo) {
    return typeof alvo === 'string' ? document.getElementById(alvo) : alvo;
  }

  /**
   * Congela o botão e exibe estado de carregamento com spinner
   */
  function loading(alvo, texto = 'Processando...') {
    initStyles();
    const btn = resolverElemento(alvo);
    if (!btn) return;

    if (!estadosSalvos.has(btn)) {
      estadosSalvos.set(btn, {
        html: btn.innerHTML,
        disabled: btn.disabled
      });
    }

    btn.classList.remove('is-success', 'is-error', 'is-warning');
    btn.classList.add('is-processing');
    btn.disabled = true;
    btn.innerHTML = `<span class="erp-btn-spinner"></span><span>${texto}</span>`;
  }

  /**
   * Exibe um feedback visual temporário (sucesso, erro, aviso) e restaura depois
   */
  function feedback(alvo, { tipo = 'success', texto = 'Concluído!', duracao = 1500, manterTravado = false } = {}) {
    initStyles();
    const btn = resolverElemento(alvo);
    if (!btn) return;

    if (!estadosSalvos.has(btn)) {
      estadosSalvos.set(btn, {
        html: btn.innerHTML,
        disabled: btn.disabled
      });
    }

    const icones = {
      success: '✓',
      error: '✕',
      warning: '!'
    };

    btn.classList.remove('is-processing', 'is-success', 'is-error', 'is-warning');
    btn.classList.add(`is-${tipo}`);
    btn.disabled = manterTravado;
    btn.innerHTML = `<span>${icones[tipo] || ''}</span><span>${texto}</span>`;

    if (duracao > 0) {
      setTimeout(() => reset(btn), duracao);
    }
  }

  /**
   * Libera o botão e restaura texto, cor e estado originais
   */
  function reset(alvo) {
    const btn = resolverElemento(alvo);
    if (!btn) return;

    const original = estadosSalvos.get(btn);
    btn.classList.remove('is-processing', 'is-success', 'is-error', 'is-warning');

    if (original) {
      btn.innerHTML = original.html;
      btn.disabled = original.disabled;
      estadosSalvos.delete(btn);
    } else {
      btn.disabled = false;
    }
  }

  /**
   * Executa uma função assíncrona (callback/Promise) gerenciando todo o ciclo do botão
   */
  async function executar(alvo, callbackAsync, opcoes = {}) {
    const {
      textoLoading = 'Processando...',
      textoSucesso = null,
      textoErro = null,
      duracaoFeedback = 1400
    } = opcoes;

    loading(alvo, textoLoading);

    try {
      const resultado = await callbackAsync();

      if (textoSucesso) {
        feedback(alvo, { tipo: 'success', texto: textoSucesso, duracao: duracaoFeedback });
      } else {
        reset(alvo);
      }

      return resultado;
    } catch (erro) {
      if (textoErro) {
        feedback(alvo, { tipo: 'error', texto: textoErro, duracao: duracaoFeedback });
      } else {
        reset(alvo);
      }
      throw erro;
    }
  }

  return { initStyles, loading, feedback, reset, executar };
})();
