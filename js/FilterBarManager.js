/**
 * Nexus ERP - FilterBarManager v1.4
 * Gerenciador modular de filtros por coluna acoplado ao ecossistema do ToolbarManager.
 * Suporta: select, boolean (switch), date, text, persistência em localStorage, contagem de filtros ativos e toggle via Toolbar.
 */
window.FilterBarManager = window.FilterBarManager || (() => {
  const instancias = new Map();
  const STORAGE_KEY_SIZE = 'erp_toolbar_size';
  const STORAGE_PREFIX_FILTERS = 'erp_fb_saved_';

  function criarSvg(paths, size = 16) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  }

    function _injetarEstilosSlide() {
    if (document.getElementById('nexus-fb-slide-style')) return;

    const style = document.createElement('style');
    style.id = 'nexus-fb-slide-style';
    style.textContent = `
      .nexus-filterbar {
        overflow: hidden;
        max-height: 260px;
        opacity: 1;
        transform: translateY(0);
        transition:
          max-height 0.28s cubic-bezier(0.16, 1, 0.3, 1),
          opacity 0.22s ease,
          transform 0.25s cubic-bezier(0.16, 1, 0.3, 1),
          margin 0.25s ease,
          padding 0.25s ease,
          border-width 0.25s ease;
      }
      .nexus-filterbar.is-collapsed {
        max-height: 0 !important;
        opacity: 0 !important;
        transform: translateY(-6px);
        margin-top: 0 !important;
        margin-bottom: 0 !important;
        padding-top: 0 !important;
        padding-bottom: 0 !important;
        border-width: 0 !important;
        pointer-events: none;
      }
      .nexus-fb__fields {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        width: 100%;
      }
      .nexus-fb__actions-right {
        margin-left: auto;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
    `;
    document.head.appendChild(style);
  }


  function obterTamanhoSalvo(fallback = 'md') {
    const salvo = localStorage.getItem(STORAGE_KEY_SIZE);
    return ['sm', 'md', 'lg'].includes(salvo) ? salvo : fallback;
  }

  function resolverIdInstancia(target, idExplicito) {
    if (idExplicito) return String(idExplicito);
    if (typeof target === 'string') {
      const limpo = target.replace(/[^a-zA-Z0-9_-]/g, '');
      if (limpo) return limpo;
    }
    return `fb-${Math.random().toString(36).slice(2, 9)}`;
  }

  function lerStorageFiltros(chave) {
    if (!chave) return null;
    try {
      const raw = localStorage.getItem(chave);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function gravarStorageFiltros(chave, dados) {
    if (!chave) return;
    try {
      localStorage.setItem(chave, JSON.stringify(dados));
    } catch (e) {
      // Ignora erro de cota de armazenamento
    }
  }

  function criar(target, opcoes = {}) {
    const container = typeof target === 'string' ? document.querySelector(target) : target;
    if (!container) return null;

    const idResolvido = resolverIdInstancia(target, opcoes.id);
    const persistir = opcoes.persistir !== false;
    const storageKey = persistir ? `${STORAGE_PREFIX_FILTERS}${idResolvido}` : null;
    const estadoSalvo = lerStorageFiltros(storageKey);

    const config = {
      id: idResolvido,
      modo: opcoes.modo || 'bloco',
      tamanho: opcoes.tamanho || obterTamanhoSalvo('md'),
      recolhivel: opcoes.recolhivel === true,
      abertoInicial: opcoes.abertoInicial !== false,
      aplicarManual: opcoes.aplicarManual === true,
      persistir,
      campos: Array.isArray(opcoes.campos) ? opcoes.campos : [],
      onChange: typeof opcoes.onChange === 'function' ? opcoes.onChange : null,
      onApply: typeof opcoes.onApply === 'function' ? opcoes.onApply : null,
      onClear: typeof opcoes.onClear === 'function' ? opcoes.onClear : null,
      toolbarVinculada: opcoes.toolbarVinculada || null
    };

    const estado = {};
    const estadoAplicado = {};
    const controles = new Map();
    let toolbarRef = null;

    const wrapper = document.createElement('div');
    wrapper.className = `nexus-filterbar nexus-fb--${config.modo} nexus-tb--${config.tamanho}`;
    wrapper.dataset.filterbarId = config.id;

    const fieldsGroup = document.createElement('div');
    fieldsGroup.className = 'nexus-fb__fields';

    const btnAplicar = document.createElement('button');
    btnAplicar.type = 'button';
    btnAplicar.className = 'nexus-tb__btn nexus-tb__btn--primary nexus-fb__apply';
    btnAplicar.disabled = true;
    btnAplicar.innerHTML = `${criarSvg('<polyline points="20 6 9 17 4 12"/>', 15)}<span class="nexus-tb__label">Aplicar filtros</span>`;

    const btnLimpar = document.createElement('button');
    btnLimpar.type = 'button';
    btnLimpar.className = 'nexus-tb__btn nexus-tb__btn--ghost nexus-fb__clear';
    btnLimpar.disabled = true;
    btnLimpar.innerHTML = `${criarSvg('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>', 15)}<span class="nexus-tb__label">Limpar filtros</span>`;

    // Grupo com um único skeleton ocupando 100% da largura do contêiner
    const skeletonGroup = document.createElement('div');
    skeletonGroup.className = 'nexus-fb__skeleton-group';
    skeletonGroup.setAttribute('aria-hidden', 'true');

    const skelUnico = document.createElement('span');
    skelUnico.className = 'nexus-fb__skeleton';
    skelUnico.style.width = '100%';
    skeletonGroup.appendChild(skelUnico);

    wrapper.appendChild(skeletonGroup);


    // 1. Atualize a assinatura de sincronizarEstadoAplicado
    function sincronizarEstadoAplicado(pularGravacao = false) {
      config.campos.forEach((campo) => {
        estadoAplicado[campo.id] = estado[campo.id];
      });
      if (config.persistir && !pularGravacao) {
        gravarStorageFiltros(storageKey, estado);
      }
    }


    function possuiAlteracaoPendente() {
      return config.campos.some((campo) => {
        const atual = estado[campo.id] ?? (campo.tipo === 'boolean' ? false : '');
        const aplicado = estadoAplicado[campo.id] ?? (campo.tipo === 'boolean' ? false : '');
        return String(atual) !== String(aplicado);
      });
    }

    function estaVisivel() {
      return !wrapper.classList.contains('is-collapsed');
    }

    function contarAtivos() {
      return config.campos.reduce((acc, campo) => {
        const val = estado[campo.id];
        if (campo.tipo === 'boolean') {
          return acc + (val === true ? 1 : 0);
        }
        return acc + (val !== '' && val !== null && val !== undefined ? 1 : 0);
      }, 0);
    }

    function obterElementoToolbar(tb) {
      if (!tb) return null;
      if (tb instanceof HTMLElement) return tb;
      if (tb.el instanceof HTMLElement) return tb.el;
      if (typeof tb === 'string') return document.querySelector(tb);
      return null;
    }

    function atualizarEstadoVisual() {
      const ativos = contarAtivos();
      const pendente = possuiAlteracaoPendente();

      btnLimpar.disabled = ativos === 0;
      btnLimpar.classList.toggle('has-active', ativos > 0);

          const actionsRightGroup = document.createElement('div');
    actionsRightGroup.className = 'nexus-fb__actions-right';

    if (config.aplicarManual) {
      btnAplicar.addEventListener('click', () => {
        if (!btnAplicar.disabled) aplicarAgora();
      });
      actionsRightGroup.appendChild(btnAplicar);
    }

    btnLimpar.addEventListener('click', () => {
      instancia.limpar(true);
    });

    actionsRightGroup.appendChild(btnLimpar);
    fieldsGroup.appendChild(actionsRightGroup);
    wrapper.appendChild(fieldsGroup);


      const tbEl = obterElementoToolbar(toolbarRef);
      if (tbEl) {
        const btnFiltro = tbEl.querySelector('[data-action="filtrar"]');
        if (btnFiltro) {
          const aberto = estaVisivel();
          btnFiltro.classList.toggle('is-active', aberto || ativos > 0);
          btnFiltro.setAttribute('aria-expanded', aberto ? 'true' : 'false');

          const btnLabel = btnFiltro.querySelector('.nexus-tb__label');
          if (btnLabel) {
            btnLabel.textContent = 'Filtros';
          }

          let badge = btnFiltro.querySelector('.nexus-tb__badge');
          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'nexus-tb__badge';
            btnFiltro.appendChild(badge);
          }

          badge.textContent = ativos > 0 ? String(ativos) : '';
          badge.hidden = ativos === 0;
          btnFiltro.title = ativos > 0 ? `Filtros (${ativos} ativo${ativos > 1 ? 's' : ''})` : 'Filtros';
        }
      }
    }


    function aplicarAgora() {
      sincronizarEstadoAplicado();
      atualizarEstadoVisual();
      if (config.onApply) {
        config.onApply({ ...estado }, instancia);
      } else if (config.onChange) {
        config.onChange({ ...estado }, null, instancia);
      }
    }

    function registrarAlteracaoCampo(campoId = null) {
      if (config.aplicarManual) {
        if (config.persistir) gravarStorageFiltros(storageKey, estado);
        atualizarEstadoVisual();
        return;
      }
      sincronizarEstadoAplicado();
      atualizarEstadoVisual();
      if (config.onChange) {
        config.onChange({ ...estado }, campoId, instancia);
      }
    }
    config.campos.forEach((campo) => {
      const fieldWrap = document.createElement('div');
      fieldWrap.className = `nexus-fb__item nexus-fb__item--${campo.tipo || 'select'}`;
      fieldWrap.dataset.fieldId = campo.id;

      const possuiSalvo = estadoSalvo && Object.prototype.hasOwnProperty.call(estadoSalvo, campo.id);

      // 1. Tipo SELECT
      if (campo.tipo === 'select' || !campo.tipo) {
        estado[campo.id] = possuiSalvo ? (estadoSalvo[campo.id] ?? '') : (campo.valorInicial ?? '');

        const select = document.createElement('select');
        select.className = 'nexus-fb__select';
        select.ariaLabel = campo.label || campo.id;

        const preencherOpcoes = (listaOpcoes) => {
          const placeholder = campo.placeholder || `Todos (${campo.label || campo.id})`;
          const optsHtml = [`<option value="">${placeholder}</option>`];

          (listaOpcoes || []).forEach((opt) => {
            const obj = typeof opt === 'object' ? opt : { label: String(opt), valor: String(opt) };
            optsHtml.push(`<option value="${obj.valor}">${obj.label}</option>`);
          });

          select.innerHTML = optsHtml.join('');
          select.value = estado[campo.id];
          select.classList.toggle('is-filtered', select.value !== '');
        };

        preencherOpcoes(campo.opcoes);

        select.addEventListener('change', () => {
          estado[campo.id] = select.value;
          select.classList.toggle('is-filtered', select.value !== '');
          registrarAlteracaoCampo(campo.id);
        });

        fieldWrap.appendChild(select);
        controles.set(campo.id, { el: select, tipo: 'select', preencherOpcoes });
      }
      // 2. Tipo BOOLEAN (Switch compacto)
      else if (campo.tipo === 'boolean') {
        estado[campo.id] = possuiSalvo ? Boolean(estadoSalvo[campo.id]) : Boolean(campo.valorInicial);

        const labelSwitch = document.createElement('label');
        labelSwitch.className = 'nexus-fb__switch';
        labelSwitch.innerHTML = `
          <input type="checkbox" class="nexus-fb__checkbox" ${estado[campo.id] ? 'checked' : ''}>
          <span class="nexus-fb__slider" aria-hidden="true"></span>
          <span class="nexus-fb__switch-text">${campo.label || campo.id}</span>
        `;

        const checkbox = labelSwitch.querySelector('input');
        labelSwitch.classList.toggle('is-filtered', checkbox.checked);

        checkbox.addEventListener('change', () => {
          estado[campo.id] = checkbox.checked;
          labelSwitch.classList.toggle('is-filtered', checkbox.checked);
          registrarAlteracaoCampo(campo.id);
        });

        fieldWrap.appendChild(labelSwitch);
        controles.set(campo.id, { el: checkbox, wrap: labelSwitch, tipo: 'boolean' });
      }
      // 3. Tipo DATE ou TEXT
      else if (campo.tipo === 'date' || campo.tipo === 'text') {
        estado[campo.id] = possuiSalvo ? (estadoSalvo[campo.id] ?? '') : (campo.valorInicial ?? '');

        const input = document.createElement('input');
        input.type = campo.tipo;
        input.className = 'nexus-fb__input';
        input.placeholder = campo.placeholder || campo.label || '';
        input.ariaLabel = campo.label || campo.id;
        input.value = estado[campo.id];
        input.classList.toggle('is-filtered', estado[campo.id] !== '');

        if (campo.tipo === 'date' && campo.label) {
          input.title = campo.label;
        }

        const sincronizarInput = () => {
          estado[campo.id] = input.value.trim();
          input.classList.toggle('is-filtered', estado[campo.id] !== '');
        };

        if (campo.tipo === 'date') {
          input.addEventListener('change', () => {
            sincronizarInput();
            registrarAlteracaoCampo(campo.id);
          });
        } else {
          input.addEventListener('input', () => {
            sincronizarInput();
            if (config.aplicarManual) {
              if (config.persistir) gravarStorageFiltros(storageKey, estado);
              atualizarEstadoVisual();
            }
          });
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              sincronizarInput();
              if (config.aplicarManual) {
                if (possuiAlteracaoPendente()) aplicarAgora();
              } else {
                registrarAlteracaoCampo(campo.id);
              }
            }
          });
        }

        fieldWrap.appendChild(input);
        controles.set(campo.id, { el: input, tipo: campo.tipo });
      }

      fieldsGroup.appendChild(fieldWrap);
    });

    const possuiFiltrosRestaurados = contarAtivos() > 0;
    if (config.recolhivel && !config.abertoInicial && !possuiFiltrosRestaurados) {
      wrapper.classList.add('is-collapsed');
    }

    sincronizarEstadoAplicado();

    if (config.aplicarManual) {
      btnAplicar.addEventListener('click', () => {
        if (!btnAplicar.disabled) aplicarAgora();
      });
      fieldsGroup.appendChild(btnAplicar);
    }

    btnLimpar.addEventListener('click', () => {
      instancia.limpar(true);
    });

    fieldsGroup.appendChild(btnLimpar);
    wrapper.appendChild(fieldsGroup);

    container.innerHTML = '';
    container.appendChild(wrapper);

    const instancia = {
      id: config.id,
      el: wrapper,
      estaVisivel,
      contarAtivos,
      aplicar: aplicarAgora,
      setCarregando(ativo) {
        wrapper.classList.toggle('is-loading', Boolean(ativo));
      },
      vincularToolbar(tb) {
        toolbarRef = tb;
        atualizarEstadoVisual();
        return instancia;
      },
      obterValores() {
        return { ...estado };
      },
      definirValor(campoId, valor, dispararEvento = false) {
        const ctrl = controles.get(campoId);
        if (!ctrl) return;

        if (ctrl.tipo === 'boolean') {
          const boolVal = Boolean(valor);
          estado[campoId] = boolVal;
          ctrl.el.checked = boolVal;
          ctrl.wrap.classList.toggle('is-filtered', boolVal);
        } else {
          const strVal = valor ?? '';
          estado[campoId] = strVal;
          ctrl.el.value = strVal;
          ctrl.el.classList.toggle('is-filtered', strVal !== '');
        }

        if (dispararEvento) {
          if (config.aplicarManual) aplicarAgora();
          else registrarAlteracaoCampo(campoId);
        } else {
          sincronizarEstadoAplicado();
          atualizarEstadoVisual();
        }
      },
      atualizarOpcoes(campoId, novasOpcoes) {
        const ctrl = controles.get(campoId);
        if (ctrl && ctrl.tipo === 'select') {
          ctrl.preencherOpcoes(novasOpcoes);
          atualizarEstadoVisual();
        }
      },
      // 2. Atualize o método limpar dentro de const instancia = { ... }
      limpar(dispararEvento = true) {
        config.campos.forEach((campo) => {
          const ctrl = controles.get(campo.id);
          if (!ctrl) return;

          if (ctrl.tipo === 'boolean') {
            estado[campo.id] = false;
            ctrl.el.checked = false;
            ctrl.wrap.classList.remove('is-filtered');
          } else {
            estado[campo.id] = '';
            ctrl.el.value = '';
            ctrl.el.classList.remove('is-filtered');
          }
        });

        // Remove a chave oficial e qualquer variação residual do localStorage
        if (storageKey) {
          localStorage.removeItem(storageKey);
        }
        Object.keys(localStorage).forEach((k) => {
          if (k.startsWith(STORAGE_PREFIX_FILTERS) && k.includes(config.id)) {
            localStorage.removeItem(k);
          }
        });

        // Atualiza estadoApplied sem regravar no localStorage
        config.campos.forEach((campo) => {
          estadoAplicado[campo.id] = estado[campo.id];
        });

        atualizarEstadoVisual();

        if (dispararEvento) {
          if (config.onClear) config.onClear({ ...estado }, instancia);
          else if (config.onApply) config.onApply({ ...estado }, instancia);
          else if (config.onChange) config.onChange({ ...estado }, null, instancia);
        }
      },


      alternarVisibilidade(forcarEstado) {
        const deveAbrir = typeof forcarEstado === 'boolean'
          ? forcarEstado
          : wrapper.classList.contains('is-collapsed');

        wrapper.classList.toggle('is-collapsed', !deveAbrir);
        atualizarEstadoVisual();

        if (deveAbrir) {
          setTimeout(() => {
            const primeiroFiltro = wrapper.querySelector('select, input:not([type="checkbox"])');
            if (primeiroFiltro) primeiroFiltro.focus();
          }, 120);
        }

        return estaVisivel();
      },
      setTamanho(novoTamanho) {
        if (!['sm', 'md', 'lg'].includes(novoTamanho)) return;
        wrapper.classList.remove('nexus-tb--sm', 'nexus-tb--md', 'nexus-tb--lg');
        wrapper.classList.add(`nexus-tb--${novoTamanho}`);
      },
      destruir() {
        toolbarRef = null;
        wrapper.remove();
        instancias.delete(config.id);
      }
    };

    if (config.toolbarVinculada) {
      instancia.vincularToolbar(config.toolbarVinculada);
    } else {
      atualizarEstadoVisual();
    }

    _injetarEstilosSlide();

    instancias.set(config.id, instancia);
    return instancia;
  }


  return {
    criar,
    obter: (id) => instancias.get(id)
  };
})();
