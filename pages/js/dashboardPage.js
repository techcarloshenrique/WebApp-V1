const dashboardPage = (() => {
  let todosAlunos = [];
  let todasOcorrencias = [];
  let alertasBuscaAtiva = [];
  let intervaloSync = null;

  const STORAGE_KEY_DATA = 'erp_dash_filtro_data';

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatarISO(date) {
    const ano = date.getFullYear();
    const mes = String(date.getMonth() + 1).padStart(2, '0');
    const dia = String(date.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
  }

  function lerFiltroSalvo() {
    try {
      const salvo = JSON.parse(localStorage.getItem(STORAGE_KEY_DATA));
      if (salvo && salvo.tipo) return salvo;
    } catch (e) {}
    return { tipo: 'mes', inicio: '', fim: '' };
  }

  function salvarFiltroData(estado) {
    try {
      localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(estado));
    } catch (e) {}
  }

  function obterIntervaloDatas() {
    const filtro = lerFiltroSalvo();
    const hoje = new Date();
    const hojeStr = formatarISO(hoje);

    if (filtro.tipo === 'hoje') {
      return { inicio: hojeStr, fim: hojeStr };
    }

    if (filtro.tipo === 'semana') {
      const inicioSemana = new Date(hoje);
      inicioSemana.setDate(hoje.getDate() - hoje.getDay());
      const fimSemana = new Date(inicioSemana);
      fimSemana.setDate(inicioSemana.getDate() + 6);
      return { inicio: formatarISO(inicioSemana), fim: formatarISO(fimSemana) };
    }

    if (filtro.tipo === 'mes') {
      const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
      const fimMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0);
      return { inicio: formatarISO(inicioMes), fim: formatarISO(fimMes) };
    }

    if (filtro.tipo === 'ano') {
      return {
        inicio: `${hoje.getFullYear()}-01-01`,
        fim: `${hoje.getFullYear()}-12-31`
      };
    }

    if (filtro.tipo === 'personalizado') {
      return { inicio: filtro.inicio || '', fim: filtro.fim || '' };
    }

    return { inicio: '', fim: '' };
  }


  function inicializarFiltroData() {
    const selectPeriodo = document.getElementById('dash-filtro-periodo');
    const rangeBox = document.getElementById('dash-filtro-range-box');
    const inputInicio = document.getElementById('dash-data-inicio');
    const inputFim = document.getElementById('dash-data-fim');
    if (!selectPeriodo || !rangeBox || !inputInicio || !inputFim) return;

    const estadoInicial = lerFiltroSalvo();
    selectPeriodo.value = estadoInicial.tipo;
    inputInicio.value = estadoInicial.inicio || '';
    inputFim.value = estadoInicial.fim || '';

    const controlarVisibilidadeRange = (tipo) => {
      rangeBox.style.display = tipo === 'personalizado' ? 'inline-flex' : 'none';
    };

    controlarVisibilidadeRange(estadoInicial.tipo);

    const salvarEAtualizarRange = () => {
      // Garante que a data final não fique menor que a inicial
      if (inputInicio.value && inputFim.value && inputFim.value < inputInicio.value) {
        inputFim.value = inputInicio.value;
      }
      salvarFiltroData({
        tipo: 'personalizado',
        inicio: inputInicio.value,
        fim: inputFim.value
      });
      atualizarVisao();
    };

    inputInicio.onchange = salvarEAtualizarRange;
    inputFim.onchange = salvarEAtualizarRange;

    selectPeriodo.onchange = () => {
      const novoTipo = selectPeriodo.value;
      const hojeStr = formatarISO(new Date());

      // Se mudar para personalizado e os campos estiverem vazios, preenche com a data de hoje por conveniência
      if (novoTipo === 'personalizado') {
        if (!inputInicio.value) inputInicio.value = hojeStr;
        if (!inputFim.value) inputFim.value = hojeStr;
      }

      salvarFiltroData({
        tipo: novoTipo,
        inicio: novoTipo === 'personalizado' ? inputInicio.value : '',
        fim: novoTipo === 'personalizado' ? inputFim.value : ''
      });

      controlarVisibilidadeRange(novoTipo);
      atualizarVisao();
    };
  }


  function renderizarSkeletonCards() {
    if (typeof TableSkeleton !== 'undefined' && TableSkeleton.initStyles) {
      TableSkeleton.initStyles();
    }

    ['kpi-alunos-ativos', 'kpi-occ-total', 'kpi-occ-abertas', 'kpi-occ-taxa'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = '<span class="erp-skeleton-box" style="width: 56px; height: 26px;"></span>';
    });

    ['kpi-alunos-total', 'kpi-occ-graves', 'kpi-occ-positivas'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = '<span class="erp-skeleton-box" style="width: 96px; height: 14px;"></span>';
    });

    const linhasSkeleton = Array(3).fill(`
      <div style="margin-bottom: 12px;">
        <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
          <span class="erp-skeleton-box" style="width: 38%; height: 13px;"></span>
          <span class="erp-skeleton-box" style="width: 16%; height: 13px;"></span>
        </div>
        <span class="erp-skeleton-box" style="width: 100%; height: 10px; border-radius: 99px; display:block;"></span>
      </div>
    `).join('');

    ['chart-gravidade', 'chart-tipo', 'chart-turno', 'chart-turmas'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = linhasSkeleton;
    });
  }


  async function init(forcar = false) {
    if (!document.getElementById('dashboard-container')) return;

    inicializarFiltroData();

    const temCache = todosAlunos.length > 0 || todasOcorrencias.length > 0;
    if (temCache && !forcar) {
      atualizarVisao();
    }

    await buscarDadosSilenciosamente(forcar);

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
    }, 60000);
  }

  function controlarBotaoAtualizar(carregando) {
    const btn = document.getElementById('btn-dash-atualizar');
    if (!btn) return;

    btn.disabled = carregando;
    btn.style.opacity = carregando ? '0.65' : '1';
    btn.style.cursor = carregando ? 'not-allowed' : 'pointer';
    btn.innerHTML = carregando ? '⏳ Atualizando...' : '🔄 Atualizar';
  }

  async function buscarDadosSilenciosamente(recarregarAlunos = false) {
    const semCache = todosAlunos.length === 0 && todasOcorrencias.length === 0;
    const isAtualizacaoManual = recarregarAlunos === true;

    // 1. Trava o botão APENAS se o usuário clicou manualmente em "Atualizar" (nunca no F5)
    if (isAtualizacaoManual && typeof ButtonManager !== 'undefined') {
      ButtonManager.loading('btn-dash-atualizar', 'Atualizando...');
    }

    // 2. Exibe skeletons no primeiro acesso (F5) ou no clique manual
    if (semCache || isAtualizacaoManual) {
      renderizarSkeletonCards();
      if (typeof TableSkeleton !== 'undefined') {
        TableSkeleton.render('dash-ultimas-tbody', 6, ['short', 'text', 'text', 'short', 'badge', 'badge']);
      }
    }

    // 3. LoadingOverlay aparece somente no primeiro acesso (F5 / semCache)
    if (semCache && typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Carregando indicadores...');
    }

    try {
      const precisaAlunos = isAtualizacaoManual || todosAlunos.length === 0;

      const requisicoes = [
        erpApiGet({ recurso: 'ocorrencias', pagina: 1, itensPorPagina: 5000 }),
        erpApiGet({ recurso: 'busca_ativa', min: 3 })
      ];

      if (precisaAlunos) {
        requisicoes.push(erpApiGet({ recurso: 'alunos', pagina: 1, itensPorPagina: 5000 }));
      }

      const resultados = await Promise.all(requisicoes);
      const resOcc = resultados.at(0);
      const resBuscaAtiva = resultados.at(1);
      const resAlunos = precisaAlunos ? resultados.at(2) : null;

      if (resOcc && resOcc.success) {
        todasOcorrencias = resOcc.data || [];
      }
      if (resBuscaAtiva && resBuscaAtiva.success) {
        alertasBuscaAtiva = resBuscaAtiva.data || [];
      }
      if (resAlunos && resAlunos.success) {
        todosAlunos = resAlunos.data || [];
      }

      if (document.getElementById('dashboard-container')) {
        atualizarVisao();
      }

     ButtonManager.reset('btn-dash-atualizar');
     
    } catch (err) {
      if ((semCache || isAtualizacaoManual) && typeof Toast !== 'undefined') {
        Toast.erro('Erro', 'Falha ao carregar dados do dashboard.');
      }
      if (isAtualizacaoManual && typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('btn-dash-atualizar', {
          tipo: 'error',
          texto: 'Falhou',
          duracao: 1800
        });
      }
    } finally {
      if (semCache && typeof LoadingOverlay !== 'undefined') {
        LoadingOverlay.ocultar();
      }
    }
  }



  function atualizarVisao() {
    const turnoFiltro = (document.getElementById('dash-filtro-turno')?.value || '').trim().toLowerCase();
    const { inicio, fim } = obterIntervaloDatas();

    const alunosFiltrados = turnoFiltro
      ? todosAlunos.filter(a => String(a.turno || '').trim().toLowerCase() === turnoFiltro)
      : todosAlunos;

    const occPorPeriodo = todasOcorrencias.filter(o => {
      if (!inicio && !fim) return true;
      const dataOcc = String(o.data_ocorrencia || '').split('T').at(0);
      if (!dataOcc) return false;
      if (inicio && dataOcc < inicio) return false;
      if (fim && dataOcc > fim) return false;
      return true;
    });

    const occFiltradas = turnoFiltro
      ? occPorPeriodo.filter(o => String(o.turno || '').trim().toLowerCase() === turnoFiltro)
      : occPorPeriodo;

    renderizarKPIs(alunosFiltrados, occFiltradas);
    renderizarGraficoGravidade(occFiltradas);
    renderizarGraficoTipo(occFiltradas);
    renderizarGraficoTurno(occPorPeriodo, turnoFiltro);
    renderizarGraficoTurmas(occFiltradas);
    renderizarBuscaAtiva(turnoFiltro);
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

    animarContador(document.getElementById('kpi-alunos-ativos'), ativos);
    animarContador(document.getElementById('kpi-occ-total'), totalOcc);
    animarContador(document.getElementById('kpi-occ-abertas'), abertas);
    animarContador(document.getElementById('kpi-occ-taxa'), taxa, '%');

    document.getElementById('kpi-alunos-total').textContent = `de ${alunos.length} cadastrados`;
    document.getElementById('kpi-occ-graves').textContent = `${graves} grave(s)`;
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
          <div style="width:100%; height: 10px; background:var(--erp-control-bg); border-radius:99px; overflow:hidden; border:1px solid var(--erp-border);">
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

  function renderizarBuscaAtiva(turnoFiltro = '') {
    const card = document.getElementById('dash-card-busca-ativa');
    const listaEl = document.getElementById('dash-busca-ativa-lista');
    if (!card || !listaEl) return;

    const filtrados = turnoFiltro
      ? alertasBuscaAtiva.filter(a => String(a.turno || '').trim().toLowerCase() === turnoFiltro)
      : alertasBuscaAtiva;

    if (!filtrados.length) {
      card.style.display = 'none';
      return;
    }

    card.style.display = 'block';
    listaEl.innerHTML = filtrados.map(item => {
      const turmaInfo = [item.serie, item.turma ? `Turma ${item.turma}` : '', item.turno].filter(Boolean).join(' • ');
      let fone = String(item.telefone || '').replace(/\D/g, '');
      if (fone.length === 10 || fone.length === 11) fone = '55' + fone;

      const msg = encodeURIComponent(
        `Olá! Somos da coordenação da escola. Notamos que o(a) estudante ${item.aluno_nome} (${turmaInfo}) acumulou ${item.faltas_consecutivas} faltas consecutivas. Está tudo bem? Gostaríamos de conversar.`
      );

      const btnWhats = fone.length >= 12
        ? `<a href="https://wa.me{fone}?text=${msg}" target="_blank" class="erp-btn sm" style="background:#10b981; border-color:#10b981; text-decoration:none; white-space:nowrap;">💬 WhatsApp</a>`
        : `<span style="font-size:0.78rem; color:var(--erp-muted);">Sem telefone</span>`;

      return `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:12px 14px; border-radius:8px; background:var(--erp-control-bg); border:1px solid var(--erp-border);">
          <div>
            <strong style="display:block; font-size:0.92rem; color:var(--erp-text);">${escapeHTML(item.aluno_nome)}</strong>
            <small style="display:block; color:var(--erp-muted); margin-top:2px;">${escapeHTML(turmaInfo)} • Mat: ${escapeHTML(item.matricula)}</small>
            <span class="erp-badge inativo" style="margin-top:6px; display:inline-block;">${item.faltas_consecutivas} faltas seguidas</span>
          </div>
          <div>${btnWhats}</div>
        </div>
      `;
    }).join('');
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
      const cadA = String(a.data_cadastro || a.id || '');
      const cadB = String(b.data_cadastro || b.id || '');
      return cadB.localeCompare(cadA);
    });

    const recentes = ordenadas.slice(0, 6);
    if (!recentes.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--erp-muted); padding:20px;">Nenhuma ocorrência registrada neste período.</td></tr>';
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

    function animarContador(el, valorFinal, sufixo = '', duracao = 650) {
    if (!el) return;

    const alvo = Number(valorFinal) || 0;
    const inicioTempo = performance.now();

    function atualizarFrame(agora) {
      const decorrido = agora - inicioTempo;
      const progresso = Math.min(decorrido / duracao, 1);

      // Curva easeOutQuart: sobe rápido e desacelera suavemente no final
      const ease = 1 - Math.pow(1 - progresso, 4);
      const valorAtual = Math.round(alvo * ease);

      el.textContent = `${valorAtual}${sufixo}`;

      if (progresso < 1) {
        requestAnimationFrame(atualizarFrame);
      } else {
        el.textContent = `${alvo}${sufixo}`;
      }
    }

    requestAnimationFrame(atualizarFrame);
  }


  return { init, atualizarVisao, inicializarFiltroData, buscarDadosSilenciosamente };
})();