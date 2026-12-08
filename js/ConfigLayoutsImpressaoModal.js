/**
 * Nexus ERP - ConfigLayoutsImpressaoModal.js
 * Controla o estúdio visual de cabeçalhos e rodapés personalizados.
 */
window.ConfigLayoutsImpressaoModal = window.ConfigLayoutsImpressaoModal || (() => {
  const MODAL_ID = 'modal-sys-layouts-impressao';
  const MODAL_ARQUIVO = 'modals/modal-sys-layouts-impressao.html';
  const CACHE_KEY = 'erp_layouts_impressao_custom';

  let listaLayouts = [];

  function salvarCache(lista) {
    listaLayouts = Array.isArray(lista) ? lista : [];
    window.NEXUS_LAYOUTS_IMPRESSAO = listaLayouts;
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(listaLayouts)); } catch (_) {}
  }

  function obterCache() {
    if (listaLayouts.length) return listaLayouts;
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        listaLayouts = JSON.parse(raw);
        window.NEXUS_LAYOUTS_IMPRESSAO = listaLayouts;
      }
    } catch (_) {}
    return listaLayouts;
  }

  async function carregar(forcar = false) {
    if (!forcar && obterCache().length) return listaLayouts;
    try {
      const resp = await window.erpApiPost({ acao: 'listar_layouts_impressao' });
      if (resp?.success && Array.isArray(resp.data)) salvarCache(resp.data);
    } catch (e) { console.warn('[LayoutsImpressao] Falha ao listar:', e); }
    return listaLayouts;
  }

  function preencherSelectsImpressao(modalEl, valorCab = '', valorRod = '') {
    const selCab = modalEl.querySelector('#imp-cabecalho');
    const selRod = modalEl.querySelector('#imp-rodape');
    const todos = obterCache().filter((l) => l.ativo !== false);

    if (selCab) {
      const nativos = '<option value="">Nenhum (em branco)</option><option value="institucional">Institucional Clássico</option><option value="duas_colunas">Oficial Duas Colunas</option><option value="minimalista">Minimalista</option>';
      const customs = todos.filter((l) => l.tipo === 'cabecalho')
        .map((l) => `<option value="custom:${l.id}">★ ${l.nome}</option>`).join('');
      selCab.innerHTML = customs ? `${nativos}<optgroup label="Modelos Personalizados">${customs}</optgroup>` : nativos;
      selCab.value = valorCab || '';
    }

    if (selRod) {
      const nativos = '<option value="">Nenhum (em branco)</option><option value="institucional">Institucional</option><option value="assinaturas">Bloco de Assinaturas</option><option value="auditoria">Auditoria &amp; Paginação</option>';
      const customs = todos.filter((l) => l.tipo === 'rodape')
        .map((l) => `<option value="custom:${l.id}">★ ${l.nome}</option>`).join('');
      selRod.innerHTML = customs ? `${nativos}<optgroup label="Modelos Personalizados">${customs}</optgroup>` : nativos;
      selRod.value = valorRod || '';
    }
  }

  function lerConfigForm(form) {
    return {
      layout_base: form.querySelector('#lay-base')?.value || 'institucional',
      borda: form.querySelector('#lay-borda')?.value || 'solida',
      texto_extra: form.querySelector('#lay-texto-extra')?.value || '',
      assinaturas: form.querySelector('#lay-assinaturas')?.value || '',
      exibir_logo: Boolean(form.querySelector('#lay-exibir-logo')?.checked),
      exibir_docs: Boolean(form.querySelector('#lay-exibir-docs')?.checked),
      exibir_end: Boolean(form.querySelector('#lay-exibir-end')?.checked),
      exibir_emissao: Boolean(form.querySelector('#lay-exibir-emissao')?.checked)
    };
  }

  function atualizarPreview(modalEl) {
    const form = modalEl.querySelector('#form-lay-personalizado');
    const alvo = modalEl.querySelector('#lay-preview-render');
    if (!form || !alvo) return;
    const tipo = form.querySelector('#lay-tipo')?.value || 'cabecalho';
    const base = form.querySelector('#lay-base')?.value || 'institucional';
    const assWrap = modalEl.querySelector('#lay-assinaturas-wrap');
    if (assWrap) assWrap.style.display = (tipo === 'rodape' && base === 'assinaturas') ? 'block' : 'none';

    const cfg = lerConfigForm(form);
    if (window.PrintLayoutRenderer?.montarHtmlCustom) {
      alvo.innerHTML = window.PrintLayoutRenderer.montarHtmlCustom(tipo, cfg);
    } else {
      alvo.innerHTML = `<div style="padding:10px;border:1px solid #cbd5e1;font-size:12px;"><strong>Preview (${tipo}):</strong> ${cfg.texto_extra || base}</div>`;
    }
  }

  function preencherFormulario(modalEl, item = null) {
    const form = modalEl.querySelector('#form-lay-personalizado');
    const btnDel = modalEl.querySelector('#btn-lay-excluir');
    if (!form) return;
    const c = item?.config || {};
    form.querySelector('#lay-id').value = item?.id || '';
    form.querySelector('#lay-nome').value = item?.nome || '';
    form.querySelector('#lay-tipo').value = item?.tipo || 'cabecalho';
    form.querySelector('#lay-base').value = item?.layout_base || c.layout_base || 'institucional';
    form.querySelector('#lay-borda').value = c.borda || 'solida';
    form.querySelector('#lay-texto-extra').value = c.texto_extra || '';
    form.querySelector('#lay-assinaturas').value = c.assinaturas || 'Secretaria Escolar | Coordenação Pedagógica';
    form.querySelector('#lay-exibir-logo').checked = c.exibir_logo !== false;
    form.querySelector('#lay-exibir-docs').checked = c.exibir_docs !== false;
    form.querySelector('#lay-exibir-end').checked = c.exibir_end !== false;
    form.querySelector('#lay-exibir-emissao').checked = c.exibir_emissao !== false;
    if (btnDel) btnDel.style.display = item?.id ? 'inline-flex' : 'none';
    atualizarPreview(modalEl);
  }

  async function salvarFormulario(form, btnSubmit, modalEl, onAtualizado) {
    const nomeVal = String(form.querySelector('#lay-nome')?.value || '').trim();
    if (!nomeVal) {
      window.Toast?.aviso?.('Nome obrigatório', 'Informe um nome para identificar o modelo.');
      return;
    }

    const payload = {
      acao: 'salvar_layout_impressao',
      id: form.querySelector('#lay-id')?.value || '',
      nome: nomeVal,
      tipo: form.querySelector('#lay-tipo')?.value || 'cabecalho',
      layout_base: form.querySelector('#lay-base')?.value || 'institucional',
      config: lerConfigForm(form),
      ativo: true
    };

    if (btnSubmit) btnSubmit.disabled = true;
    window.LoadingOverlay?.mostrar?.('Salvando modelo de layout...');

    try {
      const resp = await window.erpApiPost(payload);
      window.LoadingOverlay?.ocultar?.();
      if (btnSubmit) btnSubmit.disabled = false;

      if (!resp || resp.success !== true) {
        console.error('[LayoutsImpressao] Resposta inesperada do servidor:', resp);
        window.Toast?.erro?.('Não foi possível salvar', resp?.error || 'Verifique se as rotas foram publicadas em uma Nova Versão no Apps Script.');
        return;
      }

      await carregar(true);
      onAtualizado?.();
      window.DirtyFormGuard?.registrarEstadoLimpo?.(modalEl);
      window.ModalManager.fechar(MODAL_ID);
      window.Toast?.sucesso?.(resp.message || 'Modelo salvo com sucesso!');
    } catch (err) {
      window.LoadingOverlay?.ocultar?.();
      if (btnSubmit) btnSubmit.disabled = false;
      console.error('[LayoutsImpressao] Erro de requisição:', err);
      window.Toast?.erro?.('Erro de conexão', err?.message || 'Falha ao salvar o modelo.');
    }
  }

  async function abrir(onAtualizado = null) {
    if (!window.PrintLayoutRenderer && window.ScriptLoader) {
      window.ScriptLoader.carregar('../js/PrintLayoutRenderer.js', { versao: '2' }).catch(() => {});
    }

    await window.ModalManager.abrir({
      id: MODAL_ID,
      arquivo: MODAL_ARQUIVO,
      titulo: 'Estúdio Visual de Cabeçalhos e Rodapés',
      tamanho: 'lg',
      onOpen: async (modalEl) => {
        const sel = modalEl.querySelector('#lay-select-existente');
        const form = modalEl.querySelector('#form-lay-personalizado');
        const btnSalvar = modalEl.querySelector('#btn-lay-salvar');
        const repopularSelect = (selId = '') => {
          if (!sel) return;
          sel.innerHTML = '<option value="">+ Criar Novo Modelo Personalizado...</option>' +
            listaLayouts.map((l) => `<option value="${l.id}">[${l.tipo === 'rodape' ? 'Rodapé' : 'Cabeçalho'}] ${l.nome}</option>`).join('');
          sel.value = selId;
        };

        preencherFormulario(modalEl, null);
        sel?.addEventListener('change', () => preencherFormulario(modalEl, listaLayouts.find((l) => l.id === sel.value) || null));
        modalEl.querySelector('#btn-lay-novo')?.addEventListener('click', () => { if (sel) sel.value = ''; preencherFormulario(modalEl, null); });
        modalEl.querySelector('#btn-lay-excluir')?.addEventListener('click', async () => {
          const id = modalEl.querySelector('#lay-id')?.value;
          if (!id) return;
          const resp = await window.erpApiPost({ acao: 'excluir_layout_impressao', id });
          if (resp?.success) {
            await carregar(true);
            repopularSelect('');
            preencherFormulario(modalEl, null);
            onAtualizado?.();
            window.Toast?.sucesso?.('Modelo excluído!');
          }
        });

        form?.addEventListener('input', () => atualizarPreview(modalEl));
        form?.addEventListener('change', () => atualizarPreview(modalEl));
        form?.addEventListener('submit', (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          salvarFormulario(form, btnSalvar, modalEl, onAtualizado);
        });

        await carregar(true);
        repopularSelect();
      }
    });
  }

  return { abrir, carregar, obterCache, preencherSelectsImpressao };
})();
