const RelatoriosPage = (() => {
  let abaAtiva = 'conselho';
  let baseAlunos = [];
  let baseOcorrencias = [];
  let baseFrequencia = [];
  let baseAtendimentos = [];
  let exportacaoAtual = { titulo: '', colunas: [], linhas: [] };

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatarDataBR(dataISO) {
    const d = String(dataISO || '').split('T').at(0);
    const partes = d.split('-');
    return partes.length === 3 ? `${partes.at(2)}/${partes.at(1)}/${partes.at(0)}` : (d || '-');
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
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Carregando bases gerenciais...');
      try {
        const [resAlunos, resOcc, resFreq, resAtd] = await Promise.all([
          erpApiGet({ recurso: 'alunos', pagina: 1, itensPorPagina: 5000 }),
          erpApiGet({ recurso: 'ocorrencias', pagina: 1, itensPorPagina: 5000 }),
          erpApiGet({ recurso: 'frequencia' }),
          erpApiGet({ recurso: 'atendimentos' })
        ]);

        if (resAlunos?.success) baseAlunos = (resAlunos.data || []).filter(a => String(a.status || '').toLowerCase() === 'ativo');
        if (resOcc?.success) baseOcorrencias = resOcc.data || [];
        if (resFreq?.success) baseFrequencia = resFreq.data || [];
        if (resAtd?.success) baseAtendimentos = resAtd.data || [];
      } catch (err) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', 'Falha ao carregar dados dos relatórios.');
      } finally {
        if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      }
    }

    popularFiltros();
    configurarFiltroExtra();
    gerarRelatorio();
  }

  function selecionarAba(novaAba) {
    abaAtiva = novaAba;
    ['conselho', 'atendimentos', 'frequencia', 'ocorrencias'].forEach(aba => {
      const btn = document.getElementById(`tab-btn-${aba}`);
      if (btn) {
        btn.className = aba === abaAtiva ? 'erp-btn sm' : 'erp-btn sm secondary';
      }
    });
    configurarFiltroExtra();
    gerarRelatorio();
  }

  function configurarFiltroExtra() {
    const label = document.getElementById('rel-filtro-extra-label');
    const select = document.getElementById('rel-filtro-extra');
    if (!label || !select) return;

    const configs = {
      conselho: {
        titulo: 'Nível de Risco',
        opcoes: [
          ['', 'Todos os níveis'],
          ['Crítico', 'Risco Crítico'],
          ['Moderado', 'Risco Moderado'],
          ['Baixo', 'Baixo / Regular']
        ]
      },
      atendimentos: {
        titulo: 'Canal / Encaminhamento',
        opcoes: [
          ['', 'Todos os canais'],
          ['Presencial', 'Presencial'],
          ['WhatsApp', 'WhatsApp'],
          ['Ligação Telefônica', 'Ligação Telefônica'],
          ['Conselho Tutelar', 'Enc. Conselho Tutelar'],
          ['Psicólogo Escolar', 'Enc. Psicólogo Escolar']
        ]
      },
      frequencia: {
        titulo: 'Situação de Assiduidade',
        opcoes: [
          ['', 'Todos os estudantes'],
          ['infrequente', 'Abaixo de 75% (Infrequente)'],
          ['busca_ativa', 'Busca Ativa (3+ faltas seguidas)'],
          ['regular', 'Regular (75% ou mais)']
        ]
      },
      ocorrencias: {
        titulo: 'Gravidade / Status',
        opcoes: [
          ['', 'Todas as ocorrências'],
          ['Grave', 'Gravidade: Grave'],
          ['Média', 'Gravidade: Média'],
          ['Leve', 'Gravidade: Leve'],
          ['Positiva', 'Positiva / Mérito'],
          ['aberta', 'Status: Pendentes / Abertas']
        ]
      }
    };

    const cfg = configs[abaAtiva] || configs.conselho;
    label.textContent = cfg.titulo;
    select.innerHTML = cfg.opcoes.map(([val, txt]) => `<option value="${val}">${txt}</option>`).join('');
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
  function renderizarKPIs(cards) {
    const grid = document.getElementById('rel-kpis-grid');
    if (!grid) return;
    grid.innerHTML = cards.map(c => `
      <div class="erp-card" style="margin:0; border-left:4px solid ${c.cor};">
        <span style="font-size:0.78rem; color:var(--erp-muted); font-weight:700; text-transform:uppercase;">${c.titulo}</span>
        <div style="font-size:1.75rem; font-weight:800; color:${c.corTexto || 'var(--erp-text)'}; margin-top:4px;">${c.valor}</div>
      </div>
    `).join('');
  }

  function gerarRelatorio() {
    const dataIni = document.getElementById('rel-data-inicio')?.value || '';
    const dataFim = document.getElementById('rel-data-fim')?.value || '';
    const serie = document.getElementById('rel-serie')?.value || '';
    const turma = document.getElementById('rel-turma')?.value || '';
    const turno = document.getElementById('rel-turno')?.value || '';
    const extra = document.getElementById('rel-filtro-extra')?.value || '';

    const dentroDoPeriodo = (dataISO) => {
      const d = String(dataISO || '').split('T').at(0);
      if (!d) return true;
      if (dataIni && d < dataIni) return false;
      if (dataFim && d > dataFim) return false;
      return true;
    };

    const matchTurma = (reg) => {
      if (serie && String(reg.serie || '').trim() !== serie) return false;
      if (turma && String(reg.turma || '').trim() !== turma) return false;
      if (turno && String(reg.turno || '').trim().toLowerCase() !== turno.toLowerCase()) return false;
      return true;
    };

    if (abaAtiva === 'conselho') processarConselho(dentroDoPeriodo, matchTurma, extra);
    else if (abaAtiva === 'atendimentos') processarAtendimentos(dentroDoPeriodo, matchTurma, extra);
    else if (abaAtiva === 'frequencia') processarFrequencia(dentroDoPeriodo, matchTurma, extra);
    else if (abaAtiva === 'ocorrencias') processarOcorrencias(dentroDoPeriodo, matchTurma, extra);
  }

  function processarConselho(dentroDoPeriodo, matchTurma, riscoFiltro) {
    document.getElementById('rel-titulo-tabela').textContent = 'Pauta Consolidada — Conselho de Classe';
    const alunosFiltrados = baseAlunos.filter(matchTurma);
    const freqPeriodo = baseFrequencia.filter(f => dentroDoPeriodo(f.data));
    const occPeriodo = baseOcorrencias.filter(o => dentroDoPeriodo(o.data_ocorrencia));

    let somaFreq = 0;
    let totalOcc = 0;

    let lista = alunosFiltrados.map(aluno => {
      const mat = String(aluno.matricula || '').trim().toLowerCase();
      const nome = String(aluno.nome || '').trim().toLowerCase();

      const chamadas = freqPeriodo.filter(f => String(f.matricula || '').trim().toLowerCase() === mat);
      const faltas = chamadas.filter(f => String(f.status || '').toUpperCase() === 'F').length;
      const pctFreq = chamadas.length > 0 ? Math.round(((chamadas.length - faltas) / chamadas.length) * 100) : 100;

      const occs = occPeriodo.filter(o =>
        (mat && String(o.matricula || '').trim().toLowerCase() === mat) ||
        (nome && String(o.aluno_nome || '').trim().toLowerCase() === nome) ||
        (mat && String(o.envolvidos || '').toLowerCase().includes(`(${mat})`))
      );
      const graves = occs.filter(o => String(o.gravidade || '').toLowerCase() === 'grave').length;

      let pontos = 0;
      if (pctFreq < 75) pontos += 3;
      else if (pctFreq < 85) pontos += 1;
      if (faltas >= 5) pontos += 2;
      if (graves >= 1) pontos += 3;
      if (occs.length >= 3) pontos += 2;

      const risco = pontos >= 4
        ? { nivel: 'Crítico', pontos, cor: '#ef4444', bg: 'rgba(239,68,68,0.15)' }
        : (pontos >= 2
          ? { nivel: 'Moderado', pontos, cor: '#d97706', bg: 'rgba(245,158,11,0.16)' }
          : { nivel: 'Baixo', pontos, cor: '#059669', bg: 'rgba(16,185,129,0.16)' });

      somaFreq += pctFreq;
      totalOcc += occs.length;

      return { ...aluno, pctFreq, faltas, totalOcc: occs.length, graves, risco };
    });

    if (riscoFiltro) lista = lista.filter(r => r.risco.nivel === riscoFiltro);
    lista.sort((a, b) => b.risco.pontos - a.risco.pontos || a.pctFreq - b.pctFreq);

    const mediaFreq = alunosFiltrados.length ? Math.round(somaFreq / alunosFiltrados.length) : 100;
    const criticos = lista.filter(r => r.risco.nivel === 'Crítico').length;

    renderizarKPIs([
      { titulo: 'Estudantes Analisados', valor: lista.length, cor: 'var(--erp-primary)' },
      { titulo: 'Frequência Média', valor: `${mediaFreq}%`, cor: '#10b981', corTexto: '#10b981' },
      { titulo: 'Ocorrências no Período', valor: totalOcc, cor: '#f59e0b', corTexto: '#f59e0b' },
      { titulo: 'Risco Crítico', valor: criticos, cor: '#ef4444', corTexto: '#ef4444' }
    ]);

    const colunas = ['Matrícula', 'Estudante', 'Turma / Turno', 'Freq.', 'Faltas', 'Ocorrências', 'Graves', 'Índice de Risco'];
    document.getElementById('rel-thead').innerHTML = '<tr>' + colunas.map(c => `<th>${c}</th>`).join('') + '</tr>';
    document.getElementById('rel-contador-registros').textContent = `${lista.length} estudante(s)`;

    document.getElementById('rel-tbody').innerHTML = !lista.length
      ? '<tr><td colspan="8" style="text-align:center; color:var(--erp-muted); padding:20px;">Nenhum registro encontrado.</td></tr>'
      : lista.map(r => `
        <tr>
          <td><strong>${escapeHTML(r.matricula)}</strong></td>
          <td>${escapeHTML(r.nome)}</td>
          <td>${escapeHTML([r.serie, r.turma, r.turno].filter(Boolean).join(' • '))}</td>
          <td><strong>${r.pctFreq}%</strong></td>
          <td>${r.faltas}</td>
          <td>${r.totalOcc}</td>
          <td>${r.graves}</td>
          <td><span class="erp-badge" style="background:${r.risco.bg}; color:${r.risco.cor};">${r.risco.nivel}</span></td>
        </tr>
      `).join('');

    exportacaoAtual = {
      titulo: 'Pauta Consolidada — Conselho de Classe',
      colunas,
      linhas: lista.map(r => [r.matricula, r.nome, [r.serie, r.turma, r.turno].filter(Boolean).join(' • '), `${r.pctFreq}%`, r.faltas, r.totalOcc, r.graves, r.risco.nivel])
    };
  }

  function processarAtendimentos(dentroDoPeriodo, matchTurma, filtroExtra) {
    document.getElementById('rel-titulo-tabela').textContent = 'Relatório de Atendimentos à Família & Encaminhamentos';
    let lista = baseAtendimentos.filter(a => dentroDoPeriodo(a.data) && matchTurma(a));

    if (filtroExtra) {
      lista = lista.filter(a =>
        String(a.canal || '').toLowerCase() === filtroExtra.toLowerCase() ||
        String(a.encaminhamento || '').toLowerCase() === filtroExtra.toLowerCase()
      );
    }

    const presenciais = lista.filter(a => String(a.canal || '').toLowerCase() === 'presencial').length;
    const whatsapp = lista.filter(a => String(a.canal || '').toLowerCase() === 'whatsapp').length;
    const encaminhados = lista.filter(a => a.encaminhamento && String(a.encaminhamento).toLowerCase() !== 'nenhum').length;

    renderizarKPIs([
      { titulo: 'Total de Atendimentos', valor: lista.length, cor: 'var(--erp-primary)' },
      { titulo: 'Presenciais na Escola', valor: presenciais, cor: '#10b981', corTexto: '#10b981' },
      { titulo: 'Contatos via WhatsApp', valor: whatsapp, cor: '#0891b2', corTexto: '#0891b2' },
      { titulo: 'Com Encaminhamento', valor: encaminhados, cor: '#ef4444', corTexto: '#ef4444' }
    ]);

    const colunas = ['Data', 'Estudante', 'Turma / Turno', 'Canal', 'Responsável', 'Assunto', 'Encaminhamento'];
    document.getElementById('rel-thead').innerHTML = '<tr>' + colunas.map(c => `<th>${c}</th>`).join('') + '</tr>';
    document.getElementById('rel-contador-registros').textContent = `${lista.length} atendimento(s)`;

    document.getElementById('rel-tbody').innerHTML = !lista.length
      ? '<tr><td colspan="7" style="text-align:center; color:var(--erp-muted); padding:20px;">Nenhum atendimento registrado no período.</td></tr>'
      : lista.map(a => `
        <tr>
          <td style="white-space:nowrap;">${formatarDataBR(a.data)}</td>
          <td><strong>${escapeHTML(a.aluno_nome)}</strong><br><small style="color:var(--erp-muted);">Mat: ${escapeHTML(a.matricula)}</small></td>
          <td>${escapeHTML([a.serie, a.turma, a.turno].filter(Boolean).join(' • '))}</td>
          <td><span class="erp-badge">${escapeHTML(a.canal)}</span></td>
          <td>${escapeHTML(a.responsavel_atendido || '-')}</td>
          <td>${escapeHTML(a.assunto)}</td>
          <td><strong>${escapeHTML(a.encaminhamento || 'Nenhum')}</strong></td>
        </tr>
      `).join('');

    exportacaoAtual = {
      titulo: 'Relatório de Atendimentos à Família e Encaminhamentos',
      colunas,
      linhas: lista.map(a => [formatarDataBR(a.data), `${a.aluno_nome} (${a.matricula})`, [a.serie, a.turma, a.turno].filter(Boolean).join(' • '), a.canal, a.responsavel_atendido || '-', a.assunto, a.encaminhamento || 'Nenhum'])
    };
  }
  function processarFrequencia(dentroDoPeriodo, matchTurma, filtroExtra) {
    document.getElementById('rel-titulo-tabela').textContent = 'Mapa Consolidado de Frequência & Busca Ativa';
    const alunosFiltrados = baseAlunos.filter(matchTurma);
    const freqPeriodo = baseFrequencia.filter(f => dentroDoPeriodo(f.data));

    let lista = alunosFiltrados.map(aluno => {
      const mat = String(aluno.matricula || '').trim().toLowerCase();
      const chamadas = freqPeriodo
        .filter(f => String(f.matricula || '').trim().toLowerCase() === mat)
        .sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));

      const presencas = chamadas.filter(f => String(f.status || '').toUpperCase() === 'P').length;
      const faltas = chamadas.filter(f => String(f.status || '').toUpperCase() === 'F').length;
      const justificadas = chamadas.filter(f => String(f.status || '').toUpperCase() === 'J').length;
      const pct = chamadas.length > 0 ? Math.round(((chamadas.length - faltas) / chamadas.length) * 100) : 100;

      let seguidas = 0;
      for (const dia of chamadas) {
        if (String(dia.status || '').toUpperCase() === 'F') seguidas++;
        else break;
      }

      return { ...aluno, presencas, faltas, justificadas, pct, seguidas };
    });

    if (filtroExtra === 'infrequente') lista = lista.filter(r => r.pct < 75);
    else if (filtroExtra === 'busca_ativa') lista = lista.filter(r => r.seguidas >= 3);
    else if (filtroExtra === 'regular') lista = lista.filter(r => r.pct >= 75);

    lista.sort((a, b) => b.seguidas - a.seguidas || a.pct - b.pct);

    const infrequentes = lista.filter(r => r.pct < 75).length;
    const buscaAtiva = lista.filter(r => r.seguidas >= 3).length;
    const totalFaltas = lista.reduce((acc, r) => acc + r.faltas, 0);

    renderizarKPIs([
      { titulo: 'Estudantes Listados', valor: lista.length, cor: 'var(--erp-primary)' },
      { titulo: 'Total de Faltas', valor: totalFaltas, cor: '#f59e0b', corTexto: '#f59e0b' },
      { titulo: 'Abaixo de 75%', valor: infrequentes, cor: '#ef4444', corTexto: '#ef4444' },
      { titulo: 'Em Busca Ativa (3+)', valor: buscaAtiva, cor: '#dc2626', corTexto: '#dc2626' }
    ]);

    const colunas = ['Matrícula', 'Estudante', 'Turma / Turno', 'Presenças', 'Faltas', 'Justif.', 'Frequência', 'Faltas Seguidas'];
    document.getElementById('rel-thead').innerHTML = '<tr>' + colunas.map(c => `<th>${c}</th>`).join('') + '</tr>';
    document.getElementById('rel-contador-registros').textContent = `${lista.length} estudante(s)`;

    document.getElementById('rel-tbody').innerHTML = !lista.length
      ? '<tr><td colspan="8" style="text-align:center; color:var(--erp-muted); padding:20px;">Nenhum registro encontrado.</td></tr>'
      : lista.map(r => `
        <tr>
          <td><strong>${escapeHTML(r.matricula)}</strong></td>
          <td>${escapeHTML(r.nome)}</td>
          <td>${escapeHTML([r.serie, r.turma, r.turno].filter(Boolean).join(' • '))}</td>
          <td>${r.presencas}</td>
          <td><strong>${r.faltas}</strong></td>
          <td>${r.justificadas}</td>
          <td style="font-weight:700; color:${r.pct < 75 ? '#ef4444' : '#059669'};">${r.pct}%</td>
          <td>${r.seguidas >= 3 ? `<span class="erp-badge inativo">${r.seguidas} seguidas</span>` : r.seguidas}</td>
        </tr>
      `).join('');

    exportacaoAtual = {
      titulo: 'Mapa Consolidado de Frequência e Busca Ativa',
      colunas,
      linhas: lista.map(r => [r.matricula, r.nome, [r.serie, r.turma, r.turno].filter(Boolean).join(' • '), r.presencas, r.faltas, r.justificadas, `${r.pct}%`, r.seguidas])
    };
  }

  function processarOcorrencias(dentroDoPeriodo, matchTurma, filtroExtra) {
    document.getElementById('rel-titulo-tabela').textContent = 'Relatório Analítico de Ocorrências por Período';
    let lista = baseOcorrencias.filter(o => dentroDoPeriodo(o.data_ocorrencia) && matchTurma(o));

    if (filtroExtra === 'aberta') {
      lista = lista.filter(o => String(o.status || '').toLowerCase() !== 'resolvida');
    } else if (filtroExtra) {
      lista = lista.filter(o => String(o.gravidade || '').toLowerCase() === filtroExtra.toLowerCase());
    }

    const graves = lista.filter(o => String(o.gravidade || '').toLowerCase() === 'grave').length;
    const pendentes = lista.filter(o => String(o.status || '').toLowerCase() !== 'resolvida').length;
    const semNotificar = lista.filter(o => String(o.responsavel_notificado || '').toLowerCase() !== 'sim').length;

    renderizarKPIs([
      { titulo: 'Total de Ocorrências', valor: lista.length, cor: 'var(--erp-primary)' },
      { titulo: 'Ocorrências Graves', valor: graves, cor: '#ef4444', corTexto: '#ef4444' },
      { titulo: 'Pendentes / Abertas', valor: pendentes, cor: '#f59e0b', corTexto: '#f59e0b' },
      { titulo: 'Família Não Notificada', valor: semNotificar, cor: '#6366f1', corTexto: '#6366f1' }
    ]);

    const colunas = ['Data', 'Estudante', 'Turma / Turno', 'Tipo', 'Gravidade', 'Família Notif.', 'Status'];
    document.getElementById('rel-thead').innerHTML = '<tr>' + colunas.map(c => `<th>${c}</th>`).join('') + '</tr>';
    document.getElementById('rel-contador-registros').textContent = `${lista.length} ocorrência(s)`;

    document.getElementById('rel-tbody').innerHTML = !lista.length
      ? '<tr><td colspan="7" style="text-align:center; color:var(--erp-muted); padding:20px;">Nenhuma ocorrência encontrada no período.</td></tr>'
      : lista.map(o => `
        <tr>
          <td style="white-space:nowrap;">${formatarDataBR(o.data_ocorrencia)}</td>
          <td><strong>${escapeHTML(o.aluno_nome)}</strong><br><small style="color:var(--erp-muted);">Mat: ${escapeHTML(o.matricula)}</small></td>
          <td>${escapeHTML([o.serie, o.turma, o.turno].filter(Boolean).join(' • '))}</td>
          <td>${escapeHTML(o.tipo)}</td>
          <td><strong>${escapeHTML(o.gravidade)}</strong></td>
          <td>${escapeHTML(o.responsavel_notificado || 'Não')}</td>
          <td><span class="erp-badge ${String(o.status).toLowerCase() === 'resolvida' ? 'ativo' : 'inativo'}">${escapeHTML(o.status)}</span></td>
        </tr>
      `).join('');

    exportacaoAtual = {
      titulo: 'Relatório Analítico de Ocorrências Escolares',
      colunas,
      linhas: lista.map(o => [formatarDataBR(o.data_ocorrencia), `${o.aluno_nome} (${o.matricula})`, [o.serie, o.turma, o.turno].filter(Boolean).join(' • '), o.tipo, o.gravidade, o.responsavel_notificado || 'Não', o.status])
    };
  }

  function exportarCSV() {
    if (!exportacaoAtual.linhas.length) {
      if (typeof Toast !== 'undefined') Toast.aviso('Lista Vazia', 'Não há dados na aba atual para exportar.');
      return;
    }

    const cab = exportacaoAtual.colunas.map(c => `"${c}"`).join(';');
    const body = exportacaoAtual.linhas.map(row =>
      row.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')
    ).join('\n');

    const blob = new Blob(['\uFEFF' + cab + '\n' + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio-${abaAtiva}-${new Date().toISOString().split('T').at(0)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    if (typeof Toast !== 'undefined') Toast.sucesso('Exportado', 'Planilha CSV gerada com sucesso!');
  }

  function imprimirRelatorio() {
    if (!exportacaoAtual.linhas.length) {
      if (typeof Toast !== 'undefined') Toast.aviso('Lista Vazia', 'Não há dados na aba atual para imprimir.');
      return;
    }

    const filtrosTexto = [
      document.getElementById('rel-serie')?.value || 'Todas as Séries',
      document.getElementById('rel-turma')?.value ? `Turma ${document.getElementById('rel-turma').value}` : 'Todas as Turmas',
      document.getElementById('rel-turno')?.value || 'Todos os Turnos'
    ].join(' • ');

    const periodoTexto = `${formatarDataBR(document.getElementById('rel-data-inicio')?.value)} a ${formatarDataBR(document.getElementById('rel-data-fim')?.value)}`;

    localStorage.setItem('erp_print_relatorio_unificado', JSON.stringify({
      titulo: exportacaoAtual.titulo,
      colunas: exportacaoAtual.colunas,
      linhas: exportacaoAtual.linhas,
      filtros: filtrosTexto,
      periodo: periodoTexto,
      escola: JSON.parse(localStorage.getItem('erp_escola') || 'null')
    }));

    const largura = window.screen.availWidth || 1280;
    const altura = window.screen.availHeight || 800;
    const janela = window.open(
      `../pages/imprimir-relatorio.html?t=${Date.now()}`,
      '_blank',
      `width=${largura},height=${altura},top=0,left=0,scrollbars=yes,resizable=yes`
    );

    if (janela) {
      janela.moveTo(0, 0);
      janela.resizeTo(largura, altura);
    }
  }

  return { init, selecionarAba, atualizarTurmas, gerarRelatorio, exportarCSV, imprimirRelatorio };
})();
