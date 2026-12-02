const ValidacaoPage = (() => {
  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function init() {
    const inputCod = document.getElementById('validacao-input-codigo');
    const btnConsultar = document.getElementById('validacao-btn-consultar');

    if (btnConsultar) {
      btnConsultar.onclick = () => consultar();
    }

    if (inputCod) {
      inputCod.onkeypress = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          consultar();
        }
      };
    }

    // Verifica se o código veio na URL via QR Code (ex: #validar?cod=NX-8F92A1B4)
    const hashParts = window.location.hash.split('?');
    if (hashParts.length > 1) {
      const params = new URLSearchParams(hashParts[1]);
      const codUrl = params.get('cod');
      if (codUrl && inputCod) {
        inputCod.value = codUrl.trim().toUpperCase();
        consultar();
      }
    }
  }

  async function consultar() {
    const inputCod = document.getElementById('validacao-input-codigo');
    const resultadoBox = document.getElementById('validacao-resultado-box');
    if (!inputCod || !resultadoBox) return;

    const codigo = inputCod.value.trim().toUpperCase();
    if (!codigo) {
      if (typeof Toast !== 'undefined') {
        Toast.aviso('Atenção', 'Informe o código autenticador do documento.');
      } else {
        await ModalAlert.aviso('Atenção', 'Informe o código autenticador do documento.');
      }
      inputCod.focus();
      return;
    }

    if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.mostrar('Verificando autenticidade...');
    resultadoBox.style.display = 'none';

    try {
      const res = await erpApiGet({
        recurso: 'validar_documento',
        codigo: codigo
      });

      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      resultadoBox.style.display = 'block';

      if (!res.success || !res.encontrado) {
        resultadoBox.innerHTML = `
          <div class="erp-card" style="border-left: 4px solid var(--erp-danger, #dc2626); background: #fef2f2; padding: 16px;">
            <div style="display:flex; align-items:center; gap:10px; margin-bottom:8px;">
              <span class="erp-badge inativo" style="background:#dc2626; color:#fff;">INVÁLIDO / NÃO ENCONTRADO</span>
            </div>
            <p style="margin:0; color:#7f1d1d; font-size:14px;">
              Não foi possível localizar nenhum documento ativo com o código <strong>${escapeHTML(codigo)}</strong>. 
              Verifique se os caracteres foram digitados corretamente.
            </p>
          </div>
        `;
        return;
      }

      const doc = res.data;
      const isValido = String(doc.status).toUpperCase() === 'VÁLIDO';

      if (!isValido) {
        resultadoBox.innerHTML = `
          <div class="erp-card" style="border-left: 4px solid #d97706; background: #fffbeb; padding: 16px;">
            <span class="erp-badge" style="background:#d97706; color:#fff;">DOCUMENTO REVOGADO</span>
            <p style="margin:8px 0 0; color:#78350f; font-size:14px;">
              O documento referente ao código <strong>${escapeHTML(doc.codigo)}</strong> foi revogado pela instituição e não possui mais validade.
            </p>
          </div>
        `;
        return;
      }

      resultadoBox.innerHTML = `
        <div class="erp-card" style="border-left: 4px solid var(--erp-success, #16a34a); background: #f0fdf4; padding: 18px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
            <span class="erp-badge ativo" style="background:#16a34a; color:#fff; font-size:12px;">✔ DOCUMENTO AUTÊNTICO</span>
            <span style="font-size:12px; color:#166534;">Código: <strong>${escapeHTML(doc.codigo)}</strong></span>
          </div>
          
          <table class="erp-table" style="background:#fff; border-radius:6px; overflow:hidden;">
            <tbody>
              <tr>
                <th style="width:180px; text-align:left;">Tipo de Documento</th>
                <td><strong>${escapeHTML(doc.tipo_documento)}</strong></td>
              </tr>
              <tr>
                <th style="text-align:left;">Titular / Referência</th>
                <td>${escapeHTML(doc.titular)}</td>
              </tr>
              ${doc.matricula ? `
              <tr>
                <th style="text-align:left;">Matrícula</th>
                <td>${escapeHTML(doc.matricula)}</td>
              </tr>` : ''}
              <tr>
                <th style="text-align:left;">Data e Hora de Emissão</th>
                <td>${escapeHTML(doc.data_emissao)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      await ModalAlert.erro('Erro de Conexão', err.message || 'Falha ao consultar o servidor.');
    }
  }

  function limpar() {
    const inputCod = document.getElementById('validacao-input-codigo');
    const resultadoBox = document.getElementById('validacao-resultado-box');
    if (inputCod) {
      inputCod.value = '';
      inputCod.focus();
    }
    if (resultadoBox) {
      resultadoBox.style.display = 'none';
      resultadoBox.innerHTML = '';
    }
  }

  return {
    init,
    consultar,
    limpar
  };
})();
