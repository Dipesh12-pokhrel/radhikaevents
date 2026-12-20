import { createSupabaseServiceClient, getSupabaseServiceConfig } from "@/lib/supabase/service";

export type AuditAction =
  | "admin_login_success"
  | "admin_login_failed"
  | "admin_login_locked"
  | "admin_logout"
  | "admin_mfa_enrolled"
  | "admin_mfa_verified"
  | "admin_password_changed"
  | "admin_password_reset_cli"
  | "admin_session_ua_changed"
  | "admin_sessions_revoked_all"
  | "photo_uploaded"
  | "photo_updated"
  | "photo_replaced"
  | "photo_deleted"
  | "photo_bulk_deleted"
  | "category_created"
  | "category_updated"
  | "category_deleted"
  | "enquiry_status_updated"
  | "enquiry_notes_updated"
  | "enquiry_deleted"
  | "enquiry_email_retried"
  | "content_created"
  | "content_updated"
  | "content_deleted";

export async function logAdminAudit(params: {
  actorId: string | null;
  action: AuditAction;
  entity: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
}) {
  if (!getSupabaseServiceConfig()) return;
  try {
    const supabase = createSupabaseServiceClient();
    const { error } = await supabase.from("admin_audit_log").insert({
      actor_id: params.actorId,
      action: params.action,
      entity: params.entity,
      entity_id: params.entityId ?? null,
      metadata: params.metadata ?? null
    });
    if (error) {
      console.error("Audit log insert failed:", error.message);
    }
  } catch (err) {
    console.error("Audit log error:", err);
  }
}
