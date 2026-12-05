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

  function exportarListaAlunos(formato) {
    if (!alunosPagina.length) {
      if (typeof Toast !== 'undefined') Toast.aviso('Aviso', 'Não há estudantes listados para exportar.');
      return;
    }

    if (formato.includes('PDF') || formato.includes('Impressão')) {
      window.print();
      return;
    }

    const cabecalho = ['Matrícula', 'Nome', 'Série', 'Turma', 'Turno', 'Telefone', 'E-mail', 'Status'];
    const linhas = alunosPagina.map((a) => [
      a.matricula || '',
      a.nome || '',
      a.serie || '',
      a.turma || '',
      a.turno || '',
      a.telefone || '',
      a.email || '',
      a.status || ''
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(';'));

    const csv = '\uFEFF' + [cabecalho.join(';'), ...linhas].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `alunos_nexus_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
  function montarToolbar() {
    if (!window.ToolbarManager) return;
    if(!window.TableColumnManager) return;


    const perfisPagina = window.PAGINAS_ERP?.alunos?.perfis || [];

    toolbarInstancia = ToolbarManager.criar('#toolbar-alunos', {
      id: 'toolbar-alunos',
      modo: 'bloco',
      seletorDensidade: true,
      busca: {
        placeholder: 'Buscar por nome, matrícula ou CPF e pressione Enter... (Alt+F)',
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
          id: 'imprimir',
          somenteIcone: true,
          onClick: () => abrirImpressaoFiltrada()
        },
        {
          id: 'atualizar',
          somenteIcone: true,
          onClick: () => carregarLista(true, true)
        }
      ],
      onChangeSize: (novoTamanho) => {
        filtrosAlunos?.setTamanho(novoTamanho);
      }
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
            fixa: true, // Nunca pode ser ocultada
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
            visivel: false, // Oculta por padrão, mas o usuário pode ativar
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
            render: (a) => escapeHTML(a.whatsapp || a.telefone || a.email || '-')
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

    try {
      const CACHE_KEY = 'erp_sistema_config_filtros_alunos';
      let mapaConfig = null;

      try {
        const cacheRaw = sessionStorage.getItem(CACHE_KEY);
        if (cacheRaw) mapaConfig = JSON.parse(cacheRaw);
      } catch (e) {
        mapaConfig = null;
      }

      if (!mapaConfig) {
        const res = await erpApiGet({ recurso: 'sistema_config' }, { silencioso: true });
        if (res && res.success && res.data) {
          if (Array.isArray(res.data)) {
            mapaConfig = {};
            res.data.forEach((linha) => {
              if (linha && linha.chave) mapaConfig[String(linha.chave).trim()] = linha.valor;
            });
          } else if (typeof res.data === 'object') {
            mapaConfig = res.data;
          }
          if (mapaConfig) sessionStorage.setItem(CACHE_KEY, JSON.stringify(mapaConfig));
        }
      }

      if (!mapaConfig) return;

      const series = converterListaConfig(mapaConfig.series_disponiveis);
      const turmas = converterListaConfig(mapaConfig.turmas_disponiveis);
      const turnos = converterListaConfig(mapaConfig.turnos_disponiveis);

      if (series.length) filtrosAlunos.atualizarOpcoes('serie', series);
      if (turmas.length) filtrosAlunos.atualizarOpcoes('turma', turmas);
      if (turnos.length) filtrosAlunos.atualizarOpcoes('turno', turnos);
    } catch (err) {
      // Falha silenciosa para não interromper o carregamento da tabela de alunos
    }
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
      TableSkeleton.render('aluno-tbody', itensPorPagina || 10, ['short', 'text', 'short', 'short', 'short', 'badge']);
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
      tbody.innerHTML = `<tr><td colspan="${colspan}" style="text-align:center; color:var(--erp-muted); padding:20px;">Nenhum aluno encontrado.</td></tr>`;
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

  function limparFiltros() {
    carregamentoInicialFeito = true;
    const buscaEl = document.getElementById('aluno-filtro-busca');
    if (buscaEl) buscaEl.value = '';

    const inputTb = document.querySelector('#toolbar-alunos .nexus-tb__input');
    if (inputTb) inputTb.value = '';

    if (filtrosAlunos) filtrosAlunos.limpar(false);

    paginaAtual = 1;
    carregarLista(true);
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

  async function abrirImpressaoFiltrada() {
    const inputTb = document.querySelector('#toolbar-alunos .nexus-tb__input');
    const termoBusca = (inputTb?.value ?? document.getElementById('aluno-filtro-busca')?.value ?? '').trim();
    const f = filtrosAlunos?.obterValores() || {};

    const colunasAtivasIds = colunasAlunos
      ? colunasAlunos.obterColunasVisiveis().map((c) => c.id)
      : ['matricula', 'nome', 'serie_turma', 'turno', 'contato', 'status'];

    // Verifica se já temos todos os registros filtrados em memória (sem duplicatas por ID/matrícula)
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
        LoadingOverlay.mostrar(`Preparando ${totalRegistros || 'todos os'} registros para impressão...`);
      }

      try {
        const res = await erpApiGet({
          recurso: 'alunos',
          todos: true,
          pagina: 1,
          itensPorPagina: Math.max(totalRegistros, 9999), // Fallback caso o backend use itensPorPagina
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
            Toast.erro('Erro na Impressão', res?.error || 'Não foi possível carregar a lista completa.');
          }
          return;
        }
      } catch (err) {
        if (typeof Toast !== 'undefined') {
          Toast.erro('Erro de Conexão', 'Falha ao buscar todos os alunos para impressão.');
        }
        return;
      } finally {
        if (typeof LoadingOverlay !== 'undefined') {
          LoadingOverlay.ocultar();
        }
      }
    }

    if (!listaCompleta.length) {
      if (typeof Toast !== 'undefined') {
        Toast.aviso('Aviso', 'Nenhum estudante encontrado para imprimir com os filtros atuais.');
      }
      return;
    }

    const payloadImpressao = {
      alunos: listaCompleta,
      busca: termoBusca,
      filtros: f,
      colunas: colunasAtivasIds,
      ordenacao: ordenacaoAtual
    };

    sessionStorage.setItem('erp_impressao_alunos_payload', JSON.stringify(payloadImpressao));
    window.open('../pages/relatorios/imprimir-lista-alunos.html', '_blank');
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
        if (isEdicao) {
          const idx = alunosPagina.findIndex(
            (a) => (id && String(a.id) === String(id)) ||
                   (matriculaOriginal && String(a.matricula) === String(matriculaOriginal))
          );
          if (idx !== -1) {
            alunosPagina[idx] = { ...alunosPagina[idx], ...alunoAtualizado };
          }
        } else {
          alunosPagina.unshift(alunoAtualizado);
          totalRegistros += 1;
        }

        if (cachePaginas[paginaAtual]) {
          cachePaginas[paginaAtual].data = alunosPagina;
          cachePaginas[paginaAtual].total = totalRegistros;
        }

        renderizarTabela();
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
