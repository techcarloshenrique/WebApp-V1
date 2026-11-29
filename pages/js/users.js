const UsuariosPage = (() => {
  let listaCache = [];
  let modoEdicao = false;

  // Helpers internos para chamadas na API
  async function apiGet(params = {}) {
    const url = new URL(API_URL);
    if (API_TOKEN) url.searchParams.append('token', API_TOKEN);
    Object.entries(params).forEach(([k, v]) => url.searchParams.append(k, v));

    const res = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
    return res.json();
  }

  async function apiPost(payload = {}) {
    const body = { ...(API_TOKEN && { token: API_TOKEN }), ...payload };
    const res = await fetch(API_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    });
    return res.json();
  }

  function renderHTML() {
    return `
      <!-- CARD DE FORMULÁRIO -->
      <div class="erp-card">
        <h3 id="usr-form-title" style="margin-top:0; margin-bottom:16px;">Cadastrar Novo Usuário</h3>
        <form id="usr-form">
          <div class="erp-grid-form">
            <div class="erp-field">
              <label for="usr-login">Login *</label>
              <input type="text" id="usr-login" class="erp-input" placeholder="ex: joao.silva" required />
            </div>

            <div class="erp-field">
              <label for="usr-nome">Nome Completo *</label>
              <input type="text" id="usr-nome" class="erp-input" placeholder="João da Silva" required />
            </div>

            <div class="erp-field">
              <label for="usr-senha" id="usr-senha-label">Senha *</label>
              <input type="password" id="usr-senha" class="erp-input" placeholder="Digite a senha" required />
            </div>

            <div class="erp-field">
              <label for="usr-nivel">Nível de Acesso</label>
              <select id="usr-nivel" class="erp-select">
                <option value="usuario">Usuário</option>
                <option value="editor">Editor</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div class="erp-field">
              <label for="usr-status">Status</label>
              <select id="usr-status" class="erp-select">
                <option value="ativo">Ativo</option>
                <option value="inativo">Inativo</option>
              </select>
            </div>

            <div class="erp-field">
              <label for="usr-foto">URL da Foto</label>
              <input type="url" id="usr-foto" class="erp-input" placeholder="https://..." />
            </div>
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button type="submit" class="erp-btn" id="usr-btn-salvar">Salvar Usuário</button>
            <button type="button" class="erp-btn secondary" onclick="UsuariosPage.resetarFormulario()">Limpar / Cancelar</button>
          </div>
        </form>
      </div>

      <!-- CARD DE FILTROS E LISTAGEM -->
      <div class="erp-card">
        <div class="erp-toolbar">
          <div class="erp-filters">
            <input
              type="text"
              id="usr-filtro-busca"
              class="erp-input"
              placeholder="🔍 Buscar por nome ou login..."
              oninput="UsuariosPage.aplicarFiltros()"
            />

            <select id="usr-filtro-nivel" class="erp-select" onchange="UsuariosPage.aplicarFiltros()">
              <option value="">Todos os níveis</option>
              <option value="admin">Admin</option>
              <option value="editor">Editor</option>
              <option value="usuario">Usuário</option>
            </select>

            <select id="usr-filtro-status" class="erp-select" onchange="UsuariosPage.aplicarFiltros()">
              <option value="">Todos os status</option>
              <option value="ativo">Ativo</option>
              <option value="inativo">Inativo</option>
            </select>
          </div>

          <button type="button" class="erp-btn secondary" onclick="UsuariosPage.carregarLista()">
            ↻ Atualizar Lista
          </button>
        </div>

        <div class="erp-table-wrap">
          <table class="erp-table">
            <thead>
              <tr>
                <th>Foto</th>
                <th>Login</th>
                <th>Nome</th>
                <th>Nível</th>
                <th>Status</th>
                <th style="text-align:right;">Ações</th>
              </tr>
            </thead>
            <tbody id="usr-tbody">
              <tr><td colspan="6" style="text-align:center; color:var(--erp-muted);">Carregando usuários...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function init() {
    modoEdicao = false;
    document.getElementById('usr-form').addEventListener('submit', salvarUsuario);
    carregarLista();
  }

  async function carregarLista() {
    const tbody = document.getElementById('usr-tbody');
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--erp-muted);">Buscando dados na planilha...</td></tr>';
    }

    try {
      const res = await apiGet({ recurso: 'usuarios' });
      if (!res.success) {
        await ModalAlert.erro('Erro ao Listar', res.error || 'Falha ao carregar usuários.');
        return;
      }
      listaCache = res.data || [];
      aplicarFiltros();
    } catch (err) {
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
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--erp-muted);">Nenhum usuário encontrado com os filtros atuais.</td></tr>';
      return;
    }

    tbody.innerHTML = usuarios.map((u) => {
      const avatar = u.foto || `https://ui-avatars.com/api/?name=${encodeURIComponent(u.nome)}&background=2563eb&color=fff`;
      const isProprioUsuario = String(u.login).toLowerCase() === String(USUARIO_ATUAL.login).toLowerCase();

      return `
        <tr>
          <td><img class="erp-avatar-sm" src="${avatar}" alt="${u.nome}"></td>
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
      const res = await apiPost(payload);
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res.success) {
        await ModalAlert.sucesso('Sucesso!', res.message || 'Operação realizada com sucesso.', 1800);
        resetarFormulario();
        await carregarLista();
      } else {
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

    window.scrollTo({ top: 0, behavior: 'smooth' });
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
      const res = await apiPost({ acao: 'excluir_usuario', login });
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res.success) {
        await ModalAlert.sucesso('Excluído!', res.message || 'Usuário removido.', 1800);
        await carregarLista();
      } else {
        await ModalAlert.erro('Erro', res.error || 'Não foi possível excluir.');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  return {
    renderHTML,
    init,
    carregarLista,
    aplicarFiltros,
    prepararEdicao,
    resetarFormulario,
    excluir
  };
})();
