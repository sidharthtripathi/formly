import { Prisma } from "@prisma/client";
import { z } from "zod";
import type { FormField, FormSchema } from "@formly/shared/types/form-schema";
import { prisma } from "@/lib/db-server";

export const filterSchema = z.object({
  fieldId: z.string().min(1).max(80),
  op: z.enum(["eq", "neq", "contains", "gt", "lt"]),
  value: z.union([z.string(), z.number(), z.boolean()]),
});

export const querySpecSchema = z.object({
  metric: z.enum(["count", "avg", "sum", "min", "max", "distribution", "trend"]),
  targetFieldId: z.string().min(1).max(80).nullable().optional(),
  groupByFieldId: z.string().min(1).max(80).nullable().optional(),
  timeBucket: z.enum(["day", "week", "month"]).nullable().optional(),
  days: z.number().int().min(1).max(3650).nullable().optional(),
  filters: z.array(filterSchema).max(10).optional(),
});

export type QuerySpec = z.infer<typeof querySpecSchema>;

export interface CompiledWidgetDataset {
  rows: Array<{ label: string; value: number }>;
  totalResponses: number;
  summaryValue?: number | string;
}

const NUMERIC_TYPES = new Set(["number", "rating", "nps", "likert_scale", "slider"]);

function assertValidField(fields: FormField[], fieldId: string): FormField {
  const found = fields.find((f) => f.id === fieldId);
  if (!found) {
    throw new Error(`Unknown fieldId in querySpec: ${fieldId}`);
  }
  return found;
}

function buildFilterSql(
  filters: QuerySpec["filters"],
  fields: FormField[]
): Prisma.Sql[] {
  if (!filters?.length) return [];
  const clauses: Prisma.Sql[] = [];

  for (const filter of filters) {
    assertValidField(fields, filter.fieldId);
    const key = filter.fieldId;
    const rawVal = String(filter.value);

    switch (filter.op) {
      case "eq":
        clauses.push(Prisma.sql`("answers"->>${key}) = ${rawVal}`);
        break;
      case "neq":
        clauses.push(Prisma.sql`COALESCE("answers"->>${key}, '') <> ${rawVal}`);
        break;
      case "contains":
        clauses.push(Prisma.sql`("answers"->>${key}) ILIKE ${`%${rawVal}%`}`);
        break;
      case "gt": {
        const num = Number(filter.value);
        if (!Number.isFinite(num)) throw new Error("Numeric value required for gt filter");
        clauses.push(
          Prisma.sql`("answers"->>${key}) ~ '^-?[0-9]+(\.[0-9]+)?$' AND ("answers"->>${key})::double precision > ${num}`
        );
        break;
      }
      case "lt": {
        const num = Number(filter.value);
        if (!Number.isFinite(num)) throw new Error("Numeric value required for lt filter");
        clauses.push(
          Prisma.sql`("answers"->>${key}) ~ '^-?[0-9]+(\.[0-9]+)?$' AND ("answers"->>${key})::double precision < ${num}`
        );
        break;
      }
    }
  }
  return clauses;
}

/**
 * Deterministically compiles and executes a validated QuerySpec against a single form's JSONB responses.
 * Strictly tenant-isolated via WHERE "formId" = $1. Never executes raw LLM SQL.
 */
