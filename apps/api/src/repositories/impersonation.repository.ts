import type { Insertable } from "kysely";
import { db, type Executor } from "../db/kysely";
import type { ImpersonationSessions } from "../db/types";

export type ImpersonationRow = Awaited<ReturnType<ImpersonationRepository["findById"]>>;

export class ImpersonationRepository {
  insert(row: Insertable<ImpersonationSessions>, exec: Executor = db) {
    return exec.insertInto("impersonation_sessions").values(row).execute();
  }

  findById(id: string, exec: Executor = db) {
    return exec.selectFrom("impersonation_sessions").selectAll().where("id", "=", id).executeTakeFirst();
  }

  findActiveById(id: string, exec: Executor = db) {
    return exec
      .selectFrom("impersonation_sessions")
      .selectAll()
      .where("id", "=", id)
      .where("ended_at", "is", null)
      .where("expires_at", ">", new Date())
      .executeTakeFirst();
  }

  findActiveByTokenHash(tokenHash: string, exec: Executor = db) {
    return exec
      .selectFrom("impersonation_sessions")
      .selectAll()
      .where("token_hash", "=", tokenHash)
      .where("ended_at", "is", null)
      .where("expires_at", ">", new Date())
      .executeTakeFirst();
  }

  endSession(id: string, endedReason: string, exec: Executor = db) {
    return exec
      .updateTable("impersonation_sessions")
      .set({ ended_at: new Date(), ended_reason: endedReason })
      .where("id", "=", id)
      .where("ended_at", "is", null)
      .execute();
  }

  endActiveForAdmin(adminUserId: string, endedReason: string, exec: Executor = db) {
    return exec
      .updateTable("impersonation_sessions")
      .set({ ended_at: new Date(), ended_reason: endedReason })
      .where("admin_user_id", "=", adminUserId)
      .where("ended_at", "is", null)
      .execute();
  }

  listRecent(limit = 50, exec: Executor = db) {
    return exec
      .selectFrom("impersonation_sessions as i")
      .innerJoin("users as a", "a.id", "i.admin_user_id")
      .innerJoin("users as t", "t.id", "i.target_user_id")
      .select([
        "i.id",
        "i.admin_user_id",
        "a.display_name as admin_display_name",
        "a.username as admin_username",
        "i.target_user_id",
        "t.display_name as target_display_name",
        "t.username as target_username",
        "t.email as target_email",
        "i.reason",
        "i.mode",
        "i.ip",
        "i.created_at",
        "i.expires_at",
        "i.ended_at",
        "i.ended_reason",
      ])
      .orderBy("i.created_at", "desc")
      .orderBy("i.id", "desc")
      .limit(limit)
      .execute();
  }
}

export const impersonationRepo = new ImpersonationRepository();
