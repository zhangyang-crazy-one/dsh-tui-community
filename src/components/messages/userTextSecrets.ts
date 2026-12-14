import { createSecretRule } from '#credential-matcher'

const matcher = createSecretRule()

export interface UserTextSecret {
  readonly start: number
  readonly end: number
  readonly masked: string
}

export function userTextSecrets(text: string): UserTextSecret[] {
  const secrets: UserTextSecret[] = []
  let from = 0
  while (from < text.length) {
    const match = matcher.match(text, from)
    if (match === undefined) break
    secrets.push({ start: match.start, end: match.end, masked: match.data.masked })
    from = match.end
  }
  return secrets
}

/** Apply masking without mutating the message used for copy, replay or delivery. */
export function maskUserText(text: string, secrets = userTextSecrets(text), revealed?: ReadonlySet<number>): string {
  if (secrets.length === 0) return text
  let result = ''
  let from = 0
  for (const secret of secrets) {
    if (revealed?.has(secret.start)) continue
    result += text.slice(from, secret.start) + secret.masked
    from = secret.end
  }
  return result + text.slice(from)
}
