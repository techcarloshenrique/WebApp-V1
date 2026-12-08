window.UsuariosPage = window.UsuariosPage || (() => {
  let usuariosLista = [];
  let usuariosFiltrados = [];
  let usuarioSelecionado = null;
  let selecaoTabelaRegistrada = false;
  let toolbarInstancia = null;
  let filtrosUsuarios = null;
  let colunasUsuarios = null;
  let termoBusca = '';
  // No topo de js/usuariosPage.js, substitua a linha de perfisPagina por:
  const perfisPagina = Array.isArray(window.PAGINAS_ERP?.usuarios?.perfis)
    ? window.PAGINAS_ERP.usuarios.perfis
    : [];


  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatarNivel(nivel) {
    const mapa = { admin: 'Admin', editor: 'Editor', usuario: 'Usuário' };
    const chave = String(nivel || 'usuario').toLowerCase();
    return mapa[chave] || nivel || 'Usuário';
  }

  function formatarStatus(status) {
    const chave = String(status || 'ativo').toLowerCase();
    return chave === 'ativo' ? 'Ativo' : 'Inativo';
  }

  function init() {
    const tbody = document.getElementById('usuario-tbody');
    if (!tbody) {
      requestAnimationFrame(init);
      return;
    }

    usuarioSelecionado = null;
    montarToolbar();
    registrarDelegacaoSelecaoTabela();
    //carregarLista(true, false);
  }

  function montarToolbar() {
    if (!window.ToolbarManager) return;

    toolbarInstancia = ToolbarManager.criar('#toolbar-usuarios', {
      id: 'toolbar-usuarios',
      modo: 'bloco',
      seletorDensidade: true,
      busca: {
        placeholder: 'Buscar por nome, login ou cargo... (Alt+F)',
        debounce: 250,
        onSearch: (termo) => {
          termoBusca = (termo || '').toLowerCase().trim();
          aplicarFiltros();
        }
      },
      acoes: [
        {
          id: 'novo',
          label: 'Cadastrar Usuário',
          somenteIcone: true,
          variante: 'primary',
          perfis: perfisPagina,
          onClick: () => abrirModal(null)
        },
        '|',
        {
          id: 'filtrar',
          somenteIcone: true,
          onClick: () => filtrosUsuarios?.alternarVisibilidade()
        },
        '|',
        {
          id: 'editar',
          desabilitado: true,
          somenteIcone: true,
          perfis: perfisPagina,
          onClick: () => {
            if (usuarioSelecionado) abrirModal(usuarioSelecionado);
          }
        },
        {
          id: 'excluir',
          desabilitado: true,
          somenteIcone: true,
          perfis: perfisPagina,
          onClick: () => {
            if (usuarioSelecionado) excluir(usuarioSelecionado);
          }
        },
        '|',
        {
          id: 'atualizar',
          somenteIcone: true,
          onClick: () => carregarLista(true, true)
        }
      ]
    });

    if (window.FilterBarManager) {
      filtrosUsuarios = FilterBarManager.criar('#filtros-usuarios', {
        id: 'filtros-usuarios',
        modo: 'bloco',
        recolhivel: true,
        abertoInicial: false,
        toolbarVinculada: toolbarInstancia,
        aplicarManual: false,
        campos: [
          {
            id: 'nivel',
            label: 'Nível',
            placeholder: 'Todos os níveis',
            tipo: 'select',
            opcoes: [
              { label: 'Admin', valor: 'admin' },
              { label: 'Editor', valor: 'editor' },
              { label: 'Usuário', valor: 'usuario' }
            ]
          },
          {
            id: 'status',
            label: 'Status',
            placeholder: 'Todos os status',
            tipo: 'select',
            opcoes: [
              { label: 'Ativo', valor: 'ativo' },
              { label: 'Inativo', valor: 'inativo' }
            ]
          }
        ],
        onChange: () => aplicarFiltros(),
        onClear: () => aplicarFiltros()
      });
    }
    if (window.TableColumnManager) {
      colunasUsuarios = TableColumnManager.criar({
        id: 'usuarios',
        toolbarVinculada: toolbarInstancia,
        colunas: [
          {
            id: 'foto',
            label: 'Foto',
            visivel: true,
            render: (u) => {
              const url = String(u.foto || '').trim();
              if (url) {
                return `<img src="${escapeHTML(url)}" alt="" style="width:32px; height:32px; border-radius:50%; object-fit:cover; display:block;" />`;
              }
              const inicial = escapeHTML((u.nome || u.login || '?')[0].toUpperCase());
              return `<span style="width:32px; height:32px; border-radius:50%; background:var(--erp-primary,#2563eb); color:#fff; display:inline-flex; align-items:center; justify-content:center; font-weight:600; font-size:13px;">${inicial}</span>`;
            }
          },
          {
            id: 'login',
            label: 'Login',
            fixa: true,
            render: (u) => `<strong>${escapeHTML(u.login || '-')}</strong>`
          },
          {
            id: 'nome',
            label: 'Nome',
            fixa: true,
            render: (u) => escapeHTML(u.nome || '-')
          },
          {
            id: 'cargo',
            label: 'Cargo / Função',
            visivel: true,
            render: (u) => escapeHTML(u.cargo || '-')
          },
          {
            id: 'nivel_acesso',
            label: 'Nível',
            visivel: true,
            render: (u) => `<span class="erp-badge">${escapeHTML(formatarNivel(u.nivel_acesso))}</span>`
          },
          {
            id: 'pin',
            label: 'PIN',
            visivel: true,
            render: (u) => u.possui_pin
              ? '<span class="erp-badge ativo" title="PIN configurado">Definido</span>'
              : '<span class="erp-badge" style="opacity:0.65;" title="Sem PIN cadastrado">Pendente</span>'
          },
          {
            id: 'status',
            label: 'Status',
            visivel: true,
            render: (u) => {
              const ativo = String(u.status || 'ativo').toLowerCase() === 'ativo';
              return `<span class="erp-badge ${ativo ? 'ativo' : 'inativo'}">${escapeHTML(formatarStatus(u.status))}</span>`;
            }
          }
        ],
        onChange: () => renderizarTabela()
      });
    }
  }

  function registrarDelegacaoSelecaoTabela() {
    if (selecaoTabelaRegistrada) return;
    selecaoTabelaRegistrada = true;

    document.addEventListener('click', (e) => {
      const tbody = document.getElementById('usuario-tbody');
      if (!tbody || !tbody.contains(e.target)) return;
      const row = e.target.closest('tr[data-idx]');
      if (!row) return;
      const usuario = usuariosFiltrados[Number(row.dataset.idx)];
      if (usuario) definirUsuarioSelecionado(usuario, row);
    }, true);

    document.addEventListener('dblclick', (e) => {
      const tbody = document.getElementById('usuario-tbody');
      if (!tbody || !tbody.contains(e.target)) return;
      const row = e.target.closest('tr[data-idx]');
      if (!row) return;
      const usuario = usuariosFiltrados[Number(row.dataset.idx)];
      if (usuario) abrirModal(usuario);
    }, true);

    if (window.ContextMenuManager) {
      ContextMenuManager.registrar({
        id: 'ctx-tabela-usuarios',
        target: '#usuario-tbody',
        seletorItem: 'tr[data-idx]',
        obterContexto: (tr) => {
          const usuario = usuariosFiltrados[Number(tr.dataset.idx)];
          return usuario ? { usuario, tr } : null;
        },
        onBeforeOpen: ({ usuario, tr }) => {
          if (!usuarioSelecionado || String(usuarioSelecionado.login) !== String(usuario.login)) {
            definirUsuarioSelecionado(usuario, tr);
          }
        },
        titulo: ({ usuario }) => `${usuario.nome} (${usuario.login})`,
        itens: ({ usuario }) => [
          {
            label: 'Editar Usuário',
            atalho: '2× Clique',
            perfis: perfisPagina,
            onClick: () => abrirModal(usuario)
          },
          {
            label: 'Excluir Usuário',
            perfis: perfisPagina,
            variante: 'danger',
            desabilitado: String(usuario.login).toLowerCase() === 'admin',
            onClick: () => excluir(usuario)
          }
        ]
      });
    }
  }
  function definirUsuarioSelecionado(usuario, trEl = null) {
    const tbody = document.getElementById('usuario-tbody');
    if (tbody) {
      tbody.querySelectorAll('tr').forEach((r) => {
        r.classList.remove('is-selected');
        r.style.backgroundColor = '';
        r.style.boxShadow = '';
      });
    }

    if (usuario && usuarioSelecionado && String(usuarioSelecionado.login) === String(usuario.login)) {
      usuarioSelecionado = null;
    } else {
      usuarioSelecionado = usuario || null;
      if (trEl && usuarioSelecionado) {
        trEl.classList.add('is-selected');
        trEl.style.backgroundColor = 'rgba(37, 99, 235, 0.14)';
        trEl.style.boxShadow = 'inset 4px 0 0 var(--erp-primary, #2563eb)';
      }
    }

    const temSelecao = Boolean(usuarioSelecionado);
    const isAdminPrincipal = temSelecao && String(usuarioSelecionado.login).toLowerCase() === 'admin';
    toolbarInstancia?.setEstadoBotao('editar', { desabilitado: !temSelecao });
    toolbarInstancia?.setEstadoBotao('excluir', { desabilitado: !temSelecao || isAdminPrincipal });
  }

  async function carregarLista(forcar = false, isManual = false) {
    const tbody = document.getElementById('usuario-tbody');
    if (!tbody) return;

    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('usuario-tbody', 8, ['short', 'short', 'text', 'text', 'badge', 'badge', 'badge']);
    }

    try {
      const res = await erpApiGet({ recurso: 'usuarios', forcar: forcar ? 1 : 0 });
      if (!res || !res.success) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro ao Listar', res?.error || 'Falha ao carregar usuários.');
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:#ef4444; padding:20px;">Erro ao carregar usuários.</td></tr>';
        return;
      }

      usuariosLista = Array.isArray(res.data) ? res.data : [];
      aplicarFiltros();
      //if (isManual && typeof Toast !== 'undefined') Toast.sucesso('Atualizado', 'Lista de usuários atualizada.');
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:#ef4444; padding:20px;">Falha de conexão com o servidor.</td></tr>';
    }
  }

  function aplicarFiltros() {
    const f = filtrosUsuarios?.obterValores() || {};
    usuariosFiltrados = usuariosLista.filter((u) => {
      const nivelUser = String(u.nivel_acesso || 'usuario').toLowerCase();
      const statusUser = String(u.status || 'ativo').toLowerCase();
      const matchBusca = !termoBusca ||
        String(u.nome || '').toLowerCase().includes(termoBusca) ||
        String(u.login || '').toLowerCase().includes(termoBusca) ||
        String(u.cargo || '').toLowerCase().includes(termoBusca);
      const matchNivel = !f.nivel || nivelUser === f.nivel.toLowerCase();
      const matchStatus = !f.status || statusUser === f.status.toLowerCase();
      return matchBusca && matchNivel && matchStatus;
    });
    renderizarTabela();
  }

  function renderizarTabela() {
    const tbody = document.getElementById('usuario-tbody');
    if (!tbody) return;

    const colsAtivas = colunasUsuarios ? colunasUsuarios.obterColunasVisiveis() : [];
    const thead = tbody.closest('table')?.querySelector('thead');
    if (thead && colsAtivas.length) {
      thead.innerHTML = `<tr>${colsAtivas.map((c) => `<th>${escapeHTML(c.label)}</th>`).join('')}</tr>`;
    }

    definirUsuarioSelecionado(null);
    const colspan = colsAtivas.length || 7;

    if (!usuariosFiltrados.length) {
      const f = filtrosUsuarios?.obterValores() || {};
      const temFiltrosAtivos = Boolean(termoBusca || f.nivel || f.status);
      if (typeof EmptyStateManager !== 'undefined') {
        EmptyStateManager.renderTabela({
          tbody: '#usuario-tbody',
          colspan,
          temFiltrosAtivos,
          onLimparFiltros: () => {
            termoBusca = '';
            const inputTb = document.querySelector('#toolbar-usuarios .nexus-tb__input');
            if (inputTb) inputTb.value = '';
            filtrosUsuarios?.limpar(false);
            aplicarFiltros();
          },
          onAtualizar: () => carregarLista(true, true)
        });
      } else {
        tbody.innerHTML = `<tr><td colspan="${colspan}" style="text-align:center; color:var(--erp-muted); padding:20px;">Nenhum usuário encontrado.</td></tr>`;
      }
      return;
    }

    tbody.innerHTML = usuariosFiltrados.map((u, idx) => {
      const celulas = colsAtivas.map((col) => `<td>${col.render(u)}</td>`).join('');
      return `<tr data-idx="${idx}" style="cursor:pointer;" title="Clique para selecionar · Duplo clique para editar">${celulas}</tr>`;
    }).join('');
  }

  async function abrirModal(usuario = null) {
    const isEdicao = Boolean(usuario && usuario.login);
    const dadosPreparados = usuario
      ? {
          ...usuario,
          nivel: String(usuario.nivel_acesso || 'usuario').toLowerCase(),
          status: String(usuario.status || 'ativo').toLowerCase(),
          foto: usuario.foto || '',
          senha: '',
          pin: ''
        }
      : { nivel: 'usuario', status: 'ativo', pin: '' };

    await ModalManager.abrir({
      id: 'modal-usuario',
      arquivo: '../pages/modals/modal-cadastro-usuario.html',
      titulo: isEdicao ? `Editar Usuário: ${usuario.nome}` : 'Cadastrar Novo Usuário',
      subtitulo: isEdicao ? `Login: ${usuario.login}` : 'Preencha os dados de acesso, perfil e PIN de autorização',
      dados: dadosPreparados,
      onOpen: (modalEl) => {
        const inputLogin = modalEl.querySelector('#usuario-login');
        const inputSenha = modalEl.querySelector('#usuario-senha');
        const reqSenha = modalEl.querySelector('#req-usuario-senha');
        const hintSenha = modalEl.querySelector('#hint-usuario-senha');
        const hintPin = modalEl.querySelector('#hint-usuario-pin');

        if (inputLogin) inputLogin.readOnly = isEdicao;
        if (inputSenha) inputSenha.required = !isEdicao;
        if (reqSenha) reqSenha.style.display = isEdicao ? 'none' : 'inline';
        if (hintSenha) hintSenha.style.display = isEdicao ? 'block' : 'none';
        if (hintPin) {
          hintPin.textContent = isEdicao
            ? 'Deixe em branco para manter o PIN atual (4 a 6 dígitos).'
            : 'Opcional. 4 a 6 dígitos para autorizar documentos e impressões.';
        }
      },
      onSubmit: async (dadosForm) => {
        await salvarUsuario(dadosForm, isEdicao);
      }
    });
  }

  async function salvarUsuario(dadosForm, isEdicao) {
    const pinLimpo = String(dadosForm.pin || '').replace(/\D/g, '');
    if (pinLimpo && (pinLimpo.length < 4 || pinLimpo.length > 6)) {
      if (typeof Toast !== 'undefined') Toast.aviso('PIN inválido', 'O PIN deve conter entre 4 e 6 dígitos.');
      return;
    }

    const payload = {
      acao: isEdicao ? 'editar_usuario' : 'criar_usuario',
      login: String(dadosForm.login || '').trim(),
      nome: String(dadosForm.nome || '').trim(),
      cargo: String(dadosForm.cargo || '').trim(),
      senha: String(dadosForm.senha || '').trim(),
      pin: pinLimpo,
      nivel_acesso: String(dadosForm.nivel || 'usuario').toLowerCase(),
      status: String(dadosForm.status || 'ativo').toLowerCase(),
      foto: String(dadosForm.foto || '').trim()
    };

    ModalManager.fechar('modal-usuario');
    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Salvando usuário...');

    try {
      const res = await erpApiPost(payload);
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res || !res.success) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro ao Salvar', res?.error || 'Não foi possível salvar o usuário.');
        return;
      }

      if (typeof Toast !== 'undefined') Toast.sucesso('Sucesso!', res.message || 'Usuário salvo com sucesso!');
      await carregarLista(true, false);

      const idxSalvo = usuariosFiltrados.findIndex((u) => String(u.login).toLowerCase() === payload.login.toLowerCase());
      if (idxSalvo !== -1 && typeof TableRowHighlight !== 'undefined') {
        TableRowHighlight.destacarPorIndice('#usuario-tbody', idxSalvo);
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  async function excluir(usuario) {
    if (!usuario || !usuario.login) return;

    const confirmado = await ModalManager.confirmar({
      titulo: 'Excluir Usuário',
      mensagem: `Deseja realmente mover o usuário "${usuario.nome}" (${usuario.login}) para a lixeira?`,
      textoConfirmar: 'Sim, excluir',
      perigo: true
    });
    if (!confirmado) return;

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Excluindo usuário...');
    try {
      const res = await erpApiPost({ acao: 'excluir_usuario', login: usuario.login });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res || !res.success) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro ao Excluir', res?.error || 'Não foi possível excluir.');
        return;
      }

      if (typeof Toast !== 'undefined') Toast.sucesso('Excluído', res.message || 'Usuário movido para a lixeira.');
      await carregarLista(true, false);
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  return { init, carregarLista, aplicarFiltros, abrirModal, excluir };
})();
