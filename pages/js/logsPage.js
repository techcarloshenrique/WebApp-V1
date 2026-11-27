const LogsPage = (() => {
  let todosLogs = [];
  let logsFiltrados = [];
  let paginaAtual = 1;
  let itensPorPagina = 15;

  function init() {
    paginaAtual = 1;
    carregarLista();
  }

  async function carregarLista() {
    if (typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Carregando logs de acesso...');
    }

    TableSkeleton.render('log-tbody', 5, ['text', 'short', 'text', 'badge', 'text']);

    try {
      const res = await erpApiGet({ recurso: 'logs' });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res.success) {
        if (!res.authError) {
          await ModalAlert.erro('Erro ao Listar', res.error || 'Falha ao carregar logs.');
        }
        return;
      }

      todosLogs = [...(res.data || [])].reverse();
      aplicarFiltros();
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      await ModalAlert.erro('Erro de Conexão', 'Não foi possível buscar os logs.');
    }
  }

  function aplicarFiltros() {
    const busca = (document.getElementById('log-filtro-busca')?.value || '').toLowerCase().trim();
    const status = (document.getElementById('log-filtro-status')?.value || '').toUpperCase();
    const dataFiltro = document.getElementById('log-filtro-data')?.value || '';

    logsFiltrados = todosLogs.filter((item) => {
      const matchTexto =
        String(item.usuario).toLowerCase().includes(busca) ||
        String(item.acao).toLowerCase().includes(busca) ||
        String(item.detalhes || '').toLowerCase().includes(busca);

      const matchStatus = !status || String(item.status).toUpperCase() === status;
      const dataRegistro = String(item.data_hora || item['Data/Hora'] || item.dataHora || item.data || '');
      const matchData = !dataFiltro || dataRegistro.startsWith(dataFiltro);

      return matchTexto && matchStatus && matchData;
    });

    paginaAtual = 1;
    renderizarTabela();
  }

  function limparFiltros() {
    const buscaEl = document.getElementById('log-filtro-busca');
    const statusEl = document.getElementById('log-filtro-status');
    const dataEl = document.getElementById('log-filtro-data');

    if (buscaEl) buscaEl.value = '';
    if (statusEl) statusEl.value = '';
    if (dataEl) dataEl.value = '';

    aplicarFiltros();
  }

  function alterarTamanhoPagina() {
    const select = document.getElementById('log-itens-pagina');
    itensPorPagina = Number(select?.value || 15);
    paginaAtual = 1;
    renderizarTabela();
  }

  function mudarPagina(novaPagina) {
    const totalPaginas = Math.max(1, Math.ceil(logsFiltrados.length / itensPorPagina));
    if (novaPagina < 1 || novaPagina > totalPaginas) return;
    paginaAtual = novaPagina;
    renderizarTabela();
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
    const btnPrev = document.getElementById('log-btn-prev');
    const btnNext = document.getElementById('log-btn-next');

    if (!tbody) return;

    const total = logsFiltrados.length;
    const totalPaginas = Math.max(1, Math.ceil(total / itensPorPagina));
    if (paginaAtual > totalPaginas) paginaAtual = totalPaginas;

    const inicio = (paginaAtual - 1) * itensPorPagina;
    const fim = inicio + itensPorPagina;
    const fatia = logsFiltrados.slice(inicio, fim);

    if (!fatia.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color:var(--erp-muted);">Nenhum log encontrado.</td></tr>';
    } else {
      tbody.innerHTML = fatia.map((l) => `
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
      const exibindoDe = total === 0 ? 0 : inicio + 1;
      const exibindoAte = Math.min(fim, total);
      infoEl.textContent = `Exibindo ${exibindoDe}–${exibindoAte} de ${total} registros`;
    }

    if (pageLabel) pageLabel.textContent = `Página ${paginaAtual} de ${totalPaginas}`;
    if (btnPrev) btnPrev.disabled = paginaAtual <= 1;
    if (btnNext) btnNext.disabled = paginaAtual >= totalPaginas;
  }
  
    function obterDataHora(item) {
    // Tenta pelos nomes conhecidos ou pega diretamente a Coluna A (índice 1, logo após _row)
    const valoresColunas = Object.values(item);
    const valorBruto =
      item.data_hora ||
      item['Data/Hora'] ||
      item['DATA / HORA'] ||
      item.dataHora ||
      item.data ||
      valoresColunas.at(1) || // Pega exatamente a primeira coluna da planilha
      '';

    if (!valorBruto) return '-';

    const str = String(valorBruto).trim();

    // 1. Se o Google Sheets retornou como objeto Date ISO (ex: 2026-11-26T19:24:00.000Z)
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

    // 2. Se veio como 'yyyy-MM-dd HH:mm:ss', converte para 'dd/MM/yyyy HH:mm:ss'
    const partes = str.split(' ');
    if (partes.length === 2 && partes.at(0).includes('-')) {
      const [ano, mes, dia] = partes.at(0).split('-');
      return `${dia}/${mes}/${ano} ${partes.at(1)}`;
    }

    return str;
  }


  return {
    init,
    carregarLista,
    aplicarFiltros,
    limparFiltros,
    alterarTamanhoPagina,
    mudarPagina
  };
})();
