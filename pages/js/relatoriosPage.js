const RelatoriosPage = (() => {
  let baseAlunos = [];
  let baseOcorrencias = [];
  let baseFrequencia = [];
  let consolidadoAtual = [];

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function init(forcar = false) {
    if (!document.getElementById('relatorios-container')) return;

    const inputIni = document.getElementById('rel-data-inicio');
    const inputFim = document.getElementById('rel-data-fim');
    if (inputIni && !inputIni.value) {
      const hoje = new Date();
      const trintaDiasAtras = new Date(hoje.getTime() - 30 * 24 * 60 * 60 * 1000);
      inputIni.value = trintaDiasAtras.toISOString().split('T').at(0);
      if (inputFim) inputFim.value = hoje.toISOString().split('T').at(0);
    }

    if (forcar || !baseAlunos.length) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Consolidando dados para o Conselho...');
      try {
        const [resAlunos, resOcc, resFreq] = await Promise.all([
          erpApiGet({ recurso: 'alunos', pagina: 1, itensPorPagina: 5000 }),
          erpApiGet({ recurso: 'ocorrencias', pagina: 1, itensPorPagina: 5000 }),
          erpApiGet({ recurso: 'frequencia' })
        ]);

        if (resAlunos?.success) baseAlunos = (resAlunos.data || []).filter(a => String(a.status || '').toLowerCase() === 'ativo');
        if (resOcc?.success) baseOcorrencias = resOcc.data || [];
        if (resFreq?.success) baseFrequencia = resFreq.data || [];
      } catch (err) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', 'Falha ao carregar dados dos relatórios.');
      } finally {
        if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      }
    }

    popularFiltros();
    gerarRelatorio();
  }

  function popularFiltros() {
    const selSerie = document.getElementById('rel-serie');
    if (!selSerie) return;
    const valorAtual = selSerie.value;
    const series = Array.from(new Set(baseAlunos.map(a => String(a.serie || '').trim()).filter(Boolean))).sort();
    selSerie.innerHTML = '<option value="">Todas as séries</option>' +
      series.map(s => `<option value="${escapeHTML(s)}">${escapeHTML(s)}</option>`).join('');
    if (valorAtual) selSerie.value = valorAtual;
    atualizarTurmas(false);
  }

  function atualizarTurmas(recalcular = true) {
    const serieSel = document.getElementById('rel-serie')?.value || '';
    const selTurma = document.getElementById('rel-turma');
    if (!selTurma) return;

    const filtrados = serieSel
      ? baseAlunos.filter(a => String(a.serie || '').trim() === serieSel)
      : baseAlunos;

    const turmas = Array.from(new Set(filtrados.map(a => String(a.turma || '').trim()).filter(Boolean))).sort();
    selTurma.innerHTML = '<option value="">Todas as turmas</option>' +
      turmas.map(t => `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join('');

    if (recalcular) gerarRelatorio();
  }

  function calcularRisco(pctFrequencia, faltas, totalOcc, graves) {
    let pontos = 0;
    if (pctFrequencia < 75) pontos += 3;
    else if (pctFrequencia < 85) pontos += 1;

    if (faltas >= 5) pontos += 2;
    if (graves >= 1) pontos += 3;
    if (totalOcc >= 3) pontos += 2;

    if (pontos >= 4) return { nivel: 'Crítico', pontos, cor: '#ef4444', bg: 'rgba(239,68,68,0.15)' };
    if (pontos >= 2) return { nivel: 'Moderado', pontos, cor: '#d97706', bg: 'rgba(245,158,11,0.16)' };
    return { nivel: 'Baixo', pontos, cor: '#059669', bg: 'rgba(16,185,129,0.16)' };
  }
  function gerarRelatorio() {
    const dataIni = document.getElementById('rel-data-inicio')?.value || '';
    const dataFim = document.getElementById('rel-data-fim')?.value || '';
    const serie = document.getElementById('rel-serie')?.value || '';
    const turma = document.getElementById('rel-turma')?.value || '';
    const turno = document.getElementById('rel-turno')?.value || '';
    const riscoFiltro = document.getElementById('rel-risco')?.value || '';

    const alunosFiltrados = baseAlunos.filter(a => {
      if (serie && String(a.serie || '').trim() !== serie) return false;
      if (turma && String(a.turma || '').trim() !== turma) return false;
      if (turno && String(a.turno || '').trim().toLowerCase() !== turno.toLowerCase()) return false;
      return true;
    });

    const dentroDoPeriodo = (dataISO) => {
      const d = String(dataISO || '').split('T').at(0);
      if (!d) return true;
      if (dataIni && d < dataIni) return false;
      if (dataFim && d > dataFim) return false;
      return true;
    };

    const freqPeriodo = baseFrequencia.filter(f => dentroDoPeriodo(f.data));
    const occPeriodo = baseOcorrencias.filter(o => dentroDoPeriodo(o.data_ocorrencia));

    let somaPctFreq = 0;
    let totalOccGeral = 0;

    let resultado = alunosFiltrados.map(aluno => {
      const mat = String(aluno.matricula || '').trim().toLowerCase();
      const nome = String(aluno.nome || '').trim().toLowerCase();

      const chamadasAluno = freqPeriodo.filter(f => String(f.matricula || '').trim().toLowerCase() === mat);
      const totalChamadas = chamadasAluno.length;
      const faltas = chamadasAluno.filter(f => String(f.status || '').toUpperCase() === 'F').length;
      const pctFreq = totalChamadas > 0 ? Math.round(((totalChamadas - faltas) / totalChamadas) * 100) : 100;

      const occsAluno = occPeriodo.filter(o => {
        const principal = (mat && String(o.matricula || '').trim().toLowerCase() === mat) ||
                          (nome && String(o.aluno_nome || '').trim().toLowerCase() === nome);
        const env = String(o.envolvidos || '').toLowerCase();
        const envolvido = (mat && env.includes(`(${mat})`)) || (nome && env.includes(nome));
        return principal || envolvido;
      });

      const graves = occsAluno.filter(o => String(o.gravidade || '').toLowerCase() === 'grave').length;
      const risco = calcularRisco(pctFreq, faltas, occsAluno.length, graves);

      somaPctFreq += pctFreq;
      totalOccGeral += occsAluno.length;

      return {
        matricula: aluno.matricula || '-',
        nome: aluno.nome || '-',
        serie: aluno.serie || '',
        turma: aluno.turma || '',
        turno: aluno.turno || '',
        pctFreq,
        faltas,
        totalOcc: occsAluno.length,
        graves,
        risco
      };
    });

    if (riscoFiltro) {
      resultado = resultado.filter(r => r.risco.nivel === riscoFiltro);
    }

    resultado.sort((a, b) => b.risco.pontos - a.risco.pontos || a.pctFreq - b.pctFreq || a.nome.localeCompare(b.nome));
    consolidadoAtual = resultado;

    const qtd = resultado.length;
    const mediaFreq = qtd > 0 ? Math.round(somaPctFreq / (alunosFiltrados.length || 1)) : 100;
    const criticos = resultado.filter(r => r.risco.nivel === 'Crítico').length;

    document.getElementById('rel-kpi-alunos').textContent = qtd;
    document.getElementById('rel-kpi-freq').textContent = `${mediaFreq}%`;
    document.getElementById('rel-kpi-occ').textContent = totalOccGeral;
    document.getElementById('rel-kpi-criticos').textContent = criticos;

    renderizarTabela(resultado);
  }

  function renderizarTabela(lista) {
    const tbody = document.getElementById('rel-tbody');
    if (!tbody) return;

    if (!lista.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; color:var(--erp-muted); padding:24px;">Nenhum estudante encontrado para os filtros aplicados.</td></tr>';
      return;
    }

    tbody.innerHTML = lista.map(item => {
      const turmaTurno = [item.serie, item.turma ? `Turma ${item.turma}` : '', item.turno].filter(Boolean).join(' • ') || '-';
      const corFreq = item.pctFreq < 75 ? '#ef4444' : (item.pctFreq < 85 ? '#d97706' : '#059669');

      return `
        <tr>
          <td><strong>${escapeHTML(item.matricula)}</strong></td>
          <td>${escapeHTML(item.nome)}</td>
          <td>${escapeHTML(turmaTurno)}</td>
          <td style="text-align:center; font-weight:700; color:${corFreq};">${item.pctFreq}%</td>
          <td style="text-align:center;">${item.faltas}</td>
          <td style="text-align:center;">${item.totalOcc}</td>
          <td style="text-align:center; font-weight:700; color:${item.graves > 0 ? '#ef4444' : 'inherit'};">${item.graves}</td>
          <td style="text-align:center;">
            <span class="erp-badge" style="background:${item.risco.bg}; color:${item.risco.cor};">${item.risco.nivel}</span>
          </td>
        </tr>
      `;
    }).join('');
  }

  function exportarCSV() {
    if (!consolidadoAtual.length) {
      if (typeof Toast !== 'undefined') Toast.aviso('Lista Vazia', 'Não há dados filtrados para exportar.');
      return;
    }

    const cabecalho = ['Matricula', 'Estudante', 'Serie', 'Turma', 'Turno', 'Frequencia (%)', 'Faltas', 'Ocorrencias', 'Graves', 'Indice de Risco'];
    const linhas = consolidadoAtual.map(r => [
      `"${r.matricula}"`,
      `"${r.nome.replace(/"/g, '""')}"`,
      `"${r.serie}"`,
      `"${r.turma}"`,
      `"${r.turno}"`,
      `"${r.pctFreq}%"`,
      r.faltas,
      r.totalOcc,
      r.graves,
      `"${r.risco.nivel}"`
    ].join(';'));

    const csvConteudo = '\uFEFF' + [cabecalho.join(';'), ...linhas].join('\n');
    const blob = new Blob([csvConteudo], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `relatorio-conselho-classe-${new Date().toISOString().split('T').at(0)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    if (typeof Toast !== 'undefined') Toast.sucesso('Exportado', 'Arquivo CSV baixado com sucesso!');
  }

  async function imprimirPauta() {
    if (!consolidadoAtual.length) {
      if (typeof Toast !== 'undefined') Toast.aviso('Lista Vazia', 'Não há dados filtrados para imprimir.');
      return;
    }

    let dadosEscola = null;
    try {
      const cacheCfg = localStorage.getItem('erp_escola');
      if (cacheCfg) dadosEscola = JSON.parse(cacheCfg);
    } catch (e) {
      dadosEscola = null;
    }

    const filtrosTexto = [
      document.getElementById('rel-serie')?.value || 'Todas as Séries',
      document.getElementById('rel-turma')?.value ? `Turma ${document.getElementById('rel-turma').value}` : 'Todas as Turmas',
      document.getElementById('rel-turno')?.value || 'Todos os Turnos'
    ].join(' • ');

    const periodoTexto = `${document.getElementById('rel-data-inicio')?.value || '-'} a ${document.getElementById('rel-data-fim')?.value || '-'}`;

    localStorage.setItem('erp_print_conselho_payload', JSON.stringify({
      lista: consolidadoAtual,
      filtros: filtrosTexto,
      periodo: periodoTexto,
      escola: dadosEscola
    }));

    const largura = window.screen.availWidth || 1280;
    const altura = window.screen.availHeight || 800;
    const janela = window.open(
      `../pages/imprimir-pauta-conselho.html?t=${Date.now()}`,
      '_blank',
      `width=${largura},height=${altura},top=0,left=0,scrollbars=yes,resizable=yes`
    );

    if (janela) {
      janela.moveTo(0, 0);
      janela.resizeTo(largura, altura);
    }
  }

  return { init, atualizarTurmas, gerarRelatorio, exportarCSV, imprimirPauta };
})();
