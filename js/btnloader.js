const BtnLoader = (() => {
  function initStyles() {
    if (document.getElementById('erp-btn-loader-styles')) return;

    const style = document.createElement('style');
    style.id = 'erp-btn-loader-styles';
    style.textContent = `
      .erp-btn-loading {
        opacity: 0.78;
        cursor: not-allowed !important;
        pointer-events: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
      }

      .erp-btn-spinner {
        width: 14px;
        height: 14px;
        border: 2px solid currentColor;
        border-right-color: transparent;
        border-radius: 50%;
        display: inline-block;
        animation: erpBtnSpin 0.7s linear infinite;
        flex-shrink: 0;
      }

      @keyframes erpBtnSpin {
        to { transform: rotate(360deg); }
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * Ativa o estado de carregamento no botão
   * @param {HTMLElement|string} target - Elemento botão ou seletor CSS (ex: '#usr-btn-salvar')
   * @param {string} textoLoading - Texto exibido durante a ação (opcional)
   */
  function iniciar(target, textoLoading = 'Processando...') {
    initStyles();
    const btn = typeof target === 'string' ? document.querySelector(target) : target;
    if (!btn || btn.dataset.loading === 'true') return;

    btn.dataset.loading = 'true';
    btn.dataset.originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.classList.add('erp-btn-loading');

    const label = textoLoading ? `<span>${textoLoading}</span>` : '';
    btn.innerHTML = `<span class="erp-btn-spinner"></span>${label}`;
  }

  /**
   * Restaura o botão ao estado original
   * @param {HTMLElement|string} target - Elemento botão ou seletor CSS
   */
  function finalizar(target) {
    const btn = typeof target === 'string' ? document.querySelector(target) : target;
    if (!btn || btn.dataset.loading !== 'true') return;

    btn.innerHTML = btn.dataset.originalHtml || '';
    btn.disabled = false;
    btn.classList.remove('erp-btn-loading');
    delete btn.dataset.loading;
    delete btn.dataset.originalHtml;
  }

  /**
   * Envolve uma função assíncrona e gerencia o botão automaticamente (com try/finally)
   * @param {HTMLElement|string} target - Elemento botão ou seletor CSS
   * @param {Function} asyncFn - Função assíncrona a ser executada
   * @param {string} textoLoading - Texto exibido durante a execução
   */
  async function executar(target, asyncFn, textoLoading = 'Processando...') {
    iniciar(target, textoLoading);
    try {
      return await asyncFn();
    } finally {
      finalizar(target);
    }
  }

  return { iniciar, finalizar, executar };
})();