export async function executeFormAggregation(
  formId: string,
  schema: FormSchema,
  rawSpec: QuerySpec
): Promise<CompiledWidgetDataset> {
  const spec = querySpecSchema.parse(rawSpec);
  const fields = schema.fields ?? [];

  const conditions: Prisma.Sql[] = [Prisma.sql`"formId" = ${formId}`];
  if (spec.days) {
    const since = new Date(Date.now() - spec.days * 86_400_000);
    conditions.push(Prisma.sql`"submittedAt" >= ${since}`);
  }
  conditions.push(...buildFilterSql(spec.filters, fields));

  const whereSql = Prisma.join(conditions, " AND ");

  const countRows = await prisma.$queryRaw<Array<{ total: bigint }>>`
    SELECT COUNT(*)::bigint AS total FROM "Response" WHERE ${whereSql}
  `;
  const totalResponses = Number(countRows[0]?.total ?? 0);

  if (spec.metric === "trend") {
    const bucket = spec.timeBucket ?? "day";
    const truncUnit = bucket === "month" ? "month" : bucket === "week" ? "week" : "day";
    const rows = await prisma.$queryRaw<Array<{ label: string; value: bigint }>>`
      SELECT TO_CHAR(DATE_TRUNC(${truncUnit}, "submittedAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS label,
             COUNT(*)::bigint AS value
      FROM "Response"
      WHERE ${whereSql}
      GROUP BY 1
      ORDER BY 1 ASC
      LIMIT 180
    `;
    return {
      rows: rows.map((r) => ({ label: r.label, value: Number(r.value) })),
      totalResponses,
      summaryValue: totalResponses,
    };
  }

  if (spec.groupByFieldId) {
    assertValidField(fields, spec.groupByFieldId);
    const groupKey = spec.groupByFieldId;

    if (spec.targetFieldId && (spec.metric === "avg" || spec.metric === "sum" || spec.metric === "min" || spec.metric === "max")) {
      const targetField = assertValidField(fields, spec.targetFieldId);
      if (!NUMERIC_TYPES.has(targetField.type)) {
        throw new Error(`Field "${targetField.label}" is not numeric`);
      }
      const aggFn =
        spec.metric === "avg"
          ? Prisma.sql`AVG(("answers"->>${spec.targetFieldId})::double precision)`
          : spec.metric === "sum"
          ? Prisma.sql`SUM(("answers"->>${spec.targetFieldId})::double precision)`
          : spec.metric === "min"
          ? Prisma.sql`MIN(("answers"->>${spec.targetFieldId})::double precision)`
          : Prisma.sql`MAX(("answers"->>${spec.targetFieldId})::double precision)`;

      const rows = await prisma.$queryRaw<Array<{ label: string; value: number | null }>>`
        SELECT COALESCE(NULLIF("answers"->>${groupKey}, ''), 'Unspecified') AS label,
               ${aggFn} AS value
        FROM "Response"
        WHERE ${whereSql}
          AND ("answers"->>${spec.targetFieldId}) ~ '^-?[0-9]+(\.[0-9]+)?$'
        GROUP BY 1
        ORDER BY 2 DESC NULLS LAST
        LIMIT 50
      `;
      return {
        rows: rows.map((r) => ({
          label: r.label,
          value: Math.round(Number(r.value ?? 0) * 100) / 100,
        })),
        totalResponses,
      };
    }

    const rows = await prisma.$queryRaw<Array<{ label: string; value: bigint }>>`
      SELECT COALESCE(NULLIF("answers"->>${groupKey}, ''), 'Unspecified') AS label,
             COUNT(*)::bigint AS value
      FROM "Response"
      WHERE ${whereSql}
      GROUP BY 1
      ORDER BY 2 DESC
      LIMIT 50
    `;
    return {
      rows: rows.map((r) => ({ label: r.label, value: Number(r.value) })),
      totalResponses,
    };
  }

  if (spec.metric === "distribution" && spec.targetFieldId) {
    assertValidField(fields, spec.targetFieldId);
    const rows = await prisma.$queryRaw<Array<{ label: string; value: bigint }>>`
      SELECT COALESCE(NULLIF("answers"->>${spec.targetFieldId}, ''), 'Unspecified') AS label,
             COUNT(*)::bigint AS value
      FROM "Response"
      WHERE ${whereSql}
      GROUP BY 1
      ORDER BY 2 DESC
      LIMIT 50
    `;
    return {
      rows: rows.map((r) => ({ label: r.label, value: Number(r.value) })),
      totalResponses,
    };
  }

  if (spec.targetFieldId && (spec.metric === "avg" || spec.metric === "sum" || spec.metric === "min" || spec.metric === "max")) {
    const targetField = assertValidField(fields, spec.targetFieldId);
    if (!NUMERIC_TYPES.has(targetField.type)) {
      throw new Error(`Field "${targetField.label}" is not numeric`);
    }
    const aggFn =
      spec.metric === "avg"
        ? Prisma.sql`AVG(("answers"->>${spec.targetFieldId})::double precision)`
        : spec.metric === "sum"
        ? Prisma.sql`SUM(("answers"->>${spec.targetFieldId})::double precision)`
        : spec.metric === "min"
        ? Prisma.sql`MIN(("answers"->>${spec.targetFieldId})::double precision)`
        : Prisma.sql`MAX(("answers"->>${spec.targetFieldId})::double precision)`;

    const rows = await prisma.$queryRaw<Array<{ val: number | null }>>`
      SELECT ${aggFn} AS val
      FROM "Response"
      WHERE ${whereSql}
        AND ("answers"->>${spec.targetFieldId}) ~ '^-?[0-9]+(\.[0-9]+)?$'
    `;
    const val = Math.round(Number(rows[0]?.val ?? 0) * 100) / 100;
    return {
      rows: [{ label: targetField.label, value: val }],
      totalResponses,
      summaryValue: val,
    };
  }

  return {
    rows: [{ label: "Responses", value: totalResponses }],
    totalResponses,
    summaryValue: totalResponses,
  };
}
