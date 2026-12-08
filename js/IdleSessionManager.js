/**
 * IdleSessionManager.js (v1.0)
 * Bloqueio de tela por inatividade para computadores compartilhados — Nexus ERP
 * Padrão Nexus ERP: IIFE + window.IdleSessionManager
 */
(function (window, document) {
  'use strict';

  const STORAGE_KEY_BLOQUEIO = 'erp_sessao_bloqueada_inatividade';

  const CONFIG_PADRAO = {
    tempoInatividadeMs: 15 * 60 * 1000, // 15 minutos padrão
    tempoAvisoAntesMs: 60 * 1000,       // Aviso discreto nos últimos 60 segundos
    onValidarDesbloqueio: null,         // async (senhaOuPin, usuarioAtual) => boolean
    onEncerrarSessao: null              // () => void (redireciona para login / limpa sessão)
  };

  let config = { ...CONFIG_PADRAO };
  let ativo = false;
  let bloqueado = false;
  let timerInatividade = null;
  let timerAviso = null;
  let timerContagem = null;
  let overlayEl = null;
  let toastAvisoEl = null;
  let ultimoReset = 0;

  const EVENTOS_ATIVIDADE = [
    'mousemove',
    'mousedown',
    'keydown',
    'scroll',
    'touchstart',
    'click'
  ];

  function _injetarEstilos() {
    if (document.getElementById('nexus-idle-session-style')) return;

    const style = document.createElement('style');
    style.id = 'nexus-idle-session-style';
    style.textContent = `
      .nexus-idle-overlay {
        position: fixed;
        inset: 0;
        z-index: 100000;
        background: rgba(15, 23, 42, 0.82);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        opacity: 0;
        visibility: hidden;
        transition: opacity 0.25s ease, visibility 0.25s ease;
      }
      .nexus-idle-overlay.visivel {
        opacity: 1;
        visibility: visible;
      }
      .nexus-idle-card {
        width: 100%;
        max-width: 390px;
        background: var(--erp-surface, #ffffff);
        color: var(--erp-text, #1e293b);
        border: 1px solid var(--erp-border, #e2e8f0);
        border-radius: 14px;
        padding: 28px 24px;
        box-shadow: 0 20px 45px rgba(0, 0, 0, 0.35);
        text-align: center;
        transform: translateY(12px) scale(0.98);
        transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .nexus-idle-overlay.visivel .nexus-idle-card {
        transform: translateY(0) scale(1);
      }
      .nexus-idle-icon {
        width: 52px;
        height: 52px;
        margin: 0 auto 14px;
        border-radius: 50%;
        background: rgba(37, 99, 235, 0.12);
        color: var(--erp-primary, #2563eb);
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .nexus-idle-title {
        font-size: 1.12rem;
        font-weight: 700;
        margin: 0 0 6px;
      }
      .nexus-idle-user {
        font-size: 0.85rem;
        color: var(--erp-muted, #64748b);
        margin: 0 0 18px;
      }
      .nexus-idle-input {
        width: 100%;
        box-sizing: border-box;
        padding: 10px 14px;
        border-radius: 8px;
        border: 1px solid var(--erp-border, #cbd5e1);
        background: var(--erp-control-bg, #f8fafc);
        color: var(--erp-text, #1e293b);
        font-size: 0.95rem;
        margin-bottom: 10px;
        outline: none;
        transition: border-color 0.2s;
      }
      .nexus-idle-input:focus {
        border-color: var(--erp-primary, #2563eb);
      }
      .nexus-idle-erro {
        color: #dc2626;
        font-size: 0.82rem;
        min-height: 18px;
        margin-bottom: 10px;
        font-weight: 500;
      }
      .nexus-idle-actions {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .nexus-idle-warning {
        position: fixed;
        bottom: 18px;
        right: 18px;
        z-index: 99998;
        background: var(--erp-surface, #1e293b);
        color: var(--erp-text, #f8fafc);
        border: 1px solid var(--erp-border, #334155);
        border-left: 4px solid #f59e0b;
        border-radius: 10px;
        padding: 12px 16px;
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.22);
        font-size: 0.84rem;
        display: none;
        align-items: center;
        gap: 10px;
      }
      @keyframes nexusIdleShake {
        0%, 100% { transform: translateX(0); }
        25% { transform: translateX(-6px); }
        50% { transform: translateX(6px); }
        75% { transform: translateX(-4px); }
      }
      .nexus-idle-shake {
        animation: nexusIdleShake 0.32s ease;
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

  function _obterDadosUsuarioAtual() {
    const u = window.USUARIO_ATUAL || {};
    return {
      nome: u.nome || u.nomeCompleto || 'Usuário Conectado',
      email: u.email || u.login || '',
      perfil: u.nivelAcesso || u.perfil || ''
    };
  }

  function _ocultarAvisoPrevio() {
    clearInterval(timerContagem);
    if (toastAvisoEl) {
      toastAvisoEl.style.display = 'none';
    }
  }

  function _exibirAvisoPrevio() {
    if (bloqueado) return;
    _injetarEstilos();

    if (!toastAvisoEl) {
      toastAvisoEl = document.createElement('div');
      toastAvisoEl.className = 'nexus-idle-warning';
      document.body.appendChild(toastAvisoEl);
    }

    let segundosRestantes = Math.max(1, Math.round(config.tempoAvisoAntesMs / 1000));
    toastAvisoEl.style.display = 'flex';

    const atualizarTexto = () => {
      toastAvisoEl.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <polyline points="12 6 12 12 16 14"></polyline>
        </svg>
        <span>Sessão será bloqueada por inatividade em <strong>${segundosRestantes}s</strong>. Mova o mouse para continuar.</span>
      `;
    };

    atualizarTexto();
    clearInterval(timerContagem);
    timerContagem = setInterval(() => {
      segundosRestantes -= 1;
      if (segundosRestantes <= 0) {
        _ocultarAvisoPrevio();
      } else {
        atualizarTexto();
      }
    }, 1000);
  }
  function _criarOverlayBloqueio() {
    if (overlayEl) return overlayEl;
    _injetarEstilos();

    const usuario = _obterDadosUsuarioAtual();
    const subtitulo = [usuario.nome, usuario.perfil].filter(Boolean).join(' • ');

    overlayEl = document.createElement('div');
    overlayEl.id = 'nexus-idle-overlay';
    overlayEl.className = 'nexus-idle-overlay';
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');

    overlayEl.innerHTML = `
      <div class="nexus-idle-card" id="nexus-idle-card">
        <div class="nexus-idle-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
          </svg>
        </div>
        <h3 class="nexus-idle-title">Sessão Bloqueada por Inatividade</h3>
        <p class="nexus-idle-user">${_escapeHTML(subtitulo)}</p>
        <form id="nexus-idle-form" autocomplete="off">
          <input
            type="password"
            id="nexus-idle-senha"
            class="nexus-idle-input"
            placeholder="Digite sua senha ou PIN para destravar"
            required
          />
          <div id="nexus-idle-erro" class="nexus-idle-erro"></div>
          <div class="nexus-idle-actions">
            <button type="submit" id="nexus-idle-btn-desbloquear" class="erp-btn primary" style="width:100%; justify-content:center;">
              Desbloquear Tela
            </button>
            <button type="button" id="nexus-idle-btn-sair" class="erp-btn ghost sm" style="width:100%; justify-content:center;">
              Trocar de usuário / Sair
            </button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(overlayEl);

    const form = overlayEl.querySelector('#nexus-idle-form');
    const inputSenha = overlayEl.querySelector('#nexus-idle-senha');
    const erroEl = overlayEl.querySelector('#nexus-idle-erro');
    const cardEl = overlayEl.querySelector('#nexus-idle-card');
    const btnDesbloquear = overlayEl.querySelector('#nexus-idle-btn-desbloquear');
    const btnSair = overlayEl.querySelector('#nexus-idle-btn-sair');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const valorDigitado = inputSenha.value.trim();
      if (!valorDigitado) return;

      erroEl.textContent = '';
      btnDesbloquear.disabled = true;
      btnDesbloquear.textContent = 'Verificando...';

      try {
        let autorizado = false;
        if (typeof config.onValidarDesbloqueio === 'function') {
          autorizado = await config.onValidarDesbloqueio(valorDigitado, _obterDadosUsuarioAtual());
        } else {
          autorizado = valorDigitado.length >= 4;
        }

        if (autorizado) {
          desbloquear();
          inputSenha.value = '';
        } else {
          erroEl.textContent = 'Senha ou PIN incorreto. Tente novamente.';
          cardEl.classList.remove('nexus-idle-shake');
          void cardEl.offsetWidth;
          cardEl.classList.add('nexus-idle-shake');
          inputSenha.select();
        }
      } catch (err) {
        erroEl.textContent = 'Falha ao validar credencial. Verifique sua conexão.';
      } finally {
        btnDesbloquear.disabled = false;
        btnDesbloquear.textContent = 'Desbloquear Tela';
      }
    });

    btnSair.addEventListener('click', () => {
      sessionStorage.removeItem(STORAGE_KEY_BLOQUEIO);
      if (typeof config.onEncerrarSessao === 'function') {
        config.onEncerrarSessao();
      } else {
        window.location.reload();
      }
    });

    return overlayEl;
  }
  function bloquear() {
    if (bloqueado) return;
    bloqueado = true;
    _ocultarAvisoPrevio();
    clearTimeout(timerInatividade);
    clearTimeout(timerAviso);

    sessionStorage.setItem(STORAGE_KEY_BLOQUEIO, '1');
    const el = _criarOverlayBloqueio();
    requestAnimationFrame(() => {
      el.classList.add('visivel');
      el.querySelector('#nexus-idle-senha')?.focus();
    });
  }

  function desbloquear() {
    bloqueado = false;
    sessionStorage.removeItem(STORAGE_KEY_BLOQUEIO);
    if (overlayEl) {
      overlayEl.classList.remove('visivel');
    }
    _reiniciarTimers();
  }

  function _reiniciarTimers() {
    if (!ativo || bloqueado) return;

    _ocultarAvisoPrevio();
    clearTimeout(timerInatividade);
    clearTimeout(timerAviso);

    const tempoTotal = Math.max(10000, Number(config.tempoInatividadeMs) || CONFIG_PADRAO.tempoInatividadeMs);
    const tempoAviso = Math.min(tempoTotal - 5000, Number(config.tempoAvisoAntesMs) || 0);

    if (tempoAviso > 0) {
      timerAviso = setTimeout(_exibirAvisoPrevio, tempoTotal - tempoAviso);
    }

    timerInatividade = setTimeout(bloquear, tempoTotal);
  }

  function _registrarAtividade() {
    if (bloqueado || !ativo) return;
    const agora = Date.now();
    if (agora - ultimoReset < 1000) return;
    ultimoReset = agora;
    _reiniciarTimers();
  }

  function init(opcoesUsuario = {}) {
    config = { ...CONFIG_PADRAO, ...opcoesUsuario };
    ativo = true;

    EVENTOS_ATIVIDADE.forEach((evt) => {
      window.addEventListener(evt, _registrarAtividade, { passive: true });
    });

    if (sessionStorage.getItem(STORAGE_KEY_BLOQUEIO) === '1') {
      bloquear();
    } else {
      _reiniciarTimers();
    }
  }

  function destruir() {
    ativo = false;
    clearTimeout(timerInatividade);
    clearTimeout(timerAviso);
    _ocultarAvisoPrevio();
    EVENTOS_ATIVIDADE.forEach((evt) => {
      window.removeEventListener(evt, _registrarAtividade);
    });
  }

  window.IdleSessionManager = {
    init,
    bloquear,
    desbloquear,
    destruir,
    isBloqueado: () => bloqueado
  };
})(window, document);
