/**
 * js/ConfigLixeiraTab.js
 * Controlador da aba Lixeira / Quarentena em sistema-config.html
 * Alinhado aos padrões de ConfigRelatoriosTab.js
 */
window.ConfigLixeiraTab = window.ConfigLixeiraTab || (() => {
  let paginaAtual = 1;
  let totalPaginas = 1;
  let totalRegistros = 0;
  let listaAtual = [];
  const itensPorPagina = 15;
  let debounceTimer = null;
  let jaCarregouNestaSessao = false;

  const CACHE_KEY = 'erp_lixeira_cache';

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatarDataHora(iso) {
    if (!iso) return '-';
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return String(iso);
    return dt.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  async function init() {
    vincularEventos();
    await carregar(1, false);
  }

  function vincularEventos() {
    const inputBusca = document.getElementById('lixeira-busca');
    const selEntidade = document.getElementById('lixeira-filtro-entidade');
    const selStatus = document.getElementById('lixeira-filtro-status');
    const btnAtualizar = document.getElementById('btn-lixeira-atualizar');
    const btnAnt = document.getElementById('btn-lixeira-ant');
    const btnProx = document.getElementById('btn-lixeira-prox');

    if (inputBusca && !inputBusca.dataset.bound) {
      inputBusca.dataset.bound = 'true';
      inputBusca.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => carregar(1, true), 350);
      });
    }

    [selEntidade, selStatus].forEach((el) => {
      if (el && !el.dataset.bound) {
        el.dataset.bound = 'true';
        el.addEventListener('change', () => carregar(1, true));
      }
    });

    if (btnAtualizar && !btnAtualizar.dataset.bound) {
      btnAtualizar.dataset.bound = 'true';
      btnAtualizar.addEventListener('click', () => atualizarComBotao(btnAtualizar));
    }

    if (btnAnt && !btnAnt.dataset.bound) {
      btnAnt.dataset.bound = 'true';
      btnAnt.addEventListener('click', () => {
        if (paginaAtual > 1) carregar(paginaAtual - 1, true);
      });
    }

    if (btnProx && !btnProx.dataset.bound) {
      btnProx.dataset.bound = 'true';
      btnProx.addEventListener('click', () => {
        if (paginaAtual < totalPaginas) carregar(paginaAtual + 1, true);
      });
    }
  }

  async function atualizarComBotao(btn) {
    const botaoEl = btn || document.getElementById('btn-lixeira-atualizar');

    if (typeof ButtonManager !== 'undefined' && typeof ButtonManager.executar === 'function') {
      await ButtonManager.executar(
        botaoEl,
        async () => {
          await carregar(paginaAtual, true, true);
        },
        'Atualizando...'
      );
      return;
    }

    if (typeof ButtonManager !== 'undefined' && typeof ButtonManager.setLoading === 'function') {
      ButtonManager.setLoading(botaoEl, 'Atualizando...');
      try {
        await carregar(paginaAtual, true, true);
      } finally {
        if (typeof ButtonManager.reset === 'function') ButtonManager.reset(botaoEl);
      }
      return;
    }

    if (botaoEl) botaoEl.disabled = true;
    try {
      await carregar(paginaAtual, true, true);
    } finally {
      if (botaoEl) botaoEl.disabled = false;
    }
  }

  /**
   * Carrega os registros da lixeira usando cache no primeiro acesso ou busca na API
   * @param {number} pagina
   * @param {boolean} forcarAtualizacao - true ao filtrar, paginar, restaurar, excluir ou clicar em Atualizar
   * @param {boolean} exibirToast - true quando disparado manualmente pelo botão Atualizar
   */
  async function carregar(pagina = 1, forcarAtualizacao = false, exibirToast = false) {
    const tbody = document.getElementById('tbody-lixeira');
    if (!tbody) return;

    paginaAtual = pagina;

    const busca = document.getElementById('lixeira-busca')?.value || '';
    const entidade = document.getElementById('lixeira-filtro-entidade')?.value || '';
    const status = document.getElementById('lixeira-filtro-status')?.value || 'quarentena';
    const isConsultaPadrao = paginaAtual === 1 && !busca && !entidade && status === 'quarentena';

    // 1. Se não for atualização forçada e for a visão padrão, tenta usar cache em memória ou sessionStorage
    if (!forcarAtualizacao && isConsultaPadrao) {
      if (jaCarregouNestaSessao && listaAtual.length > 0) {
        renderizarTabela(listaAtual);
        atualizarPaginacao(totalRegistros);
        return;
      }

      try {
        const cacheSessao = sessionStorage.getItem(CACHE_KEY);
        if (cacheSessao) {
          const parsed = JSON.parse(cacheSessao);
          if (parsed && Array.isArray(parsed.data)) {
            listaAtual = parsed.data;
            totalPaginas = parsed.totalPaginas || 1;
            totalRegistros = parsed.total || listaAtual.length;
            jaCarregouNestaSessao = true;
            renderizarTabela(listaAtual);
            atualizarPaginacao(totalRegistros);
            return;
          }
        }
      } catch (e) {
        // Segue para busca na API se o cache estiver inválido
      }
    }

    // 2. Renderiza Skeleton padrão antes da requisição
    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('tbody-lixeira', 5, ['badge', 'text', 'text', 'short', 'short', 'badge', 'actions']);
    }

    try {
      const res = await erpApiGet({
        recurso: 'lixeira_listar',
        pagina: paginaAtual,
        itensPorPagina,
        busca,
        entidade,
        status
      });

      if (!res || !res.success) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#ef4444; padding:24px;">${escapeHTML(res?.error || 'Erro ao carregar registros da lixeira.')}</td></tr>`;
        return;
      }

      listaAtual = Array.isArray(res.data) ? res.data : [];
      totalPaginas = res.totalPaginas || 1;
      totalRegistros = res.total || 0;
      jaCarregouNestaSessao = true;

      if (isConsultaPadrao) {
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({
            data: listaAtual,
            totalPaginas,
            total: totalRegistros
          }));
        } catch (e) {}
      }

      renderizarTabela(listaAtual);
      atualizarPaginacao(totalRegistros);

      if (exibirToast && typeof Toast !== 'undefined') {
        Toast.sucesso('Atualizado', 'Registros da quarentena sincronizados com a planilha.');
      }
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:#ef4444; padding:24px;">Falha de comunicação com o servidor.</td></tr>';
    }
  }
  function renderizarTabela(lista) {
    const tbody = document.getElementById('tbody-lixeira');
    if (!tbody) return;

    if (!lista.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align:center; padding: 28px; color: var(--erp-muted);">
            Nenhum registro encontrado na lixeira com os filtros atuais.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = lista.map((item) => {
      const isQuarentena = String(item.status).toLowerCase() === 'quarentena';
      const badgeClass = isQuarentena ? 'inativo' : 'ativo';
      const badgeLabel = isQuarentena ? 'Em Quarentena' : 'Restaurado';

      const botoesAcao = isQuarentena
        ? `
          <button
            type="button"
            class="erp-btn sm edit"
            onclick="ConfigLixeiraTab.confirmarRestauracao('${escapeHTML(item.id)}', '${escapeHTML(item.resumo_identificacao)}')"
          >
            ♻️ Restaurar
          </button>
          <button
            type="button"
            class="erp-btn sm danger"
            title="Excluir definitivamente"
            onclick="ConfigLixeiraTab.confirmarExclusaoDefinitiva('${escapeHTML(item.id)}', '${escapeHTML(item.resumo_identificacao)}')"
          >
            Excluir
          </button>
        `
        : `<span style="font-size: 0.78rem; color: var(--erp-muted);">Por ${escapeHTML(item.restaurado_por || '-')}</span>`;

      return `
        <tr>
          <td><strong>${escapeHTML(item.entidade)}</strong></td>
          <td>
            <div style="font-weight: 600;">${escapeHTML(item.resumo_identificacao)}</div>
            <small style="color: var(--erp-muted); font-family: monospace;">ID Origem: ${escapeHTML(item.registro_id || '-')}</small>
          </td>
          <td style="max-width: 220px; font-size: 0.85rem;">${escapeHTML(item.motivo || '-')}</td>
          <td style="font-size: 0.85rem;">${escapeHTML(item.excluido_por || '-')}</td>
          <td style="font-size: 0.82rem; white-space: nowrap;">${formatarDataHora(item.excluido_em)}</td>
          <td><span class="erp-badge ${badgeClass}">${badgeLabel}</span></td>
          <td style="text-align: right; white-space: nowrap;">${botoesAcao}</td>
        </tr>
      `;
    }).join('');
  }

  function atualizarPaginacao(total) {
    const info = document.getElementById('lixeira-info-paginacao');
    const btnAnt = document.getElementById('btn-lixeira-ant');
    const btnProx = document.getElementById('btn-lixeira-prox');

    if (info) {
      info.textContent = `Página ${paginaAtual} de ${totalPaginas} (${total} registro${total === 1 ? '' : 's'})`;
    }
    if (btnAnt) btnAnt.disabled = paginaAtual <= 1;
    if (btnProx) btnProx.disabled = paginaAtual >= totalPaginas;
  }

  function invalidarCache() {
    jaCarregouNestaSessao = false;
    try {
      sessionStorage.removeItem(CACHE_KEY);
    } catch (e) {}
  }

  async function confirmarRestauracao(id, resumo) {
    const confirmou = typeof ModalAlert !== 'undefined'
      ? await ModalAlert.confirmar(
          'Restaurar Registro',
          `Deseja restaurar "${resumo}" de volta para o sistema ativo?`,
          'Sim, restaurar',
          'Cancelar'
        )
      : confirm(`Deseja restaurar "${resumo}"?`);

    if (!confirmou) return;

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Restaurando registro...');

    try {
      const res = await erpApiPost({
        acao: 'lixeira_restaurar',
        id
      });

      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Restaurado', res.message || 'Registro restaurado com sucesso.');
        invalidarCache();
        await carregar(paginaAtual, true);
      } else if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro ao Restaurar', res?.error || 'Não foi possível restaurar o registro.');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      }
    }
  }

  async function confirmarExclusaoDefinitiva(id, resumo) {
    const confirmou = typeof ModalAlert !== 'undefined'
      ? await ModalAlert.confirmar(
          'Exclusão Definitiva',
          `Esta ação apagará "${resumo}" permanentemente e não poderá ser desfeita. Continuar?`,
          'Sim, apagar',
          'Cancelar'
        )
      : confirm(`Apagar "${resumo}" permanentemente?`);

    if (!confirmou) return;

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Removendo definitivamente...');

    try {
      const res = await erpApiPost({
        acao: 'lixeira_excluir_definitivo',
        id
      });

      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Removido', res.message || 'Registro apagado permanentemente.');
        invalidarCache();
        await carregar(paginaAtual, true);
      } else if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro ao Excluir', res?.error || 'Falha ao remover registro.');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      }
    }
  }

  return {
    init,
    carregar,
    atualizarComBotao,
    confirmarRestauracao,
    confirmarExclusaoDefinitiva,
    invalidarCache
  };
})();
