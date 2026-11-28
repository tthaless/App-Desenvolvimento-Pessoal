/**
 * Cor do perfil: pinta o anel da foto, as abas, as barras e o fundo de quem não tem plano de fundo.
 * "padrao" deixa o perfil exatamente como ele é sem cor escolhida.
 */
export const PROFILE_COLORS = [
  { id: 'padrao', label: 'Padrão' },
  { id: 'salvia', label: 'Sálvia' },
  { id: 'ceu', label: 'Céu' },
  { id: 'lavanda', label: 'Lavanda' },
  { id: 'rosa', label: 'Rosa' },
  { id: 'pessego', label: 'Pêssego' },
  { id: 'manteiga', label: 'Manteiga' },
] as const

export type ProfileColor = (typeof PROFILE_COLORS)[number]['id']

export function colorOf(value: string | null | undefined): ProfileColor {
  return PROFILE_COLORS.some((c) => c.id === value) ? (value as ProfileColor) : 'padrao'
}

/** Classes do perfil: só liga a cor quando a pessoa escolheu uma. */
export function colorClass(color: ProfileColor) {
  return color === 'padrao' ? 'pcolor-padrao' : `pcolor-${color} pc-on`
}
