import { PrismaClient, Prisma } from "@prisma/client";
import { seed, Data, upgrade } from "./domain";
const root = globalThis as typeof globalThis & { lens?: PrismaClient };
const prisma = (root.lens ??= new PrismaClient());
export async function load(id: string) {
  const row = await prisma.workspace.upsert({
    where: { id },
    create: { id, data: seed() as Prisma.InputJsonValue },
    update: {},
  });
  return { rev: row.rev, data: upgrade(row.data as unknown as Data) };
}
export async function save(id: string, rev: number, data: Data) {
  const result = await prisma.workspace.updateMany({
    where: { id, rev },
    data: { rev: { increment: 1 }, data: data as Prisma.InputJsonValue },
  });
  if (!result.count) throw Error("数据已更新，请刷新后重试。");
}
