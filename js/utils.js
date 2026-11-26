// Exemplo 1: Confirmar logout no login.js
async function fazerLogout() {
  const confirmou = await ModalAlert.confirmar(
    'Sair do Sistema',
    'Deseja realmente encerrar sua sessão?',
    'Sim, sair',
    'Cancelar'
  );

  if (!confirmou) return;

  // Continua com o logout...
}

// Exemplo 2: Confirmar exclusão de usuário no painel
async function deletarUsuario(login) {
  const confirmou = await ModalAlert.confirmar(
    'Excluir Usuário',
    `Tem certeza que deseja remover "${login}"? Essa ação não pode ser desfeita.`,
    'Excluir',
    'Manter'
  );

  if (!confirmou) return;

  // Chama apiPost({ acao: 'excluir_usuario', login })...
}
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Painel Administrativo</title>
  <script src="authGuard.js"></script>
  <script>
    // Opção A: Permite qualquer usuário logado e ativo
    const usuarioAtual = AuthGuard.proteger();

    // Opção B: Permite apenas 'admin' e 'editor'
    // const usuarioAtual = AuthGuard.proteger(['admin', 'editor']);
  </script>
</head>
<body>

  <header>
    <span>Olá, <strong id="nome-usuario"></strong></span>
    <!-- Este botão só aparece se o nível for 'admin' -->
    <button data-nivel="admin" onclick="excluirTudo()">Configurações Avançadas</button>
    <button onclick="AuthGuard.sair()">Sair</button>
  </header>

  <script>
    if (usuarioAtual) {
      document.getElementById('nome-usuario').textContent = usuarioAtual.nome;
      AuthGuard.aplicarPermissoesVisuais();
    }
  </script>
</body>
</html>
