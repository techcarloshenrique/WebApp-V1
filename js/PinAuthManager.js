window.PinAuthManager = window.PinAuthManager || (() => {
  let estilosInjetados = false;

  function injetarEstilos() {
    if (estilosInjetados || document.getElementById('nexus-pin-auth-styles')) return;
    estilosInjetados = true;

    const style = document.createElement('style');
    style.id = 'nexus-pin-auth-styles';
    style.textContent = `
      @keyframes nexusPinShake {
        0%, 100% { transform: translateX(0); }
        20%, 60% { transform: translateX(-6px); }
        40%, 80% { transform: translateX(6px); }
      }
      .nexus-pin-overlay {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.62);
        backdrop-filter: blur(5px);
        -webkit-backdrop-filter: blur(5px);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 9999;
        padding: 1rem;
        opacity: 0;
        transition: opacity 0.22s ease;
      }
      .nexus-pin-overlay.show { opacity: 1; }
      .nexus-pin-box {
        background: var(--erp-surface, #ffffff);
        color: var(--erp-text, #1e293b);
        border: 1px solid var(--erp-border, #e2e8f0);
        border-radius: 16px;
        width: 100%;
        max-width: 410px;
        padding: 1.65rem;
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.32);
        transform: scale(0.93) translateY(12px);
        opacity: 0;
        transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.22s ease;
      }
      .nexus-pin-overlay.show .nexus-pin-box {
        transform: scale(1) translateY(0);
        opacity: 1;
      }
      .nexus-pin-box.is-shaking {
        animation: nexusPinShake 0.36s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
      }
      .nexus-pin-header {
        display: flex;
        align-items: flex-start;
        gap: 0.95rem;
        margin-bottom: 1.25rem;
      }
      .nexus-pin-icon {
        width: 46px;
        height: 46px;
        min-width: 46px;
        border-radius: 12px;
        background: rgba(37, 99, 235, 0.12);
        border: 1px solid rgba(37, 99, 235, 0.25);
        color: var(--erp-primary, #2563eb);
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .nexus-pin-title {
        margin: 0 0 0.3rem;
        font-size: 1.08rem;
        font-weight: 700;
        line-height: 1.3;
      }
      .nexus-pin-subtitle {
        margin: 0;
        font-size: 0.875rem;
        color: var(--erp-muted, #64748b);
        line-height: 1.45;
      }
      .nexus-pin-field-wrap {
        position: relative;
        margin-bottom: 0.5rem;
      }
      .nexus-pin-input {
        width: 100%;
        box-sizing: border-box;
        height: 52px;
        padding: 0 2.8rem;
        border-radius: 12px;
        border: 1.5px solid var(--erp-border, #cbd5e1);
        background: var(--erp-control-bg, #f8fafc);
        color: var(--erp-text, #0f172a);
        text-align: center;
        font-size: 1.5rem;
        font-weight: 700;
        letter-spacing: 0.55rem;
        transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
      }
      .nexus-pin-input:focus {
        outline: none;
        background: var(--erp-surface, #ffffff);
        border-color: var(--erp-primary, #2563eb);
        box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.16);
      }
      .nexus-pin-input.has-error {
        border-color: #dc2626;
        box-shadow: 0 0 0 4px rgba(220, 38, 38, 0.14);
      }
      .nexus-pin-toggle {
        position: absolute;
        right: 12px;
        top: 50%;
        transform: translateY(-50%);
        background: transparent;
        border: none;
        color: var(--erp-muted, #64748b);
        cursor: pointer;
        padding: 4px;
        display: inline-flex;
        align-items: center;
      }
      .nexus-pin-hint {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 0.76rem;
        color: var(--erp-muted, #64748b);
        margin-bottom: 1.35rem;
        min-height: 18px;
      }
      .nexus-pin-error {
        color: #dc2626;
        font-weight: 600;
      }
      .nexus-pin-actions {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        gap: 0.65rem;
        padding-top: 1rem;
        border-top: 1px solid var(--erp-border, #e2e8f0);
      }
      .nexus-pin-btn {
        height: 40px;
        min-width: 104px;
        padding: 0 1.15rem;
        border-radius: 10px;
        font-size: 0.88rem;
        font-weight: 600;
        font-family: inherit;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.45rem;
        transition: transform 0.12s ease, filter 0.15s ease, background-color 0.15s ease;
      }
      .nexus-pin-btn:active { transform: scale(0.97); }
      .nexus-pin-btn:disabled { opacity: 0.65; cursor: not-allowed; }
      .nexus-pin-btn--cancel {
        background: var(--erp-control-bg, #f1f5f9);
        color: var(--erp-text, #1e293b);
        border: 1px solid var(--erp-border, #e2e8f0);
      }
      .nexus-pin-btn--cancel:hover { background: var(--erp-control-hover, #e2e8f0); }
      .nexus-pin-btn--confirm {
        background: var(--erp-primary, #2563eb);
        color: #ffffff;
        border: none;
        box-shadow: 0 2px 8px rgba(37, 99, 235, 0.28);
      }
      .nexus-pin-btn--confirm:hover:not(:disabled) { filter: brightness(1.07); }
    `;
    document.head.appendChild(style);
  }

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  async function solicitarAutorizacao({
    titulo = 'Autorização Necessária',
    mensagem = 'Digite seu PIN de 4 a 6 dígitos para autorizar esta operação.',
    exigirPerfil = null,
    contexto = ''
  } = {}) {
    injetarEstilos();

    return new Promise((resolve) => {
      const overlay = document.createElement('div');
      overlay.className = 'nexus-pin-overlay';

      overlay.innerHTML = `
        <div class="nexus-pin-box" role="dialog" aria-modal="true">
          <div class="nexus-pin-header">
            <div class="nexus-pin-icon" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
              </svg>
            </div>
            <div>
              <h3 class="nexus-pin-title">${escapeHTML(titulo)}</h3>
              <p class="nexus-pin-subtitle">${escapeHTML(mensagem)}</p>
            </div>
          </div>

          <div class="nexus-pin-field-wrap">
            <input type="password" id="nexus-pin-input" class="nexus-pin-input"
              inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="••••••" />
            <button type="button" class="nexus-pin-toggle" id="nexus-pin-eye" title="Mostrar ou ocultar PIN" aria-label="Mostrar PIN">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                <circle cx="12" cy="12" r="3"></circle>
              </svg>
            </button>
          </div>

          <div class="nexus-pin-hint">
            <span class="nexus-pin-error" id="nexus-pin-erro"></span>
            <span>Enter para confirmar · Esc para sair</span>
          </div>

          <div class="nexus-pin-actions">
            <button type="button" class="nexus-pin-btn nexus-pin-btn--cancel" id="nexus-pin-cancel">Cancelar</button>
            <button type="button" class="nexus-pin-btn nexus-pin-btn--confirm" id="nexus-pin-confirm">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
              <span>Autorizar</span>
            </button>
          </div>
        </div>
      `;

      document.body.appendChild(overlay);
      const box = overlay.querySelector('.nexus-pin-box');
      const input = overlay.querySelector('#nexus-pin-input');
      const erroEl = overlay.querySelector('#nexus-pin-erro');
      const btnConfirm = overlay.querySelector('#nexus-pin-confirm');
      const btnEye = overlay.querySelector('#nexus-pin-eye');

      let encerrado = false;
      const fechar = (res) => {
        if (encerrado) return;
        encerrado = true;
        document.removeEventListener('keydown', onEsc);
        overlay.classList.remove('show');
        setTimeout(() => overlay.remove(), 220);
        resolve(res);
      };

      const onEsc = (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          fechar({ autorizado: false });
        }
      };
      document.addEventListener('keydown', onEsc);

      const dispararErroVisual = (msg) => {
        erroEl.textContent = msg;
        input.classList.add('has-error');
        box.classList.remove('is-shaking');
        void box.offsetWidth;
        box.classList.add('is-shaking');
      };

      btnEye.onclick = () => {
        const oculto = input.type === 'password';
        input.type = oculto ? 'text' : 'password';
        input.focus();
      };

      input.addEventListener('input', () => {
        input.value = input.value.replace(/\D/g, '').slice(0, 6);
        if (erroEl.textContent) {
          erroEl.textContent = '';
          input.classList.remove('has-error');
        }
      });

      overlay.querySelector('#nexus-pin-cancel').onclick = () => fechar({ autorizado: false });
      overlay.addEventListener('mousedown', (e) => {
        if (e.target === overlay) fechar({ autorizado: false });
      });

      const validar = async () => {
        const pin = input.value.trim();
        if (pin.length < 4) {
          dispararErroVisual('Informe de 4 a 6 dígitos.');
          input.focus();
          return;
        }

        btnConfirm.disabled = true;
        btnConfirm.querySelector('span').textContent = 'Validando...';

        try {
          const res = await erpApiPost({
            acao: 'validar_pin_usuario',
            pin,
            login: window.USUARIO_ATUAL?.login || '',
            exigirPerfil,
            contexto: contexto || titulo
          });

          if (res && res.success) {
            fechar({ autorizado: true, autorizador: res.data || window.USUARIO_ATUAL });
          } else {
            dispararErroVisual(res?.error || 'PIN inválido ou sem permissão.');
            btnConfirm.disabled = false;
            btnConfirm.querySelector('span').textContent = 'Autorizar';
            input.value = '';
            input.focus();
          }
        } catch (e) {
          dispararErroVisual('Falha de conexão ao validar PIN.');
          btnConfirm.disabled = false;
          btnConfirm.querySelector('span').textContent = 'Autorizar';
        }
      };

      btnConfirm.onclick = validar;
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          validar();
        }
      });

      requestAnimationFrame(() => {
        overlay.classList.add('show');
        input.focus();
      });
    });
  }

  return { solicitarAutorizacao };
})();
