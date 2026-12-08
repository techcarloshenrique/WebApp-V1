const Toast = (() => {
  const containers = {};

  const ICONS = {
    success: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
    error:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
    warning: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    info:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`
  };

  function initStyles() {
    if (document.getElementById('erp-toast-styles')) return;

    const style = document.createElement('style');
    style.id = 'erp-toast-styles';
    style.textContent = `
      /* Variáveis de Tema (Light padrão) */
      :root {
        --erp-toast-bg: #ffffff;
        --erp-toast-border: #e2e8f0;
        --erp-toast-title: #0f172a;
        --erp-toast-msg: #475569;
        --erp-toast-close: #94a3b8;
        --erp-toast-close-hover: #1e293b;
        --erp-toast-shadow: 0 10px 25px rgba(0, 0, 0, 0.12);
      }

      /* Variáveis de Tema (Dark) */
      [data-theme="dark"] {
        --erp-toast-bg: #1e293b;
        --erp-toast-border: #334155;
        --erp-toast-title: #f8fafc;
        --erp-toast-msg: #cbd5e1;
        --erp-toast-close: #94a3b8;
        --erp-toast-close-hover: #f8fafc;
        --erp-toast-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
      }

      .erp-toast-container {
        position: fixed;
        z-index: 9999;
        display: flex;
        flex-direction: column;
        gap: 12px;
        pointer-events: none;
      }

      /* Posições disponíveis */
      .erp-toast-container.top-right     { top: 24px; right: 24px; }
      .erp-toast-container.top-left      { top: 24px; left: 24px; }
      .erp-toast-container.top-center    { top: 24px; left: 50%; transform: translateX(-50%); }
      .erp-toast-container.bottom-right  { bottom: 24px; right: 24px; }
      .erp-toast-container.bottom-left   { bottom: 24px; left: 24px; }
      .erp-toast-container.bottom-center { bottom: 24px; left: 50%; transform: translateX(-50%); }

      .erp-toast {
        position: relative;
        overflow: hidden;
        pointer-events: auto;
        min-width: 290px;
        max-width: 380px;
        background: var(--erp-toast-bg);
        color: var(--erp-toast-title);
        padding: 14px 16px 18px 16px;
        border-radius: 8px;
        box-shadow: var(--erp-toast-shadow);
        border: 1px solid var(--erp-toast-border);
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 14px;
        opacity: 0;
        transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1),
                    opacity 0.35s cubic-bezier(0.16, 1, 0.3, 1),
                    background-color 0.2s ease,
                    border-color 0.2s ease;
      }

      /* Direção da animação conforme topo ou base */
      .erp-toast-container[class*="top-"] .erp-toast    { transform: translateY(-120%); }
      .erp-toast-container[class*="bottom-"] .erp-toast { transform: translateY(120%); }

      .erp-toast.show {
        transform: translateY(0) !important;
        opacity: 1;
      }

      /* Cores de destaque por tipo */
      .erp-toast.success { --toast-color: #10b981; }
      .erp-toast.error   { --toast-color: #ef4444; }
      .erp-toast.warning { --toast-color: #f59e0b; }
      .erp-toast.info    { --toast-color: #3b82f6; }

      .erp-toast::before {
        content: '';
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        width: 4px;
        background: var(--toast-color, #3b82f6);
      }

      .erp-toast-content { flex: 1; }
      
      .erp-toast-header {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 4px;
      }
      .erp-toast-icon {
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--toast-color, #3b82f6);
        flex-shrink: 0;
      }
      .erp-toast-icon svg {
        width: 18px;
        height: 18px;
      }
      .erp-toast-title {
        font-weight: 600;
        color: var(--erp-toast-title);
        line-height: 1.2;
      }
      .erp-toast-msg {
        color: var(--erp-toast-msg);
        line-height: 1.4;
      }
      .erp-toast-close {
        background: none;
        border: none;
        color: var(--erp-toast-close);
        font-size: 18px;
        cursor: pointer;
        padding: 0;
        line-height: 1;
        transition: color 0.2s;
      }
      .erp-toast-close:hover { color: var(--erp-toast-close-hover); }

      /* Barra de progresso */
      .erp-toast-progress {
        position: absolute;
        bottom: 0;
        left: 0;
        height: 3px;
        width: 100%;
        background: var(--toast-color, #3b82f6);
        transform-origin: left;
        animation: erpToastProgress linear forwards;
      }

      @keyframes erpToastProgress {
        from { transform: scaleX(1); }
        to   { transform: scaleX(0); }
      }
    `;
    document.head.appendChild(style);
  }

  function getContainer(posicao) {
    initStyles();
    if (!containers[posicao]) {
      const el = document.createElement('div');
      el.className = `erp-toast-container ${posicao}`;
      document.body.appendChild(el);
      containers[posicao] = el;
    }
    return containers[posicao];
  }

  function mostrar({ titulo = '', mensagem = '', tipo = 'info', duracao = 3000, posicao = 'top-right' }) {
    const container = getContainer(posicao);
    const iconSvg = ICONS[tipo] || ICONS.info;

    const toast = document.createElement('div');
    toast.className = `erp-toast ${tipo}`;
    toast.innerHTML = `
      <div class="erp-toast-content">
        ${titulo ? `
          <div class="erp-toast-header">
            <span class="erp-toast-icon">${iconSvg}</span>
            <div class="erp-toast-title">${titulo}</div>
          </div>
        ` : ''}
        <div class="erp-toast-msg">${mensagem}</div>
      </div>
      <button type="button" class="erp-toast-close" aria-label="Fechar">&times;</button>
      ${duracao > 0 ? `<div class="erp-toast-progress" style="animation-duration: ${duracao}ms;"></div>` : ''}
    `;

    container.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('show'));

    let timer = null;
    const fechar = () => {
      if (timer) clearTimeout(timer);
      toast.classList.remove('show');
      toast.addEventListener('transitionend', () => toast.remove(), { once: true });
    };

    toast.querySelector('.erp-toast-close').addEventListener('click', fechar);

    if (duracao > 0) {
      timer = setTimeout(fechar, duracao);
    }
  }

  return {
    sucesso: (titulo, mensagem, duracao = 3000, posicao = 'top-right') =>
      mostrar({ titulo, mensagem, tipo: 'success', duracao, posicao }),
    erro: (titulo, mensagem, duracao = 4500, posicao = 'top-right') =>
      mostrar({ titulo, mensagem, tipo: 'error', duracao, posicao }),
    aviso: (titulo, mensagem, duracao = 3500, posicao = 'top-right') =>
      mostrar({ titulo, mensagem, tipo: 'warning', duracao, posicao }),
    info: (titulo, mensagem, duracao = 3000, posicao = 'top-right') =>
      mostrar({ titulo, mensagem, tipo: 'info', duracao, posicao })
  };
})();
