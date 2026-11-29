const FrequenciaPage = (() => {
  let todosAlunosAtivos = [];
  let listaChamadaAtual = [];

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function init() {
    if (!document.getElementById('frequencia-container')) return;

    const inputData = document.getElementById('freq-data');
    if (inputData && !inputData.value) {
      inputData.value = new Date().toISOString().split('T').at(0);
    }

    if (!todosAlunosAtivos.length) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Carregando turmas...');
      try {
        const res = await erpApiGet({ recurso: 'alunos', pagina: 1, itensPorPagina: 5000 });
        if (res && res.success) {
          todosAlunosAtivos = (res.data || []).filter(a => String(a.status || '').toLowerCase() === 'ativo');
        }
      } finally {
        if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      }
    }

    popularSeries();
  }

  function popularSeries() {
    const selectSerie = document.getElementById('freq-serie');
    if (!selectSerie) return;

    const seriesUnicas = Array.from(new Set(todosAlunosAtivos.map(a => String(a.serie || '').trim()).filter(Boolean))).sort();
    selectSerie.innerHTML = '<option value="">Selecione...</option>' +
      seriesUnicas.map(s => `<option value="${escapeHTML(s)}">${escapeHTML(s)}</option>`).join('');
  }

  function atualizarTurmasDisponiveis() {
    const serieSel = document.getElementById('freq-serie')?.value || '';
    const selectTurma = document.getElementById('freq-turma');
    if (!selectTurma) return;

    const filtrados = serieSel
      ? todosAlunosAtivos.filter(a => String(a.serie || '').trim() === serieSel)
      : todosAlunosAtivos;

    const turmasUnicas = Array.from(new Set(filtrados.map(a => String(a.turma || '').trim()).filter(Boolean))).sort();
    selectTurma.innerHTML = '<option value="">Selecione...</option>' +
      turmasUnicas.map(t => `<option value="${escapeHTML(t)}">${escapeHTML(t)}</option>`).join('');
  }

  async function carregarTurma() {
    const data = document.getElementById('freq-data')?.value || '';
    const serie = document.getElementById('freq-serie')?.value || '';
    const turma = document.getElementById('freq-turma')?.value || '';
    const turno = document.getElementById('freq-turno')?.value || '';

    if (!data || !serie || !turma || !turno) {
      if (typeof Toast !== 'undefined') Toast.aviso('Filtros Obrigatórios', 'Selecione Data, Série, Turma e Turno.');
      return;
    }

    const alunosTurma = todosAlunosAtivos
      .filter(a =>
        String(a.serie || '').trim() === serie &&
        String(a.turma || '').trim() === turma &&
        String(a.turno || '').trim().toLowerCase() === turno.toLowerCase()
      )
      .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || '')));

    if (!alunosTurma.length) {
      if (typeof Toast !== 'undefined') Toast.aviso('Turma Vazia', 'Nenhum estudante ativo encontrado com esses filtros.');
      document.getElementById('freq-card-lista').style.display = 'none';
      return;
    }

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Verificando chamada anterior...');
    let mapaSalvos = new Map();
    try {
      const resFreq = await erpApiGet({ recurso: 'frequencia', data, serie, turma, turno });
      if (resFreq && resFreq.success && Array.isArray(resFreq.data)) {
        resFreq.data.forEach(r => mapaSalvos.set(String(r.matricula).trim(), r));
      }
    } finally {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
    }

    listaChamadaAtual = alunosTurma.map(a => {
      const existente = mapaSalvos.get(String(a.matricula).trim());
      return {
        matricula: a.matricula || '',
        aluno_nome: a.nome || '',
        serie,
        turma,
        turno,
        status: existente ? existente.status : 'P',
        justificativa: existente ? existente.justificativa : ''
      };
    });

    const [ano, mes, dia] = data.split('-');
    document.getElementById('freq-titulo-turma').textContent = `${serie} • Turma ${turma} (${turno}) — ${dia}/${mes}/${ano}`;
    document.getElementById('freq-card-lista').style.display = 'block';
    renderizarTabela();
  }

  function renderizarTabela() {
    const tbody = document.getElementById('freq-tbody');
    if (!tbody) return;

    tbody.innerHTML = listaChamadaAtual.map((item, idx) => {
      const st = item.status;
      const btnStyle = (ativo, corAtiva) =>
        `padding:5px 12px; border-radius:6px; font-weight:700; font-size:0.8rem; cursor:pointer; border:1px solid ${ativo ? corAtiva : 'var(--erp-border)'}; background:${ativo ? corAtiva : 'var(--erp-control-bg)'}; color:${ativo ? '#fff' : 'var(--erp-text)'};`;

      return `
        <tr>
          <td style="color:var(--erp-muted); font-weight:600;">${idx + 1}</td>
          <td>
            <strong style="display:block; color:var(--erp-text);">${escapeHTML(item.aluno_nome)}</strong>
            <small style="color:var(--erp-muted);">Mat: ${escapeHTML(item.matricula)}</small>
          </td>
          <td style="text-align:center; white-space:nowrap;">
            <div style="display:inline-flex; gap:6px;">
              <button type="button" style="${btnStyle(st === 'P', '#10b981')}" onclick="FrequenciaPage.definirStatus(${idx}, 'P')">Presente</button>
              <button type="button" style="${btnStyle(st === 'F', '#ef4444')}" onclick="FrequenciaPage.definirStatus(${idx}, 'F')">Falta</button>
              <button type="button" style="${btnStyle(st === 'J', '#f59e0b')}" onclick="FrequenciaPage.definirStatus(${idx}, 'J')">Justif.</button>
            </div>
          </td>
          <td>
            <input
              type="text"
              class="erp-input"
              style="padding:5px 10px; font-size:0.85rem;"
              placeholder="${st === 'J' ? 'Motivo da justificativa...' : 'Opcional...'}"
              value="${escapeHTML(item.justificativa)}"
              oninput="FrequenciaPage.atualizarJustificativa(${idx}, this.value)"
            />
          </td>
        </tr>
      `;
    }).join('');

    atualizarResumo();
  }

  function definirStatus(idx, novoStatus) {
    if (!listaChamadaAtual.at(idx)) return;
    listaChamadaAtual.at(idx).status = novoStatus;
    renderizarTabela();
  }

  function atualizarJustificativa(idx, texto) {
    if (!listaChamadaAtual.at(idx)) return;
    listaChamadaAtual.at(idx).justificativa = texto;
  }

  function marcarTodos(status) {
    listaChamadaAtual.forEach(item => { item.status = status; });
    renderizarTabela();
  }

  function atualizarResumo() {
    const el = document.getElementById('freq-resumo-badges');
    if (!el) return;
    const p = listaChamadaAtual.filter(i => i.status === 'P').length;
    const f = listaChamadaAtual.filter(i => i.status === 'F').length;
    const j = listaChamadaAtual.filter(i => i.status === 'J').length;

    el.innerHTML = `
      <span class="erp-badge ativo">Presentes: <strong>${p}</strong></span>
      <span class="erp-badge inativo">Faltas: <strong>${f}</strong></span>
      <span class="erp-badge" style="background:rgba(245,158,11,0.16); color:#d97706;">Justificadas: <strong>${j}</strong></span>
    `;
  }

  async function salvarChamada() {
    if (!listaChamadaAtual.length) return;
    const data = document.getElementById('freq-data')?.value || '';
    const serie = document.getElementById('freq-serie')?.value || '';
    const turma = document.getElementById('freq-turma')?.value || '';
    const turno = document.getElementById('freq-turno')?.value || '';

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Salvando chamada...');
    try {
      const res = await erpApiPost({
        acao: 'registrar_frequencia',
        data,
        serie,
        turma,
        turno,
        registros: listaChamadaAtual
      });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res && res.success) {
        if (typeof Toast !== 'undefined') Toast.sucesso('Chamada Salva', res.message || 'Frequência registrada!');
      } else {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', res?.error || 'Não foi possível salvar a chamada.');
      }
    } catch (e) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  return { init, atualizarTurmasDisponiveis, carregarTurma, definirStatus, atualizarJustificativa, marcarTodos, salvarChamada };
})();
