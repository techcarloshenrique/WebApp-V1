window.DocumentosEmitidosPage = window.DocumentosEmitidosPage || (() => {
  const CACHE_PREFIX = 'erp_docs_emitidos_srv_';
  const cacheMemoria = {};
  let timerBusca = null;

  // Estado da Paginação
  let paginaAtual = 1;
  let totalPaginas = 1;
  let totalRegistros = 0;

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function obterItensPorPagina() {
    const selectEl = document.getElementById('docs-itens-por-pagina');
    return Number(selectEl?.value) || 20;
  }

  function obterFiltrosAtuais() {
    return {
      busca: String(document.getElementById('docs-filtro-busca')?.value || '').trim(),
      status: String(document.getElementById('docs-filtro-status')?.value || '').trim(),
      itensPorPagina: obterItensPorPagina()
    };
  }

  function gerarChaveCache(pagina, filtros) {
    return `${CACHE_PREFIX}p${pagina}_l${filtros.itensPorPagina}_s${filtros.status}_b${filtros.busca.toLowerCase()}`;
  }

  function limparTodoCache() {
    Object.keys(cacheMemoria).forEach(k => delete cacheMemoria[k]);
    Object.keys(sessionStorage).forEach(k => {
      if (k.startsWith(CACHE_PREFIX)) sessionStorage.removeItem(k);
    });
  }

  async function init() {
    paginaAtual = 1;
    await carregar(false);
  }

  /**
   * Busca a página atual no servidor ou recupera do cache da sessão
   */
  async function carregar(forcarAtualizacao = false) {
    const tbody = document.getElementById('docs-emitidos-tbody');
    if (!tbody) return;

    const filtros = obterFiltrosAtuais();
    const chaveCache = gerarChaveCache(paginaAtual, filtros);

    if (forcarAtualizacao) {
      limparTodoCache();
    } else {
      // 1. Verifica cache em memória
      if (cacheMemoria[chaveCache]) {
        aplicarRespostaPaginada(cacheMemoria[chaveCache]);
        return;
      }

      // 2. Verifica cache no sessionStorage (para sobreviver à troca de abas/rotas)
      try {
        const salvo = sessionStorage.getItem(chaveCache);
        if (salvo) {
          const parsed = JSON.parse(salvo);
          cacheMemoria[chaveCache] = parsed;
          aplicarRespostaPaginada(parsed);
          return;
        }
      } catch (e) {
        // Ignora falha de parse
      }
    }

    // 3. Consulta sob demanda no Google Apps Script
    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('docs-emitidos-tbody', 5, ['short', 'text', 'text', 'short', 'short', 'badge', 'actions']);
    }

    try {
      const res = await erpApiGet({
        recurso: 'documentos_emitidos',
        pagina: paginaAtual,
        itensPorPagina: filtros.itensPorPagina,
        busca: filtros.busca,
        status: filtros.status
      });

      if (!res || !res.success) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#ef4444;">${escapeHTML(res?.error || 'Erro ao carregar registros.')}</td></tr>`;
        atualizarControlesPaginacao(0, 0, 0, 1);
        return;
      }

      cacheMemoria[chaveCache] = res;
      try {
        sessionStorage.setItem(chaveCache, JSON.stringify(res));
      } catch (e) {}

      aplicarRespostaPaginada(res);

      if (forcarAtualizacao && typeof Toast !== 'undefined') {
        Toast.sucesso('Atualizado', 'Registros sincronizados com o servidor.');
      }
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:#ef4444;">Falha de comunicação com o servidor.</td></tr>';
      atualizarControlesPaginacao(0, 0, 0, 1);
    }
  }

  function aplicarRespostaPaginada(res) {
    const lista = Array.isArray(res.data) ? res.data : [];
    paginaAtual = Number(res.pagina) || 1;
    totalPaginas = Number(res.totalPaginas) || 1;
    totalRegistros = Number(res.totalRegistros) || 0;
    const limite = Number(res.itensPorPagina) || obterItensPorPagina();

    renderizarTabela(lista);

    if (totalRegistros === 0) {
      atualizarControlesPaginacao(0, 0, 0, 1);
    } else {
      const de = (paginaAtual - 1) * limite + 1;
      const ate = Math.min(de + lista.length - 1, totalRegistros);
      atualizarControlesPaginacao(de, ate, totalRegistros, totalPaginas);
    }
  }

  function formatarDataEmissaoColuna(valorBruto) {
    const str = String(valorBruto || '').trim();
    if (!str) return '<span>-</span>';

    // Caso venha como Date string longa (ex: "Tue Dec 01 2026 22:17:35 GMT-0300 (Horário Padrão de Brasília)")
    const matchGmt = str.match(/^(.+?)\s+(GMT.*)$/i);
    if (matchGmt) {
      const dataObj = new Date(str);
      const linhaSuperior = !Number.isNaN(dataObj.getTime())
        ? dataObj.toLocaleString('pt-BR')
        : matchGmt[1];

      return `
        <div style="white-space: nowrap; font-weight: 500; color: var(--erp-text);">${escapeHTML(linhaSuperior)}</div>
        <small style="display: block; white-space: nowrap; color: var(--erp-muted); font-size: 0.76rem;">${escapeHTML(matchGmt[2])}</small>
      `;
    }

    // Caso já venha no formato DD/MM/AAAA HH:mm:ss
    const partes = str.split(/\s+/);
    if (partes.length >= 2) {
      return `
        <div style="white-space: nowrap; font-weight: 500; color: var(--erp-text);">${escapeHTML(partes[0])} às ${escapeHTML(partes[1])}</div>
        ${partes.length > 2 ? `<small style="display: block; color: var(--erp-muted); font-size: 0.76rem;">${escapeHTML(partes.slice(2).join(' '))}</small>` : ''}
      `;
    }

    return `<div style="white-space: nowrap;">${escapeHTML(str)}</div>`;
  }

  function renderizarTabela(lista) {
    const tbody = document.getElementById('docs-emitidos-tbody');
    if (!tbody) return;

    if (!lista.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--erp-muted); padding:24px;">Nenhum documento encontrado para o filtro aplicado.</td></tr>';
      return;
    }

    tbody.innerHTML = lista.map((doc) => {
      const isValido = String(doc.status).toUpperCase() === 'VÁLIDO';
      const badgeStatus = isValido
        ? '<span class="erp-badge ativo">VÁLIDO</span>'
        : '<span class="erp-badge inativo">REVOGADO</span>';

      const btnAcao = isValido
        ? `<button type="button" class="erp-btn sm danger" onclick="DocumentosEmitidosPage.solicitarRevogacao('${escapeHTML(doc.codigo)}', '${escapeHTML(doc.tipo_documento)}', '${escapeHTML(doc.titular)}')">🚫 Revogar</button>`
        : `<span class="erp-badge" style="background: rgba(148, 163, 184, 0.16); color: var(--erp-muted); border: 1px solid var(--erp-border); font-weight: 600;">🚫 Invalidado</span>`;

      return `
        <tr>
          <td style="white-space: nowrap;">
            <a href="../public/validacao.html?cod=${encodeURIComponent(doc.codigo)}" target="_blank" title="Conferir no Portal Público" style="font-family: monospace; font-weight: 700; color: var(--erp-primary); text-decoration: none; white-space: nowrap;">
              ${escapeHTML(doc.codigo)}
            </a>
          </td>
          <td style="max-width: 280px;">
            <strong style="display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--erp-text);">
              ${escapeHTML(doc.tipo_documento)}
            </strong>
            ${doc.detalhes ? `
              <small
                title="${escapeHTML(doc.detalhes)}"
                style="display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; text-overflow: ellipsis; color: var(--erp-muted); line-height: 1.35; margin-top: 2px;"
              >
                ${escapeHTML(doc.detalhes)}
              </small>
            ` : ''}
          </td>
          <td style="white-space: nowrap;">
            <div style="font-weight: 600; color: var(--erp-text); white-space: nowrap;">${escapeHTML(doc.titular)}</div>
            ${doc.matricula ? `<small style="display: block; color: var(--erp-muted); white-space: nowrap;">Mat: ${escapeHTML(doc.matricula)}</small>` : ''}
          </td>
          <td style="white-space: nowrap; font-size: 0.85rem;">
            ${formatarDataEmissaoColuna(doc.data_emissao)}
          </td>
          <td style="font-size: 0.85rem; white-space: nowrap;">${escapeHTML(doc.emitido_por || '-')}</td>
          <td style="white-space: nowrap;">${badgeStatus}</td>
          <td style="text-align: right; white-space: nowrap;">${btnAcao}</td>
        </tr>
      `;
    }).join('');
  }


  function atualizarControlesPaginacao(de, ate, total, totPaginas = 1) {
    const infoEl = document.getElementById('docs-paginacao-info');
    const numEl = document.getElementById('docs-paginacao-numeros');
    const btnAnt = document.getElementById('docs-btn-ant');
    const btnProx = document.getElementById('docs-btn-prox');

    if (infoEl) {
      infoEl.textContent = total === 0
        ? 'Nenhum registro encontrado'
        : `Mostrando ${de}–${ate} de ${total} documentos`;
    }

    if (numEl) {
      numEl.textContent = `Página ${paginaAtual} de ${Math.max(1, totPaginas)}`;
    }

    if (btnAnt) btnAnt.disabled = paginaAtual <= 1 || total === 0;
    if (btnProx) btnProx.disabled = paginaAtual >= totPaginas || total === 0;
  }

  async function atualizarComBotao(btn) {
    const botaoEl = btn || document.getElementById('btn-atualizar-docs-emitidos');

    if (typeof ButtonManager !== 'undefined' && typeof ButtonManager.executar === 'function') {
      await ButtonManager.executar(botaoEl, async () => { await carregar(true); }, 'Atualizando...');
      return;
    }

    if (typeof ButtonManager !== 'undefined' && typeof ButtonManager.setLoading === 'function') {
      ButtonManager.setLoading(botaoEl, 'Atualizando...');
      try {
        await carregar(true);
      } finally {
        ButtonManager.reset(botaoEl);
      }
      return;
    }

    if (botaoEl) botaoEl.disabled = true;
    try {
      await carregar(true);
    } finally {
      if (botaoEl) botaoEl.disabled = false;
    }
  }

  function aoDigitarBusca() {
    clearTimeout(timerBusca);
    timerBusca = setTimeout(() => {
      paginaAtual = 1;
      carregar(false);
    }, 450);
  }

  async function aoFiltrar() {
    paginaAtual = 1;
    await carregar(false);
  }

  async function irParaPagina(novaPagina) {
    if (novaPagina < 1 || novaPagina > totalPaginas || novaPagina === paginaAtual) return;
    paginaAtual = novaPagina;
    await carregar(false);
  }

  async function mudarItensPorPagina() {
    paginaAtual = 1;
    await carregar(false);
  }

  function getPaginaAtual() {
    return paginaAtual;
  }

  function validarFormularioRevogacao() {
    const selectVal = String(document.getElementById('rev-select-motivo')?.value || '').trim();
    const customVal = String(document.getElementById('rev-input-motivo-custom')?.value || '').trim();
    const btnConfirmar = document.getElementById('btn-confirmar-revogacao');
    if (!btnConfirmar) return false;

    const valido = selectVal !== '' && (selectVal !== 'OUTRO' || customVal.length > 0);

    btnConfirmar.disabled = !valido;
    btnConfirmar.style.opacity = valido ? '1' : '0.55';
    btnConfirmar.style.cursor = valido ? 'pointer' : 'not-allowed';
    return valido;
  }

  async function solicitarRevogacao(codigo, tipoDoc, titular) {
    const pronto = await garantirModalCarregado();
    if (!pronto) return;

    const modal = document.getElementById('modal-revogar-documento');
    if (!modal) return;

    document.getElementById('rev-input-codigo').value = codigo;
    document.getElementById('rev-doc-codigo').textContent = codigo;
    document.getElementById('rev-doc-tipo').textContent = tipoDoc;
    document.getElementById('rev-doc-titular').textContent = titular;

    const selectMotivo = document.getElementById('rev-select-motivo');
    const wrapCustom = document.getElementById('rev-wrap-motivo-custom');
    const inputCustom = document.getElementById('rev-input-motivo-custom');

    selectMotivo.value = '';
    wrapCustom.style.display = 'none';
    inputCustom.value = '';
    inputCustom.required = false;

    validarFormularioRevogacao();

    modal.style.display = 'flex';
    requestAnimationFrame(() => modal.classList.add('show'));
  }

  function aoMudarMotivoSelect(valor) {
    const wrapCustom = document.getElementById('rev-wrap-motivo-custom');
    const inputCustom = document.getElementById('rev-input-motivo-custom');
    if (!wrapCustom || !inputCustom) return;

    if (valor === 'OUTRO') {
      wrapCustom.style.display = 'block';
      inputCustom.required = true;
      inputCustom.focus();
    } else {
      wrapCustom.style.display = 'none';
      inputCustom.required = false;
      inputCustom.value = '';
    }

    validarFormularioRevogacao();
  }

  async function confirmarRevogacao(event) {
    event.preventDefault();
    if (!validarFormularioRevogacao()) return;

    const codigo = document.getElementById('rev-input-codigo').value.trim();
    const selectVal = document.getElementById('rev-select-motivo').value.trim();
    const customVal = document.getElementById('rev-input-motivo-custom').value.trim();
    const motivoFinal = selectVal === 'OUTRO' ? customVal : selectVal;

    if (!codigo || !motivoFinal) return;

    fecharModalRevogacao();
    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Revogando documento...');

    try {
      const res = await erpApiPost({
        acao: 'revogar_documento',
        codigo: codigo,
        motivo: motivoFinal
      });

      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Documento Revogado', res.message);
        await carregar(true);
      } else {
        await ModalAlert.erro('Erro ao Revogar', res?.error || 'Não foi possível revogar o documento.');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }


  let modalRevogacaoCarregado = false;

  async function garantirModalCarregado() {
    if (modalRevogacaoCarregado && document.getElementById('modal-revogar-documento')) {
      return true;
    }

    // Sempre monta direto no document.body para garantir sobreposição em tela cheia
    let mount = document.getElementById('docs-modal-revogacao-mount');
    if (!mount) {
      mount = document.createElement('div');
      mount.id = 'docs-modal-revogacao-mount';
      document.body.appendChild(mount);
    } else if (mount.parentElement !== document.body) {
      document.body.appendChild(mount);
    }

    try {
      const resp = await fetch('../pages/modals/modal-revogar-documento.html?v=' + Date.now());
      if (!resp.ok) {
        throw new Error('Arquivo modal-revogar-documento.html não encontrado (HTTP ' + resp.status + ').');
      }

      mount.innerHTML = await resp.text();
      modalRevogacaoCarregado = true;
      return true;
    } catch (err) {
      if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro ao Carregar Modal', err.message);
      }
      return false;
    }
  }



  function fecharModalRevogacao() {
    const modal = document.getElementById('modal-revogar-documento');
    if (!modal) return;
    modal.classList.remove('show');
    modal.style.display = 'none';
  }


  // Dispara init() automaticamente sempre que #docs-emitidos-tbody for inserido na tela
  let ultimoTbodyIniciado = null;
  function verificarEIniciar() {
    const tbody = document.getElementById('docs-emitidos-tbody');
    if (tbody && tbody !== ultimoTbodyIniciado) {
      ultimoTbodyIniciado = tbody;
      init();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', verificarEIniciar);
  } else {
    verificarEIniciar();
  }

  const observer = new MutationObserver(() => verificarEIniciar());
  observer.observe(document.documentElement, { childList: true, subtree: true });


  return {
 init,
    carregar,
    atualizarComBotao,
    aoDigitarBusca,
    aoFiltrar,
    irParaPagina,
    mudarItensPorPagina,
    getPaginaAtual,
    solicitarRevogacao,
    fecharModalRevogacao,
    aoMudarMotivoSelect,
    validarFormularioRevogacao,
    confirmarRevogacao
};
})();