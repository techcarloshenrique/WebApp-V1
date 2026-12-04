window.KeyboardShortcutsManager = window.KeyboardShortcutsManager || (() => {
  let inicializado = false;
  let ajudaAberta = false;
  let contextoToolbar = null;
  let exibirSomenteBotaoAtalhos = false;

  const DICAS_PADRAO = [
    { teclas: ['Alt', 'N'], label: 'Novo' },
    { teclas: ['Alt', 'F'], label: 'Buscar' },
    { teclas: ['Ctrl', 'K'], label: 'Busca rápida' },
    { teclas: ['2× Clique'], label: 'Ficha' }
  ];

  /**
   * Registra os handlers da ToolbarManager ativa na tela atual
   * Evita listeners duplicados de Alt+N, Ctrl+S e Alt+F
   */
  function registrarContextoToolbar(handlers) {
    contextoToolbar = handlers || null;
  }

  /**
   * Limpa o contexto da toolbar (chamado automaticamente na troca de rota)
   */
  function limparContextoToolbar() {
    contextoToolbar = null;
  }

  /**
   * Verifica se o foco está em um campo de edição de texto
   */
  function isElementoEditavel(el) {
    if (!el) return false;
    const tag = el.tagName;
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      el.isContentEditable
    );
  }

  /**
   * Retorna o modal visível mais recente (no topo da pilha z-index)
   */
  function obterModalTopo() {
    const candidatos = Array.from(
      document.querySelectorAll('.erp-modal.show, .erp-modal-modern.show, #erp-command-palette.show')
    ).filter((el) => {
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden';
    });

    if (candidatos.length === 0) return null;

    candidatos.sort((a, b) => {
      const zA = Number(window.getComputedStyle(a).zIndex) || 0;
      const zB = Number(window.getComputedStyle(b).zIndex) || 0;
      return zA - zB;
    });

    return candidatos.at(-1);
  }

  /**
   * Fecha o modal no topo da pilha (Alt+Esc ou Esc)
   */
  function fecharModalTopo() {
    if (ajudaAberta) {
      fecharAjuda();
      return true;
    }

    const modalTopo = obterModalTopo();
    if (!modalTopo) return false;

    if (modalTopo.id === 'erp-command-palette') {
      const inst = window.CommandPalette || window.CommandPalett;
      if (inst && typeof inst.fechar === 'function') {
        inst.fechar();
        return true;
      }
    }

    if (modalTopo.id && typeof ModalManager !== 'undefined' && typeof ModalManager.fechar === 'function') {
      ModalManager.fechar(modalTopo.id);
      return true;
    }

    const btnClose = modalTopo.querySelector('.erp-modal-close, [data-modal-close]');
    if (btnClose) {
      btnClose.click();
      return true;
    }

    modalTopo.classList.remove('show');
    modalTopo.style.display = 'none';
    return true;
  }

  /**
   * Dispara a criação de Novo Registro (Alt+N) na tela ativa
   */
  function acionarNovoRegistro() {
    if (obterModalTopo()) return false;

    if (contextoToolbar && typeof contextoToolbar.novo === 'function') {
      if (contextoToolbar.novo()) return true;
    }

    const container = document.getElementById('app-content') || document.body;

    const seletorDireto = [
      '[data-shortcut="novo"]',
      '#btn-atd-novo',
      '#btn-aluno-novo',
      '#btn-oco-novo',
      '#btn-usr-novo',
      '#btn-sec-novo',
      '#btn-novo-registro'
    ].join(', ');

    const btnEspecifico = container.querySelector(seletorDireto);
    if (btnEspecifico && !btnEspecifico.disabled) {
      btnEspecifico.click();
      return true;
    }

    const botoes = Array.from(container.querySelectorAll('.nexus-toolbar .nexus-tb__btn, .erp-toolbar .erp-btn, .erp-card-header .erp-btn'));
    const btnPorTexto = botoes.find((btn) => {
      if (btn.disabled) return false;
      const txt = btn.textContent.trim().toLowerCase();
      return txt.startsWith('+ novo') || txt.startsWith('novo ') || txt === 'novo';
    });

    if (btnPorTexto) {
      btnPorTexto.click();
      return true;
    }

    return false;
  }

  /**
   * Dispara o salvamento do formulário ativo (Ctrl+S / Cmd+S)
   */
  function acionarSalvarFormulario() {
    const modalTopo = obterModalTopo();

    if (modalTopo && modalTopo.id === 'erp-command-palette') {
      return false;
    }

    if (!modalTopo && contextoToolbar && typeof contextoToolbar.salvar === 'function') {
      if (contextoToolbar.salvar()) return true;
    }

    const escopo = modalTopo || document.getElementById('app-content');
    if (!escopo) return false;

    const form = escopo.querySelector('form');
    if (!form) {
      const btnAvulso = escopo.querySelector('[data-shortcut="salvar"], .btn-salvar-modal, #btn-salvar-escola, #btn-salvar-config');
      if (btnAvulso && !btnAvulso.disabled) {
        btnAvulso.click();
        return true;
      }
      return false;
    }

    const btnSubmit = form.querySelector('button[type="submit"], .btn-salvar-modal, [data-shortcut="salvar"]');
    if (btnSubmit && btnSubmit.disabled) {
      return true;
    }

    if (typeof form.requestSubmit === 'function') {
      form.requestSubmit(btnSubmit || undefined);
    } else if (btnSubmit) {
      btnSubmit.click();
    } else {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    }

    return true;
  }

  /**
   * Foca rapidamente no campo de busca da tela atual (Alt+F)
   */
  function focarBuscaTelaAtual() {
    if (obterModalTopo()) return false;

    if (contextoToolbar && typeof contextoToolbar.buscar === 'function') {
      if (contextoToolbar.buscar()) return true;
    }

    const container = document.getElementById('app-content');
    if (!container) return false;

    const inputBusca = container.querySelector(
      '.nexus-tb__input, [data-shortcut="buscar"], input[id*="filtro-busca"], input[type="search"], .erp-filters input[type="text"]'
    );

    if (inputBusca) {
      inputBusca.focus();
      inputBusca.select();
      return true;
    }
    return false;
  }
  /**
   * Renderiza a barra de dicas de atalhos ou apenas o botão clicável "Atalhos"
   * Opções: { compacto: true | false, atalhos: [...] }
   */
  function renderizarDicas(target = '#atalhos-pagina', opcoes = null) {
    const container = typeof target === 'string' ? document.querySelector(target) : target;
    if (!container) return null;

    // Aceita array direto (retrocompatibilidade) ou objeto de opções { compacto, atalhos }
    const listaAtalhos = Array.isArray(opcoes) ? opcoes : opcoes?.atalhos;
    const compactoAttr = container.dataset.shortcutsCompact === 'true';
    const modoCompacto = typeof opcoes?.compacto === 'boolean'
      ? opcoes.compacto
      : (compactoAttr || exibirSomenteBotaoAtalhos);

    if (modoCompacto) {
      container.innerHTML = `
        <button
          type="button"
          class="nexus-tb__btn nexus-tb__btn--ghost nexus-shortcuts-trigger"
          title="Ver atalhos de teclado (Shift + ?)"
          data-shortcuts-help
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2" y="4" width="20" height="16" rx="2" ry="2"></rect>
            <path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"></path>
          </svg>
          <span class="nexus-tb__label">Atalhos</span>
        </button>
      `;
    } else {
      const itens = Array.isArray(listaAtalhos) && listaAtalhos.length ? listaAtalhos : DICAS_PADRAO;

      const itensHtml = itens.map((item) => {
        const teclasHtml = item.teclas
          .map((t) => `<kbd class="nexus-kbd">${t}</kbd>`)
          .join(' + ');
        return `<span class="nexus-shortcuts-hint__item">${teclasHtml} <span>${item.label}</span></span>`;
      }).join('');

      container.innerHTML = `
        <div class="nexus-shortcuts-hint" aria-label="Atalhos de teclado disponíveis">
          ${itensHtml}
          <button
            type="button"
            class="nexus-shortcuts-hint__more"
            title="Ver todos os atalhos"
            data-shortcuts-help
          >
            <kbd class="nexus-kbd">Shift</kbd> + <kbd class="nexus-kbd">?</kbd>
          </button>
        </div>
      `;
    }

    container.dataset.rendered = 'true';

    const btnAjuda = container.querySelector('[data-shortcuts-help]');
    if (btnAjuda) {
      btnAjuda.addEventListener('click', abrirAjuda);
    }

    return container;
  }

  /**
   * Define o modo padrão global (true = apenas botão "Atalhos", false = barra completa)
   */
  function definirModoCompacto(ativo) {
    exibirSomenteBotaoAtalhos = Boolean(ativo);
    const el = document.getElementById('atalhos-pagina');
    if (el) {
      delete el.dataset.rendered;
      renderizarDicas(el);
    }
  }


  function verificarContainerAtalhos() {
    const el = document.getElementById('atalhos-pagina');
    if (el && !el.dataset.rendered) {
      renderizarDicas(el);
    }
  }

  function abrirAjuda() {
    if (ajudaAberta) return;
    ajudaAberta = true;

    let modalAjuda = document.getElementById('erp-shortcuts-help-modal');
    if (!modalAjuda) {
      modalAjuda = document.createElement('div');
      modalAjuda.id = 'erp-shortcuts-help-modal';
      modalAjuda.className = 'erp-modal erp-modal-modern';
      modalAjuda.style.cssText = 'position:fixed; inset:0; z-index:99997; display:flex; align-items:center; justify-content:center;';
      modalAjuda.innerHTML = `
        <div class="erp-card erp-modal-dialog" style="max-width: 500px;">
          <div class="erp-modal-header">
            <div>
              <h3>Atalhos de Teclado do Nexus ERP</h3>
              <span class="erp-modal-subtitle">Navegue e execute ações sem tirar as mãos do teclado</span>
            </div>
            <button type="button" id="btn-fechar-ajuda-atalhos" class="erp-modal-close" aria-label="Fechar">✕</button>
          </div>
          <div class="erp-modal-body" style="padding-top: 12px;">
            <div style="display:flex; flex-direction:column; gap:10px; font-size:0.9rem;">
              <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; border-radius:8px; background:var(--erp-control-bg);">
                <span>Busca Rápida (Alunos & Páginas)</span>
                <kbd style="padding:3px 8px; border-radius:6px; border:1px solid var(--erp-border); background:var(--erp-surface); font-weight:600;">Ctrl + K</kbd>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; border-radius:8px; background:var(--erp-control-bg);">
                <span>Ir Direto para Páginas</span>
                <kbd style="padding:3px 8px; border-radius:6px; border:1px solid var(--erp-border); background:var(--erp-surface); font-weight:600;">Ctrl + Shift + P</kbd>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; border-radius:8px; background:var(--erp-control-bg);">
                <span>Novo Registro na Tela Atual</span>
                <kbd style="padding:3px 8px; border-radius:6px; border:1px solid var(--erp-border); background:var(--erp-surface); font-weight:600;">Alt + N</kbd>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; border-radius:8px; background:var(--erp-control-bg);">
                <span>Salvar Formulário Ativo</span>
                <kbd style="padding:3px 8px; border-radius:6px; border:1px solid var(--erp-border); background:var(--erp-surface); font-weight:600;">Ctrl + S</kbd>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; border-radius:8px; background:var(--erp-control-bg);">
                <span>Focar no Filtro de Busca</span>
                <kbd style="padding:3px 8px; border-radius:6px; border:1px solid var(--erp-border); background:var(--erp-surface); font-weight:600;">Alt + F</kbd>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; border-radius:8px; background:var(--erp-control-bg);">
                <span>Fechar Modal Ativo</span>
                <kbd style="padding:3px 8px; border-radius:6px; border:1px solid var(--erp-border); background:var(--erp-surface); font-weight:600;">Esc</kbd>
              </div>
            </div>
          </div>
          <div class="erp-modal-footer">
            <button type="button" id="btn-ok-ajuda-atalhos" class="erp-btn">Entendi</button>
          </div>
        </div>
      `;
      document.body.appendChild(modalAjuda);

      modalAjuda.addEventListener('mousedown', (e) => {
        if (e.target === modalAjuda) fecharAjuda();
      });
      modalAjuda.querySelector('#btn-fechar-ajuda-atalhos')?.addEventListener('click', fecharAjuda);
      modalAjuda.querySelector('#btn-ok-ajuda-atalhos')?.addEventListener('click', fecharAjuda);
    }

    modalAjuda.style.display = 'flex';
    requestAnimationFrame(() => modalAjuda.classList.add('show'));
  }

  function fecharAjuda() {
    const modalAjuda = document.getElementById('erp-shortcuts-help-modal');
    if (!modalAjuda) return;
    ajudaAberta = false;
    modalAjuda.classList.remove('show');
    setTimeout(() => {
      modalAjuda.style.display = 'none';
    }, 220);
  }
  function handleKeyDown(e) {
    const tecla = String(e.key || '').toLowerCase();
    const ctrlOuCmd = e.ctrlKey || e.metaKey;

    // 1. Ctrl+S / Cmd+S: Salvar formulário ativo
    if (ctrlOuCmd && !e.altKey && !e.shiftKey && tecla === 's') {
      const salvou = acionarSalvarFormulario();
      if (salvou) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    // 2. Escape: Fecha o modal no topo da pilha
    if (tecla === 'escape') {
      const modalTopo = obterModalTopo();
      if (modalTopo && modalTopo.id === 'erp-command-palette' && document.activeElement?.id === 'erp-cmd-input') {
        return;
      }
      if (fecharModalTopo()) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    // 3. Alt+N: Novo registro na tela atual
    if (e.altKey && !ctrlOuCmd && !e.shiftKey && tecla === 'n') {
      if (acionarNovoRegistro()) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    // 4. Alt+F: Focar no campo de filtro/busca da tela atual
    if (e.altKey && !ctrlOuCmd && !e.shiftKey && tecla === 'f') {
      if (focarBuscaTelaAtual()) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    // 5. Shift+? (fora de campos de texto) ou Alt+/: Abre painel de ajuda dos atalhos
    if ((e.altKey && tecla === '/') || (!isElementoEditavel(document.activeElement) && e.shiftKey && e.key === '?')) {
      e.preventDefault();
      if (ajudaAberta) fecharAjuda();
      else abrirAjuda();
    }
  }

  function init() {
    if (inicializado) return;
    inicializado = true;
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('hashchange', () => {
      limparContextoToolbar();
      setTimeout(verificarContainerAtalhos, 80);
    });

    const observer = new MutationObserver(verificarContainerAtalhos);
    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
    verificarContainerAtalhos();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return {
    init,
    registrarContextoToolbar,
    limparContextoToolbar,
    acionarNovoRegistro,
    acionarSalvarFormulario,
    fecharModalTopo,
    abrirAjuda,
    fecharAjuda,
    renderizarDicas,
    definirModoCompacto
  };
})();
