window.OcorrenciasPage = window.OcorrenciasPage || (() => {
  const STORAGE_KEY_ESTADO = 'erp_ocorrencias_estado_lista';
  const STORAGE_KEY_PRINT_LISTA = 'erp_impressao_ocorrencias_payload';

  let ocorrenciasPagina = [];
  let resultadosBuscaAlunos = [];
  let alunosSelecionados = [];
  let paginaAtual = 1;
  let itensPorPagina = 10;
  let totalRegistros = 0;
  let totalPaginas = 1;
  let cachePaginas = {};
  let salvandoEmAndamento = false;
  let carregamentoInicialFeito = false;
  let ocorrenciaSelecionada = null;
  let selecaoTabelaRegistrada = false;

  let toolbarInstancia = null;
  let filtrosOcorrencias = null;
  let colunasOcorrencias = null;

  const urlImpressaoLista = '../pages/relatorios/imprimir-lista-ocorrencias.html';
  const perfisPagina = window.PAGINAS_ERP?.ocorrencias?.perfis || [];

  const escapeHTML = (str) => window.NexusSecurityUtils
    ? window.NexusSecurityUtils.escapeHTML(str)
    : String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

  function formatarDataBR(dataISO) {
    if (!dataISO) return '-';
    const partes = String(dataISO).split('T').at(0).split('-');
    if (partes.length === 3) return `${partes.at(2)}/${partes.at(1)}/${partes.at(0)}`;
    return dataISO;
  }

  function formatarLabelStatus(status) {
    const s = String(status || '').toLowerCase();
    const labels = {
      aberta: 'Aberta',
      em_acompanhamento: 'Em Acompanhamento',
      resolvida: 'Resolvida'
    };
    return labels[s] || status || '-';
  }

  async function init() {
    const tbody = document.getElementById('ocorrencia-tbody');
    if (!tbody) {
      requestAnimationFrame(init);
      return;
    }

    carregamentoInicialFeito = false;
    ocorrenciaSelecionada = null;
    cachePaginas = {};

    const select = document.getElementById('ocorrencia-itens-pagina');
    if (select) itensPorPagina = Number(select.value || 10);

    const btnFirst = document.getElementById('ocorrencia-btn-first');
    const btnPrev = document.getElementById('ocorrencia-btn-prev');
    const btnNext = document.getElementById('ocorrencia-btn-next');
    const btnLast = document.getElementById('ocorrencia-btn-last');

    if (btnFirst) btnFirst.onclick = () => mudarPagina(1);
    if (btnPrev) btnPrev.onclick = () => mudarPagina(paginaAtual - 1);
    if (btnNext) btnNext.onclick = () => mudarPagina(paginaAtual + 1);
    if (btnLast) btnLast.onclick = () => mudarPagina(totalPaginas);

    montarToolbar();
    registrarDelegacaoSelecaoTabela();

    const alertaFiltroRaw = sessionStorage.getItem('erp_alerta_filtro_destino');
    if (alertaFiltroRaw) {
      sessionStorage.removeItem('erp_alerta_filtro_destino');
      try {
        const preFiltros = JSON.parse(alertaFiltroRaw);
        if (filtrosOcorrencias && preFiltros) {
          Object.entries(preFiltros).forEach(([campoId, val]) => {
            filtrosOcorrencias.definirValor(campoId, val, false);
          });
          filtrosOcorrencias.alternarVisibilidade?.(true);
          aplicarFiltros();
          return;
        }
      } catch (e) {
        // Segue fluxo normal
      }
    }

    restaurarEstadoSessao();

    const alunoPreSelecionadoRaw = sessionStorage.getItem('erp_nova_ocorrencia_aluno');
    if (alunoPreSelecionadoRaw) {
      sessionStorage.removeItem('erp_nova_ocorrencia_aluno');
      try {
        const aluno = JSON.parse(alunoPreSelecionadoRaw);
        await abrirModal();
        if (aluno && aluno.nome) {
          definirAlunoPrincipal(aluno);
        }
      } catch (e) {
        // Ignora JSON inválido
      }
    }
  }

  function montarToolbar() {
    if (!window.ToolbarManager || !window.TableColumnManager) return;

    if (window.KeyboardShortcutsManager?.setAtalhosPagina) {
      KeyboardShortcutsManager.setAtalhosPagina('#atalhos-pagina', [
        { teclas: ['Alt', 'N'], label: 'Novo' },
        { teclas: ['Alt', 'F'], label: 'Buscar' },
        { teclas: ['2× Clique'], label: 'Termo A4' }
      ]);
    }


    toolbarInstancia = ToolbarManager.criar('#toolbar-ocorrencias', {
      id: 'toolbar-ocorrencias',
      modo: 'bloco',
      seletorDensidade: true,
      busca: {
        placeholder: 'Buscar aluno, matrícula ou envolvidos... (Alt+F)',
        debounce: 400,
        onSearch: () => aplicarFiltros()
      },
      acoes: [
        {
          id: 'novo',
          label: 'Nova Ocorrência',
          somenteIcone: true,
          variante: 'primary',
          perfis: perfisPagina,
          onClick: () => abrirModal(null)
        },
        '|',
        {
          id: 'filtrar',
          somenteIcone: true,
          onClick: () => filtrosOcorrencias?.alternarVisibilidade()
        },
        '|',
        {
          id: 'termo',
          label: 'Termo A4',
          variante: 'ghost',
          desabilitado: true,
          icone: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
          onClick: () => {
            if (ocorrenciaSelecionada) {
              const idx = ocorrenciasPagina.indexOf(ocorrenciaSelecionada);
              if (idx !== -1) imprimirTermo(idx);
            }
          }
        },
        {
          id: 'editar',
          desabilitado: true,
          somenteIcone: true,
          perfis: perfisPagina,
          onClick: () => {
            if (ocorrenciaSelecionada) abrirModal(ocorrenciaSelecionada);
          }
        },
        {
          id: 'excluir',
          desabilitado: true,
          somenteIcone: true,
          perfis: perfisPagina,
          onClick: () => {
            if (ocorrenciaSelecionada) excluir(ocorrenciaSelecionada.id, ocorrenciaSelecionada.aluno_nome || '');
          }
        },
        '|',
        {
          id: 'exportar',
          somenteIcone: true,
          opcoes: ['CSV (.csv)', 'Excel (.xlsx)', 'Lista para Impressão (PDF)'],
          onSelect: (formato) => exportarListaOcorrencias(formato)
        },
        {
          id: 'imprimir',
          somenteIcone: true,
          onClick: () => imprimirListagemCompleta()
        },
        {
          id: 'atualizar',
          somenteIcone: true,
          onClick: () => carregarLista(true, true)
        }
      ]
    });
    if (window.FilterBarManager) {
      filtrosOcorrencias = FilterBarManager.criar('#filtros-ocorrencias', {
        modo: 'bloco',
        recolhivel: true,
        abertoInicial: false,
        toolbarVinculada: toolbarInstancia,
        aplicarManual: true,
        campos: [
          { id: 'turno', label: 'Turno', tipo: 'select', opcoes: ['Manhã', 'Tarde', 'Noite', 'Integral'] },
          { id: 'tipo', label: 'Tipo', tipo: 'select', opcoes: ['Disciplinar', 'Pedagógica', 'Elogio / Mérito', 'Atraso / Saída'] },
          { id: 'gravidade', label: 'Gravidade', tipo: 'select', opcoes: ['Leve', 'Média', 'Grave', 'Positiva'] },
          {
            id: 'status',
            label: 'Status',
            tipo: 'select',
            opcoes: [
              { value: 'aberta', label: 'Aberta' },
              { value: 'em_acompanhamento', label: 'Em Acompanhamento' },
              { value: 'resolvida', label: 'Resolvida' }
            ]
          }
        ],
        onChange: () => aplicarFiltros(),
        onClear: () => {
          try {
            const salvoRaw = sessionStorage.getItem(STORAGE_KEY_ESTADO);
            if (salvoRaw) {
              const estado = JSON.parse(salvoRaw);
              estado.filtros = {};
              sessionStorage.setItem(STORAGE_KEY_ESTADO, JSON.stringify(estado));
            }
          } catch (e) {
            sessionStorage.removeItem(STORAGE_KEY_ESTADO);
          }
        }
      });
    }

    colunasOcorrencias = TableColumnManager.criar({
      id: 'ocorrencias',
      toolbarVinculada: toolbarInstancia,
      colunas: [
        {
          id: 'data_ocorrencia',
          label: 'Data',
          fixa: true,
          render: (o) => `<span style="white-space:nowrap;">${formatarDataBR(o.data_ocorrencia)}</span>`
        },
        {
          id: 'aluno_nome',
          label: 'Aluno Principal',
          fixa: true,
          render: (o) => `
            <div style="max-width: 220px; white-space: normal;">
              <strong style="display: block; line-height: 1.3;">${escapeHTML(o.aluno_nome || '-')}</strong>
              <small style="display: block; margin-top: 2px; color: var(--erp-muted);">Mat: ${escapeHTML(o.matricula || '-')}</small>
            </div>`
        },
        {
          id: 'envolvidos',
          label: 'Envolvidos',
          visivel: true,
          render: (o) => {
            const env = String(o.envolvidos || '').trim();
            return env
              ? `<div style="max-width: 180px; white-space: normal;">${escapeHTML(env)}</div>`
              : '<span style="color: var(--erp-muted); font-size: 0.85rem;">Nenhum</span>';
          }
        },

        {
          id: 'serie_turma',
          label: 'Série / Turma',
          visivel: true,
          render: (o) => escapeHTML([o.serie, o.turma].filter(Boolean).join(' - ') || '-')
        },
        {
          id: 'turno',
          label: 'Turno',
          visivel: true,
          render: (o) => escapeHTML(o.turno || '-')
        },
        {
          id: 'tipo',
          label: 'Tipo',
          visivel: true,
          render: (o) => escapeHTML(o.tipo || '-')
        },
        {
          id: 'gravidade',
          label: 'Gravidade',
          visivel: true,
          render: (o) => renderizarBadgeGravidade(o.gravidade)
        },
        {
          id: 'notificado',
          label: 'Resp. Notificado',
          visivel: false,
          render: (o) => escapeHTML(o.responsavel_notificado || 'Não')
        },
        {
          id: 'status',
          label: 'Status',
          fixa: true,
          render: (o) => renderizarBadgeStatus(o.status)
        }
      ],
      onChange: () => renderizarTabela()
    });
  }

  function registrarDelegacaoSelecaoTabela() {
    if (selecaoTabelaRegistrada) return;
    selecaoTabelaRegistrada = true;

    document.addEventListener('click', (e) => {
      const tbody = document.getElementById('ocorrencia-tbody');
      if (!tbody || !tbody.contains(e.target)) return;

      const row = e.target.closest('tr');
      if (!row || row.classList.contains('nexus-empty-row')) return;

      const idx = row.dataset.idx !== undefined
        ? Number(row.dataset.idx)
        : Array.from(tbody.rows).indexOf(row);

      const item = ocorrenciasPagina[idx];
      if (!item) return;

      definirOcorrenciaSelecionada(item, row);
    }, true);

    document.addEventListener('dblclick', (e) => {
      const tbody = document.getElementById('ocorrencia-tbody');
      if (!tbody || !tbody.contains(e.target)) return;

      const row = e.target.closest('tr');
      if (!row || row.classList.contains('nexus-empty-row')) return;

      const idx = row.dataset.idx !== undefined
        ? Number(row.dataset.idx)
        : Array.from(tbody.rows).indexOf(row);

      if (ocorrenciasPagina[idx]) imprimirTermo(idx);
    }, true);

    if (window.ContextMenuManager) {
      ContextMenuManager.registrar({
        id: 'ctx-pagina-ocorrencias',
        target: '.erp-card',
        titulo: 'Ações da Página',
        itens: () => [
          { label: 'Nova Ocorrência', atalho: 'Alt+N', onClick: () => abrirModal(null) },
          { label: 'Atualizar Lista', onClick: () => carregarLista(true, true) },
          '|',
          { label: 'Imprimir Listagem Filtrada', onClick: () => imprimirListagemCompleta() }
        ]
      });

      ContextMenuManager.registrar({
        id: 'ctx-tabela-ocorrencias',
        target: '#ocorrencia-tbody',
        seletorItem: 'tr[data-idx]',
        obterContexto: (tr) => {
          const idx = Number(tr.dataset.idx);
          const item = ocorrenciasPagina[idx];
          return item ? { item, idx, tr } : null;
        },
        onBeforeOpen: ({ item, tr }) => {
          if (!ocorrenciaSelecionada || String(ocorrenciaSelecionada.id) !== String(item.id)) {
            definirOcorrenciaSelecionada(item, tr);
          }
        },
        titulo: ({ item }) => `${item.aluno_nome || 'Estudante'} (${formatarDataBR(item.data_ocorrencia)})`,
        itens: ({ item, idx }) => [
          {
            label: 'Imprimir Termo Individual',
            atalho: '2× Clique',
            perfis: perfisPagina,
            icone: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
            onClick: () => imprimirTermo(idx)
          },
          '|',
          {
            label: 'Editar Ocorrência',
            perfis: perfisPagina,
            icone: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
            onClick: () => abrirModal(item)
          },
          {
            label: 'Excluir Ocorrência',
            perfis: perfisPagina,
            variante: 'danger',
            icone: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
            onClick: () => excluir(item.id, item.aluno_nome || '')
          }
        ]
      });
    }
  }
  function definirOcorrenciaSelecionada(item, trElemento = null) {
    const tbody = document.getElementById('ocorrencia-tbody');
    if (tbody) {
      tbody.querySelectorAll('tr').forEach((row) => {
        row.classList.remove('is-selected');
        row.style.backgroundColor = '';
        row.style.boxShadow = '';
      });
    }

    if (item && ocorrenciaSelecionada && String(ocorrenciaSelecionada.id) === String(item.id)) {
      ocorrenciaSelecionada = null;
    } else {
      ocorrenciaSelecionada = item || null;
      if (trElemento && ocorrenciaSelecionada) {
        trElemento.classList.add('is-selected');
        trElemento.style.backgroundColor = 'rgba(37, 99, 235, 0.14)';
        trElemento.style.boxShadow = 'inset 4px 0 0 var(--erp-primary, #2563eb)';
      }
    }

    const temSelecao = Boolean(ocorrenciaSelecionada);
    if (toolbarInstancia) {
      toolbarInstancia.setEstadoBotao('termo', { desabilitado: !temSelecao });
      toolbarInstancia.setEstadoBotao('editar', { desabilitado: !temSelecao });
      toolbarInstancia.setEstadoBotao('excluir', { desabilitado: !temSelecao });
    }
  }

  function renderizarBadgeGravidade(gravidade) {
    const g = String(gravidade || '').toLowerCase();
    let bg = 'rgba(100,116,139,0.16)';
    let color = '#64748b';

    if (g === 'leve') {
      bg = 'rgba(245,158,11,0.16)';
      color = '#d97706';
    } else if (g === 'média' || g === 'media') {
      bg = 'rgba(249,115,22,0.16)';
      color = '#ea580c';
    } else if (g === 'grave') {
      bg = 'rgba(239,68,68,0.16)';
      color = '#dc2626';
    } else if (g === 'positiva') {
      bg = 'rgba(16,185,129,0.16)';
      color = '#059669';
    }

    return `<span class="erp-badge" style="background:${bg}; color:${color};">${escapeHTML(gravidade || '-')}</span>`;
  }

  function renderizarBadgeStatus(status) {
    const s = String(status || '').toLowerCase();
    const classe = s === 'resolvida' ? 'ativo' : 'inativo';
    return `<span class="erp-badge ${classe}">${escapeHTML(formatarLabelStatus(status))}</span>`;
  }

  function obterFiltrosAtivos() {
    const inputTb = document.querySelector('#toolbar-ocorrencias .nexus-tb__input');
    const busca = (inputTb?.value ?? document.getElementById('ocorrencia-filtro-busca')?.value ?? '').trim();
    const f = filtrosOcorrencias?.obterValores() || {};

    return {
      busca,
      turno: (f.turno || '').trim(),
      tipo: (f.tipo || '').trim(),
      gravidade: (f.gravidade || '').trim(),
      status: (f.status || '').trim()
    };
  }

  async function carregarLista(forcar = false, isManual = false) {
    if (forcar) cachePaginas = {};
    const tbody = document.getElementById('ocorrencia-tbody');
    if (!tbody) return;

    if (!forcar && cachePaginas[paginaAtual]) {
      const emCache = cachePaginas[paginaAtual];
      ocorrenciasPagina = emCache.data;
      totalRegistros = emCache.total;
      totalPaginas = emCache.totalPaginas;
      renderizarTabela();
      return;
    }

    const isPrimeiroAcesso = !carregamentoInicialFeito;
    if (isPrimeiroAcesso && typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Carregando ocorrências...');
    }

    if (typeof TableSkeleton !== 'undefined') {
      const mapaSkeletonColunas = {
        data_ocorrencia: 'short',
        aluno_nome: 'text',
        envolvidos: 'text',
        serie_turma: 'short',
        turno: 'short',
        tipo: 'short',
        gravidade: 'badge',
        notificado: 'short',
        status: 'badge'
      };
      const colsAtivas = colunasOcorrencias ? colunasOcorrencias.obterColunasVisiveis() : [];
      const tiposSkeleton = colsAtivas.length
        ? colsAtivas.map((c) => mapaSkeletonColunas[c.id] || 'text')
        : ['short', 'text', 'text', 'short', 'short', 'short', 'badge', 'badge'];

      TableSkeleton.render('ocorrencia-tbody', itensPorPagina || 10, tiposSkeleton);
    }

    const filtros = obterFiltrosAtivos();

    try {
      const res = await erpApiGet({
        recurso: 'ocorrencias',
        pagina: paginaAtual,
        itensPorPagina,
        ...filtros
      });

      if (!res || !res.success) {
        if (!res?.authError && !res?.accessDenied && typeof Toast !== 'undefined') {
          Toast.erro('Erro ao Listar', res?.error || 'Falha ao carregar ocorrências.');
        }
        return;
      }

      ocorrenciasPagina = Array.isArray(res.data) ? res.data : [];
      totalRegistros = res.total ?? ocorrenciasPagina.length;
      paginaAtual = res.paginaAtual || paginaAtual;
      totalPaginas = res.totalPaginas || Math.max(1, Math.ceil(totalRegistros / itensPorPagina));

      cachePaginas[paginaAtual] = {
        data: ocorrenciasPagina,
        total: totalRegistros,
        totalPaginas
      };

      renderizarTabela();
    } catch (err) {
      if (typeof Toast !== 'undefined') {
        Toast.erro('Erro de Conexão', err.message || 'Não foi possível buscar as ocorrências.');
      }
    } finally {
      if (isPrimeiroAcesso) {
        carregamentoInicialFeito = true;
        if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      }
    }
  }

  function renderizarTabela() {
    const tbody = document.getElementById('ocorrencia-tbody');
    if (!tbody) return;

    const colsAtivas = colunasOcorrencias ? colunasOcorrencias.obterColunasVisiveis() : [];
    const tableEl = tbody.closest('table');
    const thead = tableEl?.querySelector('thead');

    if (thead && colsAtivas.length) {
      thead.innerHTML = '';
      const trHead = document.createElement('tr');
      colsAtivas.forEach((c) => {
        const th = document.createElement('th');
        th.textContent = c.label;
        trHead.appendChild(th);
      });
      thead.appendChild(trHead);
    }

    definirOcorrenciaSelecionada(null);
    atualizarControlesPaginacao();

    const colspan = colsAtivas.length || 8;

    if (!ocorrenciasPagina.length) {
      const f = obterFiltrosAtivos();
      const temFiltrosAtivos = Boolean(f.busca || f.turno || f.tipo || f.gravidade || f.status);

      if (typeof EmptyStateManager !== 'undefined') {
        EmptyStateManager.renderTabela({
          tbody: '#ocorrencia-tbody',
          colspan,
          temFiltrosAtivos,
          onLimparFiltros: () => {
            limparFiltros();
            aplicarFiltros();
          },
          onAtualizar: () => carregarLista(true, true)
        });
      } else {
        tbody.innerHTML = '';
        const trVazio = document.createElement('tr');
        const tdVazio = document.createElement('td');
        tdVazio.colSpan = colspan;
        tdVazio.style.cssText = 'text-align:center; padding:24px; color:var(--erp-muted);';
        tdVazio.textContent = 'Nenhuma ocorrência exibida.';
        trVazio.appendChild(tdVazio);
        tbody.appendChild(trVazio);
      }
      return;
    }

    tbody.innerHTML = '';
    ocorrenciasPagina.forEach((o, idx) => {
      const tr = document.createElement('tr');
      tr.dataset.idx = String(idx);
      tr.style.cursor = 'pointer';
      tr.title = 'Clique para selecionar · Duplo clique para imprimir o Termo';

      colsAtivas.forEach((col) => {
        const td = document.createElement('td');
        td.innerHTML = col.render(o);
        tr.appendChild(td);
      });

      tbody.appendChild(tr);
    });

    salvarEstadoSessao();
  }

    function salvarEstadoSessao() {
    try {
      const inputTb = document.querySelector('#toolbar-ocorrencias .nexus-tb__input');
      sessionStorage.setItem(STORAGE_KEY_ESTADO, JSON.stringify({
        paginaAtual,
        itensPorPagina,
        totalRegistros,
        totalPaginas,
        listaAtual: ocorrenciasPagina,
        busca: inputTb?.value || '',
        filtros: filtrosOcorrencias?.obterValores() || {}
      }));
    } catch (e) {
      // Ignora erro caso ultrapasse o limite do storage
    }
  }

  function restaurarEstadoSessao() {
    const raw = sessionStorage.getItem(STORAGE_KEY_ESTADO);
    if (!raw) {
      renderizarTabela();
      return;
    }

    try {
      const salvo = JSON.parse(raw);
      paginaAtual = salvo.paginaAtual || 1;
      itensPorPagina = salvo.itensPorPagina || 10;

      const inputTb = document.querySelector('#toolbar-ocorrencias .nexus-tb__input');
      if (inputTb && salvo.busca) inputTb.value = salvo.busca;

      if (salvo.filtros && filtrosOcorrencias) {
        Object.entries(salvo.filtros).forEach(([campoId, val]) => {
          filtrosOcorrencias.definirValor(campoId, val, false);
        });
      }

      if (Array.isArray(salvo.listaAtual) && salvo.listaAtual.length > 0) {
        ocorrenciasPagina = salvo.listaAtual;
        totalRegistros = salvo.totalRegistros ?? ocorrenciasPagina.length;
        totalPaginas = salvo.totalPaginas || 1;
        renderizarTabela();
        return;
      }
    } catch (e) {
      // Segue para estado limpo se o cache estiver inválido
    }
    renderizarTabela();
  }


  function atualizarControlesPaginacao() {
    const inicio = totalRegistros === 0 ? 0 : (paginaAtual - 1) * itensPorPagina + 1;
    const fim = Math.min(paginaAtual * itensPorPagina, totalRegistros);

    const infoEl = document.getElementById('ocorrencia-paginacao-info');
    if (infoEl) infoEl.textContent = `Exibindo ${inicio}–${fim} de ${totalRegistros} registros`;

    const pagEl = document.getElementById('ocorrencia-pagina-atual');
    if (pagEl) pagEl.textContent = `Página ${paginaAtual} de ${totalPaginas}`;

    ['ocorrencia-btn-first', 'ocorrencia-btn-prev'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual <= 1;
    });
    ['ocorrencia-btn-next', 'ocorrencia-btn-last'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = paginaAtual >= totalPaginas;
    });
  }
  function removerAlunoChip(indice) {
    const veioDaFicha = sessionStorage.getItem('erp_ocorrencia_origem_ficha') === '1';
    if (veioDaFicha && indice === 0) {
      if (typeof Toast !== 'undefined') {
        Toast.aviso('Aluno Vinculado', 'O estudante principal não pode ser removido nesta ficha.');
      }
      return;
    }

    alunosSelecionados.splice(indice, 1);
    window.DirtyFormGuard?.marcarComoAlterado(document.getElementById('modal-ocorrencia'));
    renderizarChipsAlunos();
  }

    async function imprimirListagemCompleta() {
    if (typeof NexusExportUtils === 'undefined') return;

    const filtros = obterFiltrosAtivos();
    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Preparando impressão...');

    try {
      const res = await erpApiGet({
        recurso: 'ocorrencias',
        todos: true,
        pagina: 1,
        itensPorPagina: Math.max(totalRegistros, 9999),
        ...filtros
      });

      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res?.success || !res.data?.length) {
        if (typeof Toast !== 'undefined') Toast.aviso('Sem Registros', 'Nenhuma ocorrência encontrada para impressão.');
        return;
      }

      const colunasAtivasIds = colunasOcorrencias
        ? colunasOcorrencias.obterColunasVisiveis().map((c) => c.id)
        : ['data_ocorrencia', 'aluno_nome', 'envolvidos', 'serie_turma', 'turno', 'tipo', 'gravidade', 'status'];

      const payloadImpressao = {
        ocorrencias: res.data,
        busca: filtros.busca || '',
        filtros,
        colunas: colunasAtivasIds
      };

      try {
        sessionStorage.setItem(STORAGE_KEY_PRINT_LISTA, JSON.stringify(payloadImpressao));
        localStorage.setItem(STORAGE_KEY_PRINT_LISTA, JSON.stringify(payloadImpressao));
      } catch (e) {
        // Ignora erro de quota
      }

      await NexusExportUtils.abrirImpressao({
        url: urlImpressaoLista,
        storageKey: STORAGE_KEY_PRINT_LISTA,
        payload: payloadImpressao
      });
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro', 'Falha ao obter registros para impressão.');
    }
  }

  async function buscarAlunos() {
    const inputBusca = document.getElementById('ocorrencia-busca-aluno');
    const containerResultados = document.getElementById('ocorrencia-resultados-alunos');
    const btnBuscar = document.getElementById('btn-buscar-aluno-ocorrencia');
    if (!inputBusca || !containerResultados) return;

    const termo = inputBusca.value.trim();
    if (!termo) {
      if (typeof Toast !== 'undefined') Toast.aviso('Atenção', 'Digite um nome ou matrícula para buscar.');
      inputBusca.focus();
      return;
    }

    const executarPesquisa = async () => {
      if (typeof TableSkeleton !== 'undefined' && TableSkeleton.initStyles) {
        TableSkeleton.initStyles();
      }

      containerResultados.style.display = 'block';
      containerResultados.innerHTML = Array(3).fill(`
        <div style="padding:10px 14px; border-bottom:1px solid var(--erp-border); display:flex; justify-content:space-between; align-items:center; gap:10px;">
          <div style="flex:1;">
            <span class="erp-skeleton-box" style="width: 62%; height: 14px; display:block; margin-bottom:6px;"></span>
            <span class="erp-skeleton-box" style="width: 44%; height: 11px; display:block;"></span>
          </div>
          <span class="erp-skeleton-box" style="width: 84px; height: 28px; border-radius: 6px; flex-shrink:0;"></span>
        </div>
      `).join('');

      try {
        const res = await erpApiGet({
          recurso: 'alunos',
          pagina: 1,
          itensPorPagina: 25,
          busca: termo
        });

        if (!res.success) {
          containerResultados.innerHTML = `<div style="padding:12px; color:#ef4444; font-size:0.9rem;">${escapeHTML(res.error || 'Erro ao buscar alunos.')}</div>`;
          return;
        }

        resultadosBuscaAlunos = res.data || [];

        if (!resultadosBuscaAlunos.length) {
          containerResultados.innerHTML = '<div style="padding:12px; color:var(--erp-muted); font-size:0.9rem;">Nenhum aluno encontrado com esse termo.</div>';
          return;
        }

        containerResultados.innerHTML = resultadosBuscaAlunos.map((a, idx) => {
          const infoTurma = [a.serie, a.turma, a.turno].filter(Boolean).join(' • ') || 'Sem turma definida';
          const jaAdicionado = alunosSelecionados.some((sel) => String(sel.matricula) === String(a.matricula));

          return `
            <div
              onclick="OcorrenciasPage.selecionarAluno(${idx})"
              style="padding:10px 14px; border-bottom:1px solid var(--erp-border); cursor:pointer; display:flex; justify-content:space-between; align-items:center; gap:10px; transition:background 0.15s;"
              onmouseover="this.style.background='var(--erp-control-bg)'"
              onmouseout="this.style.background='transparent'"
            >
              <div>
                <div style="font-weight:600; color:var(--erp-text); font-size:0.92rem;">${escapeHTML(a.nome)}</div>
                <div style="font-size:0.8rem; color:var(--erp-muted);">Matrícula: <strong>${escapeHTML(a.matricula)}</strong> | ${escapeHTML(infoTurma)}</div>
              </div>
              <span class="erp-btn sm ${jaAdicionado ? 'secondary' : ''}" style="pointer-events:none;">
                ${jaAdicionado ? '✓ Adicionado' : '+ Adicionar'}
              </span>
            </div>
          `;
        }).join('');
      } catch (err) {
        containerResultados.innerHTML = '<div style="padding:12px; color:#ef4444; font-size:0.9rem;">Falha de conexão ao buscar alunos.</div>';
      }
    };

    if (btnBuscar && typeof BtnLoader !== 'undefined') {
      await BtnLoader.executar(btnBuscar, executarPesquisa, 'Buscando...');
    } else {
      await executarPesquisa();
    }
  }

  function selecionarAluno(indice) {
    const aluno = resultadosBuscaAlunos.at(indice);
    if (!aluno) return;

    const jaExiste = alunosSelecionados.some((a) => String(a.matricula) === String(aluno.matricula));
    if (jaExiste) {
      if (typeof Toast !== 'undefined') Toast.aviso('Já incluído', `${aluno.nome} já está na lista desta ocorrência.`);
      return;
    }

    alunosSelecionados.push({
      matricula: aluno.matricula || '',
      nome: aluno.nome || '',
      serie: aluno.serie || '',
      turma: aluno.turma || '',
      turno: aluno.turno || ''
    });

    window.DirtyFormGuard?.marcarComoAlterado(document.getElementById('modal-ocorrencia'));
    renderizarChipsAlunos();

    const inputBusca = document.getElementById('ocorrencia-busca-aluno');
    if (inputBusca) {
      inputBusca.value = '';
      inputBusca.focus();
    }

    const containerResultados = document.getElementById('ocorrencia-resultados-alunos');
    if (containerResultados) {
      containerResultados.style.display = 'none';
      containerResultados.innerHTML = '';
    }
  }


  function renderizarChipsAlunos() {
    const container = document.getElementById('ocorrencia-alunos-chips');
    const contador = document.getElementById('ocorrencia-qtd-chips');

    if (contador) contador.textContent = alunosSelecionados.length;
    if (!container) return;

    if (!alunosSelecionados.length) {
      container.innerHTML = '<span style="color:var(--erp-muted); font-size:0.86rem;">Nenhum aluno selecionado. O 1º adicionado será o aluno principal e os demais serão envolvidos.</span>';
      return;
    }

    const veioDaFicha = sessionStorage.getItem('erp_ocorrencia_origem_ficha') === '1';

    container.innerHTML = alunosSelecionados.map((a, idx) => {
      const isPrincipal = idx === 0;
      const bloquearRemocao = isPrincipal && veioDaFicha;
      const detalhe = [a.serie, a.turma, a.turno].filter(Boolean).join('/');
      const infoExtra = [a.matricula, detalhe].filter(Boolean).join(' • ');

      const badgeRole = isPrincipal
        ? '<span style="background:var(--erp-primary); color:#fff; font-size:0.7rem; padding:2px 7px; border-radius:99px; text-transform:uppercase; letter-spacing:0.3px;">Principal</span>'
        : '<span style="background:rgba(100,116,139,0.2); color:var(--erp-text); font-size:0.7rem; padding:2px 7px; border-radius:99px; text-transform:uppercase; letter-spacing:0.3px;">Envolvido</span>';

      const acaoChip = bloquearRemocao
        ? '<span title="Estudante vinculado a esta ficha" style="font-size:0.8rem; opacity:0.75; margin-left:2px;">🔒</span>'
        : `<button
            type="button"
            onclick="OcorrenciasPage.removerAlunoChip(${idx})"
            title="Remover aluno"
            style="background:none; border:none; color:inherit; cursor:pointer; font-weight:700; font-size:0.95rem; padding:0 2px; line-height:1;"
          >✕</button>`;

      return `
        <span style="display:inline-flex; align-items:center; gap:8px; padding:6px 12px; border-radius:99px; background:${isPrincipal ? 'rgba(59,130,246,0.14)' : 'var(--erp-surface)'}; color:${isPrincipal ? 'var(--erp-primary)' : 'var(--erp-text)'}; border:1px solid ${isPrincipal ? 'rgba(59,130,246,0.35)' : 'var(--erp-border)'}; font-size:0.84rem; font-weight:600;">
          ${badgeRole}
          <span>${escapeHTML(a.nome)} ${infoExtra ? `<small style="opacity:0.8;">(${escapeHTML(infoExtra)})</small>` : ''}</span>
          ${acaoChip}
        </span>
      `;
    }).join('');
  }

  function definirAlunoPrincipal(aluno) {
    if (!aluno || !aluno.nome) return;
    alunosSelecionados = [{
      matricula: aluno.matricula || '',
      nome: aluno.nome || '',
      serie: aluno.serie || '',
      turma: aluno.turma || '',
      turno: aluno.turno || ''
    }];
    renderizarChipsAlunos();
  }

  function aplicarFiltros() {
    carregamentoInicialFeito = true;
    paginaAtual = 1;
    carregarLista(true);
  }

  function limparFiltros() {
    const buscaEl = document.getElementById('ocorrencia-filtro-busca');
    if (buscaEl) buscaEl.value = '';

    const inputTb = document.querySelector('#toolbar-ocorrencias .nexus-tb__input');
    if (inputTb) inputTb.value = '';

    if (filtrosOcorrencias && typeof filtrosOcorrencias.limpar === 'function') {
      filtrosOcorrencias.limpar(false);
    }
  }

  function alterarTamanhoPagina() {
    itensPorPagina = Number(document.getElementById('ocorrencia-itens-pagina')?.value || 10);
    paginaAtual = 1;
    carregarLista(true);
  }

  function mudarPagina(nova) {
    if (nova < 1 || nova > totalPaginas || nova === paginaAtual) return;
    paginaAtual = nova;
    carregarLista(false);
  }
  async function abrirModal(ocorrencia = null) {
    let modal = document.getElementById('modal-ocorrencia');
    if (!modal) {
      try {
        const resp = await fetch('../pages/modals/modal-ocorrencia.html');
        if (!resp.ok) throw new Error('Falha ao carregar o modal de ocorrências.');
        const htmlTexto = await resp.text();

        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlTexto, 'text/html');
        modal = doc.getElementById('modal-ocorrencia');

        if (modal) {
          document.body.appendChild(modal);
        }
      } catch (err) {
        if (typeof Toast !== 'undefined') {
          Toast.erro('Erro', 'Não foi possível abrir o formulário de ocorrência.');
        }
        return;
      }
    }

    if (!modal) return;

    if (!document.getElementById('erp-modal-anim-style')) {
      const style = document.createElement('style');
      style.id = 'erp-modal-anim-style';
      style.textContent = `
        .erp-modal {
          opacity: 0;
          visibility: hidden;
          transition: opacity 0.25s ease, visibility 0.25s ease;
        }
        .erp-modal > .erp-card {
          transform: translateY(16px) scale(0.97);
          opacity: 0;
          transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s ease;
        }
        .erp-modal.show {
          opacity: 1 !important;
          visibility: visible !important;
        }
        .erp-modal.show > .erp-card {
          transform: translateY(0) scale(1) !important;
          opacity: 1 !important;
        }
      `;
      document.head.appendChild(style);
    }

    document.getElementById('form-ocorrencia').reset();
    document.getElementById('ocorrencia-id').value = ocorrencia?.id || '';
    document.getElementById('modal-ocorrencia-titulo').textContent = ocorrencia ? 'Editar Ocorrência' : 'Nova Ocorrência';

    const containerResultados = document.getElementById('ocorrencia-resultados-alunos');
    if (containerResultados) {
      containerResultados.style.display = 'none';
      containerResultados.innerHTML = '';
    }

    const campoBusca = document.getElementById('ocorrencia-busca-aluno');
    const btnBuscar = document.getElementById('btn-buscar-aluno-ocorrencia');
    if (campoBusca) {
      campoBusca.value = '';
      campoBusca.disabled = false;
    }
    if (btnBuscar) btnBuscar.disabled = false;

    if (ocorrencia) {
      alunosSelecionados = [];

      if (ocorrencia.aluno_nome) {
        alunosSelecionados.push({
          matricula: ocorrencia.matricula || '',
          nome: ocorrencia.aluno_nome,
          serie: ocorrencia.serie || '',
          turma: ocorrencia.turma || '',
          turno: ocorrencia.turno || ''
        });
      }

      const listaEnvolvidos = String(ocorrencia.envolvidos || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

      listaEnvolvidos.forEach((item) => {
        const match = item.match(/^(.*?)\s*\(([^)]+)\)$/);
        if (match) {
          alunosSelecionados.push({ nome: match.at(1).trim(), matricula: match.at(2).trim(), serie: '', turma: '', turno: '' });
        } else {
          alunosSelecionados.push({ nome: item, matricula: '', serie: '', turma: '', turno: '' });
        }
      });

      document.getElementById('ocorrencia-data').value = String(ocorrencia.data_ocorrencia || '').split('T').at(0);
      document.getElementById('ocorrencia-tipo').value = ocorrencia.tipo || 'Disciplinar';
      document.getElementById('ocorrencia-gravidade').value = ocorrencia.gravidade || 'Leve';
      document.getElementById('ocorrencia-notificado').value = ocorrencia.responsavel_notificado || 'Não';
      document.getElementById('ocorrencia-status').value = ocorrencia.status || 'aberta';
      document.getElementById('ocorrencia-descricao').value = ocorrencia.descricao || '';
    } else {
      alunosSelecionados = [];
      const hoje = new Date().toISOString().split('T').at(0);
      document.getElementById('ocorrencia-data').value = hoje;
    }

    renderizarChipsAlunos();

    modal.style.display = 'flex';
    requestAnimationFrame(() => {
      modal.classList.add('show');
      window.DirtyFormGuard?.registrarEstadoLimpo(modal);
    });
  }

  function fecharModal(limparOrigem = true) {
    const modal = document.getElementById('modal-ocorrencia');
    if (!modal) return;

    window.DirtyFormGuard?.registrarEstadoLimpo(modal);
    if (limparOrigem) {
      sessionStorage.removeItem('erp_ocorrencia_origem_ficha');
    }
    modal.classList.remove('show');
    setTimeout(() => {
      modal.style.display = 'none';
    }, 250);
  }

  function editar(id) {
    const ocorrencia = ocorrenciasPagina.find((o) => String(o.id) === String(id));
    if (ocorrencia) abrirModal(ocorrencia);
  }
  async function salvar(event) {
    event.preventDefault();
    if (salvandoEmAndamento) return;

    if (window.NetworkStatusManager && !NetworkStatusManager.validarAntesDeEnviar()) {
      return;
    }

    if (!alunosSelecionados.length) {
      if (typeof Toast !== 'undefined') Toast.aviso('Aluno Obrigatório', 'Adicione pelo menos um aluno antes de salvar.');
      else await ModalAlert.erro('Aluno Obrigatório', 'Adicione pelo menos um aluno antes de salvar.');
      document.getElementById('ocorrencia-busca-aluno')?.focus();
      return;
    }

    salvandoEmAndamento = true;

    const alunoPrincipal = alunosSelecionados.at(0);
    const demaisEnvolvidos = alunosSelecionados
      .slice(1)
      .map((a) => (a.matricula ? `${a.nome} (${a.matricula})` : a.nome))
      .join(', ');

    const id = document.getElementById('ocorrencia-id').value;
    const isEdicao = Boolean(id);
    const payload = {
      acao: isEdicao ? 'editar_ocorrencia' : 'criar_ocorrencia',
      id,
      matricula: alunoPrincipal.matricula || '',
      aluno_nome: alunoPrincipal.nome || '',
      envolvidos: demaisEnvolvidos,
      serie: alunoPrincipal.serie || '',
      turma: alunoPrincipal.turma || '',
      turno: alunoPrincipal.turno || '',
      data_ocorrencia: document.getElementById('ocorrencia-data').value,
      tipo: document.getElementById('ocorrencia-tipo').value,
      gravidade: document.getElementById('ocorrencia-gravidade').value,
      responsavel_notificado: document.getElementById('ocorrencia-notificado').value,
      status: document.getElementById('ocorrencia-status').value,
      descricao: document.getElementById('ocorrencia-descricao').value.trim()
    };

    const naTelaDaFicha =
      sessionStorage.getItem('erp_ocorrencia_origem_ficha') === '1' ||
      Boolean(document.getElementById('ficha-ocorrencias-tbody'));

    fecharModal(false);

    const btnSalvar = document.getElementById('ocorrencia-btn-salvar');
    const executarSalvamento = async () => {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Salvando ocorrência...');
      try {
        const res = await erpApiPost(payload);
        if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

        if (!res.success) {
          if (typeof Toast !== 'undefined') Toast.erro('Erro ao Salvar', res.error || 'Não foi possível salvar a ocorrência.');
          else await ModalAlert.erro('Erro ao Salvar', res.error || 'Não foi possível salvar a ocorrência.');
          const modal = document.getElementById('modal-ocorrencia');
          if (modal) {
            modal.style.display = 'flex';
            requestAnimationFrame(() => modal.classList.add('show'));
          }
          return;
        }

        sessionStorage.removeItem('erp_ocorrencia_origem_ficha');

        if (naTelaDaFicha) {
          if (typeof FichaAlunoPage !== 'undefined' && typeof FichaAlunoPage.recarregarHistorico === 'function') {
            await FichaAlunoPage.recarregarHistorico();
          }
        } else {
          await carregarLista(true);
          if (typeof TableRowHighlight !== 'undefined') {
            const idxDestaque = isEdicao
              ? Math.max(0, ocorrenciasPagina.findIndex((o) => String(o.id) === String(id)))
              : 0;
            TableRowHighlight.destacarPorIndice('#ocorrencia-tbody', idxDestaque);
          }
        }

        if (typeof Toast !== 'undefined') Toast.sucesso('Sucesso', res.message || 'Ocorrência salva com sucesso!');
        else await ModalAlert.sucesso('Sucesso', res.message);
      } catch (err) {
        if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
        if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
        else await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      } finally {
        salvandoEmAndamento = false;
      }
    };

    if (btnSalvar && typeof BtnLoader !== 'undefined') {
      await BtnLoader.executar(btnSalvar, executarSalvamento, 'Salvando...');
    } else {
      await executarSalvamento();
    }
  }

  async function excluir(id, alunoNome) {
    const ok = window.ModalManager?.confirmar
      ? await ModalManager.confirmar({
          titulo: 'Excluir Ocorrência',
          mensagem: `Deseja realmente excluir esta ocorrência de "${alunoNome}"?`,
          textoConfirmar: 'Sim, excluir',
          perigo: true
        })
      : await ModalAlert.confirmar(
          'Excluir Ocorrência',
          `Deseja realmente excluir esta ocorrência de "${alunoNome}"?`,
          'Sim, excluir',
          'Cancelar'
        );
    if (!ok) return;

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Excluindo ocorrência...');
    try {
      const res = await erpApiPost({ acao: 'excluir_ocorrencia', id });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res.success) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro ao Excluir', res.error || 'Não foi possível excluir.');
        else await ModalAlert.erro('Erro ao Excluir', res.error || 'Não foi possível excluir.');
        return;
      }

      await carregarLista(true);
      if (typeof Toast !== 'undefined') Toast.sucesso('Excluída', res.message || 'Ocorrência removida.');
      else await ModalAlert.sucesso('Excluída', res.message);
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      else await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  async function imprimirTermo(indice) {
    const pos = Number(indice);
    if (Number.isNaN(pos) || pos < 0 || pos >= ocorrenciasPagina.length) return;

    const ocorrencia = ocorrenciasPagina.at(pos);
    if (!ocorrencia) return;

    let dadosEscola = null;
    try {
      const cacheCfg = localStorage.getItem('erp_escola');
      if (cacheCfg) {
        dadosEscola = JSON.parse(cacheCfg);
      } else {
        const resCfg = await erpApiGet({ recurso: 'escola' });
        if (resCfg && resCfg.success && resCfg.data) {
          dadosEscola = resCfg.data;
          localStorage.setItem('erp_escola', JSON.stringify(dadosEscola));
        }
      }
    } catch (e) {
      dadosEscola = null;
    }

    localStorage.setItem('erp_print_ocorrencia_payload', JSON.stringify({
      ocorrencia,
      escola: dadosEscola
    }));

    const largura = window.screen.availWidth || 1280;
    const altura = window.screen.availHeight || 800;
    const janela = window.open(
      `../pages/imprimir-ocorrencia.html?t=${Date.now()}`,
      '_blank',
      `width=${largura},height=${altura},top=0,left=0,scrollbars=yes,resizable=yes`
    );

    if (janela) {
      janela.moveTo(0, 0);
      janela.resizeTo(largura, altura);
    }
  }

  return {
    init,
    buscarAlunos,
    selecionarAluno,
    removerAlunoChip,
    carregarLista,
    aplicarFiltros,
    limparFiltros,
    alterarTamanhoPagina,
    mudarPagina,
    abrirModal,
    fecharModal,
    editar,
    salvar,
    excluir,
    definirAlunoPrincipal,
    imprimirTermo,
    exportarCSV: () => exportarListaOcorrencias('CSV'),
    imprimirListagemCompleta,
    selecionarOcorrencia: definirOcorrenciaSelecionada
  };
})();
