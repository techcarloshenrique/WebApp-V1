const LogsPage = (() => {
  let logsPaginaAtual = [];
  let paginaAtual = 1;
  let itensPorPagina = 10;
  let totalRegistros = 0;
  let totalPaginas = 1;
    // Armazena em memória as páginas já buscadas nesta consulta
  let cachePaginas = {};

  function init() {
    paginaAtual = 1;
    cachePaginas = {};
    const select = document.getElementById('log-itens-pagina');
    if (select) itensPorPagina = Number(select.value || 10);
     // Vincula os botões de paginação diretamente pelo ID
    // Vincula todos os botões de paginação
    const btnFirst = document.getElementById('log-btn-first');
    const btnPrev = document.getElementById('log-btn-prev');
    const btnNext = document.getElementById('log-btn-next');
    const btnLast = document.getElementById('log-btn-last');

    if (btnFirst) btnFirst.onclick = () => primeiraPagina();
    if (btnPrev) btnPrev.onclick = () => mudarPagina(paginaAtual - 1);
    if (btnNext) btnNext.onclick = () => mudarPagina(paginaAtual + 1);
    if (btnLast) btnLast.onclick = () => ultimaPagina();
    carregarLista(true);
  }

  async function carregarLista(forcarAtualizacao = false) {

    if (forcarAtualizacao) {
      cachePaginas = {};
    }

    // 1. Verifica se a página solicitada já está salva no cache
    if (!forcarAtualizacao && cachePaginas[paginaAtual]) {
      const dadosEmCache = cachePaginas[paginaAtual];
      logsPaginaAtual = dadosEmCache.data;
      totalRegistros = dadosEmCache.total;
      totalPaginas = dadosEmCache.totalPaginas;
      renderizarTabela();
      return; // Sai da função sem fazer requisição ao servidor
    }

    if (typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Carregando logs de acesso...');
    }

    TableSkeleton.render('log-tbody', itensPorPagina, ['text', 'short', 'text', 'badge', 'text']);

    const busca = (document.getElementById('log-filtro-busca')?.value || '').trim();
    const status = (document.getElementById('log-filtro-status')?.value || '').trim();
    const dataFiltro = (document.getElementById('log-filtro-data')?.value || '').trim();

    try {
      const res = await erpApiGet({
        recurso: 'logs',
        pagina: paginaAtual,
        itensPorPagina: itensPorPagina,
        busca: busca,
        status: status,
        data: dataFiltro
      });

      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res.success) {
        if (!res.authError) {
          await ModalAlert.erro('Erro ao Listar', res.error || 'Falha ao carregar logs.');
        }
        return;
      }

      logsPaginaAtual = res.data || [];
      totalRegistros = res.total ?? logsPaginaAtual.length;
      paginaAtual = res.paginaAtual || 1;
      totalPaginas = res.totalPaginas || 1;

      // Salva o resultado desta página no cache
      cachePaginas[paginaAtual] = {
        data: logsPaginaAtual,
        total: totalRegistros,
        totalPaginas: totalPaginas
      };

      renderizarTabela();

    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      await ModalAlert.erro('Erro de Conexão', 'Não foi possível buscar os logs.');
    }
  }

  function aplicarFiltros() {
    paginaAtual = 1;
    carregarLista(true);
  }

  function limparFiltros() {
    const buscaEl = document.getElementById('log-filtro-busca');
    const statusEl = document.getElementById('log-filtro-status');
    const dataEl = document.getElementById('log-filtro-data');

    if (buscaEl) buscaEl.value = '';
    if (statusEl) statusEl.value = '';
    if (dataEl) dataEl.value = '';

    paginaAtual = 1;
    carregarLista(true);
  }

  function alterarTamanhoPagina() {
    const select = document.getElementById('log-itens-pagina');
    itensPorPagina = Number(select?.value || 10);
    paginaAtual = 1;
    carregarLista(true);
  }

  function mudarPagina(novaPagina) {
    const destino = Number(novaPagina);
    if (isNaN(destino) || destino < 1 || destino > totalPaginas || destino === paginaAtual) {
      return;
    }
    paginaAtual = destino;
    carregarLista(false); // Usa o cache se já tiver carregado essa página
  }

  function primeiraPagina() {
    mudarPagina(1);
  }

  function ultimaPagina() {
    mudarPagina(totalPaginas);
  }

  function obterClasseBadge(status) {
    const st = String(status).toUpperCase();
    if (st === 'SUCESSO') return 'ativo';
    if (['NEGADO', 'ERRO', 'FALHA'].includes(st)) return 'inativo';
    return '';
  }

  function renderizarTabela() {
    const tbody = document.getElementById('log-tbody');
    const infoEl = document.getElementById('log-paginacao-info');
    const pageLabel = document.getElementById('log-pagina-atual');
    const btnFirst = document.getElementById('log-btn-first');
    const btnPrev = document.getElementById('log-btn-prev');
    const btnNext = document.getElementById('log-btn-next');
    const btnLast = document.getElementById('log-btn-last');

    if (!tbody) return;

    if (!logsPaginaAtual.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--erp-muted);">Nenhum log encontrado.</td></tr>';
    } else {
      tbody.innerHTML = logsPaginaAtual.map((l) => `
        <tr>
          <td style="white-space:nowrap;">${obterDataHora(l)}</td>
          <td><strong>${l.usuario}</strong></td>
          <td>${l.acao}</td>
          <td><span class="erp-badge ${obterClasseBadge(l.status)}">${l.status}</span></td>
          <td>${l.detalhes || '-'}</td>
        </tr>
      `).join('');
    }

    if (infoEl) {
      const inicio = (paginaAtual - 1) * itensPorPagina;
      const exibindoDe = totalRegistros === 0 ? 0 : inicio + 1;
      const exibindoAte = Math.min(inicio + logsPaginaAtual.length, totalRegistros);
      infoEl.textContent = `Exibindo ${exibindoDe}–${exibindoAte} de ${totalRegistros} registros`;
    }

    if (pageLabel) pageLabel.textContent = `Página ${paginaAtual} de ${totalPaginas}`;
    if (btnPrev) btnPrev.disabled = paginaAtual <= 1;
    if (btnNext) btnNext.disabled = paginaAtual >= totalPaginas;
  }

  function obterDataHora(item) {
    const valoresColunas = Object.values(item);
    const valorBruto =
      item.data_hora ||
      item['Data/Hora'] ||
      item['DATA / HORA'] ||
      item.dataHora ||
      item.data ||
      valoresColunas.at(1) ||
      '';

    if (!valorBruto) return '-';

    const str = String(valorBruto).trim();

    if (str.includes('T') && !isNaN(Date.parse(str))) {
      const dt = new Date(str);
      return dt.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    }

    const partes = str.split(' ');
    if (partes.length === 2 && partes.at(0).includes('-')) {
      const [ano, mes, dia] = partes.at(0).split('-');
      return `${dia}/${mes}/${ano} ${partes.at(1)}`;
    }

    return str;
  }

  return {
    init,
    carregarLista: () => carregarLista(true), // Garante que o botão "↻ Atualizar Logs" busque dados novos no servidor
    aplicarFiltros,
    limparFiltros,
    alterarTamanhoPagina,
    alterarItensPorPagina: alterarTamanhoPagina,
    mudarPagina,
    primeiraPagina,
    ultimaPagina
  };
})();
