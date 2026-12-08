const UsuariosPage = (() => {
  let listaCache = [];
  let modoEdicao = false;
  let cardExpandido = false;

  // Garante o layout fixo de viewport (sidebar, topbar e footer imóveis; scroll apenas na área central)
  function injetarEstilosLayoutFixo() {
    if (document.getElementById('usr-accordion-styles')) return;
    const style = document.createElement('style');
    style.id = 'usr-accordion-styles';
    style.textContent = `
      html, body {
        height: 100%;
        overflow: hidden;
      }
      .erp-wrapper {
        height: 100vh;
        overflow: hidden;
        align-items: stretch;
      }
      .sidebar {
        height: 100vh;
        flex-shrink: 0;
        overflow-y: auto;
      }
      .erp-main {
        height: 100vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .topbar {
        flex-shrink: 0;
      }
      .content-area {
        flex: 1;
        overflow-y: auto;
        min-height: 0;
      }
      .erp-footer {
        flex-shrink: 0;
      }
      .usr-accordion-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        cursor: pointer;
        user-select: none;
        padding: 4px 0;
      }
      .usr-accordion-header:hover .usr-accordion-icon {
        background: var(--erp-control-hover);
      }
      .usr-accordion-icon {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        background: var(--erp-control-bg);
        border: 1px solid var(--erp-border);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 1.2rem;
        font-weight: 700;
        color: var(--erp-text);
        transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), background 0.15s ease;
      }
      .usr-accordion-header.aberto .usr-accordion-icon {
        transform: rotate(180deg);
      }
      .usr-accordion-body {
        display: grid;
        grid-template-rows: 0fr;
        opacity: 0;
        transform: translateY(-10px);
        transition:
          grid-template-rows 0.38s cubic-bezier(0.22, 1, 0.36, 1),
          opacity 0.28s ease,
          transform 0.38s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .usr-accordion-body.aberto {
        grid-template-rows: 1fr;
        opacity: 1;
        transform: translateY(0);
      }
      .usr-accordion-inner {
        overflow: hidden;
      }
      .usr-accordion-content {
        padding-top: 16px;
        margin-top: 14px;
        border-top: 1px solid var(--erp-border);
      }
    `;
    document.head.appendChild(style);
  }

  function alternarCard(forcarEstado = null) {
    cardExpandido = forcarEstado !== null ? Boolean(forcarEstado) : !cardExpandido;
    const header = document.getElementById('usr-accordion-header');
    const body = document.getElementById('usr-accordion-body');
    const icon = document.getElementById('usr-accordion-icon');

    if (header) header.classList.toggle('aberto', cardExpandido);
    if (body) body.classList.toggle('aberto', cardExpandido);
    if (icon) icon.textContent = cardExpandido ? '−' : '+';
  }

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
    injetarEstilosLayoutFixo();
    return `
      <!-- CARD EXPANSÍVEL DE FORMULÁRIO (INICIA RECOLHIDO) -->
      <div class="erp-card">
        <div
          id="usr-accordion-header"
          class="usr-accordion-header"
          onclick="UsuariosPage.alternarCard()"
          role="button"
          tabindex="0"
          aria-expanded="false"
        >
          <div style="display:flex; align-items:center; gap:10px;">
            <span style="font-size:1.15rem;">👤</span>
            <h3 id="usr-form-title" style="margin:0; font-size:1.05rem;">Cadastrar Novo Usuário</h3>
          </div>
          <span id="usr-accordion-icon" class="usr-accordion-icon" title="Expandir / Recolher">+</span>
        </div>

        <div id="usr-accordion-body" class="usr-accordion-body">
          <div class="usr-accordion-inner">
            <div class="usr-accordion-content">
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
                    <label for="usr-cargo">Cargo / Função</label>
                    <select id="usr-cargo" class="erp-select">
                      <option value="">Selecione um cargo...</option>
                      <option value="Diretor">Diretor</option>
                      <option value="Coordenador">Coordenador</option>
                      <option value="Secretário">Secretário</option>
                      <option value="Professor">Professor</option>
                      <option value="Apoio Adm/Fin">Apoio Adm/Fin</option>
                      <option value="Outro">Outro</option>
                    </select>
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
                  <button type="button" class="erp-btn secondary" onclick="UsuariosPage.resetarFormulario(true)">Cancelar</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      <!-- CARD DE FILTROS E LISTAGEM -->
      <div class="erp-card">
        <div class="erp-toolbar">
          <div class="erp-filters">
            <input
              type="text"
              id="usr-filtro-busca"
              class="erp-input"
              placeholder="🔍 Buscar por nome, login ou cargo..."
              oninput="UsuariosPage.aplicarFiltros()"
            />

            <select id="usr-filtro-cargo" class="erp-select" onchange="UsuariosPage.aplicarFiltros()">
              <option value="">Todos os cargos</option>
              <option value="Diretor">Diretor</option>
              <option value="Coordenador">Coordenador</option>
              <option value="Secretário">Secretário</option>
              <option value="Professor">Professor</option>
              <option value="Apoio Adm/Fin">Apoio Adm/Fin</option>
              <option value="Outro">Outro</option>
            </select>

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
                <th>Cargo / Função</th>
                <th>Nível</th>
                <th>Status</th>
                <th style="text-align:right;">Ações</th>
              </tr>
            </thead>
            <tbody id="usr-tbody">
              <tr><td colspan="7" style="text-align:center; color:var(--erp-muted);">Carregando usuários...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  }


  function init() {
    injetarEstilosLayoutFixo();
    modoEdicao = false;
    cardExpandido = false;

    const form = document.getElementById('usr-form');
    if (form) form.onsubmit = salvarUsuario;

    const header = document.getElementById('usr-accordion-header');
    if (header) {
      header.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          alternarCard();
        }
      };
    }

    carregarLista();
  }


  async function carregarLista() {
    const tbody = document.getElementById('usr-tbody');
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--erp-muted);">Buscando dados na planilha...</td></tr>';
    }

    try {
      const res = await erpApiGet({ recurso: 'usuarios' });
      if (!res.success) {
        if (typeof Toast !== 'undefined') Toast.erro('Erro ao Listar', res.error || 'Falha ao carregar usuários.');
        return;
      }
      listaCache = res.data || [];
      aplicarFiltros();
    } catch (err) {
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Não foi possível buscar a lista de usuários.');
    }
  }

  function aplicarFiltros() {
    const busca = (document.getElementById('usr-filtro-busca')?.value || '').toLowerCase().trim();
    const cargo = (document.getElementById('usr-filtro-cargo')?.value || '').toLowerCase().trim();
    const nivel = (document.getElementById('usr-filtro-nivel')?.value || '').toLowerCase();
    const status = (document.getElementById('usr-filtro-status')?.value || '').toLowerCase();

    const filtrados = listaCache.filter((u) => {
      const matchTexto =
        String(u.nome || '').toLowerCase().includes(busca) ||
        String(u.login || '').toLowerCase().includes(busca) ||
        String(u.cargo || '').toLowerCase().includes(busca);
      const matchCargo = !cargo || String(u.cargo || '').toLowerCase().trim() === cargo;
      const matchNivel = !nivel || String(u.nivel_acesso || '').toLowerCase() === nivel;
      const matchStatus = !status || String(u.status || '').toLowerCase() === status;

      return matchTexto && matchCargo && matchNivel && matchStatus;
    });

    renderizarTabela(filtrados);
  }

  function renderizarTabela(usuarios) {
    const tbody = document.getElementById('usr-tbody');
    if (!tbody) return;

    if (!usuarios.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--erp-muted);">Nenhum usuário encontrado com os filtros atuais.</td></tr>';
      return;
    }

    tbody.innerHTML = usuarios.map((u) => {
      const avatarFallback = `https://ui-avatars.com{encodeURIComponent(u.nome || u.login)}&background=2563eb&color=fff&rounded=true`;
      const avatar = u.foto || avatarFallback;
      const cargoTexto = u.cargo || u.Cargo || u.funcao || u.Funcao || '-';
      const isProprioUsuario = String(u.login).toLowerCase() === String(USUARIO_ATUAL.login).toLowerCase();

      return `
        <tr>
          <td>
            <img
              class="erp-avatar-sm"
              src="${avatar}"
              alt="${u.nome}"
              onerror="this.onerror=null; this.src='${avatarFallback}';"
            >
          </td>
          <td><strong>${u.login}</strong></td>
          <td>${u.nome}</td>
          <td>${cargoTexto}</td>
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

    let cargoEl = document.getElementById('usr-cargo') || document.getElementById('usuario-cargo');
    if (!cargoEl) {
      const form = document.getElementById('usr-form');
      const labels = Array.from(form?.querySelectorAll('label') || []);
      const labelCargo = labels.find(l => l.textContent.toLowerCase().includes('cargo'));
      cargoEl = labelCargo?.parentElement?.querySelector('select') || null;
    }
    const valorCargo = cargoEl ? cargoEl.value.trim() : '';


    const payload = {
      acao: modoEdicao ? 'editar_usuario' : 'criar_usuario',
      login: document.getElementById('usr-login').value.trim(),
      nome: document.getElementById('usr-nome').value.trim(),
      cargo: valorCargo,
      funcao: valorCargo,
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
        if (typeof Toast !== 'undefined') {
          Toast.sucesso('Sucesso!', res.message || (modoEdicao ? 'Usuário atualizado com sucesso!' : 'Usuário cadastrado com sucesso!'));
        }
        resetarFormulario(true);
        await carregarLista();
      } else {
        if (typeof Toast !== 'undefined') {
          Toast.erro('Atenção', res.error || 'Não foi possível salvar o usuário.');
        }
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') {
        Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      }
    }
  }

function prepararEdicao(login) {
    const usuario = listaCache.find((u) => String(u.login).toLowerCase() === String(login).toLowerCase());
    if (!usuario) return;

    modoEdicao = true;
    document.getElementById('usr-form-title').textContent = `Editando Usuário: ${usuario.login}`;

    const inputLogin = document.getElementById('usr-login');
    inputLogin.value = usuario.login;
    inputLogin.readOnly = true;

    document.getElementById('usr-nome').value = usuario.nome || '';

    let cargoEl = document.getElementById('usr-cargo') || document.getElementById('usuario-cargo');
    if (!cargoEl) {
      const form = document.getElementById('usr-form');
      const labels = Array.from(form?.querySelectorAll('label') || []);
      const labelCargo = labels.find(l => l.textContent.toLowerCase().includes('cargo'));
      cargoEl = labelCargo?.parentElement?.querySelector('select') || null;
    }
    if (cargoEl) cargoEl.value = usuario.cargo || usuario.Cargo || usuario.funcao || '';


    document.getElementById('usr-nivel').value = usuario.nivel_acesso || 'usuario';
    document.getElementById('usr-status').value = usuario.status || 'ativo';
    document.getElementById('usr-foto').value = usuario.foto || '';

    const inputSenha = document.getElementById('usr-senha');
    inputSenha.value = '';
    inputSenha.required = false;
    inputSenha.placeholder = 'Deixe em branco para manter a atual';
    document.getElementById('usr-senha-label').textContent = 'Nova Senha (opcional)';
    document.getElementById('usr-btn-salvar').textContent = 'Atualizar Usuário';

    alternarCard(true);
    const contentArea = document.querySelector('.content-area');
    if (contentArea) contentArea.scrollTo({ top: 0, behavior: 'smooth' });
  }


function resetarFormulario(recolher = false) {
    modoEdicao = false;
    document.getElementById('usr-form-title').textContent = 'Cadastrar Novo Usuário';
    document.getElementById('usr-form').reset();

    const inputLogin = document.getElementById('usr-login');
    inputLogin.readOnly = false;

    const inputSenha = document.getElementById('usr-senha');
    inputSenha.required = true;
    inputSenha.placeholder = 'Digite a senha';
    document.getElementById('usr-senha-label').textContent = 'Senha *';
    document.getElementById('usr-btn-salvar').textContent = 'Salvar Usuário';

    if (recolher) {
      alternarCard(false);
    }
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
        if (typeof Toast !== 'undefined') Toast.sucesso('Excluído!', res.message || 'Usuário removido.');
        await carregarLista();
      } else {
        if (typeof Toast !== 'undefined') Toast.erro('Erro', res.error || 'Não foi possível excluir.');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  return {
    renderHTML,
    init,
    alternarCard,
    carregarLista,
    aplicarFiltros,
    prepararEdicao,
    resetarFormulario,
    excluir
  };
})();
