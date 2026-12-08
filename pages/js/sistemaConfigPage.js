window.SistemaConfigPage = (() => {
  const STORAGE_ABA_KEY = 'erp_config_ultima_aba';
  const cacheHtmlAbas = {};
  let abaAtualAtiva = null;
  let timestampInit = 0;

  const ABAS_CONFIG = {
    processos: {
      arquivo: '../pages/sys-processos.html',
      script: 'js/ConfigProcessosTab.js',
      init: () => {
        if (typeof ConfigProcessosTab !== 'undefined') ConfigProcessosTab.init();
      }
    },
    lixeira: {
      arquivo: '../pages/sys-lixeira.html',
      script: 'js/ConfigLixeiraTab.js',
      init: () => {
        if (typeof ConfigLixeiraTab !== 'undefined') ConfigLixeiraTab.init();
      }
    },
    auditoria: {
      arquivo: '../pages/sys-auditoria.html',
      script: 'js/ConfigAuditoriaTab.js',
      init: () => window.ConfigAuditoriaTab?.init()
    },
    impressoes: {
      arquivo: '../pages/sys-impressoes.html',
      scripts: ['../js/PrintManager.js', 'js/ConfigImpressoesTab.js'],
      init: () => window.ConfigImpressoesTab?.init()
    }
  };

  function obterAbaSalva() {
    const hash = window.location.hash || '';
    const queryStr = hash.includes('?') ? hash.split('?')[1] : '';
    const params = new URLSearchParams(queryStr);
    const tabUrl = params.get('tab');
    if (tabUrl && ABAS_CONFIG[tabUrl]) return tabUrl;

    const ultimaAba = localStorage.getItem(STORAGE_ABA_KEY);
    if (ultimaAba && ABAS_CONFIG[ultimaAba]) return ultimaAba;

    return 'processos';
  }

  function injetarEstilosLoading() {
    if (document.getElementById('cfg-tab-loading-style')) return;
    const style = document.createElement('style');
    style.id = 'cfg-tab-loading-style';
    style.textContent = `
      @keyframes cfgSpin { to { transform: rotate(360deg); } }
      @keyframes cfgPulse { 0%, 100% { opacity: 0.45; } 50% { opacity: 0.9; } }
      .cfg-loading-wrapper {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 48px 20px;
        gap: 14px;
      }
      .cfg-loading-spinner {
        width: 34px;
        height: 34px;
        border: 3px solid var(--erp-border, #e2e8f0);
        border-top-color: var(--erp-primary, #2563eb);
        border-radius: 50%;
        animation: cfgSpin 0.75s linear infinite;
      }
      .cfg-loading-skeletons {
        width: 100%;
        max-width: 540px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin-top: 8px;
      }
      .cfg-skeleton-bar {
        height: 12px;
        border-radius: 6px;
        background: var(--erp-border, #e2e8f0);
        animation: cfgPulse 1.4s ease-in-out infinite;
      }
    `;
    document.head.appendChild(style);
  }

  function renderizarLoading(container) {
    injetarEstilosLoading();
    container.innerHTML = `
      <div class="cfg-loading-wrapper" role="status" aria-live="polite">
        <div class="cfg-loading-spinner"></div>
        <span style="font-size: 13px; font-weight: 500; color: var(--erp-muted);">Carregando configurações...</span>
        <div class="cfg-loading-skeletons">
          <div class="cfg-skeleton-bar" style="width: 100%; height: 36px; border-radius: 8px;"></div>
          <div class="cfg-skeleton-bar" style="width: 85%;"></div>
          <div class="cfg-skeleton-bar" style="width: 70%;"></div>
        </div>
      </div>
    `;
  }

  function sincronizarBotoesAba(abaAlvo) {
    document.querySelectorAll('#cfg-tabs-nav .cfg-tab-btn').forEach((btn) => {
      const ativo = btn.getAttribute('data-tab') === abaAlvo;
      btn.classList.toggle('active', ativo);
      btn.setAttribute('aria-selected', ativo ? 'true' : 'false');
    });
  }

  function init() {
    const container = document.getElementById('cfg-tab-conteudo');
    if (!container) {
      requestAnimationFrame(init);
      return;
    }

    timestampInit = Date.now();
    const abaInicial = obterAbaSalva();
    sincronizarBotoesAba(abaInicial);
    abrirAba(abaInicial, true);
  }

  async function abrirAba(nomeAba, forcarManual = false) {
    const abaSalva = obterAbaSalva();
    let abaEscolhida = nomeAba;

    if (!forcarManual && abaEscolhida === 'processos' && abaSalva !== 'processos' && (Date.now() - timestampInit < 1500)) {
      abaEscolhida = abaSalva;
    }

    const abaValida = ABAS_CONFIG[abaEscolhida] ? abaEscolhida : 'processos';
    abaAtualAtiva = abaValida;

    try {
      localStorage.setItem(STORAGE_ABA_KEY, abaValida);
    } catch (_) {}

    const hashBase = (window.location.hash || '#configuracoes').split('?')[0];
    if (hashBase && window.history?.replaceState) {
      window.history.replaceState(null, '', `${hashBase}?tab=${abaValida}`);
    }

    const configAba = ABAS_CONFIG[abaValida];
    const container = document.getElementById('cfg-tab-conteudo');
    if (!container) return;

    sincronizarBotoesAba(abaValida);

    try {
      renderizarLoading(container);

      if (!cacheHtmlAbas[abaValida]) {
        const resposta = await fetch(`${configAba.arquivo}?v=${Date.now()}`);
        if (!resposta.ok) {
          throw new Error(`Não foi possível carregar o arquivo (${configAba.arquivo})`);
        }
        cacheHtmlAbas[abaValida] = await resposta.text();
      }

      if (abaAtualAtiva !== abaValida) return;

      container.innerHTML = cacheHtmlAbas[abaValida];
      sincronizarBotoesAba(abaValida);

      const primeiroCard = container.querySelector('.erp-card');
      if (primeiroCard) {
        primeiroCard.style.border = 'none';
        primeiroCard.style.boxShadow = 'none';
        primeiroCard.style.padding = '0';
        primeiroCard.style.margin = '0';
        primeiroCard.style.background = 'transparent';
      }

      const listaScripts = Array.isArray(configAba.scripts)
        ? configAba.scripts
        : (configAba.script ? [configAba.script] : []);

      if (listaScripts.length && window.ScriptLoader) {
        for (const src of listaScripts) {
          await ScriptLoader.carregar(src, { versao: '3' });
        }
      }

      if (typeof configAba.init === 'function') {
        await configAba.init();
      }
    } catch (err) {
      container.innerHTML = `
        <div style="padding: 12px;">
          <h3 style="margin-top: 0; color: #ef4444;">Erro ao carregar aba</h3>
          <p style="color: var(--erp-muted); margin-bottom: 0;">${err.message}</p>
        </div>
      `;
    }
  }

  return {
    init,
    abrirAba
  };
})();
