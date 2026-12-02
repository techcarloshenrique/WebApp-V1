const SistemaConfigPage = (() => {
  const STORAGE_ABA_KEY = 'erp_config_ultima_aba';
  const cacheHtmlAbas = {};
  const ABAS_CONFIG = {
    processos: {
      arquivo: '../pages/sys-processos.html',
      init: () => {
        if (typeof ConfigProcessosTab !== 'undefined') ConfigProcessosTab.init();
      }
    },
    relatorios: {
      arquivo: '../pages/sys-relatorios.html',
      init: () => {
        if (typeof ConfigRelatoriosTab !== 'undefined') ConfigRelatoriosTab.init();
      }
    },
    lixeira: {
      arquivo: '../pages/sys-lixeira.html',
      init: () => {
        if (typeof ConfigLixeiraTab !== 'undefined') ConfigLixeiraTab.init();
      }
    }
  };

  function init() {
    const ultimaAba = localStorage.getItem(STORAGE_ABA_KEY);
    const abaInicial = (ultimaAba && ABAS_CONFIG[ultimaAba]) ? ultimaAba : 'processos';
    abrirAba(abaInicial);
  }

  async function abrirAba(nomeAba) {
    const abaValida = ABAS_CONFIG[nomeAba] ? nomeAba : 'processos';
    localStorage.setItem(STORAGE_ABA_KEY, abaValida);

    const configAba = ABAS_CONFIG[abaValida];
    const container = document.getElementById('cfg-tab-conteudo');
    if (!container) return;

    document.querySelectorAll('#cfg-tabs-nav .cfg-tab-btn').forEach((btn) => {
      const ativo = btn.getAttribute('data-tab') === abaValida;
      btn.classList.toggle('active', ativo);
    });

    try {
      if (!cacheHtmlAbas[abaValida]) {
        container.innerHTML = `
          <div style="text-align: center; padding: 36px; color: var(--erp-muted);">
            Carregando módulo...
          </div>
        `;
        const resposta = await fetch(`${configAba.arquivo}?v=${Date.now()}`);
        if (!resposta.ok) {
          throw new Error(`Não foi possível carregar o arquivo (${configAba.arquivo})`);
        }
        cacheHtmlAbas[abaValida] = await resposta.text();
      }

      container.innerHTML = cacheHtmlAbas[abaValida];

      const primeiroCard = container.querySelector('.erp-card');
      if (primeiroCard) {
        primeiroCard.style.border = 'none';
        primeiroCard.style.boxShadow = 'none';
        primeiroCard.style.padding = '0';
        primeiroCard.style.margin = '0';
        primeiroCard.style.background = 'transparent';
      }

      if (typeof configAba.init === 'function') {
        configAba.init();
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