import { is } from "drizzle-orm"
import { getTableConfig, PgTable } from "drizzle-orm/pg-core"
import { describe, expect, test } from "vite-plus/test"
import * as schema from "../../../db/schema/index.ts"
import {
  PERSONAL_DATA,
  checkInventory,
  type Inventory,
  type TableShape,
} from "./personal-data.ts"

const contacts: TableShape = {
  table: "contacts",
  columns: ["id", "lead_id", "email", "phone", "created_at"],
}
const leads: TableShape = {
  table: "leads",
  columns: ["id", "company_name", "website", "created_at"],
}

const inventory: Inventory = {
  personal: [
    {
      table: "contacts",
      module: "contacts",
      columns: ["email", "phone"],
      purpose: "reach the lead",
      erase: "delete",
    },
  ],
  notPersonal: [
    { table: "leads", column: "company_name", why: "a business name" },
    { table: "leads", column: "website", why: "a business site" },
  ],
}

describe("personal-data inventory check", () => {
  test("passes when every personal-looking column is classified", () => {
    expect(checkInventory([contacts, leads], inventory)).toEqual([])
  })

  test("fails when a table with a personal-data column is missing", () => {
    const people: TableShape = { table: "people", columns: ["id", "full_name"] }
    expect(checkInventory([contacts, leads, people], inventory)).toEqual([
      "people.full_name looks personal: list it in PERSONAL_DATA (or notPersonal with a reason)",
    ])
  })

  test("fails when a listed table forgets one of its personal columns", () => {
    const wider = {
      ...contacts,
      columns: [...contacts.columns, "linkedin_url"],
    }
    expect(checkInventory([wider, leads], inventory)).toHaveLength(1)
  })

  test.each([
    "email",
    "phone_number",
    "ip_address",
    "user_agent",
    "raw_payload",
    "notes",
    "first_name",
    "street_address",
    "emails",
    "firstName",
    "ipAddress",
    "website",
    "city",
    "lat",
    "longitude",
    "avatar_url",
    "photos",
    "iban",
    "vat_number",
  ])("%s counts as personal-looking", (column) => {
    const problems = checkInventory([{ table: "t", columns: [column] }], {
      personal: [],
      notPersonal: [],
    })
    expect(problems).toHaveLength(1)
  })

  test.each([
    "id",
    "created_at",
    "status",
    "tip_amount",
    "shipped_at",
    "zipped",
  ])("%s does not count as personal-looking", (column) => {
    const problems = checkInventory([{ table: "t", columns: [column] }], {
      personal: [],
      notPersonal: [],
    })
    expect(problems).toEqual([])
  })

  test("a column listed twice is reported once", () => {
    const twice = { table: "t", columns: ["email", "email"] }
    expect(
      checkInventory([twice, twice], { personal: [], notPersonal: [] })
    ).toHaveLength(1)
  })

  test("the column name is checked, even when the table name has a dot", () => {
    const dotted = { table: "crm.people", columns: ["id", "email"] }
    expect(checkInventory([dotted], { personal: [], notPersonal: [] })).toEqual(
      [
        "crm.people.email looks personal: list it in PERSONAL_DATA (or notPersonal with a reason)",
      ]
    )
  })

  test("stale entries fail: the inventory must match the schema", () => {
    expect(checkInventory([leads], inventory)).toEqual([
      "contacts.email is listed but no such column exists",
      "contacts.phone is listed but no such column exists",
    ])
  })

  test("the real inventory is valid against the real tables", () => {
    const tables = Object.values(schema)
      .filter((value) => is(value, PgTable))
      .map((table) => {
        const { name, columns } = getTableConfig(table)
        return { table: name, columns: columns.map((column) => column.name) }
      })
    expect(tables.map(({ table }) => table)).toContain("idempotency_keys")
    expect(checkInventory(tables, PERSONAL_DATA)).toEqual([])
  })
})
