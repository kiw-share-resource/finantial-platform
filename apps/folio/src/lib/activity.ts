import { db } from './db'
import { Prisma } from '@folio/db'

export type ActivityAction =
  | 'account.created'
  | 'account.deleted'
  | 'statement.uploaded'
  | 'statement.scanned'
  | 'transactions.imported'
  | 'holdings.updated'
  | 'settings.changed'
  | 'user.login'

export async function logActivity(
  userId: string,
  action: ActivityAction,
  description: string,
  metadata?: Record<string, unknown>
) {
  await db.activityLog.create({
    data: {
      userId,
      action,
      description,
      metadata: (metadata ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  })
}
