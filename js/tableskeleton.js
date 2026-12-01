const TableSkeleton = (() => {
  function initStyles() {
    if (document.getElementById('erp-skeleton-styles')) return;

    const style = document.createElement('style');
    style.id = 'erp-skeleton-styles';
    style.textContent = `
      :root {
        --erp-skel-base: #e2e8f0;
        --erp-skel-highlight: #f8fafc;
      }

      [data-theme="dark"] {
        --erp-skel-base: #334155;
        --erp-skel-highlight: #475569;
      }

      .erp-skeleton-box {
        display: inline-block;
        height: 14px;
        width: 100%;
        border-radius: 6px;
        background: linear-gradient(
          90deg,
          var(--erp-skel-base) 25%,
          var(--erp-skel-highlight) 50%,
          var(--erp-skel-base) 75%
        );
        background-size: 200% 100%;
        animation: erpSkeletonShimmer 1.4s infinite ease-in-out;
        vertical-align: middle;
      }

      /* Variações de formato para deixar a tabela mais realista */
      .erp-skeleton-avatar {
        width: 34px;
        height: 34px;
        border-radius: 50%;
      }
      .erp-skeleton-badge {
        width: 68px;
        height: 22px;
        border-radius: 12px;
      }
      .erp-skeleton-actions {
        width: 90px;
        height: 26px;
        border-radius: 6px;
      }

      @keyframes erpSkeletonShimmer {
        0%   { background-position: 200% 0; }
        100% { background-position: -200% 0; }
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * Renderiza o skeleton dentro de um tbody
   * @param {string} tbodyId - ID do elemento <tbody>
   * @param {number} linhas - Quantidade de linhas falsas (padrão: 5)
   * @param {Array<string>} colunas - Tipos de colunas: 'avatar', 'text', 'short', 'badge', 'actions'
   */
  function render(tbodyId, linhas = 5, colunas = ['text', 'text', 'text', 'actions']) {
    initStyles();
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return;

    const gerarCelula = (tipo) => {
      switch (tipo) {
        case 'avatar':
          return `<td><span class="erp-skeleton-box erp-skeleton-avatar"></span></td>`;
        case 'badge':
          return `<td><span class="erp-skeleton-box erp-skeleton-badge"></span></td>`;
        case 'short':
          return `<td><span class="erp-skeleton-box" style="width: 55%;"></span></td>`;
        case 'actions':
          return `<td style="text-align:right;"><span class="erp-skeleton-box erp-skeleton-actions"></span></td>`;
        default:
          return `<td><span class="erp-skeleton-box" style="width: 85%;"></span></td>`;
      }
    };

    const htmlLinhas = Array.from({ length: linhas })
      .map(() => `<tr>${colunas.map(gerarCelula).join('')}</tr>`)
      .join('');

    tbody.innerHTML = htmlLinhas;
  }

  return { render, initStyles };
})();
