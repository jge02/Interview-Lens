import { PrismaClient, Prisma } from "@prisma/client";
import { seed, Data, upgrade } from "./domain";
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import type { DatabaseSync } from "node:sqlite"

const root = globalThis as typeof globalThis & { lens?: PrismaClient };
const local = process.env.LENS_LOCAL_DIR
let sqlite: DatabaseSync | undefined

function localDatabase(directory: string) {
  if (sqlite) return sqlite
  const engine = process.getBuiltinModule("node:sqlite")
  if (!engine) throw Error("请使用启动器运行 SQLite 版本")
  mkdirSync(directory, { recursive: true })
  const db = new engine.DatabaseSync(join(directory, "interviews.sqlite"))
  db.exec("PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS workspace (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL)")
  sqlite = db
  return db
}

export async function load(id: string) {
  if (local) {
    const db = localDatabase(local)
    db.prepare("INSERT OR IGNORE INTO workspace VALUES (?, 0, ?)").run(id, JSON.stringify(seed()))
    const row = db.prepare("SELECT rev, data FROM workspace WHERE id = ?").get(id)!
    return {rev: Number(row.rev), data: upgrade(JSON.parse(String(row.data)))}
  }
  const prisma = root.lens ??= new PrismaClient()
  const row = await prisma.workspace.upsert({
    where: { id },
    create: { id, data: seed() as Prisma.InputJsonValue },
    update: {},
  });
  return { rev: row.rev, data: upgrade(row.data as unknown as Data) };
}
export async function save(id: string, rev: number, data: Data) {
  if (local) {
    const result = localDatabase(local).prepare("UPDATE workspace SET rev = rev + 1, data = ? WHERE id = ? AND rev = ?").run(JSON.stringify(data), id, rev)
    if (!result.changes) throw Error("数据已更新，请刷新后重试。")
    return
  }
  const prisma = root.lens ??= new PrismaClient()
  const result = await prisma.workspace.updateMany({
    where: { id, rev },
    data: { rev: { increment: 1 }, data: data as Prisma.InputJsonValue },
  });
  if (!result.count) throw Error("数据已更新，请刷新后重试。");
}
