// ================= CONFIGURAÇÃO DA API =================
const API_URL = 'https://script.google.com/macros/s/AKfycbyqqiykRkfiC_azhCRJOSsMeMlwrg-b_K4uU4jMk6uHo9CkVQrrv8KRETt9FCOh6YqsTA/exec';
const REDIRECT_URL = 'pages/painel.html'; // Página de destino após o login
const STORAGE_KEY = 'usuario_logado';
const TEMPO_EXPIRACAO_MINUTOS = 120; // Deve ser o mesmo valor do authGuard.js
// =======================================================

const LoadingOverlay = {
  mostrar(texto = 'Validando acesso...') {
    const overlay = document.getElementById('loading-overlay');
    const label = document.getElementById('loading-texto');
    if (label) label.textContent = texto;
    if (overlay) overlay.classList.add('ativo');
  },
  ocultar() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) overlay.classList.remove('ativo');
  }
};

async function apiPost(payload = {}) {
  const res = await fetch(API_URL, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  return res.json();
}

/*function mostrarSessao(usuario) {
  document.getElementById('box-login').style.display = 'none';
  document.getElementById('box-perfil').style.display = 'block';

  document.getElementById('user-nome').textContent = usuario.nome;
  document.getElementById('user-nivel').textContent = `Nível: ${usuario.nivel_acesso}`;
  document.getElementById('user-foto').src =
    usuario.foto || `https://ui-avatars.com{encodeURIComponent(usuario.nome)}&background=2563eb&color=fff`;
}*/

async function fazerLogout() {
  const confirmou = await ModalAlert.confirmar(
    'Sair do Sistema',
    'Deseja realmente encerrar sua sessão?',
    'Sim, sair',
    'Cancelar'
  );

  if (!confirmou) return;

  const sessao = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
  if (sessao) {
    LoadingOverlay.mostrar('Encerrando sessão...');
    try {
      await apiPost({
        acao: 'logout',
        token: sessao.token || '',
        login: sessao.login
      });
    } catch (e) {
      // Ignora falha de rede ao deslogar
    } finally {
      LoadingOverlay.ocultar();
    }
  }

  localStorage.removeItem(STORAGE_KEY);
  document.getElementById('box-perfil').style.display = 'none';
  document.getElementById('box-login').style.display = 'block';
  document.getElementById('form-login').reset();
}

document.getElementById('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();

  const login = document.getElementById('login').value.trim();
  const senha = document.getElementById('senha').value;
  const btn = document.getElementById('btn-entrar');

  btn.disabled = true;
  LoadingOverlay.mostrar('Validando usuário e senha...');

  try {
    const res = await apiPost({
      acao: 'login',
      login,
      senha
    });

    LoadingOverlay.ocultar();

    if (res.success) {
      const sessao = {
        ...res.data,
        ultimoAcesso: Date.now()
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessao));

      /*LoadingOverlay.mostrar('Carregando conteúdo...');
      setTimeout(() => {
        LoadingOverlay.ocultar(); 
      }, 1000);
      await ModalAlert.sucesso(
        'Login Autorizado',
        res.message || `Bem-vindo, ${res.data.nome}!`,
        1800
      );*/

      if (REDIRECT_URL) {
        window.location.href = REDIRECT_URL;
      } else {
        mostrarSessao(sessao);
      }
    } else {
      await ModalAlert.erro(
        'Acesso Negado',
        res.error || 'Usuário ou senha inválidos.'
      );
    }
  } catch (err) {
    LoadingOverlay.ocultar();
    await ModalAlert.erro(
      'Erro de Conexão',
      'Não foi possível comunicar com o servidor. Tente novamente.'
    );
  } finally {
    btn.disabled = false;
  }
});

window.addEventListener('DOMContentLoaded', () => {
  try {
    const salvo = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!salvo || !salvo.ultimoAcesso || !salvo.token) return;

    const tempoPassado = Date.now() - salvo.ultimoAcesso;
    const limiteMs = TEMPO_EXPIRACAO_MINUTOS * 60 * 1000;

    if (tempoPassado > limiteMs) {
      localStorage.removeItem(STORAGE_KEY);
      return;
    }

    salvo.ultimoAcesso = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(salvo));

    if (REDIRECT_URL) {
      window.location.href = REDIRECT_URL;
    } else {
      mostrarSessao(salvo);
    }
  } catch (e) {
    localStorage.removeItem(STORAGE_KEY);
  }
});
