const UsuariosPage = (() => {
  let listaCache = [];
  let modoEdicao = false;
  let cardExpandido = false;
  let carregamentoInicialFeito = false;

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
    carregamentoInicialFeito = false;

    const form = document.getElementById('usr-form');
    if (form) form.addEventListener('submit', salvarUsuario);

    carregarLista(false);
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
  async function carregarLista(isManual = false) {
    const isPrimeiroAcesso = !carregamentoInicialFeito;

    if (isPrimeiroAcesso && typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Carregando usuários...');
    }

    if (isManual && typeof ButtonManager !== 'undefined') {
      ButtonManager.loading('btn-usr-atualizar', 'Atualizando...');
    }

    if (typeof TableSkeleton !== 'undefined') {
      TableSkeleton.render('usr-tbody', 5, ['avatar', 'short', 'text', 'text', 'short', 'badge', 'actions']);
    }

    try {
      const res = await erpApiGet({ recurso: 'usuarios' });

      if (!res.success) {
        if (!res.authError && typeof Toast !== 'undefined') {
          Toast.erro('Erro ao Listar', res.error || 'Falha ao carregar usuários.');
        }
        if (isManual && typeof ButtonManager !== 'undefined') {
          ButtonManager.feedback('btn-usr-atualizar', { tipo: 'error', texto: 'Falhou', duracao: 1600 });
        }
        return;
      }

      listaCache = res.data || [];
      aplicarFiltros();

      if (isManual && typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('btn-usr-atualizar', {
          tipo: 'success',
          texto: 'Atualizado!',
          duracao: 1200
        });
      }
    } catch (err) {
      if (typeof Toast !== 'undefined') {
        Toast.erro('Erro de Conexão', 'Não foi possível buscar a lista de usuários.');
      }

      if (isManual && typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('btn-usr-atualizar', {
          tipo: 'error',
          texto: 'Falhou',
          duracao: 1600
        });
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
  function aplicarFiltros() {
    const busca = (document.getElementById('usr-filtro-busca')?.value || '').toLowerCase().trim();
    const nivel = (document.getElementById('usr-filtro-nivel')?.value || '').toLowerCase();
    const status = (document.getElementById('usr-filtro-status')?.value || '').toLowerCase();

    const filtrados = listaCache.filter((u) => {
      const matchTexto =
        String(u.nome || '').toLowerCase().includes(busca) ||
        String(u.login || '').toLowerCase().includes(busca) ||
        String(u.cargo || u.funcao || '').toLowerCase().includes(busca);
      const matchNivel = !nivel || String(u.nivel_acesso || '').toLowerCase() === nivel;
      const matchStatus = !status || String(u.status || '').toLowerCase() === status;

      return matchTexto && matchNivel && matchStatus;
    });

    renderizarTabela(filtrados);
  }

  function renderizarTabela(usuarios) {
    const tbody = document.getElementById('usr-tbody');
    if (!tbody) return;

    if (!usuarios.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:var(--erp-muted);">Nenhum usuário encontrado.</td></tr>';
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
      const cargoTexto = String(u.cargo || u.funcao || '').trim() || '-';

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

    const campoCargo = document.getElementById('usr-cargo') || document.getElementById('usr-funcao');

    const payload = {
      acao: modoEdicao ? 'editar_usuario' : 'criar_usuario',
      login: document.getElementById('usr-login').value.trim(),
      nome: document.getElementById('usr-nome').value.trim(),
      cargo: campoCargo ? campoCargo.value.trim() : '',
      senha: document.getElementById('usr-senha').value,
      nivel_acesso: document.getElementById('usr-nivel').value,
      status: document.getElementById('usr-status').value,
      foto: document.getElementById('usr-foto').value.trim()
    };

    const textoCarregando = modoEdicao ? 'Atualizando...' : 'Salvando...';
    const textoSucesso = modoEdicao ? 'Atualizado!' : 'Salvo!';

    // 1. Trava e anima o botão Salvar via ButtonManager (sem LoadingOverlay)
    if (typeof ButtonManager !== 'undefined') {
      ButtonManager.loading('usr-btn-salvar', textoCarregando);
    }

    try {
      const res = await erpApiPost(payload);

      if (res.success) {
        if (typeof Toast !== 'undefined') {
          Toast.sucesso('Sucesso!', res.message || 'Operação realizada com sucesso.');
        }

       ButtonManager.reset('usr-btn-salvar');

        // 3. Dispara o TableSkeleton imediatamente na tabela enquanto busca a lista atualizada
        if (typeof TableSkeleton !== 'undefined') {
          TableSkeleton.render('usr-tbody', 5, ['avatar', 'short', 'text', 'text', 'short', 'badge', 'actions']);
        }

        setTimeout(() => resetarFormulario(), 950);
        await carregarLista(false);
      } else {
        if (typeof ButtonManager !== 'undefined') {
          ButtonManager.feedback('usr-btn-salvar', {
            tipo: 'error',
            texto: 'Erro ao salvar',
            duracao: 1500
          });
        }
        if (!res.authError && typeof Toast !== 'undefined') {
          Toast.erro('Atenção', res.error || 'Não foi possível salvar o usuário.');
        }
      }
    } catch (err) {
      if (typeof ButtonManager !== 'undefined') {
        ButtonManager.feedback('usr-btn-salvar', {
          tipo: 'error',
          texto: 'Falha de rede',
          duracao: 1500
        });
      }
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
    inputLogin.disabled = true;

    document.getElementById('usr-nome').value = usuario.nome;

    const campoCargo = document.getElementById('usr-cargo') || document.getElementById('usr-funcao');
    if (campoCargo) {
      campoCargo.value = usuario.cargo || usuario.funcao || '';
    }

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
        if (typeof Toast !== 'undefined') {
          Toast.sucesso('Excluído!', res.message || 'Usuário removido.');
        }
        await carregarLista(false);
      } else if (!res.authError && typeof Toast !== 'undefined') {
        Toast.erro('Erro', res.error || 'Não foi possível excluir.');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof Toast !== 'undefined') {
        Toast.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
      }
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
