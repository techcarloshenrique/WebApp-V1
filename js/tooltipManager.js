const TooltipManager = (() => {
  let tooltipEl = null;
  let alvoAtual = null;
  let hideTimeout = null;
  let showTimeout = null;

  const DEFAULTS = {
    posicao: 'top',       // 'top' | 'bottom' | 'left' | 'right'
    cor: 'auto',          // 'auto' | 'dark' | 'light' | 'primary' | 'success' | 'warning' | 'danger' | '#hex'
    tamanho: 'md',        // 'sm' | 'md' | 'lg'
    efeito: 'fade-slide', // 'fade-slide' | 'scale' | 'fade'
    delayShow: 120,
    delayHide: 80
  };

  function initStyles() {
    if (document.getElementById('erp-tooltip-styles')) return;

    const style = document.createElement('style');
    style.id = 'erp-tooltip-styles';
    style.textContent = `
      .erp-tooltip-box {
        position: fixed;
        top: 0;
        left: 0;
        z-index: 99999;
        pointer-events: none;
        border-radius: 8px;
        font-weight: 500;
        line-height: 1.4;
        max-width: 280px;
        word-wrap: break-word;
        box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.25), 0 4px 10px -2px rgba(0, 0, 0, 0.1);
        opacity: 0;
        visibility: hidden;
        --tt-bg: #0f172a;
        --tt-text: #f8fafc;
        --tt-border: #1e293b;
        background-color: var(--tt-bg);
        color: var(--tt-text);
        border: 1px solid var(--tt-border);
      }

      /* Setinha indicadora */
      .erp-tooltip-box::after {
        content: '';
        position: absolute;
        width: 8px;
        height: 8px;
        background-color: var(--tt-bg);
        border: 1px solid var(--tt-border);
        transform: rotate(45deg);
      }

      /* Posicionamento da seta */
      .erp-tooltip-box[data-pos="top"]::after {
        bottom: -5px;
        left: 50%;
        margin-left: -4px;
        border-top: none;
        border-left: none;
      }
      .erp-tooltip-box[data-pos="bottom"]::after {
        top: -5px;
        left: 50%;
        margin-left: -4px;
        border-bottom: none;
        border-right: none;
      }
      .erp-tooltip-box[data-pos="left"]::after {
        right: -5px;
        top: 50%;
        margin-top: -4px;
        border-bottom: none;
        border-left: none;
      }
      .erp-tooltip-box[data-pos="right"]::after {
        left: -5px;
        top: 50%;
        margin-top: -4px;
        border-top: none;
        border-right: none;
      }

      /* Tamanhos */
      .erp-tooltip-box[data-size="sm"] {
        font-size: 0.75rem;
        padding: 5px 9px;
        border-radius: 6px;
      }
      .erp-tooltip-box[data-size="md"] {
        font-size: 0.82rem;
        padding: 7px 12px;
      }
      .erp-tooltip-box[data-size="lg"] {
        font-size: 0.92rem;
        padding: 10px 15px;
        max-width: 340px;
      }

      /* Tema Automático (inverte para dar contraste com o tema ativo do ERP) */
      .erp-tooltip-box[data-color="auto"] {
        --tt-bg: #0f172a;
        --tt-text: #f8fafc;
        --tt-border: #1e293b;
      }
      :root[data-theme="dark"] .erp-tooltip-box[data-color="auto"] {
        --tt-bg: #f8fafc;
        --tt-text: #0f172a;
        --tt-border: #cbd5e1;
      }

      /* Temas Fixos */
      .erp-tooltip-box[data-color="dark"] {
        --tt-bg: #0f172a;
        --tt-text: #f8fafc;
        --tt-border: #1e293b;
      }
      .erp-tooltip-box[data-color="light"] {
        --tt-bg: #ffffff;
        --tt-text: #1e293b;
        --tt-border: #cbd5e1;
      }
      .erp-tooltip-box[data-color="primary"] {
        --tt-bg: #2563eb;
        --tt-text: #ffffff;
        --tt-border: #1d4ed8;
      }
      .erp-tooltip-box[data-color="success"] {
        --tt-bg: #16a34a;
        --tt-text: #ffffff;
        --tt-border: #15803d;
      }
      .erp-tooltip-box[data-color="warning"] {
        --tt-bg: #d97706;
        --tt-text: #ffffff;
        --tt-border: #b45309;
      }
      .erp-tooltip-box[data-color="danger"] {
        --tt-bg: #dc2626;
        --tt-text: #ffffff;
        --tt-border: #b91c1c;
      }

      /* Efeitos de Show e Hide */
      .erp-tooltip-box[data-effect="fade"] {
        transition: opacity 0.18s ease, visibility 0.18s ease;
      }
      .erp-tooltip-box[data-effect="fade"].show {
        opacity: 1;
        visibility: visible;
      }

      .erp-tooltip-box[data-effect="scale"] {
        transform: scale(0.88);
        transition: opacity 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), visibility 0.2s ease;
      }
      .erp-tooltip-box[data-effect="scale"].show {
        opacity: 1;
        visibility: visible;
        transform: scale(1);
      }

      .erp-tooltip-box[data-effect="fade-slide"] {
        transition: opacity 0.2s ease, transform 0.2s ease, visibility 0.2s ease;
      }
      .erp-tooltip-box[data-effect="fade-slide"][data-pos="top"] { transform: translateY(6px); }
      .erp-tooltip-box[data-effect="fade-slide"][data-pos="bottom"] { transform: translateY(-6px); }
      .erp-tooltip-box[data-effect="fade-slide"][data-pos="left"] { transform: translateX(6px); }
      .erp-tooltip-box[data-effect="fade-slide"][data-pos="right"] { transform: translateX(-6px); }

      .erp-tooltip-box[data-effect="fade-slide"].show {
        opacity: 1;
        visibility: visible;
        transform: translate(0, 0);
      }
    `;
    document.head.appendChild(style);
  }

  function criarElemento() {
    if (tooltipEl) return tooltipEl;
    initStyles();
    tooltipEl = document.createElement('div');
    tooltipEl.className = 'erp-tooltip-box';
    tooltipEl.setAttribute('role', 'tooltip');
    document.body.appendChild(tooltipEl);
    return tooltipEl;
  }

  function calcularPosicao(elAlvo, elTip, posPreferida) {
    const rect = elAlvo.getBoundingClientRect();
    const tipRect = elTip.getBoundingClientRect();
    const gap = 10;
    const margemTela = 8;

    let posFinal = posPreferida;

    if (posFinal === 'top' && rect.top - tipRect.height - gap < margemTela) posFinal = 'bottom';
    else if (posFinal === 'bottom' && rect.bottom + tipRect.height + gap > window.innerHeight - margemTela) posFinal = 'top';
    else if (posFinal === 'left' && rect.left - tipRect.width - gap < margemTela) posFinal = 'right';
    else if (posFinal === 'right' && rect.right + tipRect.width + gap > window.innerWidth - margemTela) posFinal = 'left';

    elTip.setAttribute('data-pos', posFinal);

    let top = 0;
    let left = 0;

    switch (posFinal) {
      case 'bottom':
        top = rect.bottom + gap;
        left = rect.left + (rect.width / 2) - (tipRect.width / 2);
        break;
      case 'left':
        top = rect.top + (rect.height / 2) - (tipRect.height / 2);
        left = rect.left - tipRect.width - gap;
        break;
      case 'right':
        top = rect.top + (rect.height / 2) - (tipRect.height / 2);
        left = rect.right + gap;
        break;
      case 'top':
      default:
        top = rect.top - tipRect.height - gap;
        left = rect.left + (rect.width / 2) - (tipRect.width / 2);
        break;
    }

    left = Math.max(margemTela, Math.min(left, window.innerWidth - tipRect.width - margemTela));
    top = Math.max(margemTela, Math.min(top, window.innerHeight - tipRect.height - margemTela));

    elTip.style.top = `${Math.round(top)}px`;
    elTip.style.left = `${Math.round(left)}px`;
  }
  function show(elemento, opcoes = {}) {
    const el = typeof elemento === 'string' ? document.getElementById(elemento) : elemento;
    if (!el) return;

    const texto = opcoes.texto ?? el.getAttribute('data-tooltip');
    if (!texto) return;

    clearTimeout(hideTimeout);
    const tip = criarElemento();
    alvoAtual = el;

    const pos = opcoes.posicao || el.getAttribute('data-tooltip-pos') || DEFAULTS.posicao;
    const cor = opcoes.cor || el.getAttribute('data-tooltip-color') || DEFAULTS.cor;
    const tamanho = opcoes.tamanho || el.getAttribute('data-tooltip-size') || DEFAULTS.tamanho;
    const efeito = opcoes.efeito || el.getAttribute('data-tooltip-effect') || DEFAULTS.efeito;

    tip.textContent = texto;
    tip.setAttribute('data-size', tamanho);
    tip.setAttribute('data-effect', efeito);
    tip.setAttribute('data-pos', pos);

    const coresPredefinidas = ['auto', 'dark', 'light', 'primary', 'success', 'warning', 'danger'];
    if (coresPredefinidas.includes(cor)) {
      tip.setAttribute('data-color', cor);
      tip.style.removeProperty('--tt-bg');
      tip.style.removeProperty('--tt-text');
      tip.style.removeProperty('--tt-border');
    } else {
      tip.removeAttribute('data-color');
      tip.style.setProperty('--tt-bg', cor);
      tip.style.setProperty('--tt-text', opcoes.corTexto || el.getAttribute('data-tooltip-text-color') || '#ffffff');
      tip.style.setProperty('--tt-border', 'rgba(0,0,0,0.15)');
    }

    calcularPosicao(el, tip, pos);
    requestAnimationFrame(() => tip.classList.add('show'));
  }

  function hide() {
    if (!tooltipEl) return;
    tooltipEl.classList.remove('show');
    alvoAtual = null;
  }

  function init() {
    initStyles();
    if (document.body.dataset.tooltipInitialized) return;
    document.body.dataset.tooltipInitialized = 'true';

    document.addEventListener('mouseover', (e) => {
      const alvo = e.target.closest('[data-tooltip]');
      if (!alvo) return;
      if (alvo === alvoAtual) return;

      clearTimeout(showTimeout);
      clearTimeout(hideTimeout);
      showTimeout = setTimeout(() => show(alvo), DEFAULTS.delayShow);
    });

    document.addEventListener('mouseout', (e) => {
      const alvo = e.target.closest('[data-tooltip]');
      if (!alvo) return;
      if (e.relatedTarget && alvo.contains(e.relatedTarget)) return;

      clearTimeout(showTimeout);
      hideTimeout = setTimeout(() => hide(), DEFAULTS.delayHide);
    });

    document.addEventListener('focusin', (e) => {
      const alvo = e.target.closest('[data-tooltip]');
      if (alvo) show(alvo);
    });

    document.addEventListener('focusout', (e) => {
      if (e.target.closest('[data-tooltip]')) hide();
    });

    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return { init, show, hide };
})();
