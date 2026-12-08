/**
 * NotificationBellManager.js (v1.0)
 * Sino de alertas proativos no topo do painel.html — Nexus ERP
 * Padrão Nexus ERP: IIFE + window.NotificationBellManager
 */
(function (window, document) {
  'use strict';

  const CACHE_KEY = 'erp_alertas_proativos_cache';
  const CACHE_TTL_MS = 3 * 60 * 1000; // Atualiza automaticamente a cada 3 minutos

  let containerEl = null;
  let dropdownAberto = false;
  let alertasAtuais = [];
  let timerAutoRefresh = null;

  function _injetarEstilos() {
    if (document.getElementById('nexus-bell-style')) return;

    const style = document.createElement('style');
    style.id = 'nexus-bell-style';
    style.textContent = `
      .nexus-bell-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
      }
      .nexus-bell-btn {
        position: relative;
        width: 38px;
        height: 38px;
        border-radius: 10px;
        border: 1px solid var(--erp-border, #e2e8f0);
        background: var(--erp-control-bg, #f8fafc);
        color: var(--erp-text, #1e293b);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: background 0.18s ease, border-color 0.18s ease;
      }
      .nexus-bell-btn:hover {
        background: var(--erp-control-hover, #e2e8f0);
      }
      .nexus-bell-badge {
        position: absolute;
        top: -5px;
        right: -5px;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: 99px;
        background: #dc2626;
        color: #ffffff;
        font-size: 0.7rem;
        font-weight: 700;
        display: none;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 6px rgba(220, 38, 38, 0.45);
      }
      .nexus-bell-badge.ativo {
        display: inline-flex;
      }
      .nexus-bell-panel {
        position: absolute;
        top: calc(100% + 8px);
        right: 0;
        width: 340px;
        max-width: 92vw;
        background: var(--erp-surface, #ffffff);
        color: var(--erp-text, #1e293b);
        border: 1px solid var(--erp-border, #e2e8f0);
        border-radius: 12px;
        box-shadow: 0 14px 34px rgba(0, 0, 0, 0.18);
        z-index: 99995;
        display: none;
        overflow: hidden;
      }
      .nexus-bell-panel.aberto {
        display: block;
      }
      .nexus-bell-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 14px;
        border-bottom: 1px solid var(--erp-border, #e2e8f0);
        font-size: 0.86rem;
        font-weight: 700;
      }
      .nexus-bell-refresh {
        background: none;
        border: none;
        color: var(--erp-primary, #2563eb);
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
        padding: 2px 6px;
        border-radius: 6px;
      }
      .nexus-bell-refresh:hover {
        background: rgba(37, 99, 235, 0.1);
      }
      .nexus-bell-list {
        max-height: 320px;
        overflow-y: auto;
      }
      .nexus-bell-item {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 12px 14px;
        border-bottom: 1px solid var(--erp-border, #e2e8f0);
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .nexus-bell-item:last-child {
        border-bottom: none;
      }
      .nexus-bell-item:hover {
        background: var(--erp-control-bg, #f8fafc);
      }
      .nexus-bell-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        margin-top: 5px;
        flex-shrink: 0;
      }
      .nexus-bell-dot.danger { background: #dc2626; }
      .nexus-bell-dot.warning { background: #f59e0b; }
      .nexus-bell-dot.info { background: #2563eb; }
      .nexus-bell-item-title {
        font-size: 0.85rem;
        font-weight: 600;
        line-height: 1.3;
        margin-bottom: 2px;
      }
      .nexus-bell-item-sub {
        font-size: 0.76rem;
        color: var(--erp-muted, #64748b);
      }
      .nexus-bell-empty {
        padding: 24px 16px;
        text-align: center;
        font-size: 0.84rem;
        color: var(--erp-muted, #64748b);
      }
    `;
    document.head.appendChild(style);
  }

  function _escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _renderizarLista() {
    if (!containerEl) return;
    const badge = containerEl.querySelector('.nexus-bell-badge');
    const listEl = containerEl.querySelector('.nexus-bell-list');

    if (badge) {
      badge.textContent = alertasAtuais.length > 9 ? '9+' : String(alertasAtuais.length);
      badge.classList.toggle('ativo', alertasAtuais.length > 0);
    }

    if (!listEl) return;

    if (!alertasAtuais.length) {
      listEl.innerHTML = `
        <div class="nexus-bell-empty">
          Tudo em dia! Nenhuma pendência operacional encontrada no momento.
        </div>
      `;
      return;
    }

    listEl.innerHTML = alertasAtuais.map((alerta, idx) => `
      <div class="nexus-bell-item" data-alerta-idx="${idx}">
        <span class="nexus-bell-dot ${_escapeHTML(alerta.tipo || 'info')}"></span>
        <div style="flex:1;">
          <div class="nexus-bell-item-title">${_escapeHTML(alerta.titulo)}</div>
          <div class="nexus-bell-item-sub">${_escapeHTML(alerta.subtitulo || 'Clique para visualizar')}</div>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('.nexus-bell-item').forEach((itemEl) => {
      itemEl.addEventListener('click', () => {
        const idx = Number(itemEl.dataset.alertaIdx);
        const alerta = alertasAtuais[idx];
        if (!alerta) return;

        fecharDropdown();

        // Grava eventual filtro pré-selecionado para a tela de destino consumir
        if (alerta.filtroPredefinido) {
          sessionStorage.setItem('erp_alerta_filtro_destino', JSON.stringify(alerta.filtroPredefinido));
        }

        if (alerta.rota) {
          window.location.hash = alerta.rota;
        }
      });
    });
  }

  async function atualizar(forcarRede = false) {
    if (!forcarRede) {
      try {
        const raw = sessionStorage.getItem(CACHE_KEY);
        if (raw) {
          const cache = JSON.parse(raw);
          if (Date.now() - cache.timestamp < CACHE_TTL_MS) {
            alertasAtuais = cache.dados || [];
            _renderizarLista();
            return;
          }
        }
      } catch (e) {
        // Ignora cache corrompido
      }
    }

    if (typeof window.erpApiGet !== 'function') return;

    try {
      const res = await window.erpApiGet({ recurso: 'alertas_operacionais' }, { silencioso: true });
      if (res && res.success && Array.isArray(res.data)) {
        alertasAtuais = res.data;
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({
          timestamp: Date.now(),
          dados: alertasAtuais
        }));
        _renderizarLista();
      }
    } catch (e) {
      // Falha silenciosa para não atrapalhar a navegação
    }
  }

  function abrirDropdown() {
    if (!containerEl) return;
    dropdownAberto = true;
    containerEl.querySelector('.nexus-bell-panel')?.classList.add('aberto');
  }

  function fecharDropdown() {
    if (!containerEl) return;
    dropdownAberto = false;
    containerEl.querySelector('.nexus-bell-panel')?.classList.remove('aberto');
  }

  function init(seletorAlvo = '#topbar-alertas-container') {
    const alvo = typeof seletorAlvo === 'string' ? document.querySelector(seletorAlvo) : seletorAlvo;
    if (!alvo) return;

    _injetarEstilos();
    containerEl = alvo;

    containerEl.innerHTML = `
      <div class="nexus-bell-wrap">
        <button type="button" class="nexus-bell-btn" title="Alertas operacionais do dia" aria-label="Notificações">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
            <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
          </svg>
          <span class="nexus-bell-badge">0</span>
        </button>
        <div class="nexus-bell-panel">
          <div class="nexus-bell-header">
            <span>Pendências do Dia</span>
            <button type="button" class="nexus-bell-refresh">Atualizar</button>
          </div>
          <div class="nexus-bell-list"></div>
        </div>
      </div>
    `;

    const btn = containerEl.querySelector('.nexus-bell-btn');
    const btnRefresh = containerEl.querySelector('.nexus-bell-refresh');

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdownAberto ? fecharDropdown() : abrirDropdown();
    });

    btnRefresh.addEventListener('click', async (e) => {
      e.stopPropagation();
      btnRefresh.textContent = 'Buscando...';
      await atualizar(true);
      btnRefresh.textContent = 'Atualizar';
    });

    document.addEventListener('click', (e) => {
      if (dropdownAberto && !containerEl.contains(e.target)) {
        fecharDropdown();
      }
    });

    atualizar(false);
    clearInterval(timerAutoRefresh);
    timerAutoRefresh = setInterval(() => atualizar(true), CACHE_TTL_MS);
  }

  window.NotificationBellManager = {
    init,
    atualizar
  };
})(window, document);
