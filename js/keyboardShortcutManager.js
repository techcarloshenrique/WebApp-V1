window.KeyboardShortcutsManager = window.KeyboardShortcutsManager || (() => {
  let inicializado = false;
  let ajudaAberta = false;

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

    // Ordena pelo maior z-index computado para garantir que pegará o modal do topo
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

    // 1. Se for o Command Palette
    if (modalTopo.id === 'erp-command-palette') {
      const inst = window.CommandPalette || window.CommandPalett;
      if (inst && typeof inst.fechar === 'function') {
        inst.fechar();
        return true;
      }
    }

    // 2. Se for um modal gerenciado pelo ModalManager
    if (modalTopo.id && typeof ModalManager !== 'undefined' && typeof ModalManager.fechar === 'function') {
      ModalManager.fechar(modalTopo.id);
      return true;
    }

    // 3. Fallback: aciona botão de fechar interno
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
    // Não dispara se já houver um modal aberto
    if (obterModalTopo()) return false;

    const container = document.getElementById('app-content') || document.body;

    // 1. Procura botão marcado explicitamente com [data-shortcut="novo"] ou IDs padrão de "+ Novo"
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

    // 2. Busca por botões primários na toolbar cujo texto comece com "+ Novo" ou "Novo "
    const botoes = Array.from(container.querySelectorAll('.erp-toolbar .erp-btn, .erp-card-header .erp-btn'));
    const btnPorTexto = botoes.find((btn) => {
      if (btn.disabled) return false;
      const txt = btn.textContent.trim().toLowerCase();
      return txt.startsWith('+ novo') || txt.startsWith('novo ');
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

    // Ignora se o modal no topo for o Command Palette
    if (modalTopo && modalTopo.id === 'erp-command-palette') {
      return false;
    }

    // Escopo: prioriza o formulário dentro do modal no topo; senão, procura formulário ativo na página
    const escopo = modalTopo || document.getElementById('app-content');
    if (!escopo) return false;

    const form = escopo.querySelector('form');
    if (!form) {
      // Fallback para telas sem tag <form> (ex: abas de configuração com botão salvar)
      const btnAvulso = escopo.querySelector('[data-shortcut="salvar"], .btn-salvar-modal, #btn-salvar-escola, #btn-salvar-config');
      if (btnAvulso && !btnAvulso.disabled) {
        btnAvulso.click();
        return true;
      }
      return false;
    }

    const btnSubmit = form.querySelector('button[type="submit"], .btn-salvar-modal, [data-shortcut="salvar"]');
    if (btnSubmit && btnSubmit.disabled) {
      return true; // Já está salvando via ButtonManager; apenas bloqueia o Ctrl+S nativo do navegador
    }

    // Dispara requestSubmit() para acionar a validação nativa HTML5 e o listener onSubmit do ModalManager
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
    const container = document.getElementById('app-content');
    if (!container) return false;

    const inputBusca = container.querySelector(
      '[data-shortcut="buscar"], input[id*="filtro-busca"], input[type="search"], .erp-filters input[type="text"]'
    );

    if (inputBusca) {
      inputBusca.focus();
      inputBusca.select();
      return true;
    }
    return false;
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

    // 1. Ctrl+S / Cmd+S: Salvar formulário ativo (funciona mesmo dentro de inputs/textareas)
    if (ctrlOuCmd && !e.altKey && !e.shiftKey && tecla === 's') {
      const salvou = acionarSalvarFormulario();
      if (salvou) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    // 2. Escape: Fecha o modal no topo da pilha (exceto se o CommandPalette já tratou no próprio input)
    if (tecla === 'escape') {
      const modalTopo = obterModalTopo();
      if (modalTopo && modalTopo.id === 'erp-command-palette' && document.activeElement?.id === 'erp-cmd-input') {
        return; // Deixa o handler nativo do CommandPalette fechar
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
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return {
    init,
    acionarNovoRegistro,
    acionarSalvarFormulario,
    fecharModalTopo,
    abrirAjuda,
    fecharAjuda
  };
})();
