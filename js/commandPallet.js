const CommandPalette = (() => {
  let modalEl = null;
  let inputEl = null;
  let listaEl = null;
  let alunosCache = [];
  let resultadosAtuais = [];
  let indiceSelecionado = 0;
  let carregando = false;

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

  function usuarioTemAcesso(pagina) {
    // 1. Descobre o perfil do usuário logado
    let nivel = '';
    if (typeof USUARIO_ATUAL !== 'undefined' && USUARIO_ATUAL?.nivel_acesso) {
      nivel = String(USUARIO_ATUAL.nivel_acesso).toLowerCase().trim();
    } else {
      try {
        const salvo = JSON.parse(localStorage.getItem('usuario_logado') || 'null');
        nivel = String(salvo?.nivel_acesso || '').toLowerCase().trim();
      } catch (e) {}
    }

    // 2. Consulta a regra oficial diretamente do REGRAS_FRONT (única fonte da verdade)
    if (typeof REGRAS_FRONT !== 'undefined' && REGRAS_FRONT) {
      // Caso REGRAS_FRONT seja mapeado por rota: { usuarios: ['admin'], ... }
      if (Array.isArray(REGRAS_FRONT[pagina.rota])) {
        return REGRAS_FRONT[pagina.rota].map(n => String(n).toLowerCase()).includes(nivel);
      }

      // Caso REGRAS_FRONT seja mapeado por perfil: { editor: ['dashboard', 'alunos', ...], ... }
      if (nivel && Array.isArray(REGRAS_FRONT[nivel])) {
        return REGRAS_FRONT[nivel].includes('*') || REGRAS_FRONT[nivel].includes(pagina.rota);
      }
    }

    // 3. Fallback: verifica se o item correspondente no menu lateral está visível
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
        max-height: 380px;
        overflow-y: auto;
        padding: 8px;
      }

      .erp-cmd-section-title {
        font-size: 0.7rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: var(--erp-muted, #64748b);
        padding: 6px 12px 4px;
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
          <span style="font-size: 1.15rem; color: var(--erp-muted);">🔍</span>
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
          <span>↑↓ Navegar • Enter Abrir • <strong>&gt;</strong> Páginas</span>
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
  async function carregarAlunos(forcar = false) {
    if (carregando) return;
    if (!forcar && alunosCache.length > 0) {
      filtrar(inputEl?.value || '');
      return;
    }

    carregando = true;
    const countEl = document.getElementById('erp-cmd-count');
    if (countEl) countEl.textContent = 'Sincronizando...';

    if (listaEl && !String(inputEl?.value || '').trim().startsWith('>')) {
      listaEl.innerHTML = Array(4).fill(`
        <div style="padding:10px 12px; display:flex; align-items:center; gap:12px;">
          <span class="erp-skeleton-box" style="width:36px; height:36px; border-radius:50%;"></span>
          <div style="flex:1;">
            <span class="erp-skeleton-box" style="width:55%; height:14px; display:block; margin-bottom:6px;"></span>
            <span class="erp-skeleton-box" style="width:35%; height:11px; display:block;"></span>
          </div>
        </div>
      `).join('');
    }

    try {
      const res = await erpApiGet({ recurso: 'alunos', pagina: 1, itensPorPagina: 5000 });
      if (res && res.success && Array.isArray(res.data)) {
        alunosCache = res.data;
      }
    } catch (e) {
      // Falha silenciosa
    } finally {
      carregando = false;
      if (countEl) countEl.textContent = `${alunosCache.length} estudantes em cache`;
      filtrar(inputEl?.value || '');
    }
  }

  function filtrar(termoBruto) {
    const raw = String(termoBruto || '').trim();
    const apenasPaginas = raw.startsWith('>');
    const termo = (apenasPaginas ? raw.slice(1) : raw).toLowerCase().trim();

    // 1. Filtra páginas do sistema
        // 1. Filtra apenas as páginas às quais o usuário TEM acesso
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


    // 2. Se digitou ">", mostra apenas as páginas do sistema
    if (apenasPaginas) {
      resultadosAtuais = paginasFiltradas;
      renderizarLista(termo, true);
      return;
    }

    // 3. Filtra estudantes
    const alunosFiltrados = (!termo ? alunosCache.slice(0, 6) : alunosCache.filter((a) => {
      const turmaStr = `${a.serie || ''} ${a.turma || ''} ${a.turno || ''}`.toLowerCase();
      return (
        String(a.nome || '').toLowerCase().includes(termo) ||
        String(a.matricula || '').toLowerCase().includes(termo) ||
        String(a.cpf || '').toLowerCase().includes(termo) ||
        turmaStr.includes(termo)
      );
    }).slice(0, 10)).map((a) => ({ tipo: 'aluno', dados: a }));

    // Quando há termo digitado, mostra páginas correspondentes no topo + estudantes abaixo
    resultadosAtuais = termo
      ? [...paginasFiltradas.slice(0, 4), ...alunosFiltrados]
      : [...paginasFiltradas.slice(0, 3), ...alunosFiltrados];

    renderizarLista(termo, false);
  }

  function renderizarLista(termo, apenasPaginas) {
    if (!listaEl) return;

    if (!resultadosAtuais.length) {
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
      const novaSecao = item.tipo === 'pagina' ? 'Páginas & Módulos' : 'Estudantes';
      if (novaSecao !== secaoAtual) {
        secaoAtual = novaSecao;
        html += `<div class="erp-cmd-section-title">${secaoAtual}</div>`;
      }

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
            <span class="erp-cmd-kbd">Ir para tela ↵</span>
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
            <span class="erp-badge ${isAtivo ? 'ativo' : 'inativo'}" style="flex-shrink:0;">
              ${escapeHTML(a.status || 'ativo')}
            </span>
          </div>
        `;
      }
    });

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
      // Ctrl + K: Abre busca unificada (estudantes + páginas)
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (modalEl && modalEl.style.display === 'flex') fechar();
        else abrir('');
      }

      // Ctrl + Shift + P: Abre direto no modo de navegação de páginas (>)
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

  return { init, abrir, fechar, destacarIndice, selecionarPorIndice };
})();
