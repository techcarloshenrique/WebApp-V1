window.ModalManager = window.ModalManager || (() => {
  const htmlCache = new Map();
  const callbacksAtivos = new Map();
  let listenerEscRegistrado = false;
  let estilosInjetados = false;

  const VARIANTES_DIALOGO = {
    padrao: {
      cor: 'var(--erp-primary, #2563eb)',
      bgIcone: 'rgba(37, 99, 235, 0.12)',
      bordaIcone: 'rgba(37, 99, 235, 0.25)',
      icone: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'
    },
    info: {
      cor: '#0284c7',
      bgIcone: 'rgba(2, 132, 199, 0.12)',
      bordaIcone: 'rgba(2, 132, 199, 0.25)',
      icone: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
    },
    sucesso: {
      cor: '#16a34a',
      bgIcone: 'rgba(22, 163, 74, 0.12)',
      bordaIcone: 'rgba(22, 163, 74, 0.25)',
      icone: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>'
    },
    aviso: {
      cor: '#d97706',
      bgIcone: 'rgba(217, 119, 6, 0.12)',
      bordaIcone: 'rgba(217, 119, 6, 0.25)',
      icone: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>'
    },
    perigo: {
      cor: '#dc2626',
      bgIcone: 'rgba(220, 38, 38, 0.12)',
      bordaIcone: 'rgba(220, 38, 38, 0.25)',
      icone: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>'
    }
  };

  const TAMANHOS_MODAL = {
    sm: '400px',
    md: '480px',
    lg: '660px'
  };

  function injetarEstilosNativos() {
    if (estilosInjetados || document.getElementById('nexus-modal-manager-styles')) return;
    estilosInjetados = true;

    const style = document.createElement('style');
    style.id = 'nexus-modal-manager-styles';
    style.textContent = `
      @keyframes nexusDialogShake {
        0%, 100% { transform: translateX(0); }
        20%, 60% { transform: translateX(-6px); }
        40%, 80% { transform: translateX(6px); }
      }

      @keyframes nexusDialogBounce {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.02); }
      }

      .nexus-dialog-overlay {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.6);
        backdrop-filter: blur(5px);
        -webkit-backdrop-filter: blur(5px);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1100;
        padding: 1rem;
        opacity: 0;
        transition: opacity 0.22s ease;
      }

      .nexus-dialog-overlay.show {
        opacity: 1;
      }

      .nexus-dialog-box {
        position: relative;
        background: var(--erp-surface, #ffffff);
        color: var(--erp-text, #1e293b);
        border: 1px solid var(--erp-border, #e2e8f0);
        border-radius: 16px;
        width: 100%;
        padding: 1.6rem;
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.32), 0 0 0 1px rgba(255, 255, 255, 0.05) inset;
        transform: scale(0.92) translateY(14px);
        opacity: 0;
        transition: transform 0.32s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.22s ease;
      }

      .nexus-dialog-overlay.show .nexus-dialog-box {
        transform: scale(1) translateY(0);
        opacity: 1;
      }

      .nexus-dialog-box.is-shaking {
        animation: nexusDialogShake 0.36s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
      }

      .nexus-dialog-box.is-bouncing {
        animation: nexusDialogBounce 0.24s ease;
      }

      .nexus-dialog-header-row {
        display: flex;
        align-items: flex-start;
        gap: 1rem;
      }

      .nexus-dialog-icon {
        width: 46px;
        height: 46px;
        min-width: 46px;
        border-radius: 12px;
        border: 1px solid transparent;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.3s ease;
      }

      .nexus-dialog-overlay.show .nexus-dialog-icon {
        transform: scale(1) rotate(0deg);
      }

      .nexus-dialog-content {
        flex: 1;
        min-width: 0;
      }

      .nexus-dialog-title {
        margin: 0 0 0.35rem;
        font-size: 1.1rem;
        font-weight: 700;
        line-height: 1.3;
        color: var(--erp-text, #1e293b);
      }

      .nexus-dialog-message {
        margin: 0;
        font-size: 0.9rem;
        color: var(--erp-muted, #64748b);
        line-height: 1.5;
      }

      .nexus-dialog-input {
        width: 100%;
        box-sizing: border-box;
        margin-top: 0.9rem;
        padding: 0.65rem 0.85rem;
        border-radius: 10px;
        border: 1px solid var(--erp-border, #cbd5e1);
        background: var(--erp-control-bg, #f8fafc);
        color: var(--erp-text, inherit);
        font-size: 0.9rem;
        font-family: inherit;
        resize: vertical;
        transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
      }

      .nexus-dialog-input:focus {
        outline: none;
        background: var(--erp-surface, #ffffff);
        border-color: var(--erp-primary, #2563eb);
        box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.16);
      }

      .nexus-dialog-input.has-error {
        border-color: #dc2626;
        box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.14);
      }

      .nexus-dialog-hint {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 0.35rem;
        font-size: 0.76rem;
        color: var(--erp-muted, #64748b);
      }

      .nexus-dialog-actions {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: 0.65rem;
        margin-top: 1.5rem;
        padding-top: 1rem;
        border-top: 1px solid var(--erp-border, #e2e8f0);
      }

      .nexus-dialog-btn {
        height: 38px;
        min-width: 96px;
        padding: 0 1.1rem;
        border-radius: 9px;
        font-size: 0.88rem;
        font-weight: 600;
        font-family: inherit;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.4rem;
        transition: transform 0.12s ease, filter 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
      }

      .nexus-dialog-btn:active {
        transform: scale(0.97);
      }

      .nexus-dialog-btn--secondary {
        background: var(--erp-control-bg, #f1f5f9);
        color: var(--erp-text, #1e293b);
        border: 1px solid var(--erp-border, #e2e8f0);
      }

      .nexus-dialog-btn--secondary:hover {
        background: var(--erp-control-hover, #e2e8f0);
      }

      .nexus-dialog-btn--primary {
        border: none;
        color: #ffffff;
        box-shadow: 0 2px 6px rgba(0, 0, 0, 0.14);
      }

      .nexus-dialog-btn--primary:hover {
        filter: brightness(1.08);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
      }
    `;
    document.head.appendChild(style);
  }
  function escapeHTML(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function registrarListenerGlobalEsc() {
    if (listenerEscRegistrado) return;
    listenerEscRegistrado = true;

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const abertos = Array.from(document.querySelectorAll('.erp-modal.show, .erp-modal-modern.show'));
      if (abertos.length > 0) {
        const topo = abertos.at(-1);
        if (topo && topo.id) {
          fechar(topo.id);
        }
      }
    });
  }

  async function exibirErroCarregamentoModal(mensagem) {
    if (typeof LoadingOverlay !== 'undefined' && typeof LoadingOverlay.ocultar === 'function') {
      LoadingOverlay.ocultar();
    }
    
    await alerta({
      titulo: 'Formulário Indisponível',
      mensagem,
      variante: 'perigo'
    });
  }


  async function garantirModalNoDOM(id, arquivo) {
    let modalEl = document.getElementById(id);
    if (modalEl) return modalEl;

    if (!arquivo) {
      await exibirErroCarregamentoModal(`O modal "${id}" não foi encontrado e nenhum arquivo HTML foi informado.`);
      return null;
    }

    let html = htmlCache.get(arquivo);
    if (!html) {
      try {
        const resp = await fetch(arquivo);
        if (!resp.ok) {
          await exibirErroCarregamentoModal(`Não foi possível localizar o arquivo (${arquivo}). HTTP ${resp.status}.`);
          return null;
        }
        html = await resp.text();
        htmlCache.set(arquivo, html);
      } catch (err) {
        await exibirErroCarregamentoModal(`Falha de rede ao carregar (${arquivo}): ${err?.message || 'Erro de conexão'}.`);
        return null;
      }
    }

    const wrapper = document.createElement('div');
    wrapper.innerHTML = html.trim();
    const elementoInjetado = wrapper.querySelector('.erp-modal, .erp-modal-modern') || wrapper.firstElementChild;

    if (!elementoInjetado) {
      htmlCache.delete(arquivo);
      await exibirErroCarregamentoModal(`O arquivo (${arquivo}) está vazio ou possui HTML inválido.`);
      return null;
    }

    elementoInjetado.id = id;
    elementoInjetado.classList.add('erp-modal');

    document.body.appendChild(elementoInjetado);
    vincularEventosBase(elementoInjetado);
    return elementoInjetado;
  }
  function vincularEventosBase(modalEl) {
    if (modalEl.dataset.modalBound === 'true') return;
    modalEl.dataset.modalBound = 'true';

    modalEl.addEventListener('mousedown', (e) => {
      if (e.target === modalEl) {
        fechar(modalEl.id);
      }
    });

    modalEl.querySelectorAll('.erp-modal-close, [data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        fechar(modalEl.id);
      });
    });

    const form = modalEl.querySelector('form');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (form.dataset.submitting === 'true') return;

        if (typeof form.reportValidity === 'function' && !form.reportValidity()) {
          const dialog = modalEl.querySelector('.erp-modal-dialog, .erp-card');
          if (dialog) {
            dialog.classList.remove('is-shaking');
            void dialog.offsetWidth;
            dialog.classList.add('is-shaking');
          }
          return;
        }

        const handler = callbacksAtivos.get(modalEl.id);
        if (!handler || typeof handler.onSubmit !== 'function') return;

        const btnSubmit = form.querySelector('button[type="submit"], .btn-salvar-modal');
        const dados = extrairDadosFormulario(form);

        form.dataset.submitting = 'true';
        try {
          await handler.onSubmit(dados, btnSubmit, form, modalEl);
        } finally {
          form.dataset.submitting = 'false';
        }
      });
    }
  }

  function extrairDadosFormulario(form) {
    const formData = new FormData(form);
    const dados = {};

    formData.forEach((valor, chave) => {
      if (Object.prototype.hasOwnProperty.call(dados, chave)) {
        if (!Array.isArray(dados[chave])) {
          dados[chave] = [dados[chave]];
        }
        dados[chave].push(typeof valor === 'string' ? valor.trim() : valor);
      } else {
        dados[chave] = typeof valor === 'string' ? valor.trim() : valor;
      }
    });

    form.querySelectorAll('input[type="checkbox"][name]').forEach((chk) => {
      if (!Object.prototype.hasOwnProperty.call(dados, chk.name)) {
        dados[chk.name] = false;
      } else if (chk.value === 'on') {
        dados[chk.name] = chk.checked;
      }
    });

    return dados;
  }

  function preencherFormulario(form, dados = {}) {
    if (!form) return;
    form.reset();

    form.querySelectorAll('input[type="hidden"][name]').forEach((hidden) => {
      hidden.value = '';
    });

    if (!dados || typeof dados !== 'object') return;

    Object.entries(dados).forEach(([chave, valor]) => {
      const campos = form.querySelectorAll(`[name="${CSS.escape(chave)}"]`);
      campos.forEach((campo) => {
        if (campo.type === 'checkbox') {
          campo.checked = Boolean(valor) && String(valor).toLowerCase() !== 'false' && String(valor) !== '0';
        } else if (campo.type === 'radio') {
          campo.checked = String(campo.value) === String(valor);
        } else if (campo.type !== 'file') {
          campo.value = valor ?? '';
        }
      });
    });
  }
  async function abrir({
    id,
    arquivo = '',
    titulo = '',
    subtitulo = '',
    tamanho = '',
    dados = null,
    onOpen = null,
    onSubmit = null
  } = {}) {
    if (!id) throw new Error('O parâmetro "id" é obrigatório em ModalManager.abrir().');

    injetarEstilosNativos();
    registrarListenerGlobalEsc();

    if (typeof LoadingOverlay !== 'undefined' && !document.getElementById(id) && arquivo) {
      LoadingOverlay.mostrar('Carregando formulário...');
    }

    let modalEl;
    try {
      modalEl = await garantirModalNoDOM(id, arquivo);
    } finally {
      if (typeof LoadingOverlay !== 'undefined') {
        LoadingOverlay.ocultar();
      }
    }

    if (!modalEl) return null;

    if (tamanho && TAMANHOS_MODAL[tamanho]) {
      const dialog = modalEl.querySelector('.erp-modal-dialog, .erp-card, .modal-content');
      if (dialog) dialog.style.maxWidth = TAMANHOS_MODAL[tamanho];
    }

    if (titulo) {
      const titleEl = modalEl.querySelector('.erp-modal-header h3, [data-modal-title]');
      if (titleEl) titleEl.textContent = titulo;
    }

    if (subtitulo !== undefined) {
      const subEl = modalEl.querySelector('.erp-modal-subtitle, [data-modal-subtitle]');
      if (subEl) subEl.textContent = subtitulo;
    }

    const form = modalEl.querySelector('form');
    if (form) {
      preencherFormulario(form, dados || {});
    }

    callbacksAtivos.set(id, { onSubmit });

    modalEl.style.position = 'fixed';
    modalEl.style.inset = '0';
    modalEl.style.zIndex = '1050';
    modalEl.style.display = 'flex';
    modalEl.style.alignItems = 'center';
    modalEl.style.justifyContent = 'center';

    requestAnimationFrame(() => {
      modalEl.classList.add('show');

      const primeiroCampo = form?.querySelector('input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])');
      if (primeiroCampo) primeiroCampo.focus();
    });

    if (typeof onOpen === 'function') {
      await onOpen(modalEl, form, dados);
    }

    return modalEl;
  }

  function renderizarDialogoBase(cfg = {}) {
    injetarEstilosNativos();
    registrarListenerGlobalEsc();

    const varianteKey = cfg.perigo ? 'perigo' : (cfg.variante || 'padrao');
    const tema = VARIANTES_DIALOGO[varianteKey] || VARIANTES_DIALOGO.padrao;
    const larguraMax = TAMANHOS_MODAL[cfg.tamanho] || TAMANHOS_MODAL.sm;

    const titulo = cfg.titulo || 'Confirmar ação';
    const mensagem = cfg.mensagem || '';
    const icone = cfg.icone || tema.icone;
    const textoConfirmar = cfg.textoConfirmar || 'Confirmar';
    const textoCancelar = cfg.textoCancelar || 'Cancelar';
    const exibirCancelar = cfg.exibirCancelar !== false;
    const fecharAoClicarFora = cfg.fecharAoClicarFora !== false;

    return new Promise((resolve) => {
      const id = 'erp-dialog-' + Date.now();
      const overlay = document.createElement('div');
      overlay.id = id;
      overlay.className = 'erp-modal nexus-dialog-overlay';

      overlay.innerHTML = `
        <div class="nexus-dialog-box" role="dialog" aria-modal="true" style="max-width: ${larguraMax};">
          <div class="nexus-dialog-header-row">
            <div class="nexus-dialog-icon" style="background: ${tema.bgIcone}; color: ${tema.cor}; border-color: ${tema.bordaIcone};">
              ${icone}
            </div>
            <div class="nexus-dialog-content">
              <h3 class="nexus-dialog-title">${escapeHTML(titulo)}</h3>
              ${mensagem ? `<p class="nexus-dialog-message">${escapeHTML(mensagem)}</p>` : ''}
            </div>
          </div>
          ${cfg.comInput ? `
            <textarea rows="3" data-dialog-input class="nexus-dialog-input" placeholder="${escapeHTML(cfg.placeholder || 'Digite aqui...')}">${escapeHTML(cfg.valorInicial || '')}</textarea>
            <div class="nexus-dialog-hint">
              <small data-dialog-erro style="visibility:hidden; color:#dc2626; font-weight:600;">Este campo é obrigatório.</small>
              <small style="opacity:0.75;">Ctrl + Enter para enviar</small>
            </div>
          ` : ''}
          <div class="nexus-dialog-actions">
            ${exibirCancelar ? `<button type="button" data-dialog-cancel class="nexus-dialog-btn nexus-dialog-btn--secondary">${escapeHTML(textoCancelar)}</button>` : ''}
            <button type="button" data-dialog-ok class="nexus-dialog-btn nexus-dialog-btn--primary" style="background: ${tema.cor};">${escapeHTML(textoConfirmar)}</button>
          </div>
        </div>
      `;
      let resolvido = false;
      const finalizar = (resultado) => {
        if (resolvido) return;
        resolvido = true;
        observer.disconnect();
        overlay.classList.remove('show');
        setTimeout(() => overlay.remove(), 220);
        resolve(resultado);
      };

      const dialogBox = overlay.querySelector('.nexus-dialog-box');
      const inputEl = overlay.querySelector('[data-dialog-input]');
      const erroEl = overlay.querySelector('[data-dialog-erro]');

      const confirmarAcao = () => {
        if (cfg.comInput) {
          const val = (inputEl?.value || '').trim();
          if (cfg.obrigatorio && !val) {
            if (erroEl) erroEl.style.visibility = 'visible';
            inputEl?.classList.add('has-error');
            dialogBox?.classList.remove('is-shaking');
            void dialogBox?.offsetWidth;
            dialogBox?.classList.add('is-shaking');
            inputEl?.focus();
            return;
          }
          finalizar(val);
        } else {
          finalizar(true);
        }
      };

      inputEl?.addEventListener('input', () => {
        if (erroEl && erroEl.style.visibility === 'visible') {
          erroEl.style.visibility = 'hidden';
          inputEl.classList.remove('has-error');
        }
      });

      inputEl?.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          confirmarAcao();
        }
      });

      overlay.querySelector('[data-dialog-cancel]')?.addEventListener('click', () => {
        finalizar(cfg.comInput ? null : false);
      });

      overlay.querySelector('[data-dialog-ok]')?.addEventListener('click', confirmarAcao);

      overlay.addEventListener('mousedown', (e) => {
        if (e.target === overlay) {
          if (fecharAoClicarFora) {
            finalizar(cfg.comInput ? null : false);
          } else {
            dialogBox?.classList.remove('is-bouncing');
            void dialogBox?.offsetWidth;
            dialogBox?.classList.add('is-bouncing');
          }
        }
      });

      const observer = new MutationObserver(() => {
        if (!overlay.classList.contains('show')) {
          finalizar(cfg.comInput ? null : false);
        }
      });

      document.body.appendChild(overlay);
      requestAnimationFrame(() => {
        overlay.classList.add('show');
        observer.observe(overlay, { attributes: true, attributeFilter: ['class'] });
        (inputEl || overlay.querySelector('[data-dialog-ok]'))?.focus();
      });
    });
  }

  function confirmar(opcoes = {}, mensagemFallback = '') {
    const cfg = typeof opcoes === 'string'
      ? { titulo: opcoes, mensagem: mensagemFallback }
      : (opcoes || {});
    return renderizarDialogoBase({ ...cfg, exibirCancelar: true, comInput: false });
  }

  function alerta(opcoes = {}, mensagemFallback = '') {
    const cfg = typeof opcoes === 'string'
      ? { titulo: opcoes, mensagem: mensagemFallback }
      : (opcoes || {});
    return renderizarDialogoBase({
      ...cfg,
      textoConfirmar: cfg.textoConfirmar || 'Entendi',
      exibirCancelar: false,
      comInput: false
    }).then(() => true);
  }

  function prompt(opcoes = {}, mensagemFallback = '') {
    const cfg = typeof opcoes === 'string'
      ? { titulo: opcoes, mensagem: mensagemFallback }
      : (opcoes || {});
    return renderizarDialogoBase({
      ...cfg,
      textoConfirmar: cfg.textoConfirmar || 'Salvar',
      exibirCancelar: true,
      comInput: true
    });
  }

  function fechar(id) {
    const modalEl = document.getElementById(id);
    if (!modalEl) return;

    modalEl.classList.remove('show');
    callbacksAtivos.delete(id);

    setTimeout(() => {
      if (!modalEl.classList.contains('show') && modalEl.parentNode) {
        modalEl.style.display = 'none';
      }
    }, 260);
  }

  function limparCache(id, arquivo = '') {
    const modalEl = document.getElementById(id);
    if (modalEl) modalEl.remove();
    if (arquivo) htmlCache.delete(arquivo);
  }

  return {
    abrir,
    fechar,
    confirmar,
    alerta,
    prompt,
    extrairDadosFormulario,
    preencherFormulario,
    limparCache
  };
})();
