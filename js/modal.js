const ModalAlert = (() => {
  let backdrop = null;

  function garantirEstrutura() {
    if (backdrop) return;

    backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true">
        <div class="modal-icone" id="modal-icone"></div>
        <h3 class="modal-titulo" id="modal-titulo"></h3>
        <p class="modal-mensagem" id="modal-mensagem"></p>
        <div class="modal-acoes" id="modal-acoes"></div>
      </div>
    `;
    document.body.appendChild(backdrop);
  }

  function exibir({
    tipo = 'sucesso',
    titulo = '',
    mensagem = '',
    textoConfirmar = 'OK',
    textoCancelar = 'Cancelar',
    modoConfirmacao = false,
    autoFecharMs = 0
  }) {
    garantirEstrutura();

    const iconeEl = backdrop.querySelector('#modal-icone');
    const tituloEl = backdrop.querySelector('#modal-titulo');
    const msgEl = backdrop.querySelector('#modal-mensagem');
    const acoesEl = backdrop.querySelector('#modal-acoes');

    const icones = {
      sucesso: '✓',
      erro: '✕',
      aviso: '!'
    };

    iconeEl.className = `modal-icone ${tipo}`;
    iconeEl.textContent = icones[tipo] || '✓';

    tituloEl.textContent = titulo;
    msgEl.textContent = mensagem;

    // Monta os botões dinamicamente
    acoesEl.innerHTML = '';

    let btnCancelar = null;
    if (modoConfirmacao) {
      btnCancelar = document.createElement('button');
      btnCancelar.type = 'button';
      btnCancelar.className = 'modal-btn cancelar';
      btnCancelar.textContent = textoCancelar;
      acoesEl.appendChild(btnCancelar);
    }

    const btnConfirmar = document.createElement('button');
    btnConfirmar.type = 'button';
    btnConfirmar.className = `modal-btn ${tipo}`;
    btnConfirmar.textContent = textoConfirmar;
    acoesEl.appendChild(btnConfirmar);

	// Dentro da função exibir() no modal.js, logo antes de backdrop.classList.add('aberto'):
    iconeEl.style.animation = 'none';
    iconeEl.offsetHeight; // Força o navegador a reiniciar a animação
    iconeEl.style.animation = '';

    backdrop.classList.add('aberto');


    backdrop.classList.add('aberto');
    btnConfirmar.focus();

    return new Promise((resolve) => {
      let timer = null;

      const fechar = (resultado) => {
        if (timer) clearTimeout(timer);
        backdrop.classList.remove('aberto');
        btnConfirmar.removeEventListener('click', onConfirmar);
        if (btnCancelar) btnCancelar.removeEventListener('click', onCancelar);
        backdrop.removeEventListener('click', onBackdropClick);
        document.removeEventListener('keydown', onKeyDown);
        resolve(resultado);
      };

      const onConfirmar = () => fechar(true);
      const onCancelar = () => fechar(false);
      const onBackdropClick = (e) => {
        if (e.target === backdrop) fechar(false);
      };
      const onKeyDown = (e) => {
        if (e.key === 'Escape') fechar(false);
      };

      btnConfirmar.addEventListener('click', onConfirmar);
      if (btnCancelar) btnCancelar.addEventListener('click', onCancelar);
      backdrop.addEventListener('click', onBackdropClick);
      document.addEventListener('keydown', onKeyDown);

      if (autoFecharMs > 0 && !modoConfirmacao) {
        timer = setTimeout(() => fechar(true), autoFecharMs);
      }
    });
  }

  return {
    sucesso(titulo, mensagem, autoFecharMs = 0) {
      return exibir({ tipo: 'sucesso', titulo, mensagem, autoFecharMs });
    },

    erro(titulo, mensagem) {
      return exibir({ tipo: 'erro', titulo, mensagem });
    },

    confirmar(titulo, mensagem, textoConfirmar = 'Confirmar', textoCancelar = 'Cancelar') {
      return exibir({
        tipo: 'aviso',
        titulo,
        mensagem,
        textoConfirmar,
        textoCancelar,
        modoConfirmacao: true
      });
    }
  };
})();
