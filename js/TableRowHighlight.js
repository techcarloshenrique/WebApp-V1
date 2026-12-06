/**
 * TableRowHighlight.js (v1.0)
 * Destaque visual temporário para linhas recém-criadas ou editadas em tabelas — Nexus ERP
 * Padrão Nexus ERP: IIFE + window.TableRowHighlight
 */
(function (window, document) {
  'use strict';

  const DURACAO_PADRAO_MS = 3000;

  function _injetarEstilos() {
    if (document.getElementById('nexus-row-highlight-style')) return;

    const style = document.createElement('style');
    style.id = 'nexus-row-highlight-style';
    style.textContent = `
      @keyframes nexusRowPulse {
        0% {
          background-color: rgba(37, 99, 235, 0.28);
          box-shadow: inset 4px 0 0 var(--erp-primary, #2563eb);
        }
        70% {
          background-color: rgba(37, 99, 235, 0.14);
          box-shadow: inset 4px 0 0 var(--erp-primary, #2563eb);
        }
        100% {
          background-color: transparent;
          box-shadow: inset 0 0 0 transparent;
        }
      }

      tr.nexus-row-highlight {
        animation: nexusRowPulse var(--nexus-hl-duration, 3000ms) cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }

      tr.nexus-row-highlight td {
        transition: background-color 0.3s ease;
      }
    `;
    document.head.appendChild(style);
  }

  function _resolverTbody(tbody) {
    if (!tbody) return null;
    return typeof tbody === 'string' ? document.querySelector(tbody) : tbody;
  }

  /**
   * Aplica o destaque visual em um elemento <tr> específico.
   *
   * @param {HTMLElement} tr - Elemento <tr> da tabela.
   * @param {Object} [opcoes]
   * @param {number} [opcoes.duracao=3000] - Duração da animação em milissegundos.
   * @param {boolean} [opcoes.rolarAteLinha=true] - Rola suavemente até a linha caso esteja fora da área visível.
   */
  function destacarElemento(tr, opcoes = {}) {
    if (!tr || !(tr instanceof HTMLElement)) return false;

    const { duracao = DURACAO_PADRAO_MS, rolarAteLinha = true } = opcoes;

    _injetarEstilos();

    tr.classList.remove('nexus-row-highlight');
    void tr.offsetWidth; // Força reflow para reiniciar a animação caso chamada repetidamente

    tr.style.setProperty('--nexus-hl-duration', `${Number(duracao) || DURACAO_PADRAO_MS}ms`);
    tr.classList.add('nexus-row-highlight');

    if (rolarAteLinha && typeof tr.scrollIntoView === 'function') {
      tr.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    const timerAnterior = Number(tr.dataset.nexusHlTimer || 0);
    if (timerAnterior) clearTimeout(timerAnterior);

    const timerId = setTimeout(() => {
      tr.classList.remove('nexus-row-highlight');
      tr.style.removeProperty('--nexus-hl-duration');
      delete tr.dataset.nexusHlTimer;
    }, Number(duracao) || DURACAO_PADRAO_MS);

    tr.dataset.nexusHlTimer = String(timerId);
    return true;
  }

  /**
   * Destaca uma linha pelo índice (procura primeiro por [data-idx="indice"] e depois pela posição em tbody.rows).
   *
   * @param {string|HTMLElement} tbody - Seletor ou elemento <tbody>.
   * @param {number} indice - Índice da linha (0-based).
   * @param {Object} [opcoes]
   */
  function destacarPorIndice(tbody, indice, opcoes = {}) {
    const tbodyEl = _resolverTbody(tbody);
    const pos = Number(indice);
    if (!tbodyEl || Number.isNaN(pos) || pos < 0) return false;

    const tr =
      tbodyEl.querySelector(`tr[data-idx="${pos}"]`) ||
      tbodyEl.rows[pos] ||
      null;

    return destacarElemento(tr, opcoes);
  }

  /**
   * Destaca uma linha buscando por texto ou atributo de identificação dentro do <tbody>.
   *
   * @param {string|HTMLElement} tbody - Seletor ou elemento <tbody>.
   * @param {string} termoOuId - Valor a procurar no texto da linha ou em [data-id].
   * @param {Object} [opcoes]
   */
  function destacarPorBusca(tbody, termoOuId, opcoes = {}) {
    const tbodyEl = _resolverTbody(tbody);
    const alvo = String(termoOuId ?? '').trim().toLowerCase();
    if (!tbodyEl || !alvo) return false;

    const trPorDataId = tbodyEl.querySelector(`tr[data-id="${CSS.escape(String(termoOuId))}"]`);
    if (trPorDataId) {
      return destacarElemento(trPorDataId, opcoes);
    }

    const linhas = Array.from(tbodyEl.querySelectorAll('tr'));
    const trEncontrada = linhas.find((tr) =>
      tr.textContent.toLowerCase().includes(alvo)
    );

    return destacarElemento(trEncontrada || null, opcoes);
  }

  window.TableRowHighlight = {
    destacarElemento,
    destacarPorIndice,
    destacarPorBusca
  };
})(window, document);
