window.ModalManager = window.ModalManager || (() => {
  const htmlCache = new Map();
  const callbacksAtivos = new Map();
  let listenerEscRegistrado = false;

  /**
   * Garante o fechamento do modal mais recente ao pressionar ESC
   */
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

  /**
   * Busca e injeta o HTML do modal no DOM apenas uma vez (com cache em memória)
   */
  async function exibirErroCarregamentoModal(mensagem) {
    if (typeof ModalAlert !== 'undefined' && typeof ModalAlert.erro === 'function') {
      await ModalAlert.erro('Formulário Indisponível', mensagem);
    } else if (typeof Toast !== 'undefined' && typeof Toast.erro === 'function') {
      Toast.erro('Formulário Indisponível', mensagem);
    } else {
      alert(`Formulário Indisponível: ${mensagem}`);
    }
  }

  /**
   * Busca e injeta o HTML do modal no DOM apenas uma vez (com cache em memória)
   */
  async function garantirModalNoDOM(id, arquivo) {
    let modalEl = document.getElementById(id);
    if (modalEl) return modalEl;

    if (!arquivo) {
      await exibirErroCarregamentoModal(`O modal "${id}" não foi encontrado na página e nenhum arquivo HTML foi informado.`);
      return null;
    }

    let html = htmlCache.get(arquivo);
    if (!html) {
      try {
        const resp = await fetch(arquivo);
        if (!resp.ok) {
          await exibirErroCarregamentoModal(`Não foi possível localizar o arquivo do formulário (${arquivo}). Código HTTP: ${resp.status}.`);
          return null;
        }
        html = await resp.text();
        htmlCache.set(arquivo, html);
      } catch (err) {
        await exibirErroCarregamentoModal(`Falha de rede ao tentar carregar o formulário (${arquivo}). Detalhe: ${err?.message || 'Erro de conexão'}.`);
        return null;
      }
    }

    const wrapper = document.createElement('div');
    wrapper.innerHTML = html.trim();
    const elementoInjetado = wrapper.querySelector('.erp-modal, .erp-modal-modern') || wrapper.firstElementChild;

    if (!elementoInjetado) {
      htmlCache.delete(arquivo);
      await exibirErroCarregamentoModal(`O arquivo de formulário (${arquivo}) está vazio ou possui estrutura HTML inválida.`);
      return null;
    }

    elementoInjetado.id = id;
    elementoInjetado.classList.add('erp-modal');

    document.body.appendChild(elementoInjetado);
    vincularEventosBase(elementoInjetado);
    return elementoInjetado;
  }



  /**
   * Vincula fechamento no botão X, botões [data-modal-close], backdrop e submit do form
   */
  function vincularEventosBase(modalEl) {
    if (modalEl.dataset.modalBound === 'true') return;
    modalEl.dataset.modalBound = 'true';

    // Fecha ao clicar fora do card (.erp-modal-dialog ou .erp-card)
    modalEl.addEventListener('mousedown', (e) => {
      if (e.target === modalEl) {
        fechar(modalEl.id);
      }
    });

    // Botões de fechar (.erp-modal-close ou atributo data-modal-close)
    modalEl.querySelectorAll('.erp-modal-close, [data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        fechar(modalEl.id);
      });
    });

    // Intercepta o submit do formulário interno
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

  /**
   * Extrai todos os campos [name] do formulário em um objeto plano
   */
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

    // Garante booleanos para checkboxes desmarcados
    form.querySelectorAll('input[type="checkbox"][name]').forEach((chk) => {
      if (!Object.prototype.hasOwnProperty.call(dados, chk.name)) {
        dados[chk.name] = false;
      } else if (chk.value === 'on') {
        dados[chk.name] = chk.checked;
      }
    });

    return dados;
  }

  /**
   * Reseta e preenche automaticamente os campos [name] com base no objeto dados
   */
  function preencherFormulario(form, dados = {}) {
    if (!form) return;
    form.reset();

    // Limpa campos hidden que o reset() nativo não apaga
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
  /**
   * Abre um modal (carregando via fetch se necessário) e configura título, dados e submit
   */
  async function abrir({
    id,
    arquivo = '',
    titulo = '',
    subtitulo = '',
    dados = null,
    onOpen = null,
    onSubmit = null
  } = {}) {
    if (!id) throw new Error('O parâmetro "id" é obrigatório em ModalManager.abrir().');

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


    // Atualiza título e subtítulo se fornecidos
    if (titulo) {
      const titleEl = modalEl.querySelector('.erp-modal-header h3, [data-modal-title]');
      if (titleEl) titleEl.textContent = titulo;
    }

    if (subtitulo !== undefined) {
      const subEl = modalEl.querySelector('.erp-modal-subtitle, [data-modal-subtitle]');
      if (subEl) subEl.textContent = subtitulo;
    }

    // Preenche o formulário (modo edição) ou limpa (modo criação)
    const form = modalEl.querySelector('form');
    if (form) {
      preencherFormulario(form, dados || {});
    }

    // Registra callback de submit desta abertura
    callbacksAtivos.set(id, { onSubmit });

    // Exibe e garante sobreposição na tela mesmo se o template vier com style="display:none"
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

  /**
   * Fecha o modal com animação suave
   */
  function fechar(id) {
    const modalEl = document.getElementById(id);
    if (!modalEl) return;

    modalEl.classList.remove('show');
    callbacksAtivos.delete(id);

    setTimeout(() => {
      if (!modalEl.classList.contains('show')) {
        modalEl.style.display = 'none';
      }
    }, 260);
  }

  /**
   * Remove um modal do DOM e do cache (útil em desenvolvimento)
   */
  function limparCache(id, arquivo = '') {
    const modalEl = document.getElementById(id);
    if (modalEl) modalEl.remove();
    if (arquivo) htmlCache.delete(arquivo);
  }

  return {
    abrir,
    fechar,
    extrairDadosFormulario,
    preencherFormulario,
    limparCache
  };
})();
