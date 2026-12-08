const PerfilPage = (() => {
  const STORAGE_KEY = 'usuario_logado';

  function calcularIniciais(nome) {
    const palavras = String(nome || 'US').trim().split(/\s+/);
    const primeira = (palavras.at(0) || 'U').slice(0, 1);
    const segunda = palavras.length > 1
      ? (palavras.at(-1) || '').slice(0, 1)
      : ((palavras.at(0) || '').slice(1, 2) || 'S');
    return (primeira + segunda).toUpperCase();
  }

  function aplicarAvatar(url, nome) {
    const initialsEl = document.getElementById('prf-initials');
    const imgEl = document.getElementById('prf-avatar');

    if (initialsEl) {
      initialsEl.textContent = calcularIniciais(nome);
    }

    if (!imgEl) return;
    imgEl.classList.remove('loaded');

    const fotoStr = String(url || '').trim();
    const temFotoValida = fotoStr.startsWith('http') || fotoStr.startsWith('data:image');

    if (temFotoValida) {
      imgEl.onload = () => imgEl.classList.add('loaded');
      imgEl.onerror = () => imgEl.classList.remove('loaded');
      imgEl.src = fotoStr;
    } else {
      imgEl.removeAttribute('src');
    }
  }

  function init() {
    carregarDados();
    configurarUpload();

    const form = document.getElementById('prf-form');
    if (form) {
      form.addEventListener('submit', salvarPerfil);
    }
  }

  function carregarDados() {
    const user = AuthGuard.obterUsuario() || USUARIO_ATUAL;
    if (!user) return;

    const fotoStr = String(user.foto || '').trim();
    const fotoValida = (fotoStr.startsWith('http') || fotoStr.startsWith('data:image'))
      ? fotoStr
      : '';

    aplicarAvatar(fotoValida, user.nome);

    document.getElementById('prf-nome-titulo').textContent = user.nome || '';
    document.getElementById('prf-nivel-badge').textContent = user.nivel_acesso || 'usuario';
    document.getElementById('prf-login-info').textContent = user.login || '';
    document.getElementById('prf-status-info').textContent = user.status || 'ativo';

    document.getElementById('prf-login').value = user.login || '';
    document.getElementById('prf-nome').value = user.nome || '';
    document.getElementById('prf-foto').value = fotoValida;
    document.getElementById('prf-senha').value = '';
    document.getElementById('prf-senha-confirm').value = '';
  }

  function configurarUpload() {
    const box = document.getElementById('prf-avatar-box');
    const fileInput = document.getElementById('prf-file-input');
    const inputFoto = document.getElementById('prf-foto');

    if (!box || !fileInput) return;

    box.onclick = () => fileInput.click();

    fileInput.onchange = (e) => {
      const arquivo = e.target.files?.item(0);
      if (!arquivo) return;

      const reader = new FileReader();
      reader.onload = (ev) => {
        const tempImg = new Image();
        tempImg.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 160;
          canvas.height = 160;
          const ctx = canvas.getContext('2d');

          const minSide = Math.min(tempImg.width, tempImg.height);
          const sx = (tempImg.width - minSide) / 2;
          const sy = (tempImg.height - minSide) / 2;

          ctx.drawImage(tempImg, sx, sy, minSide, minSide, 0, 0, 160, 160);
          const base64Comprimido = canvas.toDataURL('image/jpeg', 0.8);

          if (inputFoto) inputFoto.value = base64Comprimido;
          aplicarAvatar(base64Comprimido, document.getElementById('prf-nome')?.value);
        };
        tempImg.src = ev.target.result;
      };
      reader.readAsDataURL(arquivo);
      fileInput.value = '';
    };
  }

  function atualizarPreviewAvatar() {
    const url = String(document.getElementById('prf-foto')?.value || '').trim();
    const nome = String(document.getElementById('prf-nome')?.value || '').trim() || USUARIO_ATUAL.nome;
    aplicarAvatar(url, nome);
  }

  function removerFoto() {
    const inputFoto = document.getElementById('prf-foto');
    const nome = String(document.getElementById('prf-nome')?.value || '').trim() || USUARIO_ATUAL.nome;
    if (inputFoto) inputFoto.value = '';
    aplicarAvatar('', nome);
  }

  async function salvarPerfil(e) {
    e.preventDefault();

    const nome = document.getElementById('prf-nome').value.trim();
    const foto = document.getElementById('prf-foto').value.trim();
    const senha = document.getElementById('prf-senha').value;
    const senhaConfirm = document.getElementById('prf-senha-confirm').value;

    if (!nome) {
      await ModalAlert.erro('Campo Obrigatório', 'O nome completo não pode ficar vazio.');
      return;
    }

    if (senha && senha !== senhaConfirm) {
      await ModalAlert.erro('Senhas Diferentes', 'A nova senha e a confirmação não conferem.');
      return;
    }

    const payload = {
      acao: 'editar_usuario',
      login: USUARIO_ATUAL.login,
      nome,
      foto,
      ...(senha && { senha })
    };

    if (typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Salvando alterações do perfil...');
    }

    try {
      const res = await erpApiPost(payload);
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (res.success) {
        const sessaoAtual = AuthGuard.obterUsuario() || USUARIO_ATUAL;
        const sessaoAtualizada = {
          ...sessaoAtual,
          nome,
          foto,
          ultimoAcesso: Date.now()
        };

        localStorage.setItem(STORAGE_KEY, JSON.stringify(sessaoAtualizada));
        Object.assign(USUARIO_ATUAL, sessaoAtualizada);

        if (typeof preencherDadosUsuario === 'function') {
          preencherDadosUsuario();
        }

        carregarDados();
        await ModalAlert.sucesso('Perfil Atualizado!', 'Seus dados foram salvos com sucesso.', 1800);
      } else if (!res.authError) {
        await ModalAlert.erro('Erro ao Salvar', res.error || 'Não foi possível atualizar o perfil.');
      }
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      await ModalAlert.erro('Erro de Conexão', 'Falha ao comunicar com o servidor.');
    }
  }

  return {
    init,
    carregarDados,
    atualizarPreviewAvatar,
    removerFoto
  };
})();
