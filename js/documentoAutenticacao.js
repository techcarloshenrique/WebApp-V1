const DocumentoAutenticacao = (() => {
  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Gerador de QR Code vetorial 100% offline (sem dependência de rede ou APIs externas)
   */
  const QrSvgGenerator = (() => {
    const EXP = new Array(256);
    const LOG = new Array(256);
    for (let i = 0; i < 8; i++) EXP[i] = 1 << i;
    for (let i = 8; i < 256; i++) EXP[i] = EXP[i - 4] ^ EXP[i - 5] ^ EXP[i - 6] ^ EXP[i - 8];
    for (let i = 0; i < 255; i++) LOG[EXP[i]] = i;

    const gexp = (n) => {
      while (n < 0) n += 255;
      while (n >= 256) n -= 255;
      return EXP[n];
    };
    const glog = (n) => LOG[n];

    const polyMul = (p1, p2) => {
      const res = new Array(p1.length + p2.length - 1).fill(0);
      for (let i = 0; i < p1.length; i++) {
        for (let j = 0; j < p2.length; j++) {
          res[i + j] ^= gexp(glog(p1[i]) + glog(p2[j]));
        }
      }
      return res;
    };

    const polyMod = (p1, p2) => {
      if (p1.length - p2.length < 0) return p1;
      const ratio = glog(p1[0]) - glog(p2[0]);
      const res = p1.slice();
      for (let i = 0; i < p2.length; i++) {
        res[i] ^= gexp(glog(p2[i]) + ratio);
      }
      while (res.length > 0 && res[0] === 0) res.shift();
      return polyMod(res, p2);
    };

    const getErrorCorrectPolynomial = (ecLen) => {
      let a = new Array(1);
      a[0] = 1;
      for (let i = 0; i < ecLen; i++) {
        const factor = new Array(2);
        factor[0] = 1;
        factor[1] = gexp(i);
        a = polyMul(a, factor);
      }
      return a;
    };

    // Tabela RS (Versões 1 a 10, Nível L)
    const RS_TABLE = new Array(11);
    RS_TABLE[0] = null;
    RS_TABLE[1] = new Array(3); RS_TABLE[1][0] = 1; RS_TABLE[1][1] = 26; RS_TABLE[1][2] = 19;
    RS_TABLE[2] = new Array(3); RS_TABLE[2][0] = 1; RS_TABLE[2][1] = 44; RS_TABLE[2][2] = 34;
    RS_TABLE[3] = new Array(3); RS_TABLE[3][0] = 1; RS_TABLE[3][1] = 70; RS_TABLE[3][2] = 55;
    RS_TABLE[4] = new Array(3); RS_TABLE[4][0] = 1; RS_TABLE[4][1] = 100; RS_TABLE[4][2] = 80;
    RS_TABLE[5] = new Array(3); RS_TABLE[5][0] = 1; RS_TABLE[5][1] = 134; RS_TABLE[5][2] = 108;
    RS_TABLE[6] = new Array(3); RS_TABLE[6][0] = 2; RS_TABLE[6][1] = 86; RS_TABLE[6][2] = 68;
    RS_TABLE[7] = new Array(3); RS_TABLE[7][0] = 2; RS_TABLE[7][1] = 98; RS_TABLE[7][2] = 78;
    RS_TABLE[8] = new Array(3); RS_TABLE[8][0] = 2; RS_TABLE[8][1] = 121; RS_TABLE[8][2] = 97;
    RS_TABLE[9] = new Array(3); RS_TABLE[9][0] = 2; RS_TABLE[9][1] = 146; RS_TABLE[9][2] = 116;
    RS_TABLE[10] = new Array(6);
    RS_TABLE[10][0] = 2; RS_TABLE[10][1] = 86; RS_TABLE[10][2] = 68;
    RS_TABLE[10][3] = 2; RS_TABLE[10][4] = 87; RS_TABLE[10][5] = 69;

    const PATTERN_POS = new Array(10);
    PATTERN_POS[0] = new Array(0);
    PATTERN_POS[1] = new Array(2); PATTERN_POS[1][0] = 6; PATTERN_POS[1][1] = 18;
    PATTERN_POS[2] = new Array(2); PATTERN_POS[2][0] = 6; PATTERN_POS[2][1] = 22;
    PATTERN_POS[3] = new Array(2); PATTERN_POS[3][0] = 6; PATTERN_POS[3][1] = 26;
    PATTERN_POS[4] = new Array(2); PATTERN_POS[4][0] = 6; PATTERN_POS[4][1] = 30;
    PATTERN_POS[5] = new Array(2); PATTERN_POS[5][0] = 6; PATTERN_POS[5][1] = 34;
    PATTERN_POS[6] = new Array(3); PATTERN_POS[6][0] = 6; PATTERN_POS[6][1] = 22; PATTERN_POS[6][2] = 38;
    PATTERN_POS[7] = new Array(3); PATTERN_POS[7][0] = 6; PATTERN_POS[7][1] = 24; PATTERN_POS[7][2] = 42;
    PATTERN_POS[8] = new Array(3); PATTERN_POS[8][0] = 6; PATTERN_POS[8][1] = 26; PATTERN_POS[8][2] = 46;
    PATTERN_POS[9] = new Array(3); PATTERN_POS[9][0] = 6; PATTERN_POS[9][1] = 28; PATTERN_POS[9][2] = 50;

    const getBCHDigit = (data) => {
      let d = 0;
      while (data !== 0) {
        d++;
        data >>>= 1;
      }
      return d;
    };

    const getBCHTypeInfo = (data) => {
      let d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(1335) >= 0) {
        d ^= 1335 << (getBCHDigit(d) - getBCHDigit(1335));
      }
      return ((data << 10) | d) ^ 21522;
    };
    function createMatrix(text) {
      const bytes = Array.from(new TextEncoder().encode(text));
      let typeNumber = 1;
      while (typeNumber <= 10) {
        const rs = RS_TABLE[typeNumber];
        let cap = 0;
        for (let i = 0; i < rs.length; i += 3) cap += rs[i] * rs[i + 2];
        const headerBits = typeNumber < 10 ? 12 : 20;
        if (bytes.length * 8 + headerBits <= cap * 8) break;
        typeNumber++;
      }
      if (typeNumber > 10) typeNumber = 10;

      const rs = RS_TABLE[typeNumber];
      const blocks = [];
      for (let i = 0; i < rs.length; i += 3) {
        for (let j = 0; j < rs[i]; j++) blocks.push({ total: rs[i + 1], data: rs[i + 2] });
      }

      const totalDataCount = blocks.reduce((acc, b) => acc + b.data, 0);
      const buffer = [];
      const putBits = (num, len) => {
        for (let i = 0; i < len; i++) buffer.push(((num >>> (len - i - 1)) & 1) === 1);
      };

      putBits(4, 4); // Byte mode
      putBits(bytes.length, typeNumber < 10 ? 8 : 16);
      bytes.forEach((b) => putBits(b, 8));
      if (buffer.length + 4 <= totalDataCount * 8) putBits(0, 4);
      while (buffer.length % 8 !== 0) buffer.push(false);

      const dataBytes = [];
      for (let i = 0; i < buffer.length; i += 8) {
        let val = 0;
        for (let j = 0; j < 8; j++) if (buffer[i + j]) val |= 128 >>> j;
        dataBytes.push(val);
      }

      let padToggle = true;
      while (dataBytes.length < totalDataCount) {
        dataBytes.push(padToggle ? 236 : 17);
        padToggle = !padToggle;
      }

      let offset = 0;
      const dcdata = [];
      const ecdata = [];
      blocks.forEach((b) => {
        const dc = dataBytes.slice(offset, offset + b.data);
        offset += b.data;
        const rsPoly = getErrorCorrectPolynomial(b.total - b.data);
        const rawPoly = dc.concat(new Array(rsPoly.length - 1).fill(0));
        const modPoly = polyMod(rawPoly, rsPoly);
        const ec = new Array(rsPoly.length - 1).fill(0);
        for (let i = 0; i < ec.length; i++) {
          const modIdx = i + modPoly.length - ec.length;
          ec[i] = modIdx >= 0 ? modPoly[modIdx] : 0;
        }
        dcdata.push(dc);
        ecdata.push(ec);
      });

      const finalData = [];
      const maxDc = Math.max(...dcdata.map((d) => d.length));
      const maxEc = Math.max(...ecdata.map((e) => e.length));
      for (let i = 0; i < maxDc; i++) dcdata.forEach((d) => { if (i < d.length) finalData.push(d[i]); });
      for (let i = 0; i < maxEc; i++) ecdata.forEach((e) => { if (i < e.length) finalData.push(e[i]); });

      const size = typeNumber * 4 + 17;
      const modules = Array.from({ length: size }, () => new Array(size).fill(null));

      const setupProbe = (row, col) => {
        for (let r = -1; r <= 7; r++) {
          if (row + r <= -1 || size <= row + r) continue;
          for (let c = -1; c <= 7; c++) {
            if (col + c <= -1 || size <= col + c) continue;
            modules[row + r][col + c] =
              (0 <= r && r <= 6 && (c === 0 || c === 6)) ||
              (0 <= c && c <= 6 && (r === 0 || r === 6)) ||
              (2 <= r && r <= 4 && 2 <= c && c <= 4);
          }
        }
      };

      setupProbe(0, 0);
      setupProbe(size - 7, 0);
      setupProbe(0, size - 7);

      const pos = PATTERN_POS[typeNumber - 1] || [];
      for (let i = 0; i < pos.length; i++) {
        for (let j = 0; j < pos.length; j++) {
          const r = pos[i], c = pos[j];
          if (modules[r][c] !== null) continue;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              modules[r + dr][c + dc] = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
            }
          }
        }
      }

      for (let i = 8; i < size - 8; i++) {
        if (modules[i][6] === null) modules[i][6] = i % 2 === 0;
        if (modules[6][i] === null) modules[6][i] = i % 2 === 0;
      }

      const bits = getBCHTypeInfo((1 << 3) | 0);
      for (let i = 0; i < 15; i++) {
        const mod = ((bits >> i) & 1) === 1;
        if (i < 6) modules[i][8] = mod;
        else if (i < 8) modules[i + 1][8] = mod;
        else modules[size - 15 + i][8] = mod;

        if (i < 8) modules[8][size - i - 1] = mod;
        else if (i < 9) modules[8][15 - i] = mod;
        else modules[8][15 - i - 1] = mod;
      }
      modules[size - 8][8] = true;

      let inc = -1, row = size - 1, bitIdx = 7, byteIdx = 0;
      for (let col = size - 1; col > 0; col -= 2) {
        if (col === 6) col--;
        while (true) {
          for (let c = 0; c < 2; c++) {
            if (modules[row][col - c] === null) {
              let dark = false;
              if (byteIdx < finalData.length) dark = ((finalData[byteIdx] >>> bitIdx) & 1) === 1;
              if ((row + (col - c)) % 2 === 0) dark = !dark;
              modules[row][col - c] = dark;
              bitIdx--;
              if (bitIdx === -1) {
                byteIdx++;
                bitIdx = 7;
              }
            }
          }
          row += inc;
          if (row < 0 || size <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }

      return modules;
    }

        function toHtmlTable(text) {
      const modules = createMatrix(text);
      const count = modules.length;
      const cellSize = 2; // 2px por módulo (~66px a 74px total)

      let rowsHtml = '';
      for (let r = 0; r < count; r++) {
        let cells = '';
        for (let c = 0; c < count; c++) {
          const bg = modules[r][c] ? '#0f172a' : '#ffffff';
          cells += `<td style="width:${cellSize}px; height:${cellSize}px; background:${bg}; padding:0; border:none;"></td>`;
        }
        rowsHtml += `<tr>${cells}</tr>`;
      }

      return `<table cellspacing="0" cellpadding="0" style="border-collapse:collapse; border:3px solid #ffffff; outline:1px solid #cbd5e1; background:#ffffff; margin:0; flex-shrink:0;"><tbody>${rowsHtml}</tbody></table>`;
    }

    return { toHtmlTable };
  })();

  /**
   * Registra o documento na planilha e retorna os dados + HTML do rodapé com QR Code em tabela HTML pura
   */
  async function gerarSelo({ tipoDocumento, titular, matricula = '', detalhes = '' }) {
    if (typeof LoadingOverlay !== 'undefined') {
      LoadingOverlay.mostrar('Gerando selo de autenticidade...');
    }

    try {
      const res = await erpApiPost({
        acao: 'registrar_validacao_documento',
        tipo_documento: tipoDocumento,
        titular: titular,
        matricula: matricula,
        detalhes: detalhes
      });

      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();

      if (!res || !res.success) {
        if (typeof ModalAlert !== 'undefined') {
          await ModalAlert.erro('Erro de Autenticação', res?.error || 'Não foi possível gerar o código autenticador.');
        }
        return null;
      }

      // Invalida o cache da tela de Documentos Emitidos para exibir a nova emissão imediatamente
      try {
        localStorage.removeItem('erp_docs_emitidos_cache');
        Object.keys(sessionStorage).forEach((chave) => {
          if (chave.startsWith('erp_docs_emitidos_srv_')) {
            sessionStorage.removeItem(chave);
          }
        });
      } catch (e) {
        // Silencioso caso o storage esteja bloqueado
      }

      const urlValidacao = `${window.location.origin}/public/validacao.html?cod=${encodeURIComponent(res.codigo)}`;
      const qrCodeTableHtml = QrSvgGenerator.toHtmlTable(urlValidacao);

      const htmlRodape = `
        <div class="erp-rodape-autenticacao" style="display:flex; align-items:center; gap:14px; border-top:1px solid #cbd5e1; padding-top:10px; font-family:'Segoe UI', Arial, sans-serif; font-size:10.5px; color:#334155; background:#fff;">
          <div style="flex-shrink:0;">
            ${qrCodeTableHtml}
          </div>
          <div style="line-height:1.4;">
            <strong style="font-size:11px; color:#0f172a; display:block; margin-bottom:2px;">DOCUMENTO EMITIDO ELETRONICAMENTE — NEXUS ERP</strong>
            <span>A autenticidade deste documento pode ser confirmada apontando a câmera para o QR Code ao lado ou acessando:</span><br>
            <span style="color:#0284c7; word-break:break-all;">${escapeHTML(window.location.origin)}/public/validacao.html</span><br>
            <span>Código Autenticador: <strong style="font-size:11.5px; background:#f1f5f9; padding:1px 6px; border-radius:4px; letter-spacing:0.5px; color:#0f172a; border:1px solid #e2e8f0;">${escapeHTML(res.codigo)}</strong> &bull; Emitido em: ${escapeHTML(res.dataEmissao)}</span>
          </div>
        </div>
      `;

      return {
        codigo: res.codigo,
        dataEmissao: res.dataEmissao,
        urlValidacao,
        htmlRodape
      };
    } catch (err) {
      if (typeof LoadingOverlay !== 'undefined') LoadingOverlay.ocultar();
      if (typeof ModalAlert !== 'undefined') {
        await ModalAlert.erro('Erro de Conexão', 'Falha ao registrar autenticidade do documento.');
      }
      return null;
    }
  }



  return {
    gerarSelo
  };
})();
