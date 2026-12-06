/**
 * EmptyStateManager.js (v1.0)
 * Renderizador de estado vazio contextual e acionável para tabelas — Nexus ERP
 * Padrão Nexus ERP: IIFE + window.EmptyStateManager
 */
(function (window, document) {
  'use strict';

  function _injetarEstilos() {
    if (document.getElementById('nexus-empty-state-style')) return;

    const style = document.createElement('style');
    style.id = 'nexus-empty-state-style';
    style.textContent = `
      .nexus-empty-box {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
        padding: 36px 20px;
        gap: 10px;
        color: var(--erp-muted, #64748b);
      }
      .nexus-empty-icon {
        width: 44px;
        height: 44px;
        border-radius: 12px;
        background: var(--erp-control-bg, rgba(148, 163, 184, 0.12));
        color: var(--erp-muted, #64748b);
        display: flex;
        align-items: center;
        justify-content: center;
        margin-bottom: 2px;
      }
      .nexus-empty-title {
        font-size: 0.96rem;
        font-weight: 600;
        color: var(--erp-text, #1e293b);
        margin: 0;
      }
      .nexus-empty-desc {
        font-size: 0.85rem;
        max-width: 420px;
        line-height: 1.45;
        margin: 0;
      }
      .nexus-empty-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        justify-content: center;
        margin-top: 6px;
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

  /**
   * Renderiza uma linha <tr> de estado vazio dentro de um <tbody>.
   *
   * @param {Object} opcoes
   * @param {string|HTMLElement} opcoes.tbody - Seletor ou elemento <tbody> da tabela.
   * @param {number} opcoes.colspan - Quantidade de colunas visíveis da tabela.
   * @param {boolean} [opcoes.temFiltrosAtivos=false] - Indica se há busca ou filtros ativos.
   * @param {string} [opcoes.titulo] - Título customizado opcional.
   * @param {string} [opcoes.descricao] - Descrição customizada opcional.
   * @param {string} [opcoes.textoBotaoLimpar='Limpar filtros aplicados'] - Rótulo do botão de reset.
   * @param {Function} [opcoes.onLimparFiltros] - Callback executado ao clicar no botão de limpar.
   * @param {Function} [opcoes.onAtualizar] - Callback opcional para botão de carregar/atualizar no estado inicial.
   */
  function renderTabela(opcoes) {
    const {
      tbody,
      colspan = 1,
      temFiltrosAtivos = false,
      titulo,
      descricao,
      textoBotaoLimpar = 'Limpar filtros aplicados',
      onLimparFiltros,
      onAtualizar
    } = opcoes || {};

    const tbodyEl = typeof tbody === 'string' ? document.querySelector(tbody) : tbody;
    if (!tbodyEl) return;

    _injetarEstilos();

    const tituloFinal = titulo || (
      temFiltrosAtivos
        ? 'Nenhum registro encontrado com os filtros atuais'
        : 'Nenhum dado exibido no momento'
    );

    const descricaoFinal = descricao || (
      temFiltrosAtivos
        ? 'Tente ajustar os termos da pesquisa ou limpe os filtros aplicados para visualizar os registros novamente.'
        : 'Utilize a barra de busca, aplique filtros ou clique em Atualizar para carregar os registros.'
    );

    const iconeSVG = temFiltrosAtivos
      ? `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
           <circle cx="11" cy="11" r="8"></circle>
           <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
           <line x1="8" y1="11" x2="14" y2="11"></line>
         </svg>`
      : `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
           <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"></polygon>
         </svg>`;

    const btnIdLimpar = `nexus-empty-clear-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const btnIdAtualizar = `nexus-empty-refresh-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    let acoesHTML = '';
    if (temFiltrosAtivos && typeof onLimparFiltros === 'function') {
      acoesHTML += `
        <button type="button" id="${btnIdLimpar}" class="erp-btn sm secondary">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:5px; vertical-align:middle;">
            <path d="M3 6h18"></path>
            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
          </svg>
          ${_escapeHTML(textoBotaoLimpar)}
        </button>
      `;
    } else if (!temFiltrosAtivos && typeof onAtualizar === 'function') {
      acoesHTML += `
        <button type="button" id="${btnIdAtualizar}" class="erp-btn sm">
          Carregar registros
        </button>
      `;
    }

    tbodyEl.innerHTML = `
      <tr class="nexus-empty-row">
        <td colspan="${Number(colspan) || 1}" style="padding:0; border-bottom:none;">
          <div class="nexus-empty-box">
            <div class="nexus-empty-icon">${iconeSVG}</div>
            <h4 class="nexus-empty-title">${_escapeHTML(tituloFinal)}</h4>
            <p class="nexus-empty-desc">${_escapeHTML(descricaoFinal)}</p>
            ${acoesHTML ? `<div class="nexus-empty-actions">${acoesHTML}</div>` : ''}
          </div>
        </td>
      </tr>
    `;

    if (temFiltrosAtivos && typeof onLimparFiltros === 'function') {
      const btnLimpar = document.getElementById(btnIdLimpar);
      if (btnLimpar) {
        btnLimpar.addEventListener('click', (e) => {
          e.stopPropagation();
          onLimparFiltros();
        });
      }
    } else if (!temFiltrosAtivos && typeof onAtualizar === 'function') {
      const btnAtualizar = document.getElementById(btnIdAtualizar);
      if (btnAtualizar) {
        btnAtualizar.addEventListener('click', (e) => {
          e.stopPropagation();
          onAtualizar();
        });
      }
    }
  }

  window.EmptyStateManager = {
    renderTabela
  };
})(window, document);
