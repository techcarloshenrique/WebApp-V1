// js/PerfilManager.js
window.PerfilManager = window.PerfilManager || (() => {
  const MODAL_ID = 'modal-perfil';
  const MODAL_ARQUIVO = '../pages/modals/modal-perfil.html';

  function obterUsuarioAtual() {
    if (window.USUARIO_ATUAL && window.USUARIO_ATUAL.login) return window.USUARIO_ATUAL;
    try {
      const raw = sessionStorage.getItem('erp_usuario') || localStorage.getItem('erp_usuario');
      if (raw) {
        window.USUARIO_ATUAL = JSON.parse(raw);
        return window.USUARIO_ATUAL;
      }
    } catch (_) {}
    return null;
  }

  function atualizarBadgeTopo() {
    const user = obterUsuarioAtual();
    const badgeEl = document.getElementById('nexus-top-pin-pill');
    if (!badgeEl || !user) return;

    const temPin = Boolean(user.possui_pin);
    badgeEl.innerHTML = temPin
      ? '<span style="display:inline-flex;align-items:center;gap:5px;padding:5px 11px;border-radius:99px;font-size:12px;font-weight:600;background:rgba(22,163,74,0.12);color:#15803d;border:1px solid rgba(22,163,74,0.28);cursor:pointer;white-space:nowrap;" title="Clique para gerenciar seu PIN e senha">🔒 PIN Ativo</span>'
      : '<span style="display:inline-flex;align-items:center;gap:5px;padding:5px 11px;border-radius:99px;font-size:12px;font-weight:600;background:rgba(217,119,6,0.12);color:#b45309;border:1px solid rgba(217,119,6,0.3);cursor:pointer;white-space:nowrap;" title="Clique para cadastrar seu PIN de autorização">⚠️ Definir PIN</span>';
  }

  function injetarNoCabecalho() {
    const user = obterUsuarioAtual();
    if (!user || document.getElementById('nexus-top-pin-pill')) return;

    const btnWrap = document.createElement('div');
    btnWrap.id = 'nexus-top-pin-pill';
    btnWrap.style.cssText = 'display:inline-flex;align-items:center;flex-shrink:0;';
    btnWrap.onclick = () => abrir();

    const alvoPin = document.querySelector('.pin');
    if (alvoPin) {
      alvoPin.appendChild(btnWrap);
    } else {
      btnWrap.style.cssText = 'position:fixed;bottom:16px;right:16px;z-index:900;';
      document.body.appendChild(btnWrap);
    }

    atualizarBadgeTopo();
  }

  async function abrir() {
    const user = obterUsuarioAtual();
    if (!user) return;

    await window.ModalManager.abrir({
      id: MODAL_ID,
      arquivo: MODAL_ARQUIVO,
      dados: { foto: user.foto || '', senha_atual: '', nova_senha: '', novo_pin: '' },
      onOpen: (modalEl) => {
        const nomeEl = modalEl.querySelector('#perfil-modal-nome');
        const cargoEl = modalEl.querySelector('#perfil-modal-cargo');
        const pinBadgeEl = modalEl.querySelector('#perfil-modal-pin-badge');

        if (nomeEl) nomeEl.textContent = user.nome || user.login;
        if (cargoEl) cargoEl.textContent = `Login: ${user.login}${user.cargo ? ' · ' + user.cargo : ''}`;
        if (pinBadgeEl) {
          pinBadgeEl.innerHTML = user.possui_pin
            ? '<span class="erp-badge ativo">🔒 PIN Configurado</span>'
            : '<span class="erp-badge" style="background:#fef3c7;color:#b45309;">⚠️ PIN Pendente</span>';
        }
      },
      onSubmit: async (dadosForm) => {
        const novoPin = String(dadosForm.novo_pin || '').replace(/\D/g, '');
        if (novoPin && (novoPin.length < 4 || novoPin.length > 6)) {
          if (typeof Toast !== 'undefined') Toast.aviso('PIN inválido', 'O PIN deve conter entre 4 e 6 dígitos.');
          return;
        }
        if ((dadosForm.nova_senha || novoPin) && !dadosForm.senha_atual) {
          if (typeof Toast !== 'undefined') Toast.aviso('Senha obrigatória', 'Informe sua senha atual para confirmar a alteração.');
          return;
        }

        window.ModalManager.fechar(MODAL_ID);
        if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Atualizando perfil...');

        try {
          const resp = await window.erpApiPost({
            acao: 'atualizar_meu_perfil',
            foto: String(dadosForm.foto || '').trim(),
            senha_atual: String(dadosForm.senha_atual || '').trim(),
            nova_senha: String(dadosForm.nova_senha || '').trim(),
            novo_pin: novoPin
          });
          if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

          if (!resp || !resp.success) {
            if (typeof Toast !== 'undefined') Toast.erro('Não foi possível atualizar', resp?.error || 'Verifique sua senha atual.');
            return;
          }

          const atualizado = {
            ...user,
            foto: resp.foto !== undefined ? resp.foto : user.foto,
            possui_pin: resp.possui_pin !== undefined ? resp.possui_pin : user.possui_pin
          };
          window.USUARIO_ATUAL = atualizado;
          try {
            if (sessionStorage.getItem('erp_usuario')) sessionStorage.setItem('erp_usuario', JSON.stringify(atualizado));
            if (localStorage.getItem('erp_usuario')) localStorage.setItem('erp_usuario', JSON.stringify(atualizado));
          } catch (_) {}

          atualizarBadgeTopo();
          if (typeof Toast !== 'undefined') Toast.sucesso('Perfil atualizado!', resp.message || 'Suas credenciais foram salvas.');
        } catch (err) {
          if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
          if (typeof Toast !== 'undefined') Toast.erro('Erro de conexão', 'Falha ao atualizar o perfil.');
        }
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injetarNoCabecalho);
  } else {
    setTimeout(injetarNoCabecalho, 300);
  }

  return { abrir, atualizarBadgeTopo, injetarNoCabecalho };
})();
