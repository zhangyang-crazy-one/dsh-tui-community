export type FeedbackCategory =
  | 'task-result'
  | 'instruction-following'
  | 'product-interaction'
  | 'service-stability'
  | 'resource-cost'
  | 'security-privacy-permission'
  | 'other'

export interface MessageFeedback {
  readonly rating: 'positive' | 'negative'
  readonly category?: FeedbackCategory
  readonly note?: string
}

/** One finalized message and the version observed when its dialog read it. */
export interface MessageFeedbackTarget {
  load(): Promise<MessageFeedback | null>
  save(value: MessageFeedback | null): Promise<MessageFeedback | null>
}
