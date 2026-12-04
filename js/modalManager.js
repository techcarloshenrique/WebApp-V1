window.ModalManager = window.ModalManager || (() => {
  const htmlCache = new Map();
  const callbacksAtivos = new Map();
  let listenerEscRegistrado = false;
  let estilosInjetados = false;

  const VARIANTES_DIALOGO = {
    padrao: { cor: 'var(--primary-color, #2563eb)', bgIcone: 'rgba(37, 99, 235, 0.12)', icone: '💬' },
    info:   { cor: '#0284c7', bgIcone: 'rgba(2, 132, 199, 0.12)', icone: 'ℹ️' },
    sucesso:{ cor: '#16a34a', bgIcone: 'rgba(22, 163, 74, 0.12)', icone: '✅' },
    aviso:  { cor: '#d97706', bgIcone: 'rgba(217, 119, 6, 0.12)', icone: '⚠️' },
    perigo: { cor: '#dc2626', bgIcone: 'rgba(220, 38, 38, 0.12)', icone: '🗑️' }
  };

  const TAMANHOS_MODAL = {
    sm: '380px',
    md: '460px',
    lg: '640px'
  };

  function injetarEstilosNativos() {
    if (estilosInjetados || document.getElementById('nexus-modal-manager-styles')) return;
    estilosInjetados = true;

    const style = document.createElement('style');
    style.id = 'nexus-modal-manager-styles';
    style.textContent = `
      .nexus-dialog-overlay {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.55);
        backdrop-filter: blur(3px);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1100;
        padding: 1rem;
        opacity: 0;
        transition: opacity 0.2s ease;
      }
      .nexus-dialog-overlay.show {
        opacity: 1;
      }
      .nexus-dialog-box {
        background: var(--card-bg, #ffffff);
        color: var(--text-color, #0f172a);
        border: 1px solid var(--border-color, #e2e8f0);
        border-radius: 14px;
        width: 100%;
        padding: 1.5rem;
        box-shadow: 0 20px 35px -10px rgba(0, 0, 0, 0.25);
        transform: scale(0.95) translateY(8px);
        transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .nexus-dialog-overlay.show .nexus-dialog-box {
        transform: scale(1) translateY(0);
      }
      [data-theme="dark"] .nexus-dialog-box {
        background: var(--card-bg, #1e293b);
        color: var(--text-color, #f1f5f9);
        border-color: var(--border-color, #334155);
      }
      .nexus-dialog-icon {
        width: 44px;
        height: 44px;
        border-radius: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.3rem;
        margin-bottom: 0.9rem;
      }
      .nexus-dialog-input {
        width: 100%;
        margin-top: 0.75rem;
        padding: 0.6rem 0.75rem;
        border-radius: 8px;
        border: 1px solid var(--border-color, #cbd5e1);
        background: transparent;
        color: inherit;
        font-size: 0.9rem;
        font-family: inherit;
        resize: vertical;
      }
      .nexus-dialog-input:focus {
        outline: none;
        border-color: var(--primary-color, #2563eb);
        box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
      }
      .nexus-dialog-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.6rem;
        margin-top: 1.35rem;
      }
      .nexus-dialog-actions .btn {
        width: auto !important;
        min-width: 96px;
        padding: 0.52rem 1rem;
        border-radius: 8px;
        font-weight: 600;
        cursor: pointer;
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
    if (typeof Toast !== 'undefined' && typeof Toast.erro === 'function') {
      Toast.erro(mensagem);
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

    return new Promise((resolve) => {
      const id = 'erp-dialog-' + Date.now();
      const overlay = document.createElement('div');
      overlay.id = id;
      overlay.className = 'erp-modal nexus-dialog-overlay';

      overlay.innerHTML = `
        <div class="nexus-dialog-box" role="dialog" aria-modal="true" style="max-width: ${larguraMax};">
          <div class="nexus-dialog-icon" style="background: ${tema.bgIcone}; color: ${tema.cor};">
            ${icone}
          </div>
          <h3 style="margin: 0 0 0.4rem; font-size: 1.08rem; font-weight: 700;">${escapeHTML(titulo)}</h3>
          ${mensagem ? `<p style="margin: 0; font-size: 0.9rem; opacity: 0.85; line-height: 1.48;">${escapeHTML(mensagem)}</p>` : ''}
          ${cfg.comInput ? `
            <textarea rows="3" data-dialog-input class="nexus-dialog-input" placeholder="${escapeHTML(cfg.placeholder || 'Digite aqui...')}">${escapeHTML(cfg.valorInicial || '')}</textarea>
            <small data-dialog-erro style="display:none; color:#dc2626; font-size:0.78rem; margin-top:0.25rem;">Este campo é obrigatório.</small>
          ` : ''}
          <div class="nexus-dialog-actions">
            ${exibirCancelar ? `<button type="button" data-dialog-cancel class="btn btn-secondary">${escapeHTML(textoCancelar)}</button>` : ''}
            <button type="button" data-dialog-ok class="btn btn-primary" style="background: ${tema.cor}; border-color: ${tema.cor}; color: #fff;">${escapeHTML(textoConfirmar)}</button>
          </div>
        </div>
      `;

      let resolvido = false;
      const finalizar = (resultado) => {
        if (resolvido) return;
        resolvido = true;
        observer.disconnect();
        overlay.classList.remove('show');
        setTimeout(() => overlay.remove(), 200);
        resolve(resultado);
      };

      const inputEl = overlay.querySelector('[data-dialog-input]');
      const erroEl = overlay.querySelector('[data-dialog-erro]');

      overlay.querySelector('[data-dialog-cancel]')?.addEventListener('click', () => {
        finalizar(cfg.comInput ? null : false);
      });

      overlay.querySelector('[data-dialog-ok]')?.addEventListener('click', () => {
        if (cfg.comInput) {
          const val = (inputEl?.value || '').trim();
          if (cfg.obrigatorio && !val) {
            if (erroEl) erroEl.style.display = 'block';
            inputEl?.focus();
            return;
          }
          finalizar(val);
        } else {
          finalizar(true);
        }
      });

      overlay.addEventListener('mousedown', (e) => {
        if (e.target === overlay) finalizar(cfg.comInput ? null : false);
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
