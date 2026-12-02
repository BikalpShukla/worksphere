import type {
  TenantContext,
} from "../../authorization/types/tenant-context.types";
import {
  PERMISSIONS,
} from "../../authorization/config/permissions.config";
import {
  assertPermission,
} from "../../authorization/services/permission.service";
import {
  parseInput,
} from "../../../shared/business/business.util";
import {
  auditListSchema,
} from "../validations/audit.schema";
import {
  listAuditEvents,
} from "../repositories/audit.repository";
export async function getAuditLogs(
  tenant: TenantContext,
  query: unknown
) {
  assertPermission(
    tenant.role,
    PERMISSIONS.AUDIT_READ
  );
  return listAuditEvents(
    tenant.organizationId,
    parseInput(auditListSchema, query)
  );
}
