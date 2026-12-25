import type { PrismaService } from '../../database/prisma.service';

// The words of resource notices: the resource's title and what it is for (an exam name, or
// a category name for a whole category). Read when shown, so an edited title shows its
// new words.

export type ResourceLookups = ReadonlyMap<
  string,
  { readonly title: string; readonly scopeName: string }
>;

interface Item {
  readonly key: string;
  readonly data: Readonly<Record<string, unknown>>;
}

const resourceIdOf = (item: Item): string | null =>
  item.key.startsWith('resource.') && typeof item.data.resourceId === 'string'
    ? item.data.resourceId
    : null;

export async function loadResourceLookups(
  prisma: PrismaService,
  items: readonly Item[],
): Promise<ResourceLookups> {
  const ids = [...new Set(items.map(resourceIdOf).filter((id): id is string => id !== null))];
  if (ids.length === 0) return new Map();
  const rows = await prisma.resource.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      title: true,
      exam: { select: { name: true } },
      category: { select: { name: true } },
    },
  });
  return new Map(
    rows.map((row) => [
      row.id,
      { title: row.title, scopeName: row.exam?.name ?? row.category?.name ?? 'your exams' },
    ]),
  );
}

export function resourceFields(
  item: Item,
  lookups: ResourceLookups | undefined,
): Record<string, string> {
  const id = resourceIdOf(item);
  const resource = id ? lookups?.get(id) : undefined;
  return resource ? { resourceTitle: resource.title, examName: resource.scopeName } : {};
}
