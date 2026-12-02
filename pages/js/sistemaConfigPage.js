const SistemaConfigPage = (() => {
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
    }
  };

  function init() {
    abrirAba('processos');
  }

  async function abrirAba(nomeAba) {
    const configAba = ABAS_CONFIG[nomeAba] || ABAS_CONFIG.processos;
    const container = document.getElementById('cfg-tab-conteudo');
    if (!container) return;

    // 1. Atualiza o visual dos botões das abas
    document.querySelectorAll('.erp-tab-btn').forEach((btn) => {
      const ativo = btn.getAttribute('data-tab') === nomeAba;
      btn.classList.toggle('active', ativo);
      btn.style.borderBottomColor = ativo ? 'var(--erp-primary)' : 'transparent';
      btn.style.color = ativo ? 'var(--erp-primary)' : 'var(--erp-muted)';
    });

    // 2. Exibe carregamento temporário enquanto busca o HTML externo
    container.innerHTML = `
      <div class="erp-card" style="text-align: center; padding: 32px; color: var(--erp-muted);">
        Carregando módulo...
      </div>
    `;

    // 3. Busca o HTML externo e inicializa o script correspondente
    try {
      const resposta = await fetch(`${configAba.arquivo}?v=${Date.now()}`);
      if (!resposta.ok) {
        throw new Error(`Não foi possível carregar o arquivo (${configAba.arquivo})`);
      }

      container.innerHTML = await resposta.text();

      if (typeof configAba.init === 'function') {
        configAba.init();
      }
    } catch (err) {
      container.innerHTML = `
        <div class="erp-card">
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
