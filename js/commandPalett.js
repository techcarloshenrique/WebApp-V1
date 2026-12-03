window.CommandPalette = (() => {
  let modalEl = null;
  let inputEl = null;
  let listaEl = null;
  let alunosCache = [];
  let resultadosAtuais = [];
  let indiceSelecionado = 0;
  let carregando = false;

  const STORAGE_RECENTES = 'erp_cmd_recentes';
  const STORAGE_FAVORITOS = 'erp_cmd_favoritos';
  const MAX_RECENTES = 5;
  const MAX_FAVORITOS = 3;

  // Catálogo de páginas/rotas disponíveis no ERP
  const PAGINAS_SISTEMA = [
    { rota: 'dashboard', titulo: 'Dashboard Gerencial', desc: 'Indicadores, gráficos e busca ativa', icone: '📊', keywords: 'inicio painel home graficos kpi' },
    { rota: 'alunos', titulo: 'Cadastro de Alunos', desc: 'Listagem, cadastro e edição de estudantes', icone: '🎓', keywords: 'estudantes matricula turma' },
    { rota: 'ocorrencias', titulo: 'Ocorrências Disciplinares', desc: 'Registros disciplinares, méritos e notificações', icone: '⚠️', keywords: 'advertencia suspensao merito disciplina' },
    { rota: 'secretaria', titulo: 'Secretaria Escolar', desc: 'Protocolos de atendimento e documentos', icone: '🗂️', keywords: 'protocolo declaracao historico atendimento' },
    { rota: 'frequencia', titulo: 'Frequência & Chamada', desc: 'Controle diário de presença e faltas', icone: '📅', keywords: 'chamada presenca falta evasao' },
    { rota: 'usuarios', titulo: 'Gestão de Usuários', desc: 'Contas de acesso, cargos e permissões', icone: '👥', keywords: 'login senha admin perfil' },
    { rota: 'escola', titulo: 'Configurações da Escola', desc: 'Dados institucionais, CNPJ, INEP e logotipo', icone: '🏫', keywords: 'cabecalho logo cnpj inep endereco' },
    { rota: 'logs', titulo: 'Logs de Auditoria', desc: 'Histórico de acessos, IPs e ações no sistema', icone: '🛡️', keywords: 'seguranca ip acesso historico' }
  ];

  function getChaveUnica(item) {
    if (item.tipo === 'pagina') return `pagina:${item.dados.rota}`;
    return `aluno:${item.dados.matricula || item.dados.id || item.dados.nome}`;
  }

  function lerStorage(chave) {
    try {
      const raw = localStorage.getItem(chave);
      const parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function salvarStorage(chave, lista) {
    try {
      localStorage.setItem(chave, JSON.stringify(lista));
    } catch (e) {}
  }

  function obterFavoritos() {
    return lerStorage(STORAGE_FAVORITOS).filter((item) =>
      item.tipo === 'pagina' ? usuarioTemAcesso(item.dados) : true
    );
  }

  function obterRecentes() {
    return lerStorage(STORAGE_RECENTES).filter((item) =>
      item.tipo === 'pagina' ? usuarioTemAcesso(item.dados) : true
    );
  }

  function isFavorito(item) {
    const chave = getChaveUnica(item);
    return obterFavoritos().some((fav) => getChaveUnica(fav) === chave);
  }

  function alternarFavorito(idx, event) {
    if (event) {
      event.stopPropagation();
      event.preventDefault();
    }

    const item = resultadosAtuais.at(Number(idx));
    if (!item) return;

    const favoritos = lerStorage(STORAGE_FAVORITOS);
    const chave = getChaveUnica(item);
    const existeIdx = favoritos.findIndex((fav) => getChaveUnica(fav) === chave);

    if (existeIdx !== -1) {
      favoritos.splice(existeIdx, 1);
      salvarStorage(STORAGE_FAVORITOS, favoritos);
      if (window.Toast) Toast.info('Removido dos favoritos.');
    } else {
      if (favoritos.length >= MAX_FAVORITOS) {
        if (window.Toast) {
          Toast.aviso(`Limite de ${MAX_FAVORITOS} favoritos atingido. Desmarque um para fixar outro.`);
        } else {
          alert(`Você pode fixar no máximo ${MAX_FAVORITOS} rotinas favoritas.`);
        }
        return;
      }
      favoritos.push({ tipo: item.tipo, dados: item.dados });
      salvarStorage(STORAGE_FAVORITOS, favoritos);
      if (window.Toast) Toast.sucesso('Fixado nos favoritos!');
    }

    filtrar(inputEl?.value || '');
  }

  function registrarRecente(item) {
    const chave = getChaveUnica(item);
    let recentes = lerStorage(STORAGE_RECENTES).filter((rec) => getChaveUnica(rec) !== chave);
    recentes.unshift({ tipo: item.tipo, dados: item.dados });
    if (recentes.length > MAX_RECENTES) {
      recentes = recentes.slice(0, MAX_RECENTES);
    }
    salvarStorage(STORAGE_RECENTES, recentes);
  }

  function usuarioTemAcesso(pagina) {
    let nivel = '';
    if (typeof USUARIO_ATUAL !== 'undefined' && USUARIO_ATUAL?.nivel_acesso) {
      nivel = String(USUARIO_ATUAL.nivel_acesso).toLowerCase().trim();
    } else {
      try {
        const salvo = JSON.parse(localStorage.getItem('usuario_logado') || 'null');
        nivel = String(salvo?.nivel_acesso || '').toLowerCase().trim();
      } catch (e) {}
    }

    if (typeof REGRAS_FRONT !== 'undefined' && REGRAS_FRONT) {
      if (Array.isArray(REGRAS_FRONT[pagina.rota])) {
        return REGRAS_FRONT[pagina.rota].map(n => String(n).toLowerCase()).includes(nivel);
      }
      if (nivel && Array.isArray(REGRAS_FRONT[nivel])) {
        return REGRAS_FRONT[nivel].includes('*') || REGRAS_FRONT[nivel].includes(pagina.rota);
      }
    }

    const linkMenu = document.querySelector(
      `a[href="#${pagina.rota}"], [data-rota="${pagina.rota}"], [data-page="${pagina.rota}"], [onclick*="'${pagina.rota}'"], [onclick*='"${pagina.rota}"']`
    );
    if (linkMenu) {
      const itemContainer = linkMenu.closest('li, .nav-item, .menu-item') || linkMenu;
      const estilo = window.getComputedStyle(itemContainer);
      if (estilo.display === 'none' || estilo.visibility === 'hidden') {
        return false;
      }
    }

    return true;
  }

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function initStyles() {
    if (document.getElementById('erp-cmd-palette-styles')) return;

    const style = document.createElement('style');
    style.id = 'erp-cmd-palette-styles';
    style.textContent = `
      .erp-cmd-backdrop {
        position: fixed;
        inset: 0;
        z-index: 99998;
        background: rgba(15, 23, 42, 0.58);
        backdrop-filter: blur(3px);
        display: none;
        align-items: flex-start;
        justify-content: center;
        padding: 8vh 16px 16px;
        opacity: 0;
        transition: opacity 0.18s ease;
      }

      .erp-cmd-backdrop.show {
        opacity: 1;
      }

      .erp-cmd-box {
        width: 100%;
        max-width: 600px;
        background: var(--erp-card-bg, #ffffff);
        color: var(--erp-text, #0f172a);
        border: 1px solid var(--erp-border, #e2e8f0);
        border-radius: 14px;
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35);
        overflow: hidden;
        transform: translateY(-10px) scale(0.98);
        transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      }

      .erp-cmd-backdrop.show .erp-cmd-box {
        transform: translateY(0) scale(1);
      }

      .erp-cmd-header {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 14px 18px;
        border-bottom: 1px solid var(--erp-border, #e2e8f0);
      }

      .erp-cmd-input {
        flex: 1;
        border: none;
        outline: none;
        background: transparent;
        color: var(--erp-text, #0f172a);
        font-size: 1rem;
        font-family: inherit;
      }

      .erp-cmd-input::placeholder {
        color: var(--erp-muted, #64748b);
      }

      .erp-cmd-kbd {
        font-size: 0.72rem;
        font-weight: 600;
        padding: 3px 7px;
        border-radius: 6px;
        background: var(--erp-control-bg, #f1f5f9);
        color: var(--erp-muted, #64748b);
        border: 1px solid var(--erp-border, #cbd5e1);
        user-select: none;
      }

      .erp-cmd-results {
        max-height: 390px;
        overflow-y: auto;
        padding: 8px;
      }

      .erp-cmd-section-title {
        font-size: 0.7rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: var(--erp-muted, #64748b);
        padding: 8px 12px 4px;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }

      .erp-cmd-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 9px 12px;
        border-radius: 9px;
        cursor: pointer;
        transition: background 0.12s ease;
      }

      .erp-cmd-item.active,
      .erp-cmd-item:hover {
        background: var(--erp-control-bg, #f1f5f9);
      }

      .erp-cmd-item.active {
        outline: 1px solid var(--erp-primary, #2563eb);
      }

      .erp-cmd-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }

      .erp-cmd-pin-btn {
        background: transparent;
        border: 1px solid transparent;
        border-radius: 6px;
        padding: 3px 6px;
        font-size: 0.95rem;
        line-height: 1;
        cursor: pointer;
        color: var(--erp-muted, #94a3b8);
        transition: all 0.15s ease;
      }

      .erp-cmd-pin-btn:hover {
        background: rgba(245, 158, 11, 0.12);
        color: #d97706;
      }

      .erp-cmd-pin-btn.pinned {
        color: #f59e0b;
      }

      .erp-cmd-avatar {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: rgba(37, 99, 235, 0.14);
        color: var(--erp-primary, #2563eb);
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 700;
        font-size: 0.85rem;
        flex-shrink: 0;
      }

      .erp-cmd-page-icon {
        width: 36px;
        height: 36px;
        border-radius: 9px;
        background: rgba(16, 185, 129, 0.12);
        color: #059669;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.05rem;
        flex-shrink: 0;
      }

      .erp-cmd-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        padding: 9px 16px;
        font-size: 0.76rem;
        color: var(--erp-muted, #64748b);
        background: var(--erp-control-bg, #f8fafc);
        border-top: 1px solid var(--erp-border, #e2e8f0);
      }

      /* Estilos do Loading no Primeiro Carregamento */
      .erp-cmd-loading-banner {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 14px;
        margin: 4px 4px 8px;
        border-radius: 9px;
        background: rgba(37, 99, 235, 0.08);
        border: 1px solid rgba(37, 99, 235, 0.2);
        color: var(--erp-primary, #2563eb);
        font-size: 0.84rem;
        font-weight: 500;
      }

      .erp-cmd-spinner {
        width: 16px;
        height: 16px;
        border: 2.5px solid rgba(37, 99, 235, 0.25);
        border-top-color: var(--erp-primary, #2563eb);
        border-radius: 50%;
        animation: erpCmdSpin 0.75s linear infinite;
        flex-shrink: 0;
      }

      .erp-cmd-skel {
        border-radius: 6px;
        background: linear-gradient(90deg, var(--erp-control-bg, #f1f5f9) 25%, var(--erp-border, #e2e8f0) 50%, var(--erp-control-bg, #f1f5f9) 75%);
        background-size: 200% 100%;
        animation: erpCmdShimmer 1.3s infinite;
      }

      @keyframes erpCmdSpin {
        to { transform: rotate(360deg); }
      }

      @keyframes erpCmdShimmer {
        0% { background-position: 200% 0; }
        100% { background-position: -200% 0; }
      }
    `;
    document.head.appendChild(style);
  }
  function criarDOM() {
    if (modalEl) return;
    initStyles();

    modalEl = document.createElement('div');
    modalEl.id = 'erp-command-palette';
    modalEl.className = 'erp-cmd-backdrop';
    modalEl.innerHTML = `
      <div class="erp-cmd-box" role="dialog" aria-modal="true" aria-label="Busca Rápida e Navegação">
        <div class="erp-cmd-header">
          <span id="erp-cmd-search-icon" style="font-size: 1.15rem; color: var(--erp-muted);">🔍</span>
          <input
            type="text"
            id="erp-cmd-input"
            class="erp-cmd-input"
            placeholder="Buscar estudante ou digite > para abrir uma página..."
            autocomplete="off"
          />
          <button type="button" id="erp-cmd-refresh" class="erp-cmd-kbd" style="cursor:pointer;" title="Atualizar lista de alunos">↻ Sincronizar</button>
          <span class="erp-cmd-kbd">ESC</span>
        </div>

        <div id="erp-cmd-results" class="erp-cmd-results"></div>

        <div class="erp-cmd-footer">
          <span>↑↓ Navegar • Enter Abrir • ★ Fixar (máx. 3) • <strong>&gt;</strong> Páginas</span>
          <span id="erp-cmd-count">0 estudantes em cache</span>
        </div>
      </div>
    `;

    document.body.appendChild(modalEl);

    inputEl = document.getElementById('erp-cmd-input');
    listaEl = document.getElementById('erp-cmd-results');

    modalEl.addEventListener('mousedown', (e) => {
      if (e.target === modalEl) fechar();
    });

    inputEl.addEventListener('input', () => {
      indiceSelecionado = 0;
      filtrar(inputEl.value);
    });

    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (resultadosAtuais.length > 0) {
          indiceSelecionado = (indiceSelecionado + 1) % resultadosAtuais.length;
          atualizarDestaque();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (resultadosAtuais.length > 0) {
          indiceSelecionado = (indiceSelecionado - 1 + resultadosAtuais.length) % resultadosAtuais.length;
          atualizarDestaque();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const escolhido = resultadosAtuais.at(indiceSelecionado);
        if (escolhido) executarItem(escolhido);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        fechar();
      }
    });

    document.getElementById('erp-cmd-refresh')?.addEventListener('click', () => {
      carregarAlunos(true);
    });
  }

  function renderizarBlocoLoadingAlunos() {
    const linhasSkeleton = Array(4).fill(`
      <div style="padding:10px 12px; display:flex; align-items:center; gap:12px;">
        <span class="erp-cmd-skel" style="width:36px; height:36px; border-radius:50%; flex-shrink:0;"></span>
        <div style="flex:1;">
          <span class="erp-cmd-skel" style="width:58%; height:14px; display:block; margin-bottom:6px;"></span>
          <span class="erp-cmd-skel" style="width:38%; height:11px; display:block;"></span>
        </div>
      </div>
    `).join('');

    return `
      <div class="erp-cmd-section-title">Estudantes</div>
      <div class="erp-cmd-loading-banner">
        <span class="erp-cmd-spinner"></span>
        <span>Carregando base de estudantes pela primeira vez...</span>
      </div>
      ${linhasSkeleton}
    `;
  }

  function atualizarEstadoUI(emCarregamento) {
    const countEl = document.getElementById('erp-cmd-count');
    const refreshBtn = document.getElementById('erp-cmd-refresh');
    const searchIcon = document.getElementById('erp-cmd-search-icon');

    if (emCarregamento) {
      if (countEl) countEl.textContent = 'Carregando estudantes...';
      if (refreshBtn) {
        refreshBtn.disabled = true;
        refreshBtn.style.opacity = '0.6';
        refreshBtn.textContent = '⏳ Carregando...';
      }
      if (searchIcon) {
        searchIcon.innerHTML = '<span class="erp-cmd-spinner" style="display:inline-block; vertical-align:middle;"></span>';
      }
    } else {
      if (countEl) countEl.textContent = `${alunosCache.length} estudantes em cache`;
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.style.opacity = '1';
        refreshBtn.textContent = '↻ Sincronizar';
      }
      if (searchIcon) {
        searchIcon.textContent = '🔍';
      }
    }
  }

  async function carregarAlunos(forcar = false) {
    if (carregando) return;
    if (!forcar && alunosCache.length > 0) {
      filtrar(inputEl?.value || '');
      return;
    }

    carregando = true;
    atualizarEstadoUI(true);
    filtrar(inputEl?.value || '');

    try {
      const res = await erpApiGet({ recurso: 'alunos', pagina: 1, itensPorPagina: 5000 });
      if (res && res.success && Array.isArray(res.data)) {
        alunosCache = res.data;
      }
    } catch (e) {
      // Falha silenciosa
    } finally {
      carregando = false;
      atualizarEstadoUI(false);
      filtrar(inputEl?.value || '');
    }
  }
  function filtrar(termoBruto) {
    const raw = String(termoBruto || '').trim();
    const apenasPaginas = raw.startsWith('>');
    const termo = (apenasPaginas ? raw.slice(1) : raw).toLowerCase().trim();

    // 1. Filtra páginas permitidas
    const paginasFiltradas = PAGINAS_SISTEMA.filter((p) => {
      if (!usuarioTemAcesso(p)) return false;
      if (!termo) return true;
      return (
        p.titulo.toLowerCase().includes(termo) ||
        p.desc.toLowerCase().includes(termo) ||
        p.rota.toLowerCase().includes(termo) ||
        p.keywords.toLowerCase().includes(termo)
      );
    }).map((p) => ({ tipo: 'pagina', dados: p }));

    // 2. Modo exclusivo de páginas (>)
    if (apenasPaginas) {
      resultadosAtuais = paginasFiltradas;
      renderizarLista(termo, true, false);
      return;
    }

    // 3. Quando o campo de busca está vazio: exibe Favoritos + Recentes no topo
    if (!termo) {
      const favoritos = obterFavoritos().map((f) => ({ ...f, secao: '⭐ Favoritos Fixados' }));
      const chavesFav = new Set(favoritos.map(getChaveUnica));

      const recentes = obterRecentes()
        .filter((r) => !chavesFav.has(getChaveUnica(r)))
        .map((r) => ({ ...r, secao: '🕒 Recentes' }));

      const chavesTopo = new Set([...chavesFav, ...recentes.map(getChaveUnica)]);

      const paginasSugeridas = paginasFiltradas
        .filter((p) => !chavesTopo.has(getChaveUnica(p)))
        .slice(0, 3)
        .map((p) => ({ ...p, secao: 'Páginas & Módulos' }));

      if (carregando && alunosCache.length === 0) {
        resultadosAtuais = [...favoritos, ...recentes, ...paginasSugeridas];
        renderizarLista('', false, true);
        return;
      }

      const alunosSugeridos = alunosCache
        .map((a) => ({ tipo: 'aluno', dados: a, secao: 'Estudantes' }))
        .filter((a) => !chavesTopo.has(getChaveUnica(a)))
        .slice(0, 5);

      resultadosAtuais = [...favoritos, ...recentes, ...paginasSugeridas, ...alunosSugeridos];
      renderizarLista('', false, false);
      return;
    }

    // 4. Quando há termo digitado: busca direta nas páginas e estudantes
    if (carregando && alunosCache.length === 0) {
      resultadosAtuais = paginasFiltradas.slice(0, 4).map((p) => ({ ...p, secao: 'Páginas & Módulos' }));
      renderizarLista(termo, false, true);
      return;
    }

    const alunosFiltrados = alunosCache
      .filter((a) => {
        const turmaStr = `${a.serie || ''} ${a.turma || ''} ${a.turno || ''}`.toLowerCase();
        return (
          String(a.nome || '').toLowerCase().includes(termo) ||
          String(a.matricula || '').toLowerCase().includes(termo) ||
          String(a.cpf || '').toLowerCase().includes(termo) ||
          turmaStr.includes(termo)
        );
      })
      .slice(0, 10)
      .map((a) => ({ tipo: 'aluno', dados: a, secao: 'Estudantes' }));

    const paginasBusca = paginasFiltradas.slice(0, 4).map((p) => ({ ...p, secao: 'Páginas & Módulos' }));
    resultadosAtuais = [...paginasBusca, ...alunosFiltrados];
    renderizarLista(termo, false, false);
  }

  function renderizarLista(termo, apenasPaginas, exibindoLoadingAlunos = false) {
    if (!listaEl) return;

    if (!resultadosAtuais.length && !exibindoLoadingAlunos) {
      listaEl.innerHTML = `
        <div style="padding: 28px 16px; text-align: center; color: var(--erp-muted); font-size: 0.9rem;">
          Nenhum resultado encontrado para "<strong>${escapeHTML(termo)}</strong>".
        </div>
      `;
      return;
    }

    let html = '';
    let secaoAtual = '';

    resultadosAtuais.forEach((item, idx) => {
      const novaSecao = item.secao || (item.tipo === 'pagina' ? 'Páginas & Módulos' : 'Estudantes');
      if (novaSecao !== secaoAtual) {
        secaoAtual = novaSecao;
        const contadorFav = secaoAtual.includes('Favoritos')
          ? `<span>${obterFavoritos().length}/${MAX_FAVORITOS}</span>`
          : '';
        html += `<div class="erp-cmd-section-title"><span>${secaoAtual}</span>${contadorFav}</div>`;
      }

      const fixado = isFavorito(item);
      const botaoFavorito = `
        <button
          type="button"
          class="erp-cmd-pin-btn ${fixado ? 'pinned' : ''}"
          title="${fixado ? 'Remover dos favoritos' : 'Fixar nos favoritos (máx. 3)'}"
          onclick="CommandPalette.alternarFavorito(${idx}, event)"
        >${fixado ? '★' : '☆'}</button>
      `;

      if (item.tipo === 'pagina') {
        const p = item.dados;
        html += `
          <div
            class="erp-cmd-item ${idx === indiceSelecionado ? 'active' : ''}"
            data-cmd-idx="${idx}"
            onclick="CommandPalette.selecionarPorIndice(${idx})"
            onmouseenter="CommandPalette.destacarIndice(${idx})"
          >
            <div style="display:flex; align-items:center; gap:12px; min-width:0;">
              <div class="erp-cmd-page-icon">${p.icone}</div>
              <div style="min-width:0;">
                <div style="font-weight: 600; font-size: 0.92rem;">${escapeHTML(p.titulo)}</div>
                <div style="font-size: 0.78rem; color: var(--erp-muted);">${escapeHTML(p.desc)}</div>
              </div>
            </div>
            <div class="erp-cmd-actions">
              ${botaoFavorito}
              <span class="erp-cmd-kbd">Ir ↵</span>
            </div>
          </div>
        `;
      } else {
        const a = item.dados;
        const palavras = String(a.nome || 'AL').trim().split(/\s+/);
        const iniciais = ((palavras.at(0)?.slice(0, 1) || 'A') + (palavras.length > 1 ? palavras.at(-1)?.slice(0, 1) : '')).toUpperCase();
        const turmaInfo = [a.serie, a.turma ? `Turma ${a.turma}` : '', a.turno].filter(Boolean).join(' • ') || 'Sem turma';
        const isAtivo = String(a.status || '').toLowerCase() === 'ativo';

        html += `
          <div
            class="erp-cmd-item ${idx === indiceSelecionado ? 'active' : ''}"
            data-cmd-idx="${idx}"
            onclick="CommandPalette.selecionarPorIndice(${idx})"
            onmouseenter="CommandPalette.destacarIndice(${idx})"
          >
            <div style="display:flex; align-items:center; gap:12px; min-width:0;">
              <div class="erp-cmd-avatar">${iniciais}</div>
              <div style="min-width:0;">
                <div style="font-weight: 600; font-size: 0.92rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                  ${escapeHTML(a.nome)}
                </div>
                <div style="font-size: 0.78rem; color: var(--erp-muted);">
                  Mat: <strong>${escapeHTML(a.matricula || '-')}</strong> • ${escapeHTML(turmaInfo)}
                </div>
              </div>
            </div>
            <div class="erp-cmd-actions">
              ${botaoFavorito}
              <span class="erp-badge ${isAtivo ? 'ativo' : 'inativo'}" style="flex-shrink:0;">
                ${escapeHTML(a.status || 'ativo')}
              </span>
            </div>
          </div>
        `;
      }
    });

    if (exibindoLoadingAlunos && !apenasPaginas) {
      html += renderizarBlocoLoadingAlunos();
    }

    listaEl.innerHTML = html;
  }

  function atualizarDestaque() {
    if (!listaEl) return;
    const itens = listaEl.querySelectorAll('.erp-cmd-item');
    itens.forEach((el, idx) => {
      el.classList.toggle('active', idx === indiceSelecionado);
      if (idx === indiceSelecionado) {
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function destacarIndice(idx) {
    indiceSelecionado = Number(idx);
    atualizarDestaque();
  }

  function selecionarPorIndice(idx) {
    const item = resultadosAtuais.at(Number(idx));
    if (item) executarItem(item);
  }

  function executarItem(item) {
    registrarRecente({ tipo: item.tipo, dados: item.dados });

    if (item.tipo === 'pagina') {
      fechar();
      window.location.hash = `#${item.dados.rota}`;
      return;
    }

    const aluno = item.dados;
    fechar();

    const rotaAtual = window.location.hash.replace('#', '').split('?').at(0) || 'dashboard';
    sessionStorage.setItem('erp_ficha_aluno_dados', JSON.stringify(aluno));
    sessionStorage.setItem('erp_ficha_aluno_id', String(aluno.id || aluno.matricula || ''));
    sessionStorage.setItem('erp_ficha_origem_rota', rotaAtual);

    const destino = `#ficha-aluno?mat=${encodeURIComponent(aluno.matricula || '')}`;
    if (window.location.hash === destino && typeof FichaAlunoPage !== 'undefined') {
      FichaAlunoPage.init();
    } else {
      window.location.hash = destino;
    }
  }

  function abrir(modoInicial = '') {
    criarDOM();
    indiceSelecionado = 0;
    modalEl.style.display = 'flex';
    inputEl.value = modoInicial;

    requestAnimationFrame(() => {
      modalEl.classList.add('show');
      inputEl.focus();
      if (!modoInicial) inputEl.select();
    });

    if (modoInicial.startsWith('>')) {
      filtrar(modoInicial);
      if (alunosCache.length === 0) carregarAlunos(false);
    } else {
      carregarAlunos(false);
    }
  }

  function fechar() {
    if (!modalEl) return;
    modalEl.classList.remove('show');
    setTimeout(() => {
      modalEl.style.display = 'none';
    }, 180);
  }

  function init() {
    if (document.body.dataset.cmdPaletteReady) return;
    document.body.dataset.cmdPaletteReady = 'true';

    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (modalEl && modalEl.style.display === 'flex') fechar();
        else abrir('');
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        abrir('>');
      }
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return { init, abrir, fechar, destacarIndice, selecionarPorIndice, alternarFavorito };
})();
