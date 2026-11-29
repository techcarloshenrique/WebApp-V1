const UsuariosPage = (() => {
  let listaCache = [];
  let modoEdicao = false;
  let cardExpandido = false;

  function calcularIniciais(nome) {
    const palavras = String(nome || 'US').trim().split(/\s+/);
    const primeira = (palavras.at(0) || 'U').slice(0, 1);
    const segunda = palavras.length > 1
      ? (palavras.at(-1) || '').slice(0, 1)
      : ((palavras.at(0) || '').slice(1, 2) || 'S');
    return (primeira + segunda).toUpperCase();
  }

  function init() {
    modoEdicao = false;
    cardExpandido = false;

    const form = document.getElementById('usr-form');
    if (form) form.addEventListener('submit', salvarUsuario);

    carregarLista();
  }

  function alternarCard(forcarEstado = null) {
    const body = document.getElementById('usr-card-body');
    const icon = document.getElementById('usr-toggle-icon');
    if (!body) return;

    cardExpandido = forcarEstado !== null ? forcarEstado : !cardExpandido;

    if (cardExpandido) {
      body.style.maxHeight = body.scrollHeight + 40 + 'px';
      body.style.opacity = '1';
      body.style.transform = 'translateY(0)';
      body.style.marginTop = '16px';
      if (icon) icon.textContent = '−';
    } else {
      body.style.maxHeight = '0px';
      body.style.opacity = '0';
      body.style.transform = 'translateY(-10px)';
      body.style.marginTop = '0px';
      if (icon) icon.textContent = '+';
    }
  }

  async function carregarLista() {
    if (typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Carregando usuários...');
    }

    TableSkeleton.render('usr-tbody', 5, ['avatar', 'short', 'text', 'short', 'badge', 'actions']);

    try {
      const res = await erpApiGet({ recurso: 'usuarios' });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res.success) {
        if (!res.authError) {
          await ModalAlert.erro('Erro ao Listar', res.error || 'Falha ao carregar usuários.');
        }
        return;
      }

      listaCache = res.data || [];
      aplicarFiltros();
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      await ModalAlert.erro('Erro de Conexão', 'Não foi possível buscar a lista de usuários.');
    }
  }

  function aplicarFiltros() {
    const busca = (document.getElementById('usr-filtro-busca')?.value || '').toLowerCase().trim();
    const nivel = (document.getElementById('usr-filtro-nivel')?.value || '').toLowerCase();
    const status = (document.getElementById('usr-filtro-status')?.value || '').toLowerCase();

    const filtrados = listaCache.filter((u) => {
      const matchTexto =
        String(u.nome).toLowerCase().includes(busca) ||
        String(u.login).toLowerCase().includes(busca);
      const matchNivel = !nivel || String(u.nivel_acesso).toLowerCase() === nivel;
      const matchStatus = !status || String(u.status).toLowerCase() === status;

      return matchTexto && matchNivel && matchStatus;
    });

    renderizarTabela(filtrados);
  }

  function renderizarTabela(usuarios) {
    const tbody = document.getElementById('usr-tbody');
    if (!tbody) return;

    if (!usuarios.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--erp-muted);">Nenhum usuário encontrado.</td></tr>';
      return;
    }

    tbody.innerHTML = usuarios.map((u) => {
      const fotoStr = String(u.foto || '').trim();
      const temFotoValida = fotoStr.startsWith('http') || fotoStr.startsWith('data:image');
      const iniciais = calcularIniciais(u.nome);

      const imgHtml = temFotoValida
        ? `<img src="${fotoStr}" alt="" onload="this.classList.add('loaded')" onerror="this.remove()">`
        : '';

      const isProprioUsuario = String(u.login).toLowerCase() === String(USUARIO_ATUAL.login).toLowerCase();

      return `
        <tr>
          <td>
            <div class="erp-avatar-box">
              <span>${iniciais}</span>
              ${imgHtml}
            </div>
          </td>
          <td><strong>${u.login}</strong></td>
          <td>${u.nome}</td>
          <td style="text-transform:capitalize;">${u.nivel_acesso}</td>
          <td><span class="erp-badge ${String(u.status).toLowerCase()}">${u.status}</span></td>
          <td style="text-align:right; white-space:nowrap;">
            <button type="button" class="erp-btn sm edit" onclick="UsuariosPage.prepararEdicao('${u.login}')">Editar</button>
            ${!isProprioUsuario
              ? `<button type="button" class="erp-btn sm danger" onclick="UsuariosPage.excluir('${u.login}')">Excluir</button>`
              : ''}
          </td>
        </tr>
      `;
    }).join('');
  }

  async function salvarUsuario(e) {
    e.preventDefault();

    const payload = {
      acao: modoEdicao ? 'editar_usuario' : 'criar_usuario',
      login: document.getElementById('usr-login').value.trim(),
      nome: document.getElementById('usr-nome').value.trim(),
      senha: document.getElementById('usr-senha').value,
      nivel_acesso: document.getElementById('usr-nivel').value,
      status: document.getElementById('usr-status').value,
      foto: document.getElementById('usr-foto').value.trim()
    };

    if (typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar(modoEdicao ? 'Atualizando usuário...' : 'Cadastrando usuário...');
    }

    try {
      const res = await erpApiPost(payload);
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res.success) {
        await ModalAlert.sucesso('Sucesso!', res.message || 'Operação realizada com sucesso.', 1800);
        resetarFormulario();
        await carregarLista();
      } else if (!res.authError) {
        await ModalAlert.erro('Atenção', res.error || 'Não foi possível salvar o usuário.');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  function prepararEdicao(login) {
    const usuario = listaCache.find((u) => String(u.login).toLowerCase() === String(login).toLowerCase());
    if (!usuario) return;

    modoEdicao = true;
    document.getElementById('usr-form-title').textContent = `Editando Usuário: ${usuario.login}`;

    const inputLogin = document.getElementById('usr-login');
    inputLogin.value = usuario.login;
    inputLogin.disabled = true;

    document.getElementById('usr-nome').value = usuario.nome;
    document.getElementById('usr-nivel').value = usuario.nivel_acesso;
    document.getElementById('usr-status').value = usuario.status;
    document.getElementById('usr-foto').value = usuario.foto || '';

    const inputSenha = document.getElementById('usr-senha');
    inputSenha.value = '';
    inputSenha.required = false;
    inputSenha.placeholder = 'Deixe em branco para manter a atual';
    document.getElementById('usr-senha-label').textContent = 'Nova Senha (opcional)';
    document.getElementById('usr-btn-salvar').textContent = 'Atualizar Usuário';

    alternarCard(true);
    document.querySelector('.content-area')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function resetarFormulario() {
    modoEdicao = false;
    document.getElementById('usr-form-title').textContent = 'Cadastrar Novo Usuário';
    document.getElementById('usr-form').reset();

    const inputLogin = document.getElementById('usr-login');
    inputLogin.disabled = false;

    const inputSenha = document.getElementById('usr-senha');
    inputSenha.required = true;
    inputSenha.placeholder = 'Digite a senha';
    document.getElementById('usr-senha-label').textContent = 'Senha *';
    document.getElementById('usr-btn-salvar').textContent = 'Salvar Usuário';

    alternarCard(false);
  }

  async function excluir(login) {
    const confirmou = await ModalAlert.confirmar(
      'Excluir Usuário',
      `Deseja realmente remover o usuário "${login}"? Esta ação não pode ser desfeita.`,
      'Sim, excluir',
      'Cancelar'
    );

    if (!confirmou) return;

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Excluindo usuário...');

    try {
      const res = await erpApiPost({ acao: 'excluir_usuario', login });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res.success) {
       
        //await ModalAlert.sucesso('Excluído!', res.message || 'Usuário removido.', 1800);
        Toast.sucesso('Excluído!', res.message || 'Usuário removido.');
        await carregarLista();
        
      } else if (!res.authError) {
        Toast.erro('Erro', res.error || 'Não foi possível excluir.');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  return {
    init,
    alternarCard,
    carregarLista,
    aplicarFiltros,
    prepararEdicao,
    resetarFormulario,
    excluir
  };
})();
