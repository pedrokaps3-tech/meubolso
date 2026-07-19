const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// Decodifica base64 preservando cada byte original como um char code (0-255).
// Isso já É o texto correto se o arquivo for Latin-1/ISO-8859-1 (que mapeia
// byte -> code point diretamente), e serve de base pra depois reinterpretar
// como UTF-8 se for o caso (ver reinterpretAsUtf8 abaixo).
export function decodeBase64AsLatin1(base64: string): string {
  const clean = base64.replace(/[^A-Za-z0-9+/]/g, '');
  let output = '';
  let buffer = 0;
  let bitsCollected = 0;

  for (let i = 0; i < clean.length; i++) {
    const charIndex = BASE64_CHARS.indexOf(clean[i]);
    if (charIndex === -1) continue;
    buffer = (buffer << 6) | charIndex;
    bitsCollected += 6;
    if (bitsCollected >= 8) {
      bitsCollected -= 8;
      const byte = (buffer >> bitsCollected) & 0xff;
      output += String.fromCharCode(byte);
    }
  }

  return output;
}

// Reinterpreta uma string decodificada como Latin-1 (1 char = 1 byte original)
// como se aqueles bytes fossem UTF-8. Não depende de TextDecoder (que pode não
// existir no Hermes) - escape/decodeURIComponent são globais universais em JS.
export function reinterpretAsUtf8(latin1Text: string): string {
  return decodeURIComponent(escape(latin1Text));
}

function declaresUtf8(header: string): boolean {
  return /ENCODING:\s*UTF-8/i.test(header) || /CHARSET:\s*UTF-8/i.test(header);
}

// OFX do Itaú costuma vir em ISO-8859-1/Latin-1 (às vezes SGML). Alguns bancos
// declaram UTF-8 no cabeçalho do arquivo - nesse caso, reinterpretamos os mesmos
// bytes como UTF-8.
export function decodeOfxBase64(base64: string): string {
  const latin1Text = decodeBase64AsLatin1(base64);
  const headerEndIndex = latin1Text.search(/<OFX>/i);
  const header = headerEndIndex >= 0 ? latin1Text.slice(0, headerEndIndex) : latin1Text.slice(0, 500);

  if (declaresUtf8(header)) {
    try {
      return reinterpretAsUtf8(latin1Text);
    } catch {
      return latin1Text;
    }
  }

  return latin1Text;
}
