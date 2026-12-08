/**
 * Nexus ERP - TableColumnManager v1.0
 * Gerenciador modular de visibilidade de colunas para tabelas (.erp-table).
 * Integra: ToolbarManager (botão com popover de checkboxes) e persistência em localStorage.
 */
window.TableColumnManager = window.TableColumnManager || (() => {
  const instancias = new Map();
  const STORAGE_PREFIX = 'erp_table_cols_';

  function criarSvg(paths, size = 18) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  }

  function lerPreferencias(chave) {
    try {
      const raw = localStorage.getItem(chave);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function salvarPreferencias(chave, mapaVisibilidade) {
    try {
      localStorage.setItem(chave, JSON.stringify(mapaVisibilidade));
    } catch (e) {
      // Ignora erro de cota
    }
  }

  function criar(opcoes = {}) {
    const id = opcoes.id || `cols-${Math.random().toString(36).slice(2, 9)}`;
    const storageKey = `${STORAGE_PREFIX}${id}`;
    const colunas = Array.isArray(opcoes.colunas) ? opcoes.colunas : [];
    const onChange = typeof opcoes.onChange === 'function' ? opcoes.onChange : null;

    const salvo = lerPreferencias(storageKey);
    const visibilidade = {};

    colunas.forEach((col) => {
      if (col.fixa) {
        visibilidade[col.id] = true;
      } else if (salvo && typeof salvo[col.id] === 'boolean') {
        visibilidade[col.id] = salvo[col.id];
      } else {
        visibilidade[col.id] = col.visivel !== false;
      }
    });

    function obterColunasVisiveis() {
      return colunas.filter((col) => visibilidade[col.id] !== false);
    }

    function alternarColuna(colId, novoEstado) {
      const col = colunas.find((c) => c.id === colId);
      if (!col || col.fixa) return;

      visibilidade[colId] = typeof novoEstado === 'boolean' ? novoEstado : !visibilidade[colId];
      salvarPreferencias(storageKey, visibilidade);

      if (onChange) {
        onChange(obterColunasVisiveis(), visibilidade);
      }
    }

    function restaurarPadrao() {
      colunas.forEach((col) => {
        visibilidade[col.id] = col.fixa ? true : (col.visivel !== false);
      });
      localStorage.removeItem(storageKey);

      if (onChange) {
        onChange(obterColunasVisiveis(), visibilidade);
      }
    }

    function acoplarNaToolbar(toolbarInstancia) {
      const tbEl = toolbarInstancia?.el || (typeof toolbarInstancia === 'string' ? document.querySelector(toolbarInstancia) : toolbarInstancia);
      if (!tbEl) return;

      const actionsGroup = tbEl.querySelector('.nexus-tb__actions');
      if (!actionsGroup || actionsGroup.querySelector(`[data-col-manager="${id}"]`)) return;

      const dropdown = document.createElement('div');
      dropdown.className = 'nexus-tb__dropdown';
      dropdown.dataset.colManager = id;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nexus-tb__btn nexus-tb__btn--ghost';
      btn.title = 'Personalizar colunas da tabela';
      btn.setAttribute('aria-haspopup', 'true');
      btn.setAttribute('aria-expanded', 'false');
      btn.innerHTML = `${criarSvg('<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/>')}${criarSvg('<polyline points="6 9 12 15 18 9"/>', 14)}`;

      const menu = document.createElement('div');
      menu.className = 'nexus-tb__menu nexus-cols-menu';
      menu.setAttribute('role', 'menu');

      function renderizarItensMenu() {
        const itensHtml = colunas.map((col) => {
          const checked = visibilidade[col.id] !== false ? 'checked' : '';
          const disabled = col.fixa ? 'disabled' : '';
          return `
            <label class="nexus-cols-menu__item ${col.fixa ? 'is-locked' : ''}">
              <input type="checkbox" data-col-id="${col.id}" ${checked} ${disabled}>
              <span>${col.label}</span>
              ${col.fixa ? '<small>Fixa</small>' : ''}
            </label>
          `;
        }).join('');

        menu.innerHTML = `
          <div class="nexus-cols-menu__header">Exibir Colunas</div>
          <div class="nexus-cols-menu__list">${itensHtml}</div>
          <div class="nexus-cols-menu__footer">
            <button type="button" class="nexus-cols-menu__reset" data-reset-cols>Restaurar padrão</button>
          </div>
        `;

        menu.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
          chk.addEventListener('change', (e) => {
            e.stopPropagation();
            alternarColuna(chk.dataset.colId, chk.checked);
          });
        });

        menu.querySelector('[data-reset-cols]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          restaurarPadrao();
          renderizarItensMenu();
        });
      }

      renderizarItensMenu();

      menu.addEventListener('click', (e) => e.stopPropagation());

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const aberto = menu.classList.contains('is-open');
        document.querySelectorAll('.nexus-tb__menu.is-open').forEach((m) => m.classList.remove('is-open'));
        if (!aberto) {
          renderizarItensMenu();
          menu.classList.add('is-open');
          btn.setAttribute('aria-expanded', 'true');
        }
      });

      dropdown.appendChild(btn);
      dropdown.appendChild(menu);

      // Insere antes do seletor de densidade (se existir) ou no final das ações
      const densidadeEl = actionsGroup.querySelector('[data-action="densidade"]')?.closest('.nexus-tb__dropdown');
      if (densidadeEl) {
        actionsGroup.insertBefore(dropdown, densidadeEl);
      } else {
        actionsGroup.appendChild(dropdown);
      }
    }

    const instancia = {
      id,
      obterColunasVisiveis,
      estaVisivel: (colId) => visibilidade[colId] !== false,
      alternarColuna,
      restaurarPadrao,
      acoplarNaToolbar
    };

    if (opcoes.toolbarVinculada) {
      acoplarNaToolbar(opcoes.toolbarVinculada);
    }

    instancias.set(id, instancia);
    return instancia;
  }

  return {
    criar,
    obter: (id) => instancias.get(id)
  };
})();
