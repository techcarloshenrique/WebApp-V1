window.CommandPalette = window.CommandPalett = (() => {
  let modalEl = null;
  let inputEl = null;
  let listaEl = null;
  let alunosCache = [];
  let resultadosAtuais = [];
  let indiceSelecionado = 0;
  let carregando = false;

  // Estado do submenu de ações rápidas de um estudante
  let alunoSubmenuAtivo = null;
  let termoAntesSubmenu = '';

  const STORAGE_RECENTES = 'erp_cmd_recentes';
  const STORAGE_FAVORITOS = 'erp_cmd_favoritos';
  const MAX_RECENTES = 5;
  const MAX_FAVORITOS = 3;

  // Constrói o catálogo de páginas dinamicamente a partir do PAGINAS_ERP
  function obterPaginasSistema() {
    if (typeof PAGINAS_ERP === 'undefined' || !PAGINAS_ERP) return [];

    return Object.entries(PAGINAS_ERP)
      .filter(([, cfg]) => cfg && !cfg.ocultarNaBusca)
      .map(([rota, cfg]) => ({
        rota,
        titulo: cfg.nomeCurto || cfg.titulo || rota,
        desc: cfg.desc || cfg.titulo || '',
        icone: cfg.icone || '📄',
        keywords: cfg.keywords || ''
      }));
  }

  // Constrói as sub-ações rápidas do aluno diretamente da propriedade acaoAluno no PAGINAS_ERP
  function obterSubAcoesAluno() {
    if (typeof PAGINAS_ERP === 'undefined' || !PAGINAS_ERP) return [];

    return Object.entries(PAGINAS_ERP)
      .filter(([rota, cfg]) => cfg && cfg.acaoAluno && usuarioTemAcesso({ rota }))
      .map(([rota, cfg]) => ({
        id: rota,
        rota,
        ordem: cfg.acaoAluno.ordem ?? 99,
        icone: cfg.acaoAluno.icone || cfg.icone || '⚡',
        titulo: cfg.acaoAluno.titulo || cfg.nomeCurto || cfg.titulo,
        desc: cfg.acaoAluno.desc || cfg.desc || '',
        atalho: cfg.acaoAluno.atalho || 'Ir',
        hashDestino: cfg.acaoAluno.hashDestino || null,
        executar: cfg.acaoAluno.executar || null
      }))
      .sort((a, b) => a.ordem - b.ordem);
  }

  function getChaveUnica(item) {
    if (item.tipo === 'pagina') return `pagina:${item.dados.rota}`;
    if (item.tipo === 'subacao') return `subacao:${item.dados.id}`;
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
      item.tipo === 'pagina' ? (Boolean(PAGINAS_ERP?.[item.dados?.rota]) && usuarioTemAcesso(item.dados)) : true
    );
  }

  function obterRecentes() {
    return lerStorage(STORAGE_RECENTES).filter((item) =>
      item.tipo === 'pagina' ? (Boolean(PAGINAS_ERP?.[item.dados?.rota]) && usuarioTemAcesso(item.dados)) : true
    );
  }

  function isFavorito(item) {
    if (item.tipo === 'subacao') return false;
    const chave = getChaveUnica(item);
    return obterFavoritos().some((fav) => getChaveUnica(fav) === chave);
  }

  function alternarFavorito(idx, event) {
    if (event) {
      event.stopPropagation();
      event.preventDefault();
    }

    const item = resultadosAtuais.at(Number(idx));
    if (!item || item.tipo === 'subacao') return;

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
    if (item.tipo === 'subacao') return;
    const chave = getChaveUnica(item);
    let recentes = lerStorage(STORAGE_RECENTES).filter((rec) => getChaveUnica(rec) !== chave);
    recentes.unshift({ tipo: item.tipo, dados: item.dados });
    if (recentes.length > MAX_RECENTES) {
      recentes = recentes.slice(0, MAX_RECENTES);
    }
    salvarStorage(STORAGE_RECENTES, recentes);
  }

  function usuarioTemAcesso(pagina) {
    if (typeof usuarioTemAcessoRota === 'function') {
      return usuarioTemAcessoRota(pagina.rota);
    }

    let nivel = '';
    if (typeof USUARIO_ATUAL !== 'undefined' && USUARIO_ATUAL?.nivel_acesso) {
      nivel = String(USUARIO_ATUAL.nivel_acesso).toLowerCase().trim();
    } else {
      try {
        const salvo = JSON.parse(localStorage.getItem('usuario_logado') || 'null');
        nivel = String(salvo?.nivel_acesso || '').toLowerCase().trim();
      } catch (e) {}
    }

    if (typeof PAGINAS_ERP !== 'undefined' && PAGINAS_ERP?.[pagina.rota]?.perfis) {
      const perfis = PAGINAS_ERP[pagina.rota].perfis;
      return perfis.includes('*') || perfis.includes(nivel);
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
    const antigo = document.getElementById('erp-cmd-palette-styles');
    if (antigo) antigo.remove();

    const style = document.createElement('style');
    style.id = 'erp-cmd-palette-styles';
    style.textContent = `
      .erp-cmd-backdrop {
        position: fixed;
        inset: 0;
        z-index: 99998;
        background: rgba(11, 17, 32, 0.65);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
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
        background: var(--erp-surface);
        color: var(--erp-text);
        border: 1px solid var(--erp-border);
        border-radius: 14px;
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.45);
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
        background: var(--erp-surface);
        border-bottom: 1px solid var(--erp-border);
      }

      .erp-cmd-input {
        flex: 1;
        min-width: 0;
        border: none;
        outline: none;
        background: transparent;
        color: var(--erp-text);
        font-size: 0.96rem;
        font-family: inherit;
      }

      .erp-cmd-input::placeholder {
        color: var(--erp-muted);
      }

      .erp-cmd-kbd {
        font-size: 0.72rem;
        font-weight: 600;
        padding: 4px 8px;
        border-radius: 6px;
        background: var(--erp-control-bg);
        color: var(--erp-muted);
        border: 1px solid var(--erp-border);
        user-select: none;
        flex-shrink: 0;
        transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
      }

      button.erp-cmd-kbd:hover:not(:disabled) {
        background: var(--erp-control-hover, var(--erp-control-bg));
        color: var(--erp-text);
        border-color: var(--erp-primary);
      }

      .erp-cmd-submenu-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 16px;
        background: rgba(59, 130, 246, 0.1);
        border-bottom: 1px solid var(--erp-border);
        font-size: 0.84rem;
      }

      .erp-cmd-results {
        max-height: 390px;
        overflow-y: auto;
        padding: 8px;
        background: var(--erp-surface);
      }

      .erp-cmd-results::-webkit-scrollbar {
        width: 6px;
      }

      .erp-cmd-results::-webkit-scrollbar-thumb {
        background: var(--erp-border);
        border-radius: 999px;
      }

      .erp-cmd-section-title {
        font-size: 0.7rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: var(--erp-muted);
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
        color: var(--erp-text);
        transition: background 0.12s ease;
      }

      .erp-cmd-item.active,
      .erp-cmd-item:hover {
        background: var(--erp-control-bg);
      }

      .erp-cmd-item.active {
        outline: 1px solid var(--erp-primary);
      }

      .erp-cmd-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }

      .erp-cmd-pin-btn,
      .erp-cmd-sub-btn {
        background: transparent;
        border: 1px solid transparent;
        border-radius: 6px;
        padding: 3px 7px;
        font-size: 0.88rem;
        line-height: 1;
        cursor: pointer;
        color: var(--erp-muted);
        transition: all 0.15s ease;
      }

      .erp-cmd-pin-btn:hover {
        background: rgba(245, 158, 11, 0.15);
        color: #f59e0b;
      }

      .erp-cmd-pin-btn.pinned {
        color: #f59e0b;
      }

      .erp-cmd-sub-btn:hover {
        background: rgba(59, 130, 246, 0.16);
        color: var(--erp-primary);
        border-color: rgba(59, 130, 246, 0.3);
      }

      .erp-cmd-avatar {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: rgba(59, 130, 246, 0.16);
        color: var(--erp-primary);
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
        background: rgba(16, 185, 129, 0.15);
        color: #10b981;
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
        color: var(--erp-muted);
        background: var(--erp-control-bg);
        border-top: 1px solid var(--erp-border);
      }

      .erp-cmd-loading-banner {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 14px;
        margin: 4px 4px 8px;
        border-radius: 9px;
        background: rgba(59, 130, 246, 0.12);
        border: 1px solid rgba(59, 130, 246, 0.25);
        color: var(--erp-primary);
        font-size: 0.84rem;
        font-weight: 500;
      }

      .erp-cmd-spinner {
        width: 16px;
        height: 16px;
        border: 2.5px solid rgba(59, 130, 246, 0.25);
        border-top-color: var(--erp-primary);
        border-radius: 50%;
        animation: erpCmdSpin 0.75s linear infinite;
        flex-shrink: 0;
      }

      .erp-cmd-skel {
        border-radius: 6px;
        background: linear-gradient(90deg, var(--erp-control-bg) 25%, var(--erp-border) 50%, var(--erp-control-bg) 75%);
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

        <div id="erp-cmd-submenu-header" class="erp-cmd-submenu-bar" style="display:none;"></div>

        <div id="erp-cmd-results" class="erp-cmd-results"></div>

        <div class="erp-cmd-footer">
          <span id="erp-cmd-footer-hint">↑↓ Navegar • Enter Abrir • <strong>Tab/→</strong> Ações do Aluno • <strong>&gt;</strong> Páginas</span>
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
      } else if (e.key === 'Tab' && !e.shiftKey) {
        const atual = resultadosAtuais.at(indiceSelecionado);
        if (!alunoSubmenuAtivo && atual && atual.tipo === 'aluno') {
          e.preventDefault();
          entrarSubmenuAluno(atual.dados);
        }
      } else if (e.key === 'ArrowRight') {
        const cursorNoFim = inputEl.selectionStart === inputEl.value.length;
        const atual = resultadosAtuais.at(indiceSelecionado);
        if (!alunoSubmenuAtivo && cursorNoFim && atual && atual.tipo === 'aluno') {
          e.preventDefault();
          entrarSubmenuAluno(atual.dados);
        }
      } else if (e.key === 'ArrowLeft') {
        const cursorNoInicio = inputEl.selectionStart === 0 && inputEl.selectionEnd === 0;
        if (alunoSubmenuAtivo && cursorNoInicio) {
          e.preventDefault();
          sairSubmenuAluno();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const escolhido = resultadosAtuais.at(indiceSelecionado);
        if (escolhido) executarItem(escolhido);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (alunoSubmenuAtivo) {
          sairSubmenuAluno();
        } else {
          fechar();
        }
      }
    });

    document.getElementById('erp-cmd-refresh')?.addEventListener('click', () => {
      carregarAlunos(true);
    });
  }

  function entrarSubmenuAluno(aluno) {
    if (!aluno) return;
    alunoSubmenuAtivo = aluno;
    termoAntesSubmenu = inputEl?.value || '';
    indiceSelecionado = 0;

    if (inputEl) {
      inputEl.value = '';
      inputEl.placeholder = `Filtrar ação rápida para ${aluno.nome}...`;
    }

    const subHeader = document.getElementById('erp-cmd-submenu-header');
    if (subHeader) {
      subHeader.style.display = 'flex';
      subHeader.innerHTML = `
        <div style="display:flex; align-items:center; gap:8px; min-width:0;">
          <span style="font-weight:700; color:var(--erp-primary);">⚡ Ações Rápidas:</span>
          <span style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHTML(aluno.nome)}</span>
          <small style="color:var(--erp-muted);">(Mat: ${escapeHTML(aluno.matricula || '-')})</small>
        </div>
        <button type="button" class="erp-cmd-kbd" style="cursor:pointer;" onclick="CommandPalett.sairSubmenuAluno()">← Voltar (Esc)</button>
      `;
    }

    const footerHint = document.getElementById('erp-cmd-footer-hint');
    if (footerHint) {
      footerHint.innerHTML = '↑↓ Escolher ação • <strong>Enter</strong> Executar • <strong>← / Esc</strong> Voltar para busca';
    }

    filtrar('');
  }

  function sairSubmenuAluno() {
    alunoSubmenuAtivo = null;
    indiceSelecionado = 0;

    const subHeader = document.getElementById('erp-cmd-submenu-header');
    if (subHeader) {
      subHeader.style.display = 'none';
      subHeader.innerHTML = '';
    }

    const footerHint = document.getElementById('erp-cmd-footer-hint');
    if (footerHint) {
      footerHint.innerHTML = '↑↓ Navegar • Enter Abrir • <strong>Tab/→</strong> Ações do Aluno • <strong>&gt;</strong> Páginas';
    }

    if (inputEl) {
      inputEl.placeholder = 'Buscar estudante ou digite > para abrir uma página...';
      inputEl.value = termoAntesSubmenu;
      inputEl.focus();
    }

    filtrar(termoAntesSubmenu);
  }

  function abrirSubmenuPorIndice(idx, event) {
    if (event) {
      event.stopPropagation();
      event.preventDefault();
    }
    const item = resultadosAtuais.at(Number(idx));
    if (item && item.tipo === 'aluno') {
      entrarSubmenuAluno(item.dados);
    }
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
      const res = await erpApiGet({ recurso: 'alunos', pagina: 1, itensPorPagina: 5000 }, { silencioso: true });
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
    // 1. Modo Submenu de Ações Rápidas do Aluno (lido de PAGINAS_ERP.acaoAluno)
    if (alunoSubmenuAtivo) {
      const termoSub = String(termoBruto || '').toLowerCase().trim();
      const acoes = obterSubAcoesAluno()
        .filter((a) => !termoSub || a.titulo.toLowerCase().includes(termoSub) || a.desc.toLowerCase().includes(termoSub))
        .map((a) => ({
          tipo: 'subacao',
          dados: a,
          aluno: alunoSubmenuAtivo,
          secao: `Ações Imediatas • ${alunoSubmenuAtivo.nome}`
        }));

      resultadosAtuais = acoes;
      renderizarLista(termoSub, false, false);
      return;
    }

    // 2. Modo Busca Normal (Páginas + Estudantes)
    const raw = String(termoBruto || '').trim();
    const apenasPaginas = raw.startsWith('>');
    const termo = (apenasPaginas ? raw.slice(1) : raw).toLowerCase().trim();

    const paginasFiltradas = obterPaginasSistema().filter((p) => {
      if (!usuarioTemAcesso(p)) return false;
      if (!termo) return true;
      return (
        p.titulo.toLowerCase().includes(termo) ||
        p.desc.toLowerCase().includes(termo) ||
        p.rota.toLowerCase().includes(termo) ||
        p.keywords.toLowerCase().includes(termo)
      );
    }).map((p) => ({ tipo: 'pagina', dados: p }));

    if (apenasPaginas) {
      resultadosAtuais = paginasFiltradas;
      renderizarLista(termo, true, false);
      return;
    }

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
        html += `<div class="erp-cmd-section-title"><span>${escapeHTML(secaoAtual)}</span>${contadorFav}</div>`;
      }

      if (item.tipo === 'subacao') {
        const sub = item.dados;
        html += `
          <div
            class="erp-cmd-item ${idx === indiceSelecionado ? 'active' : ''}"
            data-cmd-idx="${idx}"
            onclick="CommandPalett.selecionarPorIndice(${idx})"
            onmouseenter="CommandPalett.destacarIndice(${idx})"
          >
            <div style="display:flex; align-items:center; gap:12px; min-width:0;">
              <div class="erp-cmd-page-icon">${sub.icone}</div>
              <div style="min-width:0;">
                <div style="font-weight: 600; font-size: 0.92rem;">${escapeHTML(sub.titulo)}</div>
                <div style="font-size: 0.78rem; color: var(--erp-muted);">${escapeHTML(sub.desc)}</div>
              </div>
            </div>
            <div class="erp-cmd-actions">
              <span class="erp-cmd-kbd">${escapeHTML(sub.atalho || 'Executar')} ↵</span>
            </div>
          </div>
        `;
        return;
      }

      const fixado = isFavorito(item);
      const botaoFavorito = `
        <button
          type="button"
          class="erp-cmd-pin-btn ${fixado ? 'pinned' : ''}"
          title="${fixado ? 'Remover dos favoritos' : 'Fixar nos favoritos (máx. 3)'}"
          onclick="CommandPalett.alternarFavorito(${idx}, event)"
        >${fixado ? '★' : '☆'}</button>
      `;

      if (item.tipo === 'pagina') {
        const p = item.dados;
        html += `
          <div
            class="erp-cmd-item ${idx === indiceSelecionado ? 'active' : ''}"
            data-cmd-idx="${idx}"
            onclick="CommandPalett.selecionarPorIndice(${idx})"
            onmouseenter="CommandPalett.destacarIndice(${idx})"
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
            onclick="CommandPalett.selecionarPorIndice(${idx})"
            onmouseenter="CommandPalett.destacarIndice(${idx})"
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
              <button
                type="button"
                class="erp-cmd-sub-btn"
                title="Ações rápidas do estudante (Tab ou →)"
                onclick="CommandPalett.abrirSubmenuPorIndice(${idx}, event)"
              >⚡</button>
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

  function navegarParaFicha(aluno) {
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

  async function executarSubAcaoAluno(subacao, aluno) {
    registrarRecente({ tipo: 'aluno', dados: aluno });
    fechar();

    sessionStorage.setItem('erp_acao_rapida_aluno', JSON.stringify(aluno));

    // 1. Executa função customizada definida na rota do PAGINAS_ERP (ex: emitir Dossiê PDF)
    if (typeof subacao.executar === 'function') {
      await subacao.executar(aluno);
      return;
    }

    // 2. Abertura da Ficha Completa
    if (subacao.rota === 'ficha-aluno') {
      navegarParaFicha(aluno);
      return;
    }

    // 3. Navegação direta para a rota configurada (com hashDestino customizado ou padrão)
    const destino = typeof subacao.hashDestino === 'function'
      ? subacao.hashDestino(aluno)
      : `#${subacao.rota}?mat=${encodeURIComponent(aluno.matricula || '')}`;

    window.location.hash = destino;
  }

  function executarItem(item) {
    if (item.tipo === 'subacao') {
      executarSubAcaoAluno(item.dados, item.aluno);
      return;
    }

    registrarRecente({ tipo: item.tipo, dados: item.dados });

    if (item.tipo === 'pagina') {
      fechar();
      window.location.hash = `#${item.dados.rota}`;
      return;
    }

    const aluno = item.dados;
    fechar();
    navegarParaFicha(aluno);
  }

  function abrir(modoInicial = '') {
    criarDOM();
    alunoSubmenuAtivo = null;
    termoAntesSubmenu = '';
    indiceSelecionado = 0;

    const subHeader = document.getElementById('erp-cmd-submenu-header');
    if (subHeader) {
      subHeader.style.display = 'none';
      subHeader.innerHTML = '';
    }

    const footerHint = document.getElementById('erp-cmd-footer-hint');
    if (footerHint) {
      footerHint.innerHTML = '↑↓ Navegar • Enter Abrir • <strong>Tab/→</strong> Ações do Aluno • <strong>&gt;</strong> Páginas';
    }

    modalEl.style.display = 'flex';
    inputEl.placeholder = 'Buscar estudante ou digite > para abrir uma página...';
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
    alunoSubmenuAtivo = null;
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

  return {
    init,
    abrir,
    fechar,
    destacarIndice,
    selecionarPorIndice,
    alternarFavorito,
    abrirSubmenuPorIndice,
    sairSubmenuAluno
  };
})();
