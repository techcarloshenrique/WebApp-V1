window.AlunosPage = window.AlunosPage || (() => {
  let alunosPagina = [];
  let paginaAtual = 1;
  let itensPorPagina = 10;
  let totalRegistros = 0;
  let totalPaginas = 1;
  let cachePaginas = {};
  let alunoAtualFicha = null;
  let carregamentoInicialFeito = false;
  let alunoSelecionado = null;
  let selecaoTabelaRegistrada = false;
  let toolbarInstancia = null;
  let filtrosAlunos = null;
  let colunasAlunos = null;
  let ordenacaoAtual = { coluna: null, direcao: 'asc' };
  const urlImpressao = '../pages/relatorios/imprimir-lista-alunos.html';
  const perfisPagina = window.PAGINAS_ERP?.alunos?.perfis || [];
  

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function init() {
    const tbody = document.getElementById('aluno-tbody');
    if (!tbody) {
      requestAnimationFrame(init);
      return;
    }

    // Limpa o cache de opções de filtros se o usuário atualizou a página (F5)
    const navEntry = performance.getEntriesByType?.('navigation')?.[0];
    if (navEntry && navEntry.type === 'reload') {
      sessionStorage.removeItem('erp_sistema_config_filtros_alunos');
    }


    carregamentoInicialFeito = false;
    alunoSelecionado = null;

    montarToolbar();
    registrarDelegacaoSelecaoTabela();

    if (typeof carregarOpcoesFiltrosSistema === 'function') {
      carregarOpcoesFiltrosSistema().then(() => {
        if (filtrosAlunos && window._filtrosPendentesAlunos) {
          Object.entries(window._filtrosPendentesAlunos).forEach(([campoId, val]) => {
            filtrosAlunos.definirValor(campoId, val, false);
          });
          delete window._filtrosPendentesAlunos;
        }
      });
    }

    const btnPrev = document.getElementById('aluno-btn-prev');
    const btnNext = document.getElementById('aluno-btn-next');
    const btnLast = document.getElementById('aluno-btn-last');

    if (btnPrev) btnPrev.onclick = () => mudarPagina(paginaAtual - 1);
    if (btnNext) btnNext.onclick = () => mudarPagina(paginaAtual + 1);
    if (btnLast) btnLast.onclick = () => mudarPagina(totalPaginas);

    const estadoSalvoRaw = sessionStorage.getItem('erp_alunos_estado_lista');
    if (estadoSalvoRaw) {
      sessionStorage.removeItem('erp_alunos_estado_lista');
      try {
        const estado = JSON.parse(estadoSalvoRaw);
        paginaAtual = estado.paginaAtual || 1;
        itensPorPagina = estado.itensPorPagina || 10;

        const selectTam = document.getElementById('aluno-itens-pagina');
        const buscaEl = document.getElementById('aluno-filtro-busca');
        const turnoEl = document.getElementById('aluno-filtro-turno');
        const statusEl = document.getElementById('aluno-filtro-status');

        if (selectTam) selectTam.value = String(itensPorPagina);
        if (buscaEl) buscaEl.value = estado.busca || '';
        if (turnoEl) turnoEl.value = estado.turno || '';
        if (statusEl) statusEl.value = estado.status || '';

        const inputTb = document.querySelector('#toolbar-alunos .nexus-tb__input');
        if (inputTb && estado.busca) inputTb.value = estado.busca;

        if (estado.filtros) {
          window._filtrosPendentesAlunos = estado.filtros;
          if (filtrosAlunos) {
            Object.entries(estado.filtros).forEach(([campoId, val]) => {
              filtrosAlunos.definirValor(campoId, val, false);
            });
          }
        }

        if (Array.isArray(estado.listaAtual) && estado.listaAtual.length > 0) {
          alunosPagina = estado.listaAtual;
          totalRegistros = estado.totalRegistros ?? alunosPagina.length;
          totalPaginas = estado.totalPaginas || 1;
          renderizarTabela();
          return;
        }
      } catch (e) {
        // Segue fluxo normal se falhar
      }
    }

    // Inicia a tela limpa, sem disparar consulta automática ao servidor
    alunosPagina = [];
    paginaAtual = 1;
    totalRegistros = 0;
    totalPaginas = 1;
    cachePaginas = {};

    const select = document.getElementById('aluno-itens-pagina');
    if (select) itensPorPagina = Number(select.value || 10);

    atualizarControlesPaginacao();
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--erp-muted); padding:28px;">Utilize a busca, aplique um filtro ou clique em <strong>Atualizar</strong> para listar os estudantes.</td></tr>';
  }



  function registrarDelegacaoSelecaoTabela() {
    if (selecaoTabelaRegistrada) return;
    selecaoTabelaRegistrada = true;

    document.addEventListener('click', (e) => {
      const tbody = document.getElementById('aluno-tbody');
      if (!tbody || !tbody.contains(e.target)) return;

      const row = e.target.closest('tr');
      if (!row) return;

      const idx = row.dataset.idx !== undefined
        ? Number(row.dataset.idx)
        : Array.from(tbody.rows).indexOf(row);

      const aluno = alunosPagina[idx];
      if (!aluno) return;

      definirAlunoSelecionado(aluno, row);
    }, true);

    document.addEventListener('dblclick', (e) => {
      const tbody = document.getElementById('aluno-tbody');
      if (!tbody || !tbody.contains(e.target)) return;

      const row = e.target.closest('tr');
      if (!row) return;

      const idx = row.dataset.idx !== undefined
        ? Number(row.dataset.idx)
        : Array.from(tbody.rows).indexOf(row);

      if (alunosPagina[idx]) irParaFicha(idx);
    }, true);

    ContextMenuManager.registrar({
      id: 'ctx-pagina-alunos',
      target: '.erp-card',
      titulo: 'Ações da Página',
      itens: () => [
        { label: 'Novo Aluno', atalho: 'Alt+N', onClick: () => abrirModal(null) },
        { label: 'Atualizar Lista', onClick: () => carregarLista(true, true) },
        '|',
        { label: 'Imprimir Listagem Filtrada', onClick: () => abrirImpressaoFiltrada() }
      ]
    });

    if (window.ContextMenuManager) {
      ContextMenuManager.registrar({
        id: 'ctx-tabela-alunos',
        target: '#aluno-tbody',
        seletorItem: 'tr[data-idx]',
        obterContexto: (tr) => {
          const idx = Number(tr.dataset.idx);
          const aluno = alunosPagina[idx];
          return aluno ? { aluno, idx, tr } : null;
        },
        onBeforeOpen: ({ aluno, tr }) => {
          // Destaca visualmente a linha clicada com o botão direito
          if (!alunoSelecionado || String(alunoSelecionado.id || alunoSelecionado.matricula) !== String(aluno.id || aluno.matricula)) {
            definirAlunoSelecionado(aluno, tr);
          }
        },
        titulo: ({ aluno }) => `${aluno.nome} (${aluno.matricula || '-'})`,
        itens: ({ aluno, idx }) => {
          const foneBruto = String(aluno.whatsapp || aluno.telefone || '').split(/[,;/]+/)[0] || '';
          let foneLimpo = foneBruto.replace(/\D/g, '');
          if (foneLimpo.length === 10 || foneLimpo.length === 11) foneLimpo = '55' + foneLimpo;

          return [
            {
              label: 'Abrir Ficha Completa',
              atalho: '2× Clique',
              perfis: perfisPagina,
              icone: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
              onClick: () => irParaFicha(idx)
            },
            {
              label: 'Resumo Rápido',
              perfis: perfisPagina,
              icone: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
              onClick: () => abrirDrawerResumo(aluno)
            },
            '|',
            {
              label: 'Enviar WhatsApp',
              perfis: perfisPagina,
              variante: 'success',
              desabilitado: foneLimpo.length < 12,
              icone: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
              onClick: () => {
                const msg = encodeURIComponent(`Olá! Entramos em contato pela secretaria escolar referente ao(à) estudante ${aluno.nome}.`);
                window.open(`https://wa.me{foneLimpo}?text=${msg}`, '_blank');
              }
            },
            {
              label: 'Copiar Matrícula',
              perfis: perfisPagina,
              icone: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
              onClick: () => {
                navigator.clipboard?.writeText(String(aluno.matricula || ''));
                if (typeof Toast !== 'undefined') Toast.info('Copiado', `Matrícula ${aluno.matricula} copiada.`);
              }
            },
            '|',
            {
              label: 'Editar Cadastro',
              perfis: perfisPagina,
              icone: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
              onClick: () => abrirModal(aluno)
            },
            {
              label: 'Excluir Estudante',
              perfis: perfisPagina,
              variante: 'danger',
              icone: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
              onClick: () => excluir(aluno.id, aluno.nome)
            }
          ];
        }
      });
    }



  }

  function definirAlunoSelecionado(aluno, trElemento = null) {
    const tbody = document.getElementById('aluno-tbody');
    if (tbody) {
      tbody.querySelectorAll('tr').forEach((row) => {
        row.classList.remove('is-selected');
        row.style.backgroundColor = '';
        row.style.boxShadow = '';
      });
    }

    if (aluno && alunoSelecionado && String(alunoSelecionado.id || alunoSelecionado.matricula) === String(aluno.id || aluno.matricula)) {
      alunoSelecionado = null;
    } else {
      alunoSelecionado = aluno || null;
      if (trElemento && alunoSelecionado) {
        trElemento.classList.add('is-selected');
        trElemento.style.backgroundColor = 'rgba(37, 99, 235, 0.14)';
        trElemento.style.boxShadow = 'inset 4px 0 0 var(--erp-primary, #2563eb)';
      }
    }

    const temSelecao = Boolean(alunoSelecionado);
    if (toolbarInstancia) {
      toolbarInstancia.setEstadoBotao('resumo', { desabilitado: !temSelecao });
      toolbarInstancia.setEstadoBotao('ficha', { desabilitado: !temSelecao });
      toolbarInstancia.setEstadoBotao('editar', { desabilitado: !temSelecao });
      toolbarInstancia.setEstadoBotao('excluir', { desabilitado: !temSelecao });
    }
  }

  async function obterListaCompletaParaSaida(mensagemLoading = 'Preparando registros...') {
    const inputTb = document.querySelector('#toolbar-alunos .nexus-tb__input');
    const termoBusca = (inputTb?.value ?? document.getElementById('aluno-filtro-busca')?.value ?? '').trim();
    const f = filtrosAlunos?.obterValores() || {};

    // Reúne o que já está em cache na memória
    const mapaCache = new Map();
    Object.values(cachePaginas).forEach((pag) => {
      (pag.data || []).forEach((a) => {
        const chave = String(a.id || a.matricula || Math.random());
        mapaCache.set(chave, a);
      });
    });

    let listaCompleta = Array.from(mapaCache.values());

    // Se existem mais registros no total do que os carregados nas páginas visitadas, busca tudo no servidor
    if (totalRegistros > listaCompleta.length || listaCompleta.length === 0) {
      if (typeof LoadingOverlay !== 'undefined') {
        LoadingOverlay.mostrar(mensagemLoading);
      }

      try {
        const res = await erpApiGet({
          recurso: 'alunos',
          todos: true,
          pagina: 1,
          itensPorPagina: Math.max(totalRegistros, 9999),
          busca: termoBusca,
          serie: f.serie || '',
          turma: f.turma || '',
          turno: f.turno || '',
          status: f.apenasAtivos ? 'ativo' : ''
        });

        if (res && res.success && Array.isArray(res.data)) {
          listaCompleta = res.data;
        } else {
          if (typeof Toast !== 'undefined') {
            Toast.erro('Erro ao Exportar', res?.error || 'Não foi possível carregar a lista completa.');
          }
          return null;
        }
      } catch (err) {
        if (typeof Toast !== 'undefined') {
          Toast.erro('Erro de Conexão', 'Falha ao buscar todos os alunos no servidor.');
        }
        return null;
      } finally {
        if (typeof LoadingOverlay !== 'undefined') {
          LoadingOverlay.ocultar();
        }
      }
    }

    return {
      alunos: listaCompleta,
      busca: termoBusca,
      filtros: f
    };
  }

  function extrairValorTextoColuna(aluno, colId) {
    switch (colId) {
      case 'matricula':
        return String(aluno.matricula || '');
      case 'nome':
        return String(aluno.nome || '');
      case 'cpf':
        return String(aluno.cpf || '');
      case 'serie_turma':
        return [aluno.serie, aluno.turma].filter(Boolean).join(' - ');
      case 'turno':
        return String(aluno.turno || '');
      case 'filiacao':
        return [aluno.filiacao1 || aluno.filicaco1, aluno.filiacao2].filter(Boolean).join(' / ');
      case 'nee':
        return String(aluno.nee || '');
      case 'contato': {
        const bruto = String(aluno.whatsapp || aluno.telefone || aluno.email || '').trim();
        return bruto.split(/[,;/]+/).map((n) => formatarNumeroTelefone(n)).filter(Boolean).join(' / ');
      }
      case 'status':
        return String(aluno.status || '');
      default:
        return String(aluno[colId] ?? '');
    }
  }

  async function exportarListaAlunos(formato) {
    if (formato.includes('PDF') || formato.includes('Impressão')) {
      await abrirImpressaoFiltrada();
      return;
    }

    const resultado = await obterListaCompletaParaSaida(
      `Exportando ${totalRegistros || 'todos os'} estudantes...`
    );
    if (!resultado) return;

    const listaOrdenada = typeof ordenarListaAlunos === 'function'
      ? ordenarListaAlunos(resultado.alunos)
      : resultado.alunos;

    const colsAtivas = colunasAlunos
      ? colunasAlunos.obterColunasVisiveis()
      : [
          { id: 'matricula', label: 'Matrícula' },
          { id: 'nome', label: 'Nome' },
          { id: 'serie_turma', label: 'Série / Turma' },
          { id: 'turno', label: 'Turno' },
          { id: 'contato', label: 'Contato' },
          { id: 'status', label: 'Status' }
        ];

    NexusExportUtils.baixarCSV({
      registros: listaOrdenada,
      colunas: colsAtivas,
      extratorTexto: extrairValorTextoColuna,
      nomeArquivo: 'alunos_nexus'
    });
  }

  async function abrirImpressaoFiltrada() {
    const resultado = await obterListaCompletaParaSaida(
      `Preparando ${totalRegistros || 'todos os'} registros para impressão...`
    );
    if (!resultado) return;

    if (!resultado.alunos.length) {
      if (typeof Toast !== 'undefined') {
        Toast.aviso('Aviso', 'Nenhum estudante encontrado para imprimir com os filtros atuais.');
      }
      return;
    }

    const colunasAtivasIds = colunasAlunos
      ? colunasAlunos.obterColunasVisiveis().map((c) => c.id)
      : ['matricula', 'nome', 'serie_turma', 'turno', 'contato', 'status'];

    const payloadImpressao = {
      alunos: resultado.alunos,
      busca: resultado.busca || '',
      filtros: resultado.filtros || {},
      colunas: colunasAtivasIds
    };

    try {
      sessionStorage.setItem('erp_impressao_alunos_payload', JSON.stringify(payloadImpressao));
      localStorage.setItem('erp_impressao_alunos_payload', JSON.stringify(payloadImpressao));
    } catch (e) {
      // Ignora erro de quota
    }

    await NexusExportUtils.abrirImpressao({
      url: urlImpressao,
      storageKey: 'erp_impressao_alunos_payload',
      payload: payloadImpressao
    });
  }

  function montarToolbar() {
    if (!window.ToolbarManager) return;
    if (!window.TableColumnManager) return;

    toolbarInstancia = ToolbarManager.criar('#toolbar-alunos', {
      id: 'toolbar-alunos',
      modo: 'bloco',
      seletorDensidade: true,
      busca: {
        placeholder: 'Buscar nome, matrícula ou CPF... (Alt+F)',
        apenasNoEnter: true,
        onSearch: (termo) => {
          const buscaEl = document.getElementById('aluno-filtro-busca');
          if (buscaEl) buscaEl.value = termo;
          aplicarFiltros();
        }
      },
      acoes: [
        {
          id: 'novo',
          label: 'Cadastrar Aluno',
          somenteIcone: true,
          variante: 'primary',
          perfis: perfisPagina,
          onClick: () => abrirModal(null)
        },
        '|',
        {
          id: 'filtrar',
          somenteIcone: true,
          onClick: () => {
            filtrosAlunos?.alternarVisibilidade();
          }
        },
        '|',
        {
          id: 'resumo',
          label: 'Resumo',
          variante: 'ghost',
          desabilitado: true,
          icone: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
          onClick: () => {
            if (alunoSelecionado) abrirDrawerResumo(alunoSelecionado);
          }
        },
        {
          id: 'editar',
          desabilitado: true,
          somenteIcone: true,
          perfis: perfisPagina,
          onClick: () => {
            if (alunoSelecionado) abrirModal(alunoSelecionado);
          }
        },
        {
          id: 'excluir',
          desabilitado: true,
          somenteIcone: true,
          perfis: perfisPagina,
          onClick: () => {
            if (alunoSelecionado) excluir(alunoSelecionado.id, alunoSelecionado.nome);
          }
        },
        '|',
        {
          id: 'exportar',
          somenteIcone: true,
          opcoes: ['CSV (.csv)', 'Excel (.xlsx)', 'Lista para Impressão (PDF)'],
          onSelect: (formato) => exportarListaAlunos(formato)
        },
        {
          id: 'atualizar',
          somenteIcone: true,
          onClick: () => carregarLista(true, true)
        }
      ]
    });

    if (window.FilterBarManager) {
      filtrosAlunos = FilterBarManager.criar('#filtros-alunos', {
        modo: 'bloco',
        recolhivel: true,
        abertoInicial: false,
        toolbarVinculada: toolbarInstancia,
        aplicarManual: true,
        campos: [
          { id: 'serie', label: 'Série', tipo: 'select', opcoes: [] },
          { id: 'turma', label: 'Turma', tipo: 'select', opcoes: [] },
          { id: 'turno', label: 'Turno', tipo: 'select', opcoes: [] },
          { id: 'apenasAtivos', label: 'Ativos', tipo: 'boolean', valorInicial: false }
        ],
        onChange: () => {
          aplicarFiltros();
        },
        onClear: () => {
          delete window._filtrosPendentesAlunos;

          try {
            const salvoRaw = sessionStorage.getItem('erp_alunos_estado_lista');
            if (salvoRaw) {
              const estado = JSON.parse(salvoRaw);
              estado.filtros = {};
              sessionStorage.setItem('erp_alunos_estado_lista', JSON.stringify(estado));
            }
          } catch (e) {
            sessionStorage.removeItem('erp_alunos_estado_lista');
          }
        }
      });
    }

    if (window.TableColumnManager) {
      colunasAlunos = TableColumnManager.criar({
        id: 'alunos',
        toolbarVinculada: toolbarInstancia,
        colunas: [
          {
            id: 'matricula',
            label: 'Matrícula',
            fixa: true,
            render: (a) => `<strong>${escapeHTML(a.matricula || '-')}</strong>`
          },
          {
            id: 'nome',
            label: 'Nome',
            fixa: true,
            render: (a) => escapeHTML(a.nome || '-')
          },
          {
            id: 'cpf',
            label: 'CPF',
            visivel: false,
            render: (a) => escapeHTML(a.cpf || '-')
          },
          {
            id: 'serie_turma',
            label: 'Série / Turma',
            visivel: true,
            render: (a) => escapeHTML([a.serie, a.turma].filter(Boolean).join(' - ') || '-')
          },
          {
            id: 'turno',
            label: 'Turno',
            visivel: true,
            render: (a) => escapeHTML(a.turno || '-')
          },
          {
            id: 'filiacao',
            label: 'Filiação',
            visivel: false,
            render: (a) => {
              const pais = [a.filiacao1 || a.filicaco1, a.filiacao2].filter(Boolean).join(' / ');
              return escapeHTML(pais || '-');
            }
          },
          {
            id: 'nee',
            label: 'NEE / Atenção',
            visivel: false,
            render: (a) => {
              const val = String(a.nee || '').trim();
              const temNee = val && !['não', 'nao', 'nenhuma', '-'].includes(val.toLowerCase());
              return temNee
                ? `<span class="erp-badge" style="background:#fef3c7; color:#b45309;">⚠️ ${escapeHTML(val)}</span>`
                : '<span style="color:var(--erp-muted);">-</span>';
            }
          },
          {
            id: 'contato',
            label: 'Contato',
            visivel: true,
            render: (a) => renderizarContatoAluno(a)
          },
          {
            id: 'status',
            label: 'Status',
            visivel: true,
            render: (a) => {
              const badgeClass = String(a.status).toLowerCase() === 'ativo' ? 'ativo' : 'inativo';
              return `<span class="erp-badge ${badgeClass}">${escapeHTML(a.status || '-')}</span>`;
            }
          }
        ],
        onChange: () => {
          renderizarTabela();
        }
      });
    }

    // Integração dinâmica com PrintManager (injeta botão único ou dropdown conforme modelos da planilha)
    if (window.PrintManager?.vincularToolbar) {
      PrintManager.vincularToolbar({
        tela: 'alunos',
        toolbar: toolbarInstancia,
        antesDe: 'atualizar',
        fallbacks: [
          {
            chave: 'LISTA_ALUNOS',
            rotulo: 'Imprimir Listagem',
            arquivo: urlImpressao,
            storage_key: 'erp_impressao_alunos_payload',
            tipo_papel: 'A4',
            orientacao: 'retrato'
          }
        ],
        obterPayload: async (_chave, modelo) => {
          // Caso o modelo exija seleção de um aluno específico na tabela
          if (modelo.exige_selecao && !alunoSelecionado) {
            if (typeof Toast !== 'undefined') {
              Toast.aviso('Seleção necessária', 'Clique em um estudante na tabela antes de imprimir este modelo.');
            }
            return null;
          }

          const resultado = await obterListaCompletaParaSaida(
            `Preparando ${totalRegistros || 'todos os'} registros para impressão...`
          );
          if (!resultado) return null;

          if (!resultado.alunos.length) {
            if (typeof Toast !== 'undefined') {
              Toast.aviso('Aviso', 'Nenhum estudante encontrado para imprimir com os filtros atuais.');
            }
            return null;
          }

          const colunasAtivasIds = colunasAlunos
            ? colunasAlunos.obterColunasVisiveis().map((c) => c.id)
            : ['matricula', 'nome', 'serie_turma', 'turno', 'contato', 'status'];

          return {
            alunos: resultado.alunos,
            alunoSelecionado: alunoSelecionado || null,
            busca: resultado.busca || '',
            filtros: resultado.filtros || {},
            colunas: colunasAtivasIds
          };
        }
      });
    }
  }


  function converterListaConfig(valorBruto) {
    if (Array.isArray(valorBruto)) {
      return valorBruto.map((v) => String(v).trim()).filter(Boolean);
    }
    return String(valorBruto || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  async function carregarOpcoesFiltrosSistema() {
    if (!filtrosAlunos) return;

    const CACHE_KEY = 'erp_sistema_config_filtros_alunos';
    let mapaConfig = null;

    // 1. Verifica se já existe cache válido na sessão antes de ativar o skeleton
    try {
      const cacheRaw = sessionStorage.getItem(CACHE_KEY);
      if (cacheRaw) {
        const parsed = JSON.parse(cacheRaw);
        if (parsed && Object.keys(parsed).length > 0) {
          mapaConfig = parsed;
        }
      }
    } catch (e) {
      mapaConfig = null;
    }

    // 2. Se não houver cache (ex: após F5), ativa o skeleton enquanto busca na API
    if (!mapaConfig && typeof filtrosAlunos.setCarregando === 'function') {
      filtrosAlunos.setCarregando(true);
    }

    try {
      if (!mapaConfig) {
        const res = await erpApiGet({ recurso: 'sistema_config' }, { silencioso: true });
        if (res && res.success && res.data) {
          const tempMapa = {};

          if (Array.isArray(res.data)) {
            res.data.forEach((linha) => {
              if (!linha) return;
              const chave = String(linha.chave || linha.key || linha.parametro || linha.nome || '').trim();
              const valor = linha.valor ?? linha.value ?? linha.conteudo ?? '';
              if (chave) tempMapa[chave] = valor;
            });
          } else if (typeof res.data === 'object') {
            Object.assign(tempMapa, res.data);
          }

          if (Object.keys(tempMapa).length > 0) {
            mapaConfig = tempMapa;
            sessionStorage.setItem(CACHE_KEY, JSON.stringify(mapaConfig));
          }
        }
      }

      if (mapaConfig) {
        const valoresAtuais = filtrosAlunos.obterValores();

        const series = converterListaConfig(
          mapaConfig.series_disponiveis ?? mapaConfig.series ?? mapaConfig.lista_series
        );
        const turmas = converterListaConfig(
          mapaConfig.turmas_disponiveis ?? mapaConfig.turmas ?? mapaConfig.lista_turmas
        );
        const turnos = converterListaConfig(
          mapaConfig.turnos_disponiveis ?? mapaConfig.turnos ?? mapaConfig.lista_turnos
        );

        if (series.length) {
          filtrosAlunos.atualizarOpcoes('serie', series);
          if (valoresAtuais.serie) filtrosAlunos.definirValor('serie', valoresAtuais.serie, false);
        }
        if (turmas.length) {
          filtrosAlunos.atualizarOpcoes('turma', turmas);
          if (valoresAtuais.turma) filtrosAlunos.definirValor('turma', valoresAtuais.turma, false);
        }
        if (turnos.length) {
          filtrosAlunos.atualizarOpcoes('turno', turnos);
          if (valoresAtuais.turno) filtrosAlunos.definirValor('turno', valoresAtuais.turno, false);
        }
      }


      // Restaura filtros pendentes da sessão, caso existam
      if (window._filtrosPendentesAlunos) {
        Object.entries(window._filtrosPendentesAlunos).forEach(([campoId, val]) => {
          filtrosAlunos.definirValor(campoId, val, false);
        });
        delete window._filtrosPendentesAlunos;
      }
    } catch (err) {
      console.warn('[AlunosPage] Falha ao carregar opções de filtros:', err);
    } finally {
      // Garante que o skeleton seja ocultado ao finalizar, mesmo em caso de erro
      if (typeof filtrosAlunos.setCarregando === 'function') {
        filtrosAlunos.setCarregando(false);
      }
    }
  }



  function formatarNumeroTelefone(raw) {
    const digitos = String(raw || '').replace(/\D/g, '');
    if (digitos.length === 11) {
      return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
    }
    if (digitos.length === 10) {
      return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
    }
    return String(raw || '').trim();
  }

  function renderizarContatoAluno(aluno) {
    const bruto = String(aluno.whatsapp || aluno.telefone || '').trim();
    if (!bruto) {
      return escapeHTML(aluno.email || '-');
    }

    // Divide por vírgula, ponto e vírgula ou barra
    const numeros = bruto
      .split(/[,;/]+/)
      .map((n) => formatarNumeroTelefone(n))
      .filter(Boolean);

    if (!numeros.length) {
      return escapeHTML(aluno.email || '-');
    }

    const principalHtml = `<div>${escapeHTML(numeros[0])}</div>`;
    const secundariosHtml = numeros.length > 1
      ? numeros.slice(1).map((num) => `<div style="font-size: 0.6rem; color: var(--erp-muted); margin-top: 2px;">${escapeHTML(num)}</div>`).join('')
      : '';

    return `<div style="line-height: 1.25;">${principalHtml}${secundariosHtml}</div>`;
  }



  async function carregarLista(forcar = false, isManual = false) {
    if (forcar) cachePaginas = {};
    const tbody = document.getElementById('aluno-tbody');
    if (!tbody) return;

    if (!forcar && cachePaginas[paginaAtual]) {
      const emCache = cachePaginas[paginaAtual];
      alunosPagina = emCache.data;
      totalRegistros = emCache.total;
      totalPaginas = emCache.totalPaginas;
      renderizarTabela();
      return;
    }

    const isPrimeiroAcesso = !carregamentoInicialFeito;

    if (isPrimeiroAcesso && typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Carregando estudantes...');
    }

    if (isManual && typeof ButtonManager !== 'undefined') {
      ButtonManager.loading('btn-aluno-atualizar', 'Atualizando...');
    }

    if (typeof TableSkeleton !== 'undefined') {
      const mapaSkeletonColunas = {
        matricula: 'short',
        nome: 'text',
        cpf: 'short',
        serie_turma: 'short',
        turno: 'short',
        filiacao: 'text',
        nee: 'badge',
        contato: 'short',
        status: 'badge'
      };

      const colsAtivas = colunasAlunos ? colunasAlunos.obterColunasVisiveis() : [];
      const tiposSkeleton = colsAtivas.length
        ? colsAtivas.map((c) => mapaSkeletonColunas[c.id] || 'text')
        : ['short', 'text', 'short', 'short', 'short', 'badge'];

      TableSkeleton.render('aluno-tbody', itensPorPagina || 10, tiposSkeleton);
    }


    const inputTb = document.querySelector('#toolbar-alunos .nexus-tb__input');
    const busca = (inputTb?.value ?? document.getElementById('aluno-filtro-busca')?.value ?? '').trim();
    const f = filtrosAlunos?.obterValores() || {};

    try {
      const res = await erpApiGet({
        recurso: 'alunos',
        pagina: paginaAtual,
        itensPorPagina,
        busca,
        serie: f.serie || '',
        turma: f.turma || '',
        turno: f.turno || '',
        status: f.apenasAtivos ? 'ativo' : ''
      });

      if (!res || !res.success) {
        if (!res?.authError && !res?.accessDenied && typeof Toast !== 'undefined') {
          Toast.erro('Erro ao Listar', res?.error || 'Falha ao carregar alunos.');
        }
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#ef4444; padding:20px;">Erro ao carregar lista de estudantes.</td></tr>';
        if (isManual && typeof ButtonManager !== 'undefined') {
          ButtonManager.feedback('btn-aluno-atualizar', { tipo: 'error', texto: 'Falhou', duracao: 1600 });
        }
        return;
      }

      alunosPagina = Array.isArray(res.data) ? res.data : [];
      totalRegistros = res.total ?? alunosPagina.length;
      paginaAtual = res.paginaAtual || paginaAtual;
      totalPaginas = res.totalPaginas || Math.max(1, Math.ceil(totalRegistros / itensPorPagina));

      cachePaginas[paginaAtual] = {
        data: alunosPagina,
        total: totalRegistros,
        totalPaginas
      };

      renderizarTabela();

      if (isManual && typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('btn-aluno-atualizar', { tipo: 'success', texto: 'Atualizado!', duracao: 1200 });
      } else if (typeof ButtonManager !== 'undefined') {
        ButtonManager.reset('btn-aluno-atualizar');
      }
    } catch (err) {
      console.error('[AlunosPage] Erro real em carregarLista:', err);
      if (typeof Toast !== 'undefined') {
        Toast.erro('Erro de Conexão', 'Não foi possível buscar os estudantes.');
      }
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#ef4444; padding:20px;">Falha de conexão com o servidor.</td></tr>';
      if (isManual && typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('btn-aluno-atualizar', { tipo: 'error', texto: 'Falhou', duracao: 1600 });
      }
    } finally {
      if (isPrimeiroAcesso) {
        carregamentoInicialFeito = true;
        if (typeof LoadingOverlay !== 'undefined') {
          LoadingOverlay.ocultar();
        }
      }
    }
  }


  function atualizarControlesPaginacao() {
    const infoEl = document.getElementById('aluno-paginacao-info') || document.querySelector('.erp-pagination-info');
    const paginaEl = document.getElementById('aluno-pagina-atual') || document.querySelector('.erp-pagination-page');

    const inicio = totalRegistros === 0 ? 0 : (paginaAtual - 1) * itensPorPagina + 1;
    const fim = Math.min(paginaAtual * itensPorPagina, totalRegistros);

    if (infoEl) infoEl.textContent = `Exibindo ${inicio}–${fim} de ${totalRegistros} registros`;
    if (paginaEl) paginaEl.textContent = `Página ${paginaAtual} de ${totalPaginas}`;

    const btnFirst = document.getElementById('aluno-btn-first');
    const btnPrev = document.getElementById('aluno-btn-prev');
    const btnNext = document.getElementById('aluno-btn-next');
    const btnLast = document.getElementById('aluno-btn-last');

    if (btnFirst) btnFirst.disabled = paginaAtual <= 1;
    if (btnPrev) btnPrev.disabled = paginaAtual <= 1;
    if (btnNext) btnNext.disabled = paginaAtual >= totalPaginas;
    if (btnLast) btnLast.disabled = paginaAtual >= totalPaginas;
  }

  function renderizarTabela() {
    const tbody = document.getElementById('aluno-tbody');
    if (!tbody) return;

    const colsAtivas = colunasAlunos ? colunasAlunos.obterColunasVisiveis() : [];
    const tableEl = tbody.closest('table');
    const thead = tableEl?.querySelector('thead');

    if (thead && colsAtivas.length) {
      thead.innerHTML = `<tr>${colsAtivas.map((c) => `<th>${escapeHTML(c.label)}</th>`).join('')}</tr>`;
    }

    definirAlunoSelecionado(null);
    atualizarControlesPaginacao();

    const colspan = colsAtivas.length || 6;

    if (!alunosPagina.length) {
      const inputTb = document.querySelector('#toolbar-alunos .nexus-tb__input');
      const buscaAtual = (inputTb?.value ?? document.getElementById('aluno-filtro-busca')?.value ?? '').trim();
      const f = filtrosAlunos?.obterValores() || {};
      const temFiltrosAtivos = Boolean(buscaAtual || f.serie || f.turma || f.turno || f.apenasAtivos);

      if (typeof EmptyStateManager !== 'undefined') {
        EmptyStateManager.renderTabela({
          tbody: '#aluno-tbody',
          colspan,
          temFiltrosAtivos,
          onLimparFiltros: () => { limparFiltros(); aplicarFiltros(); },
          onAtualizar: () => carregarLista(true, true)
        });
      } else {
        tbody.innerHTML = `<tr><td colspan="${colspan}" style="text-align:center; color:var(--erp-muted); padding:20px;">Nenhum aluno encontrado.</td></tr>`;
      }
      return;
    }

    tbody.innerHTML = alunosPagina.map((a, idx) => {
      const celulas = colsAtivas.map((col) => `<td>${col.render(a)}</td>`).join('');
      return `
        <tr data-idx="${idx}" style="cursor:pointer;" title="Clique para selecionar · Duplo clique para abrir ficha">
          ${celulas}
        </tr>
      `;
    }).join('');

    try {
      const inputTb = document.querySelector('#toolbar-alunos .nexus-tb__input');
      sessionStorage.setItem('erp_alunos_estado_lista', JSON.stringify({
        paginaAtual,
        itensPorPagina,
        totalRegistros,
        totalPaginas,
        listaAtual: alunosPagina,
        busca: inputTb?.value || '',
        filtros: filtrosAlunos?.obterValores() || {}
      }));
    } catch (e) {
      // Ignora erro caso ultrapasse o limite do storage
    }
  }


  function abrirDrawerResumo(aluno) {
    if (typeof DrawerManager === 'undefined') return;
    const idx = alunosPagina.indexOf(aluno);

    DrawerManager.abrir({
      id: 'drawer-resumo-aluno',
      arquivo: '../pages/drawers/drawer-aluno.html',
      titulo: 'Resumo Rápido do Estudante',
      tamanho: 'md',
      dados: aluno,
      onOpen: async (bodyEl, footerEl, dadosAluno) => {
        if (typeof TableSkeleton !== 'undefined' && TableSkeleton.initStyles) {
          TableSkeleton.initStyles();
        }

        const loadingEl = bodyEl.querySelector('[data-campo="loading"]');
        const conteudoEl = bodyEl.querySelector('[data-campo="conteudo"]');
        if (loadingEl) loadingEl.style.display = 'none';
        if (conteudoEl) conteudoEl.style.display = 'block';

        const setCampo = (campo, valor) => {
          const el = bodyEl.querySelector(`[data-campo="${campo}"]`);
          if (el) el.textContent = valor;
        };

        const nome = dadosAluno.nome || 'Estudante';
        const mat = String(dadosAluno.matricula || '').trim();
        const partes = nome.trim().split(/\s+/);
        const iniciais = partes.length > 1
          ? (partes[0][0] + partes.at(-1)[0]).toUpperCase()
          : partes[0].slice(0, 2).toUpperCase();

        setCampo('iniciais', iniciais);
        setCampo('nome', nome);
        setCampo('matricula', mat || '-');
        setCampo('status', dadosAluno.status || 'Ativo');
        setCampo('turma_completa', `${dadosAluno.serie || '-'} · ${dadosAluno.turma || '-'} (${dadosAluno.turno || '-'})`);
        setCampo('filiacao', `${dadosAluno.filiacao1 || dadosAluno.filicaco1 || '-'}${dadosAluno.filiacao2 ? ' / ' + dadosAluno.filiacao2 : ''}`);
        setCampo('whatsapp', dadosAluno.whatsapp || dadosAluno.telefone || 'Não cadastrado');

        const alertaNee = bodyEl.querySelector('[data-campo="alerta_nee"]');
        if (alertaNee) {
          const temNee = dadosAluno.nee && !['não', 'nao', 'nenhuma', '-'].includes(String(dadosAluno.nee).trim().toLowerCase());
          alertaNee.style.display = temNee ? 'block' : 'none';
          if (temNee) alertaNee.textContent = `⚠️ Atenção Pedagógica / NEE: ${dadosAluno.nee}`;
        }

        const linkWhatsEl = bodyEl.querySelector('[data-campo="link_whatsapp"]');
        let foneLimpo = String(dadosAluno.whatsapp || dadosAluno.telefone || '').replace(/\D/g, '');
        if (foneLimpo.length === 10 || foneLimpo.length === 11) foneLimpo = '55' + foneLimpo;
        if (linkWhatsEl && foneLimpo.length >= 12) {
          const msg = encodeURIComponent(`Olá! Entramos em contato pela coordenação escolar referente ao(à) estudante ${nome}.`);
          linkWhatsEl.href = `https://wa.me{foneLimpo}?text=${msg}`;
          linkWhatsEl.style.display = 'inline-flex';
        }

        const linkFicha = footerEl.querySelector('[data-campo="link_ficha"]');
        if (linkFicha) {
          linkFicha.href = `#ficha-aluno?mat=${encodeURIComponent(mat)}`;
          linkFicha.onclick = (ev) => {
            ev.preventDefault();
            DrawerManager.fechar();
            if (idx !== -1) AlunosPage.irParaFicha(idx);
          };
        }

        if (mat) {
          const [resFreq, resOcorr] = await Promise.all([
            erpApiGet({ recurso: 'frequencia', matricula: mat, itensPorPagina: 50 }, { silencioso: true }).catch(() => ({ data: [] })),
            erpApiGet({ recurso: 'ocorrencias', busca: mat, itensPorPagina: 10 }, { silencioso: true }).catch(() => ({ data: [] }))
          ]);

          const freqs = (Array.isArray(resFreq.data) ? resFreq.data : (resFreq.itens || []))
            .filter(f => String(f.matricula || '').trim().toLowerCase() === mat.toLowerCase());

          let p = 0, f = 0, fj = 0, a = 0;
          freqs.forEach(item => {
            const st = String(item.status || '').toUpperCase();
            if (st === 'PRESENTE') p++;
            else if (st === 'FALTA') f++;
            else if (st === 'FALTA_JUSTIFICADA') fj++;
            else if (st === 'ATRASO') a++;
          });

          const totalAulas = p + f + fj + a;
          const pct = totalAulas > 0 ? (((p + fj + a) / totalAulas) * 100).toFixed(1) : '100.0';
          const pctEl = bodyEl.querySelector('[data-campo="freq_percentual"]');
          if (pctEl) {
            pctEl.textContent = `${pct}%`;
            pctEl.style.color = Number(pct) < 75 ? '#dc2626' : (Number(pct) < 85 ? '#d97706' : '#16a34a');
          }

          setCampo('freq_presencas', p);
          setCampo('freq_faltas', f);
          setCampo('freq_justificadas', fj);
          setCampo('freq_atrasos', a);

          const ocorrs = (Array.isArray(resOcorr.data) ? resOcorr.data : (resOcorr.itens || []))
            .filter(o => String(o.matricula || '').trim().toLowerCase() === mat.toLowerCase());

          setCampo('total_ocorrencias', ocorrs.length);
          const listaOcorrEl = bodyEl.querySelector('[data-campo="lista_ocorrencias"]');
          if (listaOcorrEl) {
            listaOcorrEl.style.opacity = '1';
            listaOcorrEl.innerHTML = ocorrs.length
              ? ocorrs.slice(0, 3).map(o => {
                  const dt = String(o.data_ocorrencia || '').slice(0, 10).split('-').reverse().join('/') || '-';
                  return `
                    <div style="padding: 0.45rem 0; border-bottom: 1px solid var(--border-color, #e2e8f0);">
                      <div style="display: flex; justify-content: space-between; font-weight: 600;">
                        <span>${escapeHTML(o.tipo || 'Ocorrência')} (${escapeHTML(o.gravidade || '-')})</span>
                        <span style="opacity: 0.7; font-weight: 400;">${dt}</span>
                      </div>
                      <div style="opacity: 0.85; margin-top: 0.15rem;">${escapeHTML(o.descricao || 'Sem descrição.')}</div>
                    </div>
                  `;
                }).join('')
              : '<span style="opacity: 0.7;">Nenhuma ocorrência registrada para este estudante.</span>';
          }
        }
      }
    });
  }
  function aplicarFiltros() {
    carregamentoInicialFeito = true;
    paginaAtual = 1;
    carregarLista(true);
  }

  function limparEstadoTabelaSemCarregar() {
    alunosPagina = [];
    paginaAtual = 1;
    totalRegistros = 0;
    totalPaginas = 1;
    cachePaginas = {};

    definirAlunoSelecionado(null);
    atualizarControlesPaginacao();

    const tbody = document.getElementById('aluno-tbody');
    const colspan = colunasAlunos ? colunasAlunos.obterColunasVisiveis().length : 6;
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="${colspan}" style="text-align:center; color:var(--erp-muted); padding:28px;">Filtros limpos. Utilize a busca, aplique um filtro ou clique em <strong>Atualizar</strong> para listar os estudantes.</td></tr>`;
    }
  }

  function limparFiltros() {
    const buscaEl = document.getElementById('aluno-filtro-busca');
    if (buscaEl) buscaEl.value = '';

    const inputTb = document.querySelector('#toolbar-alunos .nexus-tb__input');
    if (inputTb) inputTb.value = '';

    if (filtrosAlunos) filtrosAlunos.limpar(false);
  }



  function alterarTamanhoPagina() {
    itensPorPagina = Number(document.getElementById('aluno-itens-pagina')?.value || 10);
    paginaAtual = 1;
    carregarLista(true);
  }

  function mudarPagina(nova) {
    if (nova < 1 || nova > totalPaginas || nova === paginaAtual) return;
    paginaAtual = nova;
    carregarLista(false);
  }

  function irParaFicha(indice) {
    const aluno = alunosPagina.at(indice);
    if (!aluno) return;

    const rotaAtual = window.location.hash.replace('#', '').split('?').at(0) || 'alunos';

    const estadoLista = {
      origemRota: rotaAtual,
      paginaAtual,
      itensPorPagina,
      totalRegistros,
      totalPaginas,
      listaAtual: alunosPagina,
      busca: document.querySelector('#toolbar-alunos .nexus-tb__input')?.value || document.getElementById('aluno-filtro-busca')?.value || '',
      filtros: filtrosAlunos?.obterValores() || {}
    };

    sessionStorage.setItem('erp_alunos_estado_lista', JSON.stringify(estadoLista));
    sessionStorage.setItem('erp_ficha_aluno_dados', JSON.stringify(aluno));
    sessionStorage.setItem('erp_ficha_aluno_id', String(aluno.id || aluno.matricula || ''));
    sessionStorage.setItem('erp_ficha_origem_rota', rotaAtual);

    window.location.hash = `#ficha-aluno?mat=${encodeURIComponent(aluno.matricula || '')}`;
  }

  function fecharFicha() {
    alunoAtualFicha = null;
    const fichaView = document.getElementById('aluno-ficha-view');
    const listaView = document.getElementById('aluno-lista-view') || document.querySelector('#app-content > .erp-card');

    if (fichaView) fichaView.style.display = 'none';
    if (listaView) listaView.style.display = 'block';
  }

  function abrirWhatsAppFicha() {
    if (!alunoAtualFicha?.telefone) return;
    let fone = String(alunoAtualFicha.telefone).replace(/\D/g, '');
    if (fone.length === 10 || fone.length === 11) fone = '55' + fone;
    window.open(`https://wa.me{fone}`, '_blank');
  }

  function imprimirFicha() {
    if (!alunoAtualFicha) return;
    window.print();
  }




  async function abrirModal(aluno = null) {
    const turnoBruto = String(aluno?.turno || '').trim().toLowerCase();
    const mapaTurnos = { manhã: 'Manhã', manha: 'Manhã', tarde: 'Tarde', noite: 'Noite', integral: 'Integral' };

    const dadosPreparados = aluno
      ? {
          ...aluno,
          turno: mapaTurnos[turnoBruto] || aluno.turno || '',
          status: String(aluno.status || 'ativo').toLowerCase()
        }
      : { status: 'ativo' };

    await ModalManager.abrir({
      id: 'modal-aluno',
      arquivo: '../pages/modals/modal-cadastro-aluno.html',
      titulo: aluno ? `Editar Aluno: ${aluno.nome}` : 'Novo Aluno',
      subtitulo: aluno ? `Matrícula ${aluno.matricula || '-'}` : 'Preencha os dados cadastrais, de contato e vínculo escolar do estudante',
      dados: dadosPreparados,

      onOpen: (modalEl) => {
        const inputId = modalEl.querySelector('#aluno-id');
        if (inputId) {
          inputId.value = aluno?.id || '';
          inputId.dataset.matriculaOriginal = aluno?.matricula_original || aluno?.matricula || '';
        }
      },

      onSubmit: async (dadosForm) => {
        await executarSalvamento(dadosForm);
      }
      
    });
  }

  function fecharModal() {
    ModalManager.fechar('modal-aluno');
    const inputId = document.getElementById('aluno-id');
    if (inputId) {
      inputId.value = '';
      delete inputId.dataset.matriculaOriginal;
    }
  }

  async function editar(indice) {
    const aluno = alunosPagina.at(Number(indice));
    if (!aluno) {
      if (typeof Toast !== 'undefined') Toast.aviso('Aviso', 'Estudante não localizado na página atual.');
      return;
    }
    await abrirModal(aluno);
  }
  async function executarSalvamento(dadosForm = null) {
    const inputId = document.getElementById('aluno-id');
    const id = dadosForm?.id ?? (inputId ? inputId.value : '');
    const matriculaOriginal = inputId ? (inputId.dataset.matriculaOriginal || '') : '';
    const isEdicao = Boolean(id || matriculaOriginal);

    const payload = {
      acao: isEdicao ? 'editar_aluno' : 'criar_aluno',
      id,
      matricula_original: matriculaOriginal,
      nome: (dadosForm?.nome ?? document.getElementById('aluno-nome')?.value ?? '').trim(),
      matricula: (dadosForm?.matricula ?? document.getElementById('aluno-matricula')?.value ?? '').trim(),
      cpf: (dadosForm?.cpf ?? document.getElementById('aluno-cpf')?.value ?? '').trim(),
      email: (dadosForm?.email ?? document.getElementById('aluno-email')?.value ?? '').trim(),
      telefone: (dadosForm?.telefone ?? document.getElementById('aluno-telefone')?.value ?? '').trim(),
      whatsapp: (dadosForm?.whatsapp ?? document.getElementById('aluno-whatsapp')?.value ?? '').trim(),
      curso: (dadosForm?.curso ?? document.getElementById('aluno-curso')?.value ?? '').trim(),
      serie: dadosForm?.serie ?? document.getElementById('aluno-serie')?.value ?? '',
      turma: dadosForm?.turma ?? document.getElementById('aluno-turma')?.value ?? '',
      turno: dadosForm?.turno ?? document.getElementById('aluno-turno')?.value ?? '',
      status: dadosForm?.status ?? document.getElementById('aluno-status')?.value ?? 'ativo'
    };

    fecharModal();
    aplicarSkeletonAluno(isEdicao, id, matriculaOriginal);

    if (typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar(isEdicao ? 'Atualizando dados do aluno...' : 'Cadastrando aluno...');
    }

    try {
      const res = await erpApiPost(payload);
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res || !res.success) {
        if (document.getElementById('aluno-tbody')) renderizarTabela();
        if (document.getElementById('ficha-aluno-container') && typeof FichaAlunoPage !== 'undefined') {
          const salvoRaw = sessionStorage.getItem('erp_ficha_aluno_dados');
          if (salvoRaw) FichaAlunoPage.atualizarDadosNaTela(JSON.parse(salvoRaw));
        }

        if (typeof Toast !== 'undefined') {
          Toast.erro('Erro ao Salvar', res?.error || 'Não foi possível salvar o aluno.');
        }
        await abrirModal(payload);
        return;
      }

      const idFinal = res.id || id || '';
      const alunoAtualizado = { ...payload, id: idFinal };

      if (document.getElementById('ficha-aluno-container')) {
        if (typeof FichaAlunoPage !== 'undefined' && typeof FichaAlunoPage.atualizarDadosNaTela === 'function') {
          FichaAlunoPage.atualizarDadosNaTela(alunoAtualizado);
        }
        sessionStorage.removeItem('erp_alunos_estado_lista');
      }

      if (document.getElementById('aluno-tbody')) {
        let indiceDestaque = 0;

        if (isEdicao) {
          const idx = alunosPagina.findIndex(
            (a) => (id && String(a.id) === String(id)) ||
                   (matriculaOriginal && String(a.matricula) === String(matriculaOriginal))
          );
          if (idx !== -1) {
            alunosPagina[idx] = { ...alunosPagina[idx], ...alunoAtualizado };
            indiceDestaque = idx;
          }
        } else {
          alunosPagina.unshift(alunoAtualizado);
          totalRegistros += 1;
          indiceDestaque = 0;
        }

        if (cachePaginas[paginaAtual]) {
          cachePaginas[paginaAtual].data = alunosPagina;
          cachePaginas[paginaAtual].total = totalRegistros;
        }

        renderizarTabela();

        if (typeof TableRowHighlight !== 'undefined') {
          TableRowHighlight.destacarPorIndice('#aluno-tbody', indiceDestaque);
        }
      }


      if (typeof Toast !== 'undefined') {
        Toast.sucesso('Sucesso!', res.message || 'Dados do aluno salvos!');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (document.getElementById('aluno-tbody')) renderizarTabela();
      if (document.getElementById('ficha-aluno-container') && typeof FichaAlunoPage !== 'undefined') {
        const salvoRaw = sessionStorage.getItem('erp_ficha_aluno_dados');
        if (salvoRaw) FichaAlunoPage.atualizarDadosNaTela(JSON.parse(salvoRaw));
      }

      if (typeof Toast !== 'undefined') {
        Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      }
      await abrirModal(payload);
    }
  }

  async function salvar(event) {
    if (event && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    await executarSalvamento(null);
  }

  async function excluir(id, nome) {
    const confirmado = await ModalManager.confirmar({
      titulo: 'Excluir Estudante',
      mensagem: `Deseja realmente excluir o aluno "${nome}"?`,
      textoConfirmar: 'Sim, excluir',
      perigo: true
    });
    if (!confirmado) return;

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Excluindo aluno...');
    try {
      const res = await erpApiPost({ acao: 'excluir_aluno', id });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res || !res.success) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro ao Excluir', res?.error || 'Não foi possível excluir.');
        else await ModalAlert.erro('Erro ao Excluir', res?.error || 'Não foi possível excluir.');
        return;
      }

      if (typeof Toast !== 'undefined') Toast.sucesso('Excluído', res.message || 'Aluno removido.');
      carregarLista(true);
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  function aplicarSkeletonAluno(isEdicao, id, matriculaOriginal) {
    if (typeof TableSkeleton !== 'undefined' && TableSkeleton.initStyles) {
      TableSkeleton.initStyles();
    }

    if (document.getElementById('ficha-aluno-container')) {
      const nomeEl = document.getElementById('ficha-nome');
      const resumoEl = document.getElementById('ficha-resumo-academico');
      if (nomeEl) nomeEl.innerHTML = '<span class="erp-skeleton-box" style="width: 240px; height: 22px;"></span>';
      if (resumoEl) resumoEl.innerHTML = '<span class="erp-skeleton-box" style="width: 310px; height: 14px; margin-top: 4px;"></span>';

      ['ficha-matricula', 'ficha-cpf', 'ficha-serie-turma', 'ficha-turno', 'ficha-telefone', 'ficha-whatsapp', 'ficha-email'].forEach((campoId) => {
        const el = document.getElementById(campoId);
        if (el) el.innerHTML = '<span class="erp-skeleton-box" style="width: 85px; height: 16px;"></span>';
      });
    }

    const tbody = document.getElementById('aluno-tbody');
    if (tbody && isEdicao) {
      const idx = alunosPagina.findIndex(
        (a) => (id && String(a.id) === String(id)) ||
               (matriculaOriginal && String(a.matricula) === String(matriculaOriginal))
      );
      const linha = idx !== -1 ? tbody.rows[idx] : null;
      if (linha) {
        linha.innerHTML = `
          <td><span class="erp-skeleton-box" style="width: 75px; height: 15px;"></span></td>
          <td><span class="erp-skeleton-box" style="width: 180px; height: 15px;"></span></td>
          <td><span class="erp-skeleton-box" style="width: 95px; height: 15px;"></span></td>
          <td><span class="erp-skeleton-box" style="width: 65px; height: 15px;"></span></td>
          <td><span class="erp-skeleton-box" style="width: 115px; height: 15px;"></span></td>
          <td><span class="erp-skeleton-box" style="width: 60px; height: 22px; border-radius: 99px;"></span></td>
        `;
      }
    }
  }

  return {
    init,
    carregarLista,
    aplicarFiltros,
    limparFiltros,
    alterarTamanhoPagina,
    mudarPagina,
    abrirModal,
    fecharModal,
    irParaFicha,
    fecharFicha,
    abrirWhatsAppFicha,
    imprimirFicha,
    editar,
    salvar,
    salvarAluno: salvar,
    excluir,
    selecionarAluno: definirAlunoSelecionado
  };
})();
