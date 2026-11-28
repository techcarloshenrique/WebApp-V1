const dashboardPage = (() => {
  let todosAlunos = [];
  let todasOcorrencias = [];

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

    let intervaloSync = null;

  async function init(forcar = false) {
    if (!document.getElementById('dashboard-container')) return;

    // Se já houver dados em memória, mostra imediatamente e atualiza em segundo plano
    const temCache = todosAlunos.length > 0 || todasOcorrencias.length > 0;
    if (temCache) {
      atualizarVisao();
    }

    await buscarDadosSilenciosamente(!temCache || forcar, forcar);

    // Inicia sincronização automática a cada 30 segundos enquanto o dashboard estiver aberto
    if (intervaloSync) clearInterval(intervaloSync);
    intervaloSync = setInterval(() => {
      if (!document.getElementById('dashboard-container')) {
        clearInterval(intervaloSync);
        intervaloSync = null;
        return;
      }
      if (!document.hidden) {
        buscarDadosSilenciosamente(false);
      }
    }, 30000);
  }

  async function buscarDadosSilenciosamente(mostrarLoading = false, recarregarAlunos = false) {
    // 1. O Skeleton da tabela aparece SEMPRE (inclusive na sincronização silenciosa)
    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('dash-ultimas-tbody', 6, ['short', 'text', 'text', 'short', 'badge', 'badge']);
    }

    // 2. O LoadingOverlay aparece APENAS no F5 ou clique manual em Atualizar
    if (mostrarLoading && typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Atualizando indicadores...');
    }

    try {
      const precisaAlunos = recarregarAlunos || todosAlunos.length === 0;

      const requisicoes = [
        erpApiGet({ recurso: 'ocorrencias', pagina: 1, itensPorPagina: 5000 })
      ];

      if (precisaAlunos) {
        requisicoes.push(erpApiGet({ recurso: 'alunos', pagina: 1, itensPorPagina: 5000 }));
      }

      const resultados = await Promise.all(requisicoes);
      const resOcc = resultados.at(0);
      const resAlunos = precisaAlunos ? resultados.at(1) : null;

      if (resOcc && resOcc.success) {
        todasOcorrencias = resOcc.data || [];
      }
      if (resAlunos && resAlunos.success) {
        todosAlunos = resAlunos.data || [];
      }

      if (document.getElementById('dashboard-container')) {
        atualizarVisao();
      }
    } catch (err) {
      if (mostrarLoading && typeof Toast !== 'undefined') {
        Toast.erro('Erro', 'Falha ao carregar dados do dashboard.');
      }
    } finally {
      if (mostrarLoading && typeof LoadingOverlay !== 'undefined') {
        LoadingOverlay.ocultar();
      }
    }
  }

  function atualizarVisao() {
    const turnoFiltro = (document.getElementById('dash-filtro-turno')?.value || '').trim().toLowerCase();

    const alunosFiltrados = turnoFiltro
      ? todosAlunos.filter(a => String(a.turno || '').trim().toLowerCase() === turnoFiltro)
      : todosAlunos;

    const occFiltradas = turnoFiltro
      ? todasOcorrencias.filter(o => String(o.turno || '').trim().toLowerCase() === turnoFiltro)
      : todasOcorrencias;

    renderizarKPIs(alunosFiltrados, occFiltradas);
    renderizarGraficoGravidade(occFiltradas);
    renderizarGraficoTipo(occFiltradas);
    renderizarGraficoTurno(todasOcorrencias, turnoFiltro);
    renderizarGraficoTurmas(occFiltradas);
    renderizarUltimasOcorrencias(occFiltradas);
  }

  function renderizarKPIs(alunos, ocorrencias) {
    const ativos = alunos.filter(a => String(a.status || '').toLowerCase() === 'ativo').length;
    const totalOcc = ocorrencias.length;
    const abertas = ocorrencias.filter(o => String(o.status || '').toLowerCase() !== 'resolvida').length;
    const resolvidas = totalOcc - abertas;
    const graves = ocorrencias.filter(o => String(o.gravidade || '').toLowerCase() === 'grave').length;
    const positivas = ocorrencias.filter(o => String(o.gravidade || '').toLowerCase() === 'positiva').length;
    const taxa = totalOcc > 0 ? Math.round((resolvidas / totalOcc) * 100) : 100;

    document.getElementById('kpi-alunos-ativos').textContent = ativos;
    document.getElementById('kpi-alunos-total').textContent = `de ${alunos.length} cadastrados`;
    document.getElementById('kpi-occ-total').textContent = totalOcc;
    document.getElementById('kpi-occ-abertas').textContent = abertas;
    document.getElementById('kpi-occ-graves').textContent = `${graves} grave(s)`;
    document.getElementById('kpi-occ-taxa').textContent = `${taxa}%`;
    document.getElementById('kpi-occ-positivas').textContent = `${positivas} mérito(s)`;
  }

  function montarBarras(containerId, itens, totalBase) {
    const el = document.getElementById(containerId);
    if (!el) return;

    if (!itens.length || totalBase === 0) {
      el.innerHTML = '<p style="color:var(--erp-muted); font-size:0.88rem; margin:8px 0;">Sem registros para exibir.</p>';
      return;
    }

    el.innerHTML = itens.map(item => {
      const pct = Math.round((item.valor / totalBase) * 100);
      return `
        <div>
          <div style="display:flex; justify-content:space-between; font-size:0.85rem; margin-bottom:4px;">
            <span style="font-weight:600; color:var(--erp-text);">${escapeHTML(item.label)}</span>
            <span style="color:var(--erp-muted);"><strong>${item.valor}</strong> (${pct}%)</span>
          </div>
          <div style="width:100%; height:10px; background:var(--erp-control-bg); border-radius:99px; overflow:hidden; border:1px solid var(--erp-border);">
            <div style="width:${pct}%; height:100%; background:${item.cor}; border-radius:99px; transition:width 0.4s ease;"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderizarGraficoGravidade(ocorrencias) {
    const grupos = [
      { label: 'Leve', chave: 'leve', cor: '#f59e0b', valor: 0 },
      { label: 'Média', chave: 'média', cor: '#f97316', valor: 0 },
      { label: 'Grave', chave: 'grave', cor: '#ef4444', valor: 0 },
      { label: 'Positiva / Mérito', chave: 'positiva', cor: '#10b981', valor: 0 }
    ];

    ocorrencias.forEach(o => {
      const g = String(o.gravidade || '').trim().toLowerCase();
      if (g === 'leve') grupos.at(0).valor++;
      else if (g === 'média' || g === 'media') grupos.at(1).valor++;
      else if (g === 'grave') grupos.at(2).valor++;
      else if (g === 'positiva') grupos.at(3).valor++;
    });

    montarBarras('chart-gravidade', grupos, ocorrencias.length);
  }

  function renderizarGraficoTipo(ocorrencias) {
    const mapa = new Map();
    const cores = ['#2563eb', '#7c3aed', '#0891b2', '#d97706', '#dc2626', '#059669'];

    ocorrencias.forEach(o => {
      const tipo = String(o.tipo || 'Outros').trim();
      mapa.set(tipo, (mapa.get(tipo) || 0) + 1);
    });

    const listaOrdenada = Array.from(mapa.entries())
      .sort((a, b) => b.at(1) - a.at(1))
      .map(([label, valor], idx) => ({
        label,
        valor,
        cor: cores.at(idx % cores.length)
      }));

    montarBarras('chart-tipo', listaOrdenada, ocorrencias.length);
  }

  function renderizarGraficoTurno(todasOcc, turnoSelecionado) {
    const turnos = [
      { label: 'Manhã', cor: '#3b82f6', valor: 0 },
      { label: 'Tarde', cor: '#f59e0b', valor: 0 },
      { label: 'Noite', cor: '#6366f1', valor: 0 },
      { label: 'Integral', cor: '#10b981', valor: 0 }
    ];

    todasOcc.forEach(o => {
      const t = String(o.turno || '').trim().toLowerCase();
      const encontrado = turnos.find(item => item.label.toLowerCase() === t);
      if (encontrado) encontrado.valor++;
    });

    const itensVisiveis = turnoSelecionado
      ? turnos.filter(item => item.label.toLowerCase() === turnoSelecionado)
      : turnos;

    montarBarras('chart-turno', itensVisiveis, todasOcc.length);
  }

    function renderizarGraficoTurmas(ocorrencias) {
    const mapa = new Map();
    const cores = ['#ef4444', '#f97316', '#f59e0b', '#2563eb', '#6366f1', '#0891b2'];

    ocorrencias.forEach(o => {
      const serie = String(o.serie || '').trim();
      const turma = String(o.turma || '').trim();
      const chave = [serie, turma ? `Turma ${turma}` : ''].filter(Boolean).join(' • ') || 'Sem turma definida';

      mapa.set(chave, (mapa.get(chave) || 0) + 1);
    });

    const topTurmas = Array.from(mapa.entries())
      .sort((a, b) => b.at(1) - a.at(1))
      .slice(0, 6)
      .map(([label, valor], idx) => ({
        label,
        valor,
        cor: cores.at(idx % cores.length)
      }));

    montarBarras('chart-turmas', topTurmas, ocorrencias.length);
  }


  function renderizarUltimasOcorrencias(ocorrencias) {
    const tbody = document.getElementById('dash-ultimas-tbody');
    if (!tbody) return;

    const ordenadas = [...ocorrencias].sort((a, b) => {
      const dataA = String(a.data_ocorrencia || '').split('T').at(0);
      const dataB = String(b.data_ocorrencia || '').split('T').at(0);

      if (dataB !== dataA) {
        return dataB.localeCompare(dataA);
      }
      // Desempate para ocorrências do mesmo dia: usa data_cadastro ou ID mais recente
      const cadA = String(a.data_cadastro || a.id || '');
      const cadB = String(b.data_cadastro || b.id || '');
      return cadB.localeCompare(cadA);
    });

    const recentes = ordenadas.slice(0, 6);
    if (!recentes.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--erp-muted); padding:20px;">Nenhuma ocorrência registrada.</td></tr>';
      return;
    }

    tbody.innerHTML = recentes.map(o => {
      const [ano, mes, dia] = String(o.data_ocorrencia || '').split('T').at(0).split('-');
      const dataBR = (ano && mes && dia) ? `${dia}/${mes}/${ano}` : (o.data_ocorrencia || '-');
      const turmaTurno = [o.serie, o.turma, o.turno].filter(Boolean).join(' • ') || '-';
      const isResolvida = String(o.status || '').toLowerCase() === 'resolvida';

      return `
        <tr>
          <td style="white-space:nowrap;">${dataBR}</td>
          <td><strong>${escapeHTML(o.aluno_nome || '-')}</strong></td>
          <td>${escapeHTML(turmaTurno)}</td>
          <td>${escapeHTML(o.tipo || '-')}</td>
          <td>${escapeHTML(o.gravidade || '-')}</td>
          <td><span class="erp-badge ${isResolvida ? 'ativo' : 'inativo'}">${escapeHTML(o.status || '-')}</span></td>
        </tr>
      `;
    }).join('');
  }


  return { init, atualizarVisao };
})();
