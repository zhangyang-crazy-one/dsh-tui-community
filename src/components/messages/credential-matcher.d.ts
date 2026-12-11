declare module '#credential-matcher' {
  export function createSecretRule(): {
    match(text: string, from: number): {
      readonly start: number
      readonly end: number
      readonly data: { readonly masked: string }
    } | undefined
  }
}
