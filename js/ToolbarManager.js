/**
 * Nexus ERP - ToolbarManager v1.2
 * Gerenciador modular de barras de ferramentas contextuais.
 * Integra: KeyboardShortcutsManager, AuthGuard (RBAC), Dropdowns, Injeção Dinâmica e Densidade Persistente.
 */
window.ToolbarManager = window.ToolbarManager || (() => {
  const instancias = new Map();
  const STORAGE_KEY_SIZE = 'erp_toolbar_size';
  let toolbarAtivaId = null;
  let atalhosRegistrados = false;

  const PRESETS = {
    novo:      { label: 'Novo',      variante: 'primary',   atalho: 'Alt+N',  icone: '<path d="M12 5v14M5 12h14"/>' },
    salvar:    { label: 'Salvar',    variante: 'success',   atalho: 'Ctrl+S', icone: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>' },
    editar:    { label: 'Editar',    variante: 'secondary', icone: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>' },
    excluir:   { label: 'Excluir',   variante: 'danger',    icone: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>' },
    atualizar: { label: 'Atualizar', variante: 'ghost',     icone: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>' },
    imprimir:  { label: 'Imprimir',  variante: 'ghost',     icone: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>' },
    exportar:  { label: 'Exportar',  variante: 'ghost',     icone: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>' },
    importar:  { label: 'Importar',  variante: 'ghost',     icone: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>' },
    filtrar:   { label: 'Filtros',   variante: 'ghost',     icone: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>' },
    densidade: { label: 'Tamanho',   variante: 'ghost',     icone: '<line x1="21" y1="10" x2="3" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="21" y1="18" x2="3" y2="18"/>' }
  };

  function criarSvg(paths, size = 18) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  }

  function normalizarPerfil(valor) {
    return String(valor || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function temPermissao(perfisPermitidos) {
    if (!perfisPermitidos || !perfisPermitidos.length) return true;
    const perfilUser = normalizarPerfil(window.USUARIO_ATUAL?.nivelAcesso || window.USUARIO_ATUAL?.perfil || '');
    if (!perfilUser) return false;

    return perfisPermitidos.some((p) => {
      const pNorm = normalizarPerfil(p);
      return perfilUser === pNorm || perfilUser.includes(pNorm);
    });
  }

  function obterTamanhoSalvo(fallback = 'md') {
    const salvo = localStorage.getItem(STORAGE_KEY_SIZE);
    return ['sm', 'md', 'lg'].includes(salvo) ? salvo : fallback;
  }

  function salvarTamanho(tamanho) {
    if (['sm', 'md', 'lg'].includes(tamanho)) {
      localStorage.setItem(STORAGE_KEY_SIZE, tamanho);
    }
  }

  function existeModalAberto() {
    const candidatos = Array.from(
      document.querySelectorAll('.erp-modal.show, .erp-modal-modern.show, #erp-command-palette.show, #erp-shortcuts-help-modal.show')
    );
    return candidatos.some((el) => {
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden';
    });
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.nexus-tb__dropdown')) {
      document.querySelectorAll('.nexus-tb__menu.is-open').forEach((m) => m.classList.remove('is-open'));
    }
  });

  function acionarAtalhoToolbar(tipo) {
    if (existeModalAberto()) return false;

    const inst = instancias.get(toolbarAtivaId);
    if (!inst || !document.body.contains(inst.el)) return false;

    if (tipo === 'focarBusca') {
      const input = inst.el.querySelector('.nexus-tb__input');
      if (input) {
        input.focus();
        input.select();
        return true;
      }
      return false;
    }

    const btn = inst.el.querySelector(`[data-action="${tipo}"]`);
    if (btn && !btn.disabled && btn.offsetParent !== null) {
      btn.click();
      return true;
    }
    return false;
  }

  function vincularAtalhosGlobais() {
    const handlers = {
      novo: () => acionarAtalhoToolbar('novo'),
      salvar: () => acionarAtalhoToolbar('salvar'),
      buscar: () => acionarAtalhoToolbar('focarBusca')
    };

    if (window.KeyboardShortcutsManager?.registrarContextoToolbar) {
      window.KeyboardShortcutsManager.registrarContextoToolbar(handlers);
      return;
    }

    if (atalhosRegistrados) return;
    atalhosRegistrados = true;

    document.addEventListener('keydown', (e) => {
      const tecla = String(e.key || '').toLowerCase();
      if (e.altKey && !e.ctrlKey && !e.metaKey && tecla === 'n') {
        if (acionarAtalhoToolbar('novo')) e.preventDefault();
      } else if ((e.ctrlKey || e.metaKey) && !e.altKey && tecla === 's') {
        if (acionarAtalhoToolbar('salvar')) e.preventDefault();
      } else if (e.altKey && !e.ctrlKey && !e.metaKey && tecla === 'f') {
        if (acionarAtalhoToolbar('focarBusca')) e.preventDefault();
      }
    });
  }

  function construirBotaoAcao(acao, instancia, config) {
    const listaOpcoes = Array.isArray(acao.opcoes) ? acao.opcoes : (Array.isArray(acao.itens) ? acao.itens : []);
    const temOpcoes = listaOpcoes.length > 0;
    const containerItem = temOpcoes ? document.createElement('div') : document.createDocumentFragment();

    if (temOpcoes) {
      containerItem.className = 'nexus-tb__dropdown';
      containerItem.dataset.actionWrapper = acao.id;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `nexus-tb__btn nexus-tb__btn--${acao.variante || 'ghost'}`;
    btn.dataset.action = acao.id;
    if (acao.desabilitado) btn.disabled = true;

    const tooltipText = acao.atalho ? `${acao.label} (${acao.atalho})` : acao.label;
    btn.setAttribute('title', tooltipText);
    btn.setAttribute('data-tooltip', tooltipText);

    const iconeHtml = acao.icone ? criarSvg(acao.icone) : '';
    const labelHtml = acao.somenteIcone ? '' : `<span class="nexus-tb__label">${acao.label || acao.id}</span>`;
    const caretHtml = temOpcoes ? criarSvg('<polyline points="6 9 12 15 18 9"/>', 14) : '';
    btn.innerHTML = `${iconeHtml}${labelHtml}${caretHtml}`;

    if (temOpcoes) {
      btn.setAttribute('aria-haspopup', 'true');
      btn.setAttribute('aria-expanded', 'false');

      const menu = document.createElement('div');
      menu.className = 'nexus-tb__menu';
      menu.setAttribute('role', 'menu');

      listaOpcoes.forEach((opt) => {
        const optObj = typeof opt === 'string' ? { label: opt, valor: opt } : opt;
        const itemBtn = document.createElement('button');
        itemBtn.type = 'button';
        itemBtn.className = 'nexus-tb__menu-item';
        itemBtn.setAttribute('role', 'menuitem');

      if (optObj.sublabel) {
          menu.style.minWidth = '230px';
          itemBtn.style.display = 'flex';
          itemBtn.style.flexDirection = 'column';
          itemBtn.style.alignItems = 'flex-start';
          itemBtn.style.gap = '2px';
          itemBtn.style.width = '100%';
          itemBtn.style.textAlign = 'left';
          itemBtn.innerHTML = `
            <span style="font-weight: 500; white-space: nowrap;">${optObj.label}</span>
            <small style="font-size: 11px; opacity: 0.72; white-space: nowrap;">${optObj.sublabel}</small>
          `;
        } else {
          itemBtn.textContent = optObj.label;
        }

        if (acao.id === 'densidade' && optObj.valor === config.tamanho) {
          itemBtn.classList.add('is-active');
        }

        itemBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          menu.classList.remove('is-open');
          btn.setAttribute('aria-expanded', 'false');

          if (acao.id === 'densidade') {
            instancia.setTamanho(optObj.valor, true);
            menu.querySelectorAll('.nexus-tb__menu-item').forEach((el) => el.classList.remove('is-active'));
            itemBtn.classList.add('is-active');
            return;
          }

          if (typeof optObj.onClick === 'function') {
            optObj.onClick(optObj.valor, instancia);
          } else if (typeof acao.onSelect === 'function') {
            acao.onSelect(optObj.valor, instancia);
          } else if (typeof acao.onClick === 'function') {
            acao.onClick(optObj.valor, instancia);
          }
        });

        menu.appendChild(itemBtn);
      });

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const aberto = menu.classList.contains('is-open');
        document.querySelectorAll('.nexus-tb__menu.is-open').forEach((m) => m.classList.remove('is-open'));
        if (!aberto) {
          menu.classList.add('is-open');
          btn.setAttribute('aria-expanded', 'true');
        }
      });

      containerItem.appendChild(btn);
      containerItem.appendChild(menu);
    } else {
      if (typeof acao.onClick === 'function') {
        btn.addEventListener('click', (e) => acao.onClick(e, instancia));
      }
      containerItem.appendChild(btn);
    }

    return containerItem;
  }

  function criar(target, opcoes = {}) {
    const container = typeof target === 'string' ? document.querySelector(target) : target;
    if (!container) return null;

    const tamanhoInicial = opcoes.respeitarPreferenciaUsuario === false
      ? (opcoes.tamanho || 'md')
      : obterTamanhoSalvo(opcoes.tamanho || 'md');

    const config = {
      id: opcoes.id || `tb-${Math.random().toString(36).slice(2, 9)}`,
      modo: opcoes.modo || 'bloco',
      tamanho: tamanhoInicial,
      contexto: opcoes.contexto || 'lista',
      busca: opcoes.busca || null,
      acoes: opcoes.acoes || [],
      seletorDensidade: opcoes.seletorDensidade === true
    };

    const wrapper = document.createElement('div');
    wrapper.className = `nexus-toolbar nexus-tb--${config.modo} nexus-tb--${config.tamanho}`;
    wrapper.dataset.toolbarId = config.id;
    wrapper.dataset.contexto = config.contexto;

    if (opcoes.ativarAtalhos !== false) {
      toolbarAtivaId = config.id;
      vincularAtalhosGlobais();
    }

    if (config.busca) {
      const searchBox = document.createElement('div');
      searchBox.className = 'nexus-tb__search';
      searchBox.innerHTML = `
        ${criarSvg('<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>')}
        <input type="search" class="nexus-tb__input" placeholder="${config.busca.placeholder || 'Pesquisar... (Alt+F)'}" aria-label="Pesquisar">
      `;
      const input = searchBox.querySelector('input');
      const iconeLupa = searchBox.querySelector('svg');
      const tempoDebounce = config.busca.debounce ?? 400;
      let timer = null;
      let ultimoTermo = null;

      const executarBusca = (forcar = false) => {
        clearTimeout(timer);
        const termo = input.value.trim();
        if (!forcar && termo === ultimoTermo) return;
        ultimoTermo = termo;

        if (typeof config.busca.onSearch === 'function') {
          config.busca.onSearch(termo);
        }
      };

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          executarBusca(true);
        }
      });

      input.addEventListener('search', () => {
        if (input.value.trim() === '') {
          executarBusca(true);
        }
      });

      if (iconeLupa) {
        iconeLupa.style.cursor = 'pointer';
        iconeLupa.addEventListener('click', () => {
          input.focus();
          executarBusca(true);
        });
      }

      if (!config.busca.apenasNoEnter) {
        input.addEventListener('input', () => {
          clearTimeout(timer);
          timer = setTimeout(() => executarBusca(false), tempoDebounce);
        });
      }

      wrapper.appendChild(searchBox);
    }

    const actionsGroup = document.createElement('div');
    actionsGroup.className = 'nexus-tb__actions';

    const instancia = {
      id: config.id,
      el: wrapper,
      ativarAtalhos() {
        toolbarAtivaId = config.id;
        vincularAtalhosGlobais();
      },
      setContexto(novoContexto) {
        config.contexto = novoContexto;
        criar(container, { ...config, respeitarPreferenciaUsuario: true });
      },
      setTamanho(novoTamanho, propagarTodas = false) {
        if (!['sm', 'md', 'lg'].includes(novoTamanho)) return;
        config.tamanho = novoTamanho;
        salvarTamanho(novoTamanho);

        const alvos = propagarTodas ? Array.from(instancias.values()) : [instancia];
        alvos.forEach((inst) => {
          inst.el.classList.remove('nexus-tb--sm', 'nexus-tb--md', 'nexus-tb--lg');
          inst.el.classList.add(`nexus-tb--${novoTamanho}`);
        });

        document.querySelectorAll('.nexus-filterbar').forEach((fb) => {
          fb.classList.remove('nexus-tb--sm', 'nexus-tb--md', 'nexus-tb--lg');
          fb.classList.add(`nexus-tb--${novoTamanho}`);
        });
      },
      setEstadoBotao(actionId, { desabilitado, visivel }) {
        const btn = wrapper.querySelector(`[data-action="${actionId}"]`);
        if (!btn) return;
        if (typeof desabilitado === 'boolean') btn.disabled = desabilitado;
        if (typeof visivel === 'boolean') {
          const alvoVisibilidade = btn.closest('.nexus-tb__dropdown') || btn;
          alvoVisibilidade.style.display = visivel ? '' : 'none';
        }
      },
      adicionarOuAtualizarAcao(defAcao, opcoesPosicao = {}) {
        const def = typeof defAcao === 'string' ? { id: defAcao } : defAcao;
        const preset = PRESETS[def.id] || {};
        const acao = { ...preset, ...def };

        if (!temPermissao(acao.perfis)) return null;
        if (acao.contextos && !acao.contextos.includes(config.contexto)) return null;

        const existenteBtn = actionsGroup.querySelector(`[data-action="${acao.id}"]`);
        const existenteWrapper = existenteBtn ? (existenteBtn.closest('.nexus-tb__dropdown') || existenteBtn) : null;
        const novoNo = construirBotaoAcao(acao, instancia, config);

        if (existenteWrapper) {
          existenteWrapper.replaceWith(novoNo);
          return actionsGroup.querySelector(`[data-action="${acao.id}"]`);
        }

        if (opcoesPosicao.antesDe) {
          const refBtn = actionsGroup.querySelector(`[data-action="${opcoesPosicao.antesDe}"]`);
          const refWrapper = refBtn ? (refBtn.closest('.nexus-tb__dropdown') || refBtn) : null;
          if (refWrapper) {
            actionsGroup.insertBefore(novoNo, refWrapper);
            return actionsGroup.querySelector(`[data-action="${acao.id}"]`);
          }
        }

        const divisorDensidade = actionsGroup.querySelector('[data-action="densidade"]')?.closest('.nexus-tb__dropdown')?.previousElementSibling;
        if (divisorDensidade && divisorDensidade.classList.contains('nexus-tb__divider')) {
          actionsGroup.insertBefore(novoNo, divisorDensidade);
        } else {
          actionsGroup.appendChild(novoNo);
        }

        return actionsGroup.querySelector(`[data-action="${acao.id}"]`);
      },
      removerAcao(actionId) {
        const btn = actionsGroup.querySelector(`[data-action="${actionId}"]`);
        if (!btn) return;
        const alvo = btn.closest('.nexus-tb__dropdown') || btn;
        alvo.remove();
      },
      destruir() {
        wrapper.remove();
        instancias.delete(config.id);
        if (toolbarAtivaId === config.id) {
          toolbarAtivaId = null;
          window.KeyboardShortcutsManager?.limparContextoToolbar?.();
        }
      }
    };

    const listaAcoes = [...config.acoes];
    if (config.seletorDensidade) {
      listaAcoes.push('|', {
        id: 'densidade',
        somenteIcone: true,
        label: 'Densidade da barra',
        opcoes: [
          { label: 'Compacto (Pequeno)', valor: 'sm' },
          { label: 'Padrão (Médio)', valor: 'md' },
          { label: 'Confortável (Grande)', valor: 'lg' }
        ]
      });
    }

    listaAcoes.forEach((item) => {
      if (item === '|') {
        const sep = document.createElement('span');
        sep.className = 'nexus-tb__divider';
        actionsGroup.appendChild(sep);
        return;
      }

      const def = typeof item === 'string' ? { id: item } : item;
      const preset = PRESETS[def.id] || {};
      const acao = { ...preset, ...def };

      if (!temPermissao(acao.perfis)) return;
      if (acao.contextos && !acao.contextos.includes(config.contexto)) return;

      actionsGroup.appendChild(construirBotaoAcao(acao, instancia, config));
    });

    wrapper.appendChild(actionsGroup);

    if (config.modo === 'bloco') {
      container.innerHTML = '';
    }
    container.appendChild(wrapper);

    instancias.set(config.id, instancia);
    return instancia;
  }

  return {
    criar,
    obter: (id) => instancias.get(id),
    obterTamanhoPreferido: () => obterTamanhoSalvo('md'),
    definirTamanhoGlobal: (tamanho) => {
      salvarTamanho(tamanho);
      instancias.forEach((inst) => inst.setTamanho(tamanho, false));
    }
  };
})();
