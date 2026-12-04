window.DrawerManager = window.DrawerManager || (() => {
  const htmlCache = new Map();
  let drawerAtualId = null;
  let onCloseAtual = null;
  let inicializado = false;

  const LARGURAS = {
    sm: '360px',
    md: '460px',
    lg: '600px',
    xl: '780px'
  };

  function injetarBaseDOM() {
    if (document.getElementById('nexus-drawer-container')) return;

    const style = document.createElement('style');
    style.id = 'nexus-drawer-manager-styles';
    style.textContent = `
      .nexus-dm-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.48);
        backdrop-filter: blur(2px);
        z-index: 1040;
        opacity: 0;
        visibility: hidden;
        transition: opacity 0.22s ease, visibility 0.22s ease;
      }
      .nexus-dm-backdrop.show {
        opacity: 1;
        visibility: visible;
      }
      .nexus-dm-panel {
        position: fixed;
        top: 0;
        right: 0;
        height: 100vh;
        max-width: 95vw;
        background: var(--card-bg, #ffffff);
        color: var(--text-color, #0f172a);
        border-left: 1px solid var(--border-color, #e2e8f0);
        box-shadow: -12px 0 32px rgba(0, 0, 0, 0.2);
        z-index: 1050;
        display: flex;
        flex-direction: column;
        transform: translateX(100%);
        transition: transform 0.26s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .nexus-dm-panel.show {
        transform: translateX(0);
      }
      [data-theme="dark"] .nexus-dm-panel {
        background: var(--card-bg, #1e293b);
        color: var(--text-color, #f1f5f9);
        border-left-color: var(--border-color, #334155);
      }
      .nexus-dm-header {
        padding: 1.1rem 1.25rem;
        border-bottom: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem;
      }
      .nexus-dm-body {
        flex: 1;
        overflow-y: auto;
        padding: 1.25rem;
      }
      .nexus-dm-footer {
        padding: 0.9rem 1.25rem;
        border-top: 1px solid var(--border-color, #e2e8f0);
        display: flex;
        gap: 0.5rem;
        justify-content: flex-end;
        flex-wrap: wrap;
      }
      .nexus-dm-footer:empty {
        display: none;
      }
    `;
    document.head.appendChild(style);

    const wrapper = document.createElement('div');
    wrapper.id = 'nexus-drawer-container';
    wrapper.innerHTML = `
      <div id="nexus-dm-backdrop" class="nexus-dm-backdrop"></div>
      <aside id="nexus-dm-panel" class="nexus-dm-panel" role="dialog" aria-modal="true">
        <div class="nexus-dm-header">
          <div>
            <h2 id="nexus-dm-titulo" style="margin: 0; font-size: 1.05rem; font-weight: 700;">Detalhes</h2>
            <p id="nexus-dm-subtitulo" style="margin: 0.15rem 0 0; font-size: 0.8rem; opacity: 0.7; display: none;"></p>
          </div>
          <button type="button" id="nexus-dm-fechar" title="Fechar (Esc)" style="background: transparent; border: 1px solid var(--border-color, #cbd5e1); border-radius: 6px; padding: 0.28rem 0.62rem; cursor: pointer; color: inherit; font-weight: 700;">✕</button>
        </div>
        <div id="nexus-dm-body" class="nexus-dm-body"></div>
        <div id="nexus-dm-footer" class="nexus-dm-footer"></div>
      </aside>
    `;
    document.body.appendChild(wrapper);

    document.getElementById('nexus-dm-backdrop').addEventListener('click', fechar);
    document.getElementById('nexus-dm-fechar').addEventListener('click', fechar);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.getElementById('nexus-dm-panel')?.classList.contains('show')) {
        fechar();
      }
    });
  }

  async function carregarTemplateExterno(arquivo) {
    if (htmlCache.has(arquivo)) return htmlCache.get(arquivo);

    const resp = await fetch(arquivo);
    if (!resp.ok) {
      throw new Error(`Não foi possível carregar o drawer (${arquivo}). HTTP ${resp.status}`);
    }
    const texto = await resp.text();
    htmlCache.set(arquivo, texto);
    return texto;
  }

  /**
   * Abre o drawer genérico a partir de um arquivo HTML externo ou string HTML
   */
  async function abrir({
    id = 'drawer-generico',
    arquivo = '',
    html = '',
    titulo = 'Detalhes',
    subtitulo = '',
    tamanho = 'md',
    dados = null,
    onOpen = null,
    onClose = null
  } = {}) {
    if (!inicializado) {
      injetarBaseDOM();
      inicializado = true;
    }

    const backdrop = document.getElementById('nexus-dm-backdrop');
    const panel = document.getElementById('nexus-dm-panel');
    const bodyEl = document.getElementById('nexus-dm-body');
    const footerEl = document.getElementById('nexus-dm-footer');
    const tituloEl = document.getElementById('nexus-dm-titulo');
    const subEl = document.getElementById('nexus-dm-subtitulo');

    drawerAtualId = id;
    onCloseAtual = typeof onClose === 'function' ? onClose : null;

    panel.style.width = LARGURAS[tamanho] || tamanho || LARGURAS.md;
    tituloEl.textContent = titulo;

    if (subtitulo) {
      subEl.textContent = subtitulo;
      subEl.style.display = 'block';
    } else {
      subEl.style.display = 'none';
    }

    footerEl.innerHTML = '';
    backdrop.classList.add('show');
    panel.classList.add('show');

    if (arquivo) {
      bodyEl.innerHTML = `<div style="padding: 2rem; text-align: center; opacity: 0.7;">⏳ Carregando painel...</div>`;
      try {
        const template = await carregarTemplateExterno(arquivo);
        bodyEl.innerHTML = template;
      } catch (err) {
        bodyEl.innerHTML = `<div style="padding: 1.5rem; color: #dc2626;">${err.message}</div>`;
        return null;
      }
    } else {
      bodyEl.innerHTML = html;
    }

    // Move elemento [data-drawer-footer] do template externo para o rodapé fixo, se existir
    const footerTemplate = bodyEl.querySelector('[data-drawer-footer]');
    if (footerTemplate) {
      footerEl.innerHTML = footerTemplate.innerHTML;
      footerTemplate.remove();
    }

    // Vincula botões internos [data-drawer-close]
    panel.querySelectorAll('[data-drawer-close]').forEach(btn => {
      btn.addEventListener('click', fechar);
    });

    if (typeof onOpen === 'function') {
      await onOpen(bodyEl, footerEl, dados);
    }

    return panel;
  }

  function fechar() {
    document.getElementById('nexus-dm-backdrop')?.classList.remove('show');
    document.getElementById('nexus-dm-panel')?.classList.remove('show');

    if (onCloseAtual) {
      const cb = onCloseAtual;
      onCloseAtual = null;
      cb(drawerAtualId);
    }
    drawerAtualId = null;
  }

  function limparCache(arquivo = '') {
    if (arquivo) htmlCache.delete(arquivo);
    else htmlCache.clear();
  }

  return { abrir, fechar, limparCache };
})();
