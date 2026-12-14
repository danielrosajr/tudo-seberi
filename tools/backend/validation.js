export const states =
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
export const limits = {
  nome: 150,
  municipio: 100,
  descricao: 1000,
  palavras_chave: 500,
  endereco: 250,
  site: 500,
  email: 254,
  nota: 1000,
};
export const clean = (v) =>
  String(v ?? '')
    .trim()
    .replace(/\s+/g, ' ');
const digits = (v) => v.replace(/\D/g, '');
export function validCnpj(value) {
  if (!/^[A-Z0-9]{12}\d{2}$/.test(value) || /^(\d)\1+$/.test(value)) return false;
  for (const size of [12, 13]) {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += (value.charCodeAt(i) - 48) * (2 + ((size - i - 1) % 8));
    const r = sum % 11;
    if (Number(value[size]) !== (r < 2 ? 0 : 11 - r)) return false;
  }
  return true;
}
const phone = (k) => ['telefone', 'whatsapp'].includes(k);
const national = (v) => (v.length > 11 && v.startsWith('55') ? v.slice(2) : v);
export function mask(k, v) {
  if (k === 'cnpj')
    return v
      .toUpperCase()
      .replace(/[.\/ -]/g, '')
      .replace(/^(.{2})(.+)$/, '$1.$2')
      .replace(/^(.{6})(.+)$/, '$1.$2')
      .replace(/^(.{10})(.+)$/, '$1/$2')
      .replace(/^(.{15})(.+)$/, '$1-$2');
  if (k === 'cep') return digits(v).replace(/^(\d{5})(.+)/, '$1-$2');
  if (!phone(k)) return v;
  if (v.startsWith('+') && !digits(v).startsWith('55')) return '+' + digits(v);
  const d = digits(v),
    country = d.startsWith('55') && (v.startsWith('+') || d.length > 11);
  const n = country ? d.slice(2) : d;
  return (
    (country ? '+55 ' : '') +
    (n.length > 2 ? '(' + n.slice(0, 2) + ') ' + n.slice(2).replace(/^(9\d{4}|[0-8]\d{3})(.+)/, '$1-$2') : n)
  );
}
export function canonical(k, raw) {
  const v = clean(raw);
  if (!v) return '';
  if (k === 'cnpj') return v.toUpperCase().replace(/[.\/ -]/g, '');
  if (k === 'cep') return v.replace('-', '');
  if (phone(k)) return (k === 'whatsapp' ? '55' : '') + national(digits(v));
  if (k === 'site') return /^https:\/\//i.test(v) ? 'https://' + v.slice(8) : 'https://' + v;
  return v;
}
export function problem(k, raw, required = false) {
  const v = clean(raw),
    s = canonical(k, v);
  if (!v) return required ? 'Preencha este campo.' : '';
  if (limits[k] && [...s].length > limits[k]) return 'Limite de ' + limits[k] + ' caracteres.';
  if (['nome', 'municipio'].includes(k) && s.length < 2) return 'Use pelo menos dois caracteres.';
  if (k === 'uf' && !states.includes(s)) return 'Selecione uma UF válida.';
  if (
    phone(k) &&
    (!/^\+?[0-9 ().-]+$/.test(v) ||
      (v.startsWith('+') && !/^55\d{10,11}$/.test(digits(v))) ||
      !/^(1[1-9]|2[12478]|3[1-578]|4[1-69]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])([2-5]\d{7}|9\d{8})$/.test(
        national(digits(v)),
      ))
  )
    return 'Confira o DDD e os 8 ou 9 dígitos do número.';
  if (k === 'cep' && !/^\d{5}-?\d{3}$/.test(v)) return 'Informe oito dígitos.';
  if (k === 'cnpj' && !validCnpj(s)) return 'Confira as 14 posições e os dígitos verificadores.';
  if (k === 'email' && !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v)) return 'Confira o e-mail.';
  if (k === 'site') {
    try {
      const url = new URL(s);
      if (
        url.username ||
        url.password ||
        !/^https:\/\/([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}([/?#][^\s\\]*)?$/i.test(s) ||
        /%(?![a-f0-9]{2})/i.test(s)
      )
        throw Error();
    } catch {
      return 'Use um domínio HTTPS válido, sem portas, usuário ou senha.';
    }
  }
  if (/\d{3}\.\d{3}\.\d{3}-\d{2}/.test(v)) return 'Remova o CPF.';
  return '';
}
