/**
 * DirtyFormGuard.js (v1.3)
 * Proteção contra perda de alterações não salvas em modais (inclui clique no backdrop) — Nexus ERP
 */
(function (window, document) {
  'use strict';

  const SELETOR_MODAIS = '.erp-modal, .nexus-modal, .erp-modal-backdrop, .modal-backdrop, .modal, [role="dialog"]';
  const SELETOR_CARD_INTERNO = '.erp-card, .nexus-modal__dialog, .nexus-modal-dialog, .nexus-modal-content, .modal-content, .modal-dialog, form';
  const snapshots = new WeakMap();
  const dirtyFlags = new WeakMap();
  let dialogAberto = false;
  let iniciado = false;
  let bypassAtivo = false;

  function _capturarSnapshot(container) {
    if (!container) return '';
    const campos = container.querySelectorAll('input, select, textarea');
    const estado = [];

    campos.forEach((el, idx) => {
      if (el.disabled || el.type === 'hidden' || el.dataset.ignoreDirty === 'true') return;
      const chave = el.id || el.name || `campo_${idx}`;
      if (el.type === 'checkbox' || el.type === 'radio') {
        estado.push(`${chave}:${el.checked}`);
      } else {
        estado.push(`${chave}:${el.value}`);
      }
    });

    return estado.join('|');
  }

  function isDirty(container) {
    if (!container) return false;
    if (dirtyFlags.get(container) === true) return true;

    const inicial = snapshots.get(container);
    if (inicial === undefined) return false;

    return _capturarSnapshot(container) !== inicial;
  }

  function registrarEstadoLimpo(container) {
    if (!container) return;
    dirtyFlags.set(container, false);
    snapshots.set(container, _capturarSnapshot(container));
  }

  function marcarComoAlterado(container) {
    if (!container) return;
    dirtyFlags.set(container, true);
  }

  function _obterModalFormularioVisivel() {
    const candidatos = Array.from(document.querySelectorAll(SELETOR_MODAIS));
    for (let i = candidatos.length - 1; i >= 0; i--) {
      const el = candidatos[i];
      if (el.id === 'nexus-idle-overlay' || el.dataset.dirtyConfirm === 'true') continue;
      if (!el.querySelector('input, select, textarea')) continue;

      const st = window.getComputedStyle(el);
      const visivel = st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0';
      if (visivel) return el;
    }
    return null;
  }

  function _clicouForaDoModal(alvo, modalEl) {
    if (!alvo || !(alvo instanceof Element)) return false;

    // Encontra o cartão interno do modal (ou o próprio <form>)
    const cardInterno = modalEl.matches(SELETOR_CARD_INTERNO)
      ? modalEl
      : modalEl.querySelector(SELETOR_CARD_INTERNO);

    if (cardInterno) {
      // Se o clique NÃO ocorreu dentro do cartão interno, então foi fora (no backdrop/overlay)
      return !cardInterno.contains(alvo);
    }

    return alvo === modalEl;
  }

  async function confirmarDescarte() {
    if (dialogAberto) return false;
    dialogAberto = true;

    const mensagem = 'Você fez alterações neste formulário que ainda não foram salvas. Deseja realmente sair e descartar os dados?';

    try {
      if (window.ModalManager && typeof window.ModalManager.confirmar === 'function') {
        return await window.ModalManager.confirmar({
          titulo: 'Alterações não salvas',
          mensagem,
          textoConfirmar: 'Descartar alterações',
          textoCancelar: 'Continuar editando',
          perigo: true
        });
      }
      if (window.ModalAlert && typeof window.ModalAlert.confirmar === 'function') {
        return await window.ModalAlert.confirmar(
          'Alterações não salvas',
          mensagem,
          'Descartar alterações',
          'Continuar editando'
        );
      }
      return window.confirm(mensagem);
    } finally {
      dialogAberto = false;
    }
  }

  function _executarFechamento(modalEl, btnFechar) {
    registrarEstadoLimpo(modalEl);
    bypassAtivo = true;

    try {
      if (btnFechar) {
        btnFechar.click();
        return;
      }

      if (window.ModalManager && typeof window.ModalManager.fechar === 'function') {
        window.ModalManager.fechar(modalEl.id || undefined);
        return;
      }

      modalEl.classList.remove('show', 'active', 'open');
      modalEl.style.display = 'none';
    } finally {
      setTimeout(() => { bypassAtivo = false; }, 50);
    }
  }

  function _ehBotaoFechar(alvo) {
    if (!alvo || !(alvo instanceof Element)) return null;
    const btn = alvo.closest('button, [role="button"], [data-modal-close], .erp-modal-close, .nexus-modal-close, .btn-close');
    if (!btn || btn.type === 'submit') return null;

    const texto = btn.textContent.trim().toLowerCase();
    const onclick = (btn.getAttribute('onclick') || '').toLowerCase();

    if (
      btn.matches('[data-modal-close], .erp-modal-close, .nexus-modal-close, .btn-close') ||
      onclick.includes('fechar') ||
      ['cancelar', 'fechar', 'sair', '×', '✕', 'x'].includes(texto)
    ) {
      return btn;
    }
    return null;
  }

  function _vincularInterceptadores() {
    // 1. Grava o estado inicial antes da primeira interação com os campos
    const garantirSnapshot = (e) => {
      const modal = e.target.closest?.(SELETOR_MODAIS);
      if (modal && !snapshots.has(modal)) {
        registrarEstadoLimpo(modal);
      }
    };
    window.addEventListener('focusin', garantirSnapshot, true);
    window.addEventListener('pointerdown', garantirSnapshot, true);

    // 2. Intercepta tecla ESC
    window.addEventListener('keydown', async (e) => {
      if (e.key !== 'Escape' || dialogAberto || bypassAtivo) return;
      const modal = _obterModalFormularioVisivel();
      if (!modal || !isDirty(modal)) return;

      e.preventDefault();
      e.stopImmediatePropagation();

      if (await confirmarDescarte()) {
        _executarFechamento(modal, null);
      }
    }, true);

    // 3. Intercepta ponteiro/clique fora do cartão (backdrop) ou nos botões Cancelar/Fechar
    const interceptarTentativaSaida = async (e) => {
      if (dialogAberto || bypassAtivo) return;

      const modal = _obterModalFormularioVisivel();
      if (!modal || !isDirty(modal)) return;

      const btnFechar = _ehBotaoFechar(e.target);
      const foraDoCard = _clicouForaDoModal(e.target, modal);

      if (!foraDoCard && !btnFechar) return;

      e.preventDefault();
      e.stopImmediatePropagation();

      // Só abre o diálogo uma vez (ignora o click subsequente caso pointerdown já tenha disparado)
      if (e.type === 'click' && modal.dataset.dirtyPointerHandled === '1') {
        delete modal.dataset.dirtyPointerHandled;
        return;
      }
      if (e.type === 'pointerdown' || e.type === 'mousedown') {
        modal.dataset.dirtyPointerHandled = '1';
        setTimeout(() => delete modal.dataset.dirtyPointerHandled, 300);
      }

      if (await confirmarDescarte()) {
        _executarFechamento(modal, btnFechar);
      }
    };

    window.addEventListener('pointerdown', interceptarTentativaSaida, true);
    window.addEventListener('mousedown', interceptarTentativaSaida, true);
    window.addEventListener('click', interceptarTentativaSaida, true);

    // 4. Libera automaticamente ao salvar o formulário
    window.addEventListener('submit', (e) => {
      const modal = e.target.closest?.(SELETOR_MODAIS);
      if (modal) registrarEstadoLimpo(modal);
    }, true);
  }

  function init() {
    if (iniciado) return;
    iniciado = true;
    _vincularInterceptadores();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.DirtyFormGuard = {
    init,
    isDirty,
    registrarEstadoLimpo,
    marcarComoAlterado,
    confirmarDescarte
  };
})(window, document);
