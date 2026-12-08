/**
 * Nexus ERP - ConfigImpressoesTab.js
 * Controlador da aba "Impressões" dentro de Configurações do Sistema.
 * Segue o padrão de seleção de linha + ações contextuais na ToolbarManager (igual à tela de Alunos).
 */
window.ConfigImpressoesTab = window.ConfigImpressoesTab || (() => {
  const esc = (v) => (window.NexusSecurityUtils ? window.NexusSecurityUtils.escapeHTML(v) : String(v ?? ''));
  const MODAL_ID = 'modal-sys-impressao';
  const MODAL_ARQUIVO = 'modals/modal-sys-impressao.html';

  let listaCompleta = [];
  let listaFiltrada = [];
  let termoBusca = '';
  let modeloSelecionado = null;
  let selecaoTabelaRegistrada = false;
  let toolbarInst = null;
  let filterBarInst = null;
  let colManagerInst = null;

  const NOMES_TELAS = {
    alunos: 'Alunos',
    'ficha-aluno': 'Ficha Individual',
    frequencia: 'Frequências',
    ocorrencias: 'Ocorrências',
    atendimentos: 'Atendimentos',
    secretaria: 'Secretaria',
    documentos: 'Documentos Emitidos',
    rel1: 'Central de Relatórios'
  };

  function definirModeloSelecionado(modelo, trElemento = null) {
    const tbody = document.getElementById('tbody-sys-impressoes');
    if (tbody) {
      tbody.querySelectorAll('tr').forEach((row) => {
        row.classList.remove('is-selected');
        row.style.backgroundColor = '';
        row.style.boxShadow = '';
      });
    }

    if (modelo && modeloSelecionado && String(modeloSelecionado.id) === String(modelo.id)) {
      modeloSelecionado = null;
    } else {
      modeloSelecionado = modelo || null;
      if (trElemento && modeloSelecionado) {
        trElemento.classList.add('is-selected');
        trElemento.style.backgroundColor = 'rgba(37, 99, 235, 0.14)';
        trElemento.style.boxShadow = 'inset 4px 0 0 var(--erp-primary, #2563eb)';
      }
    }

    const temSelecao = Boolean(modeloSelecionado);
    if (toolbarInst) {
      toolbarInst.setEstadoBotao('editar', { desabilitado: !temSelecao });
      toolbarInst.setEstadoBotao('excluir', { desabilitado: !temSelecao });
    }
  }

  function registrarDelegacaoSelecaoTabela() {
    if (selecaoTabelaRegistrada) return;
    selecaoTabelaRegistrada = true;

    document.addEventListener('click', (e) => {
      const tbody = document.getElementById('tbody-sys-impressoes');
      if (!tbody || !tbody.contains(e.target)) return;

      const row = e.target.closest('tr[data-idx]');
      if (!row) return;

      const idx = Number(row.dataset.idx);
      const modelo = listaFiltrada[idx];
      if (!modelo) return;

      definirModeloSelecionado(modelo, row);
    }, true);

    document.addEventListener('dblclick', (e) => {
      const tbody = document.getElementById('tbody-sys-impressoes');
      if (!tbody || !tbody.contains(e.target)) return;

      const row = e.target.closest('tr[data-idx]');
      if (!row) return;

      const idx = Number(row.dataset.idx);
      const modelo = listaFiltrada[idx];
      if (modelo) abrirModal(modelo);
    }, true);
  }

  function renderizarCabecalho() {
    const theadRow = document.getElementById('thead-sys-impressoes');
    if (!theadRow || !colManagerInst) return;
    const cols = colManagerInst.obterColunasVisiveis();
    theadRow.innerHTML = cols.map((c) => `<th>${esc(c.label)}</th>`).join('');
  }

  function aplicarFiltrosLocais(destacarId = null) {
    const filtros = filterBarInst ? filterBarInst.obterValores() : {};
    const buscaNorm = termoBusca.toLowerCase();

    listaFiltrada = listaCompleta.filter((item) => {
      if (filtros.tela && item.tela !== filtros.tela) return false;
      if (filtros.tipo_papel && item.tipo_papel !== filtros.tipo_papel) return false;
      if (filtros.ativo === 'sim' && !item.ativo) return false;
      if (filtros.ativo === 'nao' && item.ativo) return false;

      if (buscaNorm) {
        const texto = `${item.id} ${item.chave} ${item.rotulo} ${item.arquivo} ${item.tela}`.toLowerCase();
        if (!texto.includes(buscaNorm)) return false;
      }
      return true;
    });

    renderizarTabela(destacarId);
  }

  function renderizarTabela(destacarId = null) {
    const tbody = document.getElementById('tbody-sys-impressoes');
    if (!tbody || !colManagerInst) return;
    const cols = colManagerInst.obterColunasVisiveis();
    const filtros = filterBarInst ? filterBarInst.obterValores() : {};
    const temFiltrosAtivos = Boolean(termoBusca || filtros.tela || filtros.tipo_papel || filtros.ativo);

    definirModeloSelecionado(null);

    if (!listaFiltrada.length) {
      if (window.EmptyStateManager?.renderTabela) {
        window.EmptyStateManager.renderTabela({
          tbody,
          colspan: cols.length || 8,
          temFiltrosAtivos,
          onLimparFiltros: () => {
            termoBusca = '';
            const inputBusca = document.querySelector('#toolbar-sys-impressoes .nexus-tb__input');
            if (inputBusca) inputBusca.value = '';
            filterBarInst?.limpar(false);
            aplicarFiltrosLocais();
          },
          onAtualizar: () => carregarDados(true)
        });
      } else {
        tbody.innerHTML = `<tr><td colspan="${cols.length || 8}" style="text-align:center;padding:24px;">Nenhum modelo cadastrado.</td></tr>`;
      }
      return;
    }

    let indiceDestaque = -1;
    tbody.innerHTML = listaFiltrada.map((item, idx) => {
      if (destacarId && item.id === destacarId) indiceDestaque = idx;
      const celulas = cols.map((col) => `<td>${col.render(item)}</td>`).join('');
      return `
        <tr data-idx="${idx}" data-id="${esc(item.id)}" style="cursor:pointer;" title="Clique para selecionar · Duplo clique para editar">
          ${celulas}
        </tr>
      `;
    }).join('');

    if (indiceDestaque >= 0 && window.TableRowHighlight?.destacarPorIndice) {
      window.TableRowHighlight.destacarPorIndice(tbody, indiceDestaque, { duracao: 3000 });
    }
  }

  async function carregarDados(forcar = false, destacarId = null) {
    const tbody = document.getElementById('tbody-sys-impressoes');
    try {
      if (tbody) {
        if (typeof TableSkeleton !== 'undefined') {
          const mapaSkeletonColunas = {
            id: 'short', chave: 'short', rotulo: 'text', tela: 'short',
            arquivo: 'text', formato: 'short', ordem: 'short', ativo: 'badge'
          };
          const colsAtivas = colManagerInst ? colManagerInst.obterColunasVisiveis() : [];
          const tiposSkeleton = colsAtivas.length
            ? colsAtivas.map((c) => mapaSkeletonColunas[c.id] || 'text')
            : ['short', 'short', 'text', 'short', 'text', 'short', 'short', 'badge'];
          TableSkeleton.render('tbody-sys-impressoes', 6, tiposSkeleton);
        } else {
          tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:20px;">Carregando modelos de impressão...</td></tr>';
        }
      }

      if (!window.PrintManager && window.ScriptLoader) {
        await window.ScriptLoader.carregar('../js/PrintManager.js', { versao: '1' });
      }

      if (!window.PrintManager) {
        throw new Error('Módulo PrintManager.js não encontrado. Verifique a importação no painel.html.');
      }

      if (forcar && typeof window.PrintManager.limparCache === 'function') {
        window.PrintManager.limparCache();
      }

      listaCompleta = await window.PrintManager.carregarConfiguracoes(forcar);
      aplicarFiltrosLocais(destacarId);
    } catch (err) {
      console.error('[ConfigImpressoesTab] Erro ao carregar:', err);
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#ef4444;padding:20px;">${esc(err.message || 'Erro ao carregar modelos.')}</td></tr>`;
      }
    }
  }


  async function abrirModal(item = null) {
    // Em abrirModal() -> dadosIniciais e payload:
        const dadosIniciais = item
      ? {
          ...item,
          cabecalho: item.cabecalho || '',
          repete_cabecalho: Boolean(item.repete_cabecalho),
          rodape: item.rodape || '',
          exige_pin: Boolean(item.exige_pin)
        }
      : {
          tipo_papel: 'A4',
          orientacao: 'retrato',
          cabecalho: '',
          repete_cabecalho: false,
          rodape: '',
          ordem: listaCompleta.length + 1,
          exige_selecao: false,
          exige_pin: false,
          ativo: true
        };



    await window.ModalManager.abrir({
      id: MODAL_ID,
      arquivo: MODAL_ARQUIVO,
      titulo: item ? `Editar Modelo (${item.id})` : 'Novo Modelo de Impressão',
      tamanho: 'lg',
      dados: dadosIniciais,
      onOpen: async (modalEl) => {
        window.DirtyFormGuard?.registrarEstadoLimpo?.(modalEl);
        if (!window.ConfigLayoutsImpressaoModal && window.ScriptLoader) {
          await window.ScriptLoader.carregar('../js/ConfigLayoutsImpressaoModal.js', { versao: '1' }).catch(() => {});
        }
        if (window.ConfigLayoutsImpressaoModal) {
          await window.ConfigLayoutsImpressaoModal.carregar();
          window.ConfigLayoutsImpressaoModal.preencherSelectsImpressao(modalEl, dadosIniciais.cabecalho, dadosIniciais.rodape);
        }
      },

      onSubmit: async (dadosForm, _btnSubmit, _form, modalEl) => {
        if (window.NetworkStatusManager && !window.NetworkStatusManager.validarAntesDeEnviar()) return;

        // Em abrirModal() -> onSubmit -> const payload = { ... }:
        const cabecalhoVal = String(dadosForm.cabecalho || '').trim();
        const rodapeVal = String(dadosForm.rodape || '').trim();

        const payload = {
          acao: 'salvar_config_impressao',
          id: String(dadosForm.id || '').trim(),
          chave: String(dadosForm.chave || '').trim().toUpperCase(),
          rotulo: String(dadosForm.rotulo || '').trim(),
          arquivo: String(dadosForm.arquivo || '').trim(),
          tela: String(dadosForm.tela || '').trim(),
          storage_key: String(dadosForm.storage_key || '').trim(),
          tipo_papel: dadosForm.tipo_papel || 'A4',
          orientacao: dadosForm.orientacao || 'retrato',
          cabecalho: cabecalhoVal,
          repete_cabecalho: cabecalhoVal ? Boolean(dadosForm.repete_cabecalho) : false,
          rodape: rodapeVal,
          ordem: Number(dadosForm.ordem || 1),
          exige_selecao: Boolean(dadosForm.exige_selecao),
          exige_pin: String(dadosForm.exige_pin) === 'true' || dadosForm.exige_pin === true,
          ativo: Boolean(dadosForm.ativo)
        };


        // 1. Limpa flag de formulário sujo e fecha o modal imediatamente
        window.DirtyFormGuard?.registrarEstadoLimpo?.(modalEl);
        window.ModalManager.fechar(MODAL_ID);

        if (typeof LoadingOverlay !== 'undefined') {
          LoadingOverlay.mostrar('Salvando modelo de impressão...');
        }

        try {
          const resp = await window.erpApiPost(payload);
          if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

          const ok = resp?.success === true || resp?.sucesso === true;
          if (!ok) {
            await window.ModalManager.alerta({
              titulo: 'Não foi possível salvar',
              mensagem: resp?.error || resp?.message || resp?.mensagem || 'Verifique os campos e tente novamente.',
              variante: 'aviso'
            });
            // Reabre o modal preservando os dados digitados
            await abrirModal({ ...payload, exige_pin: payload.exige_pin ? 'true' : 'false' });
            return;
          }

          window.PrintManager?.limparCache?.();
          if (typeof Toast !== 'undefined' && Toast.sucesso) {
            Toast.sucesso(resp?.message || 'Modelo salvo com sucesso!');
          }
          await carregarDados(true, resp.id);
        } catch (err) {
          if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
          await window.ModalManager.alerta({
            titulo: 'Erro de Comunicação',
            mensagem: err?.message || 'Falha ao salvar o modelo de impressão.',
            variante: 'perigo'
          });
          await abrirModal({ ...payload, exige_pin: payload.exige_pin ? 'true' : 'false' });
        }
      }

    });
  }

  async function excluirModelo(item) {
    if (!item) return;

    const confirmado = await window.ModalManager.confirmar({
      titulo: 'Excluir Modelo de Impressão',
      mensagem: `Deseja realmente excluir "${item.rotulo}" (${item.chave})? Esta ação removerá o botão das barras vinculadas.`,
      textoConfirmar: 'Excluir',
      perigo: true
    });
    if (!confirmado) return;

    if (window.NetworkStatusManager && !window.NetworkStatusManager.validarAntesDeEnviar()) return;

    try {
      const resp = await window.erpApiPost({
        acao: 'excluir_config_impressao',
        id: item.id
      });
      const ok = resp?.success === true || resp?.sucesso === true;

      if (!ok) {
        await window.ModalManager.alerta({
          titulo: 'Erro ao excluir',
          mensagem: resp?.error || resp?.message || 'Não foi possível remover o registro.',
          variante: 'perigo'
        });
        return;
      }

      window.PrintManager?.limparCache?.();
      if (typeof Toast !== 'undefined' && Toast.sucesso) {
        Toast.sucesso(resp?.message || 'Modelo excluído com sucesso.');
      }
      await carregarDados(true);
    } catch (err) {
      await window.ModalManager.alerta({
        titulo: 'Falha de Rede',
        mensagem: err?.message || 'Não foi possível conectar ao servidor para excluir.',
        variante: 'perigo'
      });
    }
  }

  async function init() {
    termoBusca = '';
    modeloSelecionado = null;
    registrarDelegacaoSelecaoTabela();

    toolbarInst = window.ToolbarManager.criar('#toolbar-sys-impressoes', {
      id: 'tb-sys-impressoes',
      modo: 'bloco',
      seletorDensidade: true,
      busca: {
        placeholder: 'Buscar por chave, rótulo, arquivo ou tela... (Alt+F)',
        debounce: 400,
        onSearch: (termo) => {
          termoBusca = termo;
          aplicarFiltrosLocais();
        }
      },
      acoes: [
        {
          id: 'novo',
          label: 'Novo Modelo',
          somenteIcone: true,
          variante: 'primary',
          onClick: () => abrirModal(null)
        },
        '|',
        {
          id: 'filtrar',
          somenteIcone: true,
          onClick: () => filterBarInst?.alternarVisibilidade()
        },
        '|',
        {
          id: 'editar',
          desabilitado: true,
          somenteIcone: true,
          onClick: () => {
            if (modeloSelecionado) abrirModal(modeloSelecionado);
          }
        },
        {
          id: 'excluir',
          desabilitado: true,
          somenteIcone: true,
          onClick: () => {
            if (modeloSelecionado) excluirModelo(modeloSelecionado);
          }
        },
        '|',
        {
          id: 'exportar',
          somenteIcone: true,
          onClick: () => {
            window.NexusExportUtils?.baixarCSV({
              registros: listaFiltrada,
              colunas: colManagerInst.obterColunasVisiveis(),
              extratorTexto: (item, colId) => String(item[colId] ?? ''),
              nomeArquivo: 'modelos-impressao-nexus.csv'
            });
          }
        },
        {
          id: 'atualizar',
          somenteIcone: true,
          onClick: () => carregarDados(true)
        },
        {
          id: 'layouts',
          label: 'Layouts de Cabeçalho e Rodapé',
          somenteIcone: true,
          variante: 'ghost',
          icone: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/>',
          onClick: async () => {
            if (!window.ConfigLayoutsImpressaoModal && window.ScriptLoader) {
              await window.ScriptLoader.carregar('../js/ConfigLayoutsImpressaoModal.js', { versao: '1' });
            }
            window.ConfigLayoutsImpressaoModal?.abrir();
          }
        },

      ]
    });

    filterBarInst = window.FilterBarManager.criar('#filtros-sys-impressoes', {
      modo: 'bloco',
      recolhivel: true,
      abertoInicial: false,
      toolbarVinculada: toolbarInst,
      aplicarManual: true,
      campos: [
        {
          id: 'tela',
          label: 'Tela',
          tipo: 'select',
          opcoes: Object.entries(NOMES_TELAS).map(([valor, label]) => ({ valor, label }))
        },
        {
          id: 'tipo_papel',
          label: 'Papel',
          tipo: 'select',
          opcoes: [
            { valor: 'A4', label: 'A4' },
            { valor: 'A5', label: 'A5' },
            { valor: 'CARTA', label: 'Carta' }
          ]
        },
        {
          id: 'ativo',
          label: 'Status',
          tipo: 'select',
          opcoes: [
            { valor: 'sim', label: 'Ativos' },
            { valor: 'nao', label: 'Inativos' }
          ]
        }
      ],
      onChange: () => aplicarFiltrosLocais(),
      onClear: () => aplicarFiltrosLocais()
    });

    colManagerInst = window.TableColumnManager.criar({
      id: 'cols-sys-impressoes',
      toolbarVinculada: toolbarInst,
      colunas: [
        { id: 'id', label: 'ID', fixa: true, render: (i) => `<strong>${esc(i.id)}</strong>` },
        { id: 'chave', label: 'Chave', fixa: true, render: (i) => `<code>${esc(i.chave)}</code>` },
        { id: 'rotulo', label: 'Rótulo', render: (i) => esc(i.rotulo) },
        { id: 'tela', label: 'Tela', render: (i) => esc(NOMES_TELAS[i.tela] || i.tela) },
        { id: 'arquivo', label: 'Arquivo HTML', render: (i) => `<span style="font-size:12px;opacity:.85;">${esc(i.arquivo)}</span>` },
        {
          id: 'formato',
          label: 'Folha',
          render: (i) => `${esc(i.tipo_papel)} • ${i.orientacao === 'paisagem' ? 'Paisagem' : 'Retrato'}`
        },
        // Em init() -> colManagerInst -> colunas (adicione após 'formato'):
        {
          id: 'cabecalho',
          label: 'Cabeçalho',
          render: (i) => i.cabecalho
            ? `${esc(i.cabecalho)}${i.repete_cabecalho ? ' <small>(Repete)</small>' : ''}`
            : '<span style="opacity:.5;">—</span>'
        },
        {
          id: 'rodape',
          label: 'Rodapé',
          render: (i) => i.rodape ? esc(i.rodape) : '<span style="opacity:.5;">—</span>'
        },

        { id: 'ordem', label: 'Ordem', render: (i) => esc(i.ordem) },
        {
          id: 'ativo',
          label: 'Status',
          render: (i) => i.ativo
            ? '<span class="erp-badge erp-badge--success">Ativo</span>'
            : '<span class="erp-badge erp-badge--muted">Inativo</span>'
        },
        {
          id: 'exige_pin',
          label: 'Exige PIN',
          render: (i) => i.exige_pin
            ? '<span class="erp-badge erp-badge--warning">Sim</span>'
            : '<span class="erp-badge erp-badge--muted">Não</span>'
        },
      ],
      onChange: () => {
        renderizarCabecalho();
        renderizarTabela();
      }
    });

    renderizarCabecalho();
    //await carregarDados(true);
  }

  return { init };
})();
